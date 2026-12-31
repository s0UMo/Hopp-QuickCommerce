import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import type { ProductItem, WarehouseInfo } from "@hopp/shared";
import { ReviewInputSchema, sortInStockFirst } from "@hopp/shared";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const INGEST_DATA_DIR = path.join(REPO_ROOT, "scripts", "ingest", "data");
const WAREHOUSES_SEED_PATH = path.join(
  REPO_ROOT,
  "scripts",
  "ingest",
  "src",
  "seed-data",
  "warehouses.json"
);

const router = Router();

function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    url &&
      key &&
      !url.includes("your-project") &&
      !key.includes("your-supabase-service-role-key")
  );
}

let cachedFallbackWarehouses: WarehouseInfo[] | null = null;
function getFallbackWarehouses(): WarehouseInfo[] {
  if (cachedFallbackWarehouses) return cachedFallbackWarehouses;
  if (!fs.existsSync(WAREHOUSES_SEED_PATH)) return [];
  const raw = JSON.parse(fs.readFileSync(WAREHOUSES_SEED_PATH, "utf8")) as Array<{
    name: string;
    address: string;
    lat: number;
    lng: number;
    is_active: boolean;
  }>;
  cachedFallbackWarehouses = raw.map((w, idx) => ({
    id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
    ...w,
  }));
  return cachedFallbackWarehouses;
}

let cachedFallbackProducts: ProductItem[] | null = null;
function getFallbackProducts(apiOrigin: string): ProductItem[] {
  if (cachedFallbackProducts) return cachedFallbackProducts;
  const productsPath = path.join(INGEST_DATA_DIR, "instamart-products.json");
  if (!fs.existsSync(productsPath)) return [];

  const warehouses = getFallbackWarehouses();
  const defaultWarehouseId =
    warehouses[0]?.id ?? "00000000-0000-4000-8000-000000000001";

  const raw = JSON.parse(fs.readFileSync(productsPath, "utf8")) as Array<{
    sku: string;
    title: string;
    brand: string;
    category: string;
    description: string;
    unit: string;
    price_inr: number;
    mrp_inr: number;
    stock_qty: number;
    image_urls: string[];
    source_platform: string;
    metadata: Record<string, unknown>;
  }>;

  cachedFallbackProducts = raw.map((p, idx) => {
    const localImgs = Array.isArray(p.metadata?.local_images)
      ? (p.metadata.local_images as string[])
      : [];
    const resolvedImages =
      localImgs.length > 0
        ? localImgs.map((rel) => `${apiOrigin}/api/catalog/images/${rel}`)
        : p.image_urls;

    return {
      id: p.sku,
      warehouse_id: defaultWarehouseId,
      sku: p.sku,
      title: p.title,
      brand: p.brand,
      category: p.category,
      description: p.description || `${p.brand} ${p.title} (${p.unit})`,
      unit: p.unit,
      price_inr: p.price_inr,
      mrp_inr: p.mrp_inr,
      stock_qty: p.stock_qty,
      image_urls: resolvedImages,
      source_platform: p.source_platform,
      metadata: p.metadata,
      is_active: true,
      avg_rating: Number((4.2 + ((idx * 7) % 8) * 0.1).toFixed(1)),
      review_count: 12 + ((idx * 13) % 85),
    };
  });

  return cachedFallbackProducts;
}

// Serve local scraped images cleanly during local dev before R2 is populated
router.get("/images/*", (req, res) => {
  const rawParam = (req.params as unknown as Record<string, string | string[]>)[0];
  const relPath = Array.isArray(rawParam) ? rawParam.join("/") : (rawParam ?? "");
  const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.join(INGEST_DATA_DIR, "images", safePath);

  if (!fullPath.startsWith(path.join(INGEST_DATA_DIR, "images")) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: "Image not found" });
    return;
  }

  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(fullPath);
});

const CATALOG_CACHE_TTL_MS = 60_000;
const catalogCache = new Map<string, { expiresAt: number; payload: unknown }>();

function optimizeThumbUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (
    url.includes("instamart-media-assets.swiggy.com/swiggy/image/upload/") &&
    !url.includes("w_300")
  ) {
    return url.replace(
      "/image/upload/fl_lossy,f_auto,q_auto/",
      "/image/upload/fl_lossy,f_auto,q_auto,w_300/"
    );
  }
  return url;
}

function slimProductForList(p: ProductItem): ProductItem {
  const firstImg = optimizeThumbUrl(p.image_urls?.[0]);
  return {
    id: p.id,
    warehouse_id: p.warehouse_id,
    sku: p.sku,
    title: p.title,
    brand: p.brand,
    category: p.category,
    description: "",
    unit: p.unit,
    price_inr: p.price_inr,
    mrp_inr: p.mrp_inr,
    stock_qty: p.stock_qty,
    image_urls: firstImg ? [firstImg] : [],
    source_platform: p.source_platform,
    metadata: {},
    is_active: p.is_active,
    avg_rating: p.avg_rating,
    review_count: p.review_count,
  };
}

router.get("/warehouses", async (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
  const cached = catalogCache.get("warehouses");
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.payload);
    return;
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from("warehouses")
        .select("*")
        .eq("is_active", true);
      if (!error && data && data.length > 0) {
        const payload = { warehouses: data, source: "supabase" };
        catalogCache.set("warehouses", {
          expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
          payload,
        });
        res.json(payload);
        return;
      }
    } catch {
      // Fall back to local seed warehouses
    }
  }
  res.json({ warehouses: getFallbackWarehouses(), source: "local" });
});

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2]![j - 2]! + 1);
      }
      dp[i]![j] = val;
    }
  }
  return dp[m]![n]!;
}

function maxEditsForLength(len: number): number {
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  return 2;
}

function scoreTokenAgainstWords(token: string, words: string[]): number {
  let best = 0;
  const maxEdits = maxEditsForLength(token.length);

  for (const word of words) {
    if (word === token) return 40;
    if (word.startsWith(token) || (token.length >= 4 && token.startsWith(word) && word.length >= 3)) {
      best = Math.max(best, 28);
      continue;
    }
    if (token.length >= 3 && word.includes(token)) {
      best = Math.max(best, 22);
      continue;
    }
    if (maxEdits > 0 && Math.abs(word.length - token.length) <= maxEdits) {
      const dist = damerauLevenshtein(token, word);
      if (dist <= maxEdits) {
        const fuzzyScore = 24 - dist * 7;
        best = Math.max(best, fuzzyScore);
      }
    }
  }
  return best;
}

