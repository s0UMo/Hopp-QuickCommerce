import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { NormalizedProductSchema, type NormalizedProduct } from "@hopp/shared";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INGEST_ROOT = path.resolve(__dirname, "..");

interface WarehouseSeed {
  name: string;
  address: string;
  lat: number;
  lng: number;
  is_active: boolean;
}

export interface IngestOptions {
  dryRun: boolean;
  skipR2?: boolean;
  skipEmbeddings?: boolean;
  limit?: number;
  maxImagesPerProduct?: number;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".avif") return "image/avif";
  return "image/jpeg";
}

function normalizeVector(values: number[]): number[] {
  let norm = 0;
  for (const v of values) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm === 0) return values;
  return values.map((v) => v / norm);
}

function buildEmbeddingText(product: NormalizedProduct): string {
  const metaParts: string[] = [];
  for (const [k, v] of Object.entries(product.metadata ?? {})) {
    if (k === "local_images" || k === "source_url") continue;
    if (typeof v === "string" || typeof v === "number") {
      metaParts.push(`${k}: ${v}`);
    }
  }

  return [
    `Title: ${product.title}`,
    `Brand: ${product.brand}`,
    `Category: ${product.category}`,
    `Pack size: ${product.unit}`,
    `Price: ₹${product.price_inr}`,
    product.description ? `Description: ${product.description}` : "",
    metaParts.length > 0 ? `Details: ${metaParts.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

function loadCatalog(): { source: string; products: NormalizedProduct[] } {
  const primaryPath = path.join(INGEST_ROOT, "data", "instamart-products.json");
  const fallbackPath = path.join(INGEST_ROOT, "src", "seed-data", "sample-catalog.json");

  const chosenPath = fs.existsSync(primaryPath) ? primaryPath : fallbackPath;
  const raw = JSON.parse(fs.readFileSync(chosenPath, "utf8")) as unknown[];

  const products: NormalizedProduct[] = [];
  let invalidCount = 0;

  for (const item of raw) {
    const parsed = NormalizedProductSchema.safeParse(item);
    if (parsed.success) {
      products.push(parsed.data);
    } else {
      invalidCount++;
    }
  }

  if (invalidCount > 0) {
    console.warn(`[hopp-ingest] Skipped ${invalidCount} invalid product entries.`);
  }

  return { source: chosenPath, products };
}

function loadWarehouses(): WarehouseSeed[] {
  const warehousePath = path.join(INGEST_ROOT, "src", "seed-data", "warehouses.json");
  return JSON.parse(fs.readFileSync(warehousePath, "utf8")) as WarehouseSeed[];
}

export async function runIngest(options: IngestOptions): Promise<void> {
  const { source, products: allProducts } = loadCatalog();
  const warehouses = loadWarehouses();
  const products = options.limit ? allProducts.slice(0, options.limit) : allProducts;
  const maxImages = options.maxImagesPerProduct ?? 2;

  const categoryCounts = new Map<string, number>();
  let localImagesFound = 0;

  for (const p of products) {
    categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
    const localImages = Array.isArray(p.metadata?.local_images)
      ? (p.metadata.local_images as string[])
      : [];
    for (const rel of localImages.slice(0, maxImages)) {
      const fullPath = path.join(INGEST_ROOT, "data", "images", rel);
      if (fs.existsSync(fullPath)) localImagesFound++;
    }
  }

  console.log(`[hopp-ingest] Catalog source: ${source}`);
  console.log(`[hopp-ingest] Warehouses: ${warehouses.length}`);
  console.log(`[hopp-ingest] Products loaded: ${products.length}`);
  console.log(`[hopp-ingest] Local image files verified (up to ${maxImages}/product): ${localImagesFound}`);
  console.log("[hopp-ingest] Category breakdown:");
  for (const [cat, count] of categoryCounts.entries()) {
    console.log(`  - ${cat}: ${count}`);
  }

  if (options.dryRun) {
    console.log("[hopp-ingest] Dry run complete. No external writes performed.");
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r2Account = process.env.R2_ACCOUNT_ID;
  const r2Access = process.env.R2_ACCESS_KEY_ID;
  const r2Secret = process.env.R2_SECRET_ACCESS_KEY;
  const r2Bucket = process.env.R2_BUCKET_NAME;
  const r2PublicUrl = (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  }
  if (!options.skipR2 && (!r2Account || !r2Access || !r2Secret || !r2Bucket || !r2PublicUrl)) {
    throw new Error("Missing R2_* environment variables for image upload (or pass --skip-r2).");
  }
  if (!options.skipEmbeddings && !geminiKey) {
    throw new Error("Missing GEMINI_API_KEY for product_embeddings (or pass --skip-embeddings).");
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const s3 =
    !options.skipR2 && r2Account && r2Access && r2Secret
      ? new S3Client({
          region: "auto",
          endpoint: `https://${r2Account}.r2.cloudflarestorage.com`,
          credentials: { accessKeyId: r2Access, secretAccessKey: r2Secret },
        })
      : null;

  const ai = !options.skipEmbeddings && geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null;

  // 1. Upsert warehouses
  const warehouseIds: string[] = [];
  for (const wh of warehouses) {
    const { data: existing } = await supabase
      .from("warehouses")
      .select("id")
      .eq("name", wh.name)
      .maybeSingle();

    if (existing?.id) {
      warehouseIds.push(existing.id);
    } else {
      const { data: inserted, error } = await supabase
        .from("warehouses")
        .insert(wh)
        .select("id")
        .single();
      if (error || !inserted) {
        throw new Error(`Failed to insert warehouse ${wh.name}: ${error?.message}`);
      }
      warehouseIds.push(inserted.id);
    }
  }

  const primaryWarehouseId = warehouseIds[0];
  if (!primaryWarehouseId) {
    throw new Error("No warehouses available.");
  }

  // 2. Upload images to R2, upsert products, and generate 768-dim embeddings
  let processed = 0;
  for (const product of products) {
    const uploadedUrls: string[] = [];
    const localImages = Array.isArray(product.metadata?.local_images)
      ? (product.metadata.local_images as string[])
      : [];

    if (s3 && r2Bucket && r2PublicUrl) {
      for (let i = 0; i < Math.min(localImages.length, maxImages); i++) {
        const rel = localImages[i];
        if (!rel) continue;
        const localPath = path.join(INGEST_ROOT, "data", "images", rel);
        if (!fs.existsSync(localPath)) continue;

        const ext = path.extname(localPath) || ".jpg";
        const key = `products/${product.sku.toLowerCase()}-${i + 1}${ext}`;
        const body = fs.readFileSync(localPath);

        await s3.send(
          new PutObjectCommand({
            Bucket: r2Bucket,
            Key: key,
            Body: body,
            ContentType: getMimeType(localPath),
            CacheControl: "public, max-age=31536000, immutable",
          })
        );

        uploadedUrls.push(`${r2PublicUrl}/${key}`);
      }

      // Fallback to remote image_urls if no local images were uploaded
      if (uploadedUrls.length === 0 && product.image_urls.length > 0) {
        for (let i = 0; i < Math.min(product.image_urls.length, maxImages); i++) {
          const remoteUrl = product.image_urls[i];
          if (!remoteUrl) continue;
          try {
            const resp = await fetch(remoteUrl);
            if (!resp.ok) continue;
            const contentType = resp.headers.get("content-type") || "image/jpeg";
            const buf = Buffer.from(await resp.arrayBuffer());
            const key = `products/${product.sku.toLowerCase()}-${i + 1}.jpg`;
            await s3.send(
              new PutObjectCommand({
                Bucket: r2Bucket,
                Key: key,
                Body: buf,
                ContentType: contentType,
                CacheControl: "public, max-age=31536000, immutable",
              })
            );
            uploadedUrls.push(`${r2PublicUrl}/${key}`);
          } catch {
            // Skip unreachable remote image
          }
        }
      }
    }

    const { data: upsertedProduct, error: prodError } = await supabase
      .from("products")
      .upsert(
        {
          warehouse_id: primaryWarehouseId,
          sku: product.sku,
          title: product.title,
          brand: product.brand,
          category: product.category,
          description: product.description,
          unit: product.unit,
          price_inr: product.price_inr,
          mrp_inr: product.mrp_inr,
          stock_qty: product.stock_qty,
          image_urls: uploadedUrls.length > 0 ? uploadedUrls : product.image_urls,
          source_platform: product.source_platform,
          metadata: product.metadata,
          is_active: true,
        },
        { onConflict: "warehouse_id,sku" }
      )
      .select("id")
      .single();

    if (prodError || !upsertedProduct) {
      console.error(
        `[hopp-ingest] Failed product ${product.sku}:`,
        prodError?.message
      );
      continue;
    }

    if (ai) {
      const content = buildEmbeddingText(product);
      const embedResp = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: content,
        config: { outputDimensionality: 768 },
      });

      const rawValues = embedResp.embeddings?.[0]?.values;
      if (rawValues && rawValues.length === 768) {
        const normalized = normalizeVector(rawValues);
        const { error: embedError } = await supabase
          .from("product_embeddings")
          .upsert(
            {
              product_id: upsertedProduct.id,
              content,
              embedding: `[${normalized.join(",")}]`,
            },
            { onConflict: "product_id" }
          );
        if (embedError) {
          console.error(
            `[hopp-ingest] Embedding failed for ${product.sku}:`,
            embedError.message
          );
        }
      }
    }

    processed++;
    if (processed % 10 === 0 || processed === products.length) {
      console.log(`[hopp-ingest] Progress: ${processed}/${products.length}`);
    }
  }

  console.log(`[hopp-ingest] Finished ingesting ${processed} products.`);
}
