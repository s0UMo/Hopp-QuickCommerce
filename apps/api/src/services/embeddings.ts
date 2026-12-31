import { GoogleGenAI } from "@google/genai";
import { getSupabaseAdmin } from "../lib/supabase.js";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMS = 768;

let cachedGenAI: GoogleGenAI | null = null;

function getGenAI(): GoogleGenAI {
  if (cachedGenAI) return cachedGenAI;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in environment.");
  }
  cachedGenAI = new GoogleGenAI({ apiKey });
  return cachedGenAI;
}

export function normalizeVector(values: number[]): number[] {
  let norm = 0;
  for (const v of values) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm === 0) return values;
  return values.map((v) => v / norm);
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const ai = getGenAI();
  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EMBEDDING_DIMS,
    },
  });

  const rawValues = response.embeddings?.[0]?.values;
  if (!rawValues || rawValues.length !== EMBEDDING_DIMS) {
    throw new Error(
      `Expected ${EMBEDDING_DIMS}-dim embedding from ${EMBEDDING_MODEL}, got ${rawValues?.length ?? 0}`
    );
  }

  return normalizeVector(rawValues);
}

export interface ProductEmbeddingSource {
  title: string;
  brand: string;
  category: string;
  description?: string | null;
  unit: string;
  price_inr: number | string;
  metadata?: Record<string, unknown> | null;
}

export function buildProductEmbeddingText(product: ProductEmbeddingSource): string {
  const metaParts: string[] = [];
  if (product.metadata && typeof product.metadata === "object") {
    for (const [k, v] of Object.entries(product.metadata)) {
      if (k === "local_images" || k === "source_url") continue;
      if (typeof v === "string" || typeof v === "number") {
        metaParts.push(`${k}: ${v}`);
      }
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

export async function upsertProductEmbedding(productId: string): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: product, error: fetchError } = await supabase
    .from("products")
    .select("id, title, brand, category, description, unit, price_inr, metadata")
    .eq("id", productId)
    .single();

  if (fetchError || !product) {
    throw new Error(
      `Product ${productId} not found for embedding sync: ${fetchError?.message ?? "not found"}`
    );
  }

  const content = buildProductEmbeddingText(product as ProductEmbeddingSource);
  const embedding = await generateEmbedding(content);

  const { error: upsertError } = await supabase
    .from("product_embeddings")
    .upsert(
      {
        product_id: product.id,
        content,
        embedding: `[${embedding.join(",")}]`,
      },
      { onConflict: "product_id" }
    );

  if (upsertError) {
    throw new Error(
      `Failed to upsert embedding for product ${productId}: ${upsertError.message}`
    );
  }
}