function filterAndRankProducts(products: ProductItem[], rawSearch: string): ProductItem[] {
  const q = rawSearch.trim().toLowerCase();
  if (!q) return products;

  const queryTokens = q
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 1);

  if (queryTokens.length === 0) return products;

  const minMatchedTokens =
    queryTokens.length <= 2 ? queryTokens.length : Math.ceil(queryTokens.length * 0.6);

  const scored: Array<{ product: ProductItem; score: number }> = [];

  for (const product of products) {
    const titleLower = (product.title ?? "").toLowerCase();
    const brandLower = (product.brand ?? "").toLowerCase();
    const categoryLower = (product.category ?? "").toLowerCase();
    const descLower = (product.description ?? "").toLowerCase();

    const titleWords = titleLower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const brandWords = brandLower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const catWords = categoryLower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
    const descWords = descLower.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);

    let totalScore = 0;
    let matchedTokens = 0;

    if (titleLower === q) totalScore += 120;
    else if (titleLower.includes(q)) totalScore += 65;
    else if (brandLower.includes(q)) totalScore += 50;
    else if (categoryLower.includes(q)) totalScore += 40;

    for (const token of queryTokens) {
      const tScore = scoreTokenAgainstWords(token, titleWords);
      const bScore = scoreTokenAgainstWords(token, brandWords) * 0.85;
      const cScore = scoreTokenAgainstWords(token, catWords) * 0.65;
      const dScore = scoreTokenAgainstWords(token, descWords) * 0.4;

      const bestTokenScore = Math.max(tScore, bScore, cScore, dScore);
      if (bestTokenScore > 0) {
        matchedTokens += 1;
        totalScore += bestTokenScore;
      }
    }

    if (matchedTokens >= minMatchedTokens && totalScore > 0) {
      // Slightly prefer in-stock products
      if (product.stock_qty > 0) totalScore += 5;
      scored.push({ product, score: totalScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.product);
}

function extractAppleModelKey(title: string): string | null {
  const macMatch = title.match(/^Apple\s+MacBook\s+(Neo|Air|Pro)\b/i);
  if (macMatch) return `macbook-${macMatch[1]!.toLowerCase()}`;
  const iphoneMatch = title.match(/^Apple\s+(iPhone\s+[^(\n]+?)\s*\(/i);
  if (iphoneMatch) return iphoneMatch[1]!.trim().toLowerCase();
  return null;
}

function collapseMacBookVariants(products: ProductItem[]): ProductItem[] {
  const seenModels = new Set<string>();
  const sorted = [...products].sort((a, b) => a.price_inr - b.price_inr);
  const pickedIds = new Set<string>();

  for (const p of sorted) {
    const model = extractAppleModelKey(p.title);
    if (!model) continue;
    if (!seenModels.has(model) && p.stock_qty > 0) {
      seenModels.add(model);
      pickedIds.add(p.id);
    }
  }
  for (const p of sorted) {
    const model = extractAppleModelKey(p.title);
    if (!model) continue;
    if (!seenModels.has(model)) {
      seenModels.add(model);
      pickedIds.add(p.id);
    }
  }

  return products.filter((p) => {
    const model = extractAppleModelKey(p.title);
    return !model || pickedIds.has(p.id);
  });
}

router.get("/products", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : "";
  const subCategory =
    typeof req.query.subCategory === "string" ? req.query.subCategory : "";
  const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const warehouseId = typeof req.query.warehouseId === "string" ? req.query.warehouseId : "";
  const allVariants = req.query.allVariants === "1";

  res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  const cacheKey = `products:${category}:${subCategory}:${search}:${warehouseId}:${allVariants ? "all" : "grouped"}`;
  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.payload);
    return;
  }

  const subCategories = subCategory
    ? subCategory.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      let effectiveWarehouseId = warehouseId;
      if (!effectiveWarehouseId) {
        const { data: firstWh } = await supabase
          .from("warehouses")
          .select("id")
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();
        if (firstWh?.id) {
          effectiveWarehouseId = firstWh.id as string;
        }
      }

      let query = supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (!search) {
        if (subCategories.length === 1) {
          query = query.eq("metadata->>instamart_category", subCategories[0]);
        } else if (subCategories.length > 1) {
          query = query.in("metadata->>instamart_category", subCategories);
        } else if (category && category !== "All") {
          query = query.eq("category", category);
        }
      }
      if (effectiveWarehouseId) {
        query = query.eq("warehouse_id", effectiveWarehouseId);
      }

      const { data, error } = await query;
      if (!error && data) {
        let rows = data as ProductItem[];
        if (search) {
          rows = filterAndRankProducts(rows, search);
          // If warehouse-scoped search had no matches, search the entire catalogue across warehouses
          if (rows.length === 0 && warehouseId) {
            const { data: allData } = await supabase
              .from("products")
              .select("*")
              .eq("is_active", true);
            if (allData) {
              const seenSku = new Set<string>();
              const deduped = (allData as ProductItem[]).filter((p) => {
                if (seenSku.has(p.sku)) return false;
                seenSku.add(p.sku);
                return true;
              });
              rows = filterAndRankProducts(deduped, search);
            }
          }
          const finalRows = allVariants ? rows : collapseMacBookVariants(rows);
          res.json({ products: sortInStockFirst(finalRows).map(slimProductForList), source: "supabase" });
          return;
        }

        // If warehouse-scoped browse had 0 rows, fall back across warehouses
        if (rows.length === 0 && warehouseId) {
          let fallbackQuery = supabase
            .from("products")
            .select("*")
            .eq("is_active", true)
            .order("created_at", { ascending: false });

          if (subCategories.length === 1) {
            fallbackQuery = fallbackQuery.eq(
              "metadata->>instamart_category",
              subCategories[0]
            );
          } else if (subCategories.length > 1) {
            fallbackQuery = fallbackQuery.in(
              "metadata->>instamart_category",
              subCategories
            );
          } else if (category && category !== "All") {
            fallbackQuery = fallbackQuery.eq("category", category);
          }

          const { data: allRows } = await fallbackQuery;
          if (allRows) {
            const seenSku = new Set<string>();
            rows = (allRows as ProductItem[]).filter((p) => {
              if (seenSku.has(p.sku)) return false;
              seenSku.add(p.sku);
              return true;
            });
          }
        }

        // If subCategory has 0 rows (e.g. expanded category tile), fall back to Hopp category
        if (rows.length === 0 && subCategories.length > 0 && category && category !== "All") {
          const { data: catRows } = await supabase
            .from("products")
            .select("*")
            .eq("is_active", true)
            .eq("category", category)
            .order("created_at", { ascending: false });
          if (catRows) {
            const seenSku = new Set<string>();
            rows = (catRows as ProductItem[]).filter((p) => {
              if (seenSku.has(p.sku)) return false;
              seenSku.add(p.sku);
              return true;
            });
          }
        }

        if (rows.length > 0) {
          const finalRows = allVariants ? rows : collapseMacBookVariants(rows);
          const payload = {
            products: sortInStockFirst(finalRows).map(slimProductForList),
            source: "supabase",
          };
          catalogCache.set(cacheKey, {
            expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
            payload,
          });
          res.json(payload);
          return;
        }
      }
    } catch {
      // Fall back to local catalog
    }
  }

  const apiOrigin = `${req.protocol}://${req.get("host")}`;
  let products = getFallbackProducts(apiOrigin);

  if (!search) {
    if (subCategories.length > 0) {
      const allowed = new Set(subCategories);
      products = products.filter((p) => {
        const sub = typeof p.metadata?.instamart_category === "string"
          ? p.metadata.instamart_category
          : "";
        return allowed.has(sub);
      });
    } else if (category && category !== "All") {
      products = products.filter((p) => p.category === category);
    }
  } else {
    products = filterAndRankProducts(products, search);
  }

  const finalProducts = allVariants ? products : collapseMacBookVariants(products);
  res.json({ products: sortInStockFirst(finalProducts).map(slimProductForList), source: "local" });
});

router.get("/recommendations", requireAuth, async (req, res) => {
  const warehouseId =
    typeof req.query.warehouseId === "string" ? req.query.warehouseId : "";

  if (!isSupabaseConfigured()) {
    res.json({ buyAgain: [], recommended: [], hasHistory: false });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: userOrders, error: ordersError } = await supabase
      .from("orders")
      .select(
        "id, created_at, order_items(product_id, quantity, products(id, sku, category, brand, metadata))"
      )
      .eq("customer_id", req.user!.id)
      .eq("payment_status", "paid")
      .neq("order_status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(25);

    if (ordersError || !userOrders || userOrders.length === 0) {
      res.json({ buyAgain: [], recommended: [], hasHistory: false });
      return;
    }

    const userOrderIds = new Set<string>();
    const purchasedScores = new Map<string, number>();
    const purchasedSkuScores = new Map<string, number>();
    const purchasedIds = new Set<string>();
    const purchasedSkus = new Set<string>();
    const categoryWeights = new Map<string, number>();
    const subCategoryWeights = new Map<string, number>();
    const brandWeights = new Map<string, number>();

    for (let orderIdx = 0; orderIdx < userOrders.length; orderIdx++) {
      const order = userOrders[orderIdx]!;
      userOrderIds.add(order.id);
      const recencyWeight = 1 / (1 + orderIdx * 0.25);
      const items = Array.isArray(order.order_items) ? order.order_items : [];

      for (const item of items) {
        const productId = item.product_id as string | null;
        const qty = Math.max(1, Number(item.quantity ?? 1));
        const prod = item.products as unknown as {
          id: string;
          sku: string;
          category: string;
          brand: string;
          metadata?: Record<string, unknown> | null;
        } | null;

        if (!productId || !prod) continue;

        const scoreDelta = recencyWeight * (1 + Math.min(qty, 5) * 0.25);
        purchasedIds.add(productId);
        purchasedSkus.add(prod.sku);
        purchasedScores.set(
          productId,
          (purchasedScores.get(productId) ?? 0) + scoreDelta
        );
        purchasedSkuScores.set(
          prod.sku,
          (purchasedSkuScores.get(prod.sku) ?? 0) + scoreDelta
        );

        if (prod.category) {
          categoryWeights.set(
            prod.category,
            (categoryWeights.get(prod.category) ?? 0) + scoreDelta
          );
        }
        const subCat =
          typeof prod.metadata?.instamart_category === "string"
            ? prod.metadata.instamart_category
            : "";
        if (subCat) {
          subCategoryWeights.set(
            subCat,
            (subCategoryWeights.get(subCat) ?? 0) + scoreDelta
          );
        }
        if (prod.brand) {
          brandWeights.set(
            prod.brand,
            (brandWeights.get(prod.brand) ?? 0) + scoreDelta
          );
        }
      }
    }

    if (purchasedIds.size === 0) {
      res.json({ buyAgain: [], recommended: [], hasHistory: false });
      return;
    }

    // Collaborative co-purchase signal from other paid orders
    const coPurchaseCounts = new Map<string, number>();
    const { data: relatedItems } = await supabase
      .from("order_items")
      .select("order_id")
      .in("product_id", Array.from(purchasedIds).slice(0, 30))
      .limit(250);

    const otherOrderIds = Array.from(
      new Set(
        (relatedItems ?? [])
          .map((r) => r.order_id as string)
          .filter((oid) => !userOrderIds.has(oid))
      )
    ).slice(0, 60);

    if (otherOrderIds.length > 0) {
      const { data: coItems } = await supabase
        .from("order_items")
        .select("product_id")
        .in("order_id", otherOrderIds)
        .limit(400);

      for (const co of coItems ?? []) {
        const pid = co.product_id as string | null;
        if (!pid || purchasedIds.has(pid)) continue;
        coPurchaseCounts.set(pid, (coPurchaseCounts.get(pid) ?? 0) + 1);
      }
    }

    // Fetch active in-stock candidate products (warehouse-first, deduped by SKU)
    let productQuery = supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .gt("stock_qty", 0);

    if (warehouseId) {
      productQuery = productQuery.eq("warehouse_id", warehouseId);
    }

    let { data: candidateRows } = await productQuery;
    if ((!candidateRows || candidateRows.length === 0) && warehouseId) {
      const { data: fallbackRows } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .gt("stock_qty", 0);
      candidateRows = fallbackRows;
    }

    const seenSku = new Set<string>();
    const candidates = ((candidateRows ?? []) as ProductItem[]).filter((p) => {
      if (seenSku.has(p.sku)) return false;
      seenSku.add(p.sku);
      return true;
    });

    const buyAgain = candidates
      .filter((p) => purchasedIds.has(p.id) || purchasedSkus.has(p.sku))
      .sort((a, b) => {
        const scoreA =
          purchasedScores.get(a.id) ?? purchasedSkuScores.get(a.sku) ?? 0;
        const scoreB =
          purchasedScores.get(b.id) ?? purchasedSkuScores.get(b.sku) ?? 0;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (b.avg_rating ?? 0) - (a.avg_rating ?? 0);
      })
      .slice(0, 12)
      .map(slimProductForList);

    const scoredRecommended: Array<{ product: ProductItem; score: number }> = [];
    for (const p of candidates) {
      if (purchasedIds.has(p.id) || purchasedSkus.has(p.sku)) continue;

      const coScore = (coPurchaseCounts.get(p.id) ?? 0) * 18;
      const catScore = (categoryWeights.get(p.category) ?? 0) * 6;
      const subCat =
        typeof p.metadata?.instamart_category === "string"
          ? p.metadata.instamart_category
          : "";
      const subCatScore = subCat ? (subCategoryWeights.get(subCat) ?? 0) * 8 : 0;
      const brandScore = p.brand ? (brandWeights.get(p.brand) ?? 0) * 4 : 0;

      const affinity = coScore + catScore + subCatScore + brandScore;
      if (affinity <= 0) continue;

      const ratingBonus = (p.avg_rating ?? 4.2) * 1.5;
      const discountBonus = p.mrp_inr > p.price_inr ? 1.5 : 0;
      scoredRecommended.push({
        product: p,
        score: affinity + ratingBonus + discountBonus,
      });
    }

    scoredRecommended.sort((a, b) => b.score - a.score);

    // Light brand diversity cap (max 3 per brand) so the shelf stays varied
    const recommended: ProductItem[] = [];
    const brandCounts = new Map<string, number>();
    for (const entry of scoredRecommended) {
      const brand = entry.product.brand || "Unknown";
      const count = brandCounts.get(brand) ?? 0;
      if (count >= 3) continue;
      brandCounts.set(brand, count + 1);
      recommended.push(slimProductForList(entry.product));
      if (recommended.length >= 12) break;
    }

    res.json({ buyAgain, recommended, hasHistory: true });
  } catch {
    res.json({ buyAgain: [], recommended: [], hasHistory: false });
  }
});

router.get("/products/:id", async (req, res) => {
  const id = req.params.id ?? "";

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      const { data: product } = await supabase
        .from("products")
        .select("*")
        .or(`id.eq.${id},sku.eq.${id}`)
        .maybeSingle();

      if (product) {
        const { data: reviews } = await supabase
          .from("reviews")
          .select("id, product_id, user_id, rating, comment, created_at, profiles(full_name)")
          .eq("product_id", product.id)
          .order("created_at", { ascending: false });

        res.json({
          product,
          reviews: (reviews ?? []).map((r) => ({
            id: r.id,
            product_id: r.product_id,
            user_id: r.user_id,
            rating: r.rating,
            comment: r.comment,
            created_at: r.created_at,
            reviewer_name:
              (r.profiles as { full_name?: string | null } | null)?.full_name ??
              "Verified buyer",
          })),
          source: "supabase",
        });
        return;
      }
    } catch {
      // Fall back to local catalog
    }
  }

  const apiOrigin = `${req.protocol}://${req.get("host")}`;
  const product = getFallbackProducts(apiOrigin).find(
    (p) => p.id === id || p.sku === id
  );

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json({
    product,
    reviews: [
      {
        id: "demo-rev-1",
        product_id: product.id,
        user_id: "demo-user-1",
        rating: 5,
        comment: "Fresh quality and delivered in 11 minutes.",
        created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
        reviewer_name: "Rohan Kulkarni",
      },
      {
        id: "demo-rev-2",
        product_id: product.id,
        user_id: "demo-user-2",
        rating: 4,
        comment: "Good packaging and accurate weight.",
        created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
        reviewer_name: "Priya Nair",
      },
    ],
    source: "local",
  });
});

router.post("/reviews", requireAuth, async (req, res) => {
  const parsed = ReviewInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid review payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("reviews")
      .upsert(
        {
          product_id: parsed.data.product_id,
          user_id: req.user!.id,
          order_id: parsed.data.order_id ?? null,
          rating: parsed.data.rating,
          comment: parsed.data.comment ?? null,
        },
        { onConflict: "user_id,product_id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to save review" });
      return;
    }

    res.status(201).json({ review: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save review";
    res.status(500).json({ error: message });
  }
});

export default router;
