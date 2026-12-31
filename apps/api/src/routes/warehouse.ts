import { Router } from "express";
import { z } from "zod";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { storageService } from "../services/storage.js";
import { upsertProductEmbedding } from "../services/embeddings.js";

const router = Router();

router.use(requireAuth, requireRole("warehouse", "admin"));

const ProductUpsertSchema = z.object({
  warehouse_id: z.string().uuid().optional(),
  sku: z.string().min(1),
  title: z.string().min(1),
  brand: z.string().min(1),
  category: z.string().min(1),
  description: z.string().default(""),
  unit: z.string().min(1),
  price_inr: z.number().nonnegative(),
  mrp_inr: z.number().nonnegative(),
  stock_qty: z.number().int().nonnegative(),
  image_urls: z.array(z.string()).default([]),
  imageBase64: z.string().optional(),
  imageContentType: z.string().optional(),
});

const StockPatchSchema = z.object({
  stock_qty: z.number().int().nonnegative(),
});

const OrderStatusPatchSchema = z.object({
  order_status: z.enum(["packing", "ready_for_pickup"]),
});

async function resolveWarehouseId(userWarehouseId: string | null): Promise<string> {
  if (userWarehouseId) return userWarehouseId;
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("warehouses")
    .select("id")
    .eq("is_active", true)
    .limit(1)
    .single();
  if (!data?.id) throw new Error("No active warehouse found");
  return data.id;
}

async function assertWarehouseAccess(
  user: { role: string; email: string; warehouseId: string | null },
  targetWarehouseId: string,
  allowDemoCrossWarehouse = false
): Promise<boolean> {
  if (user.role === "admin") return true;
  if (
    allowDemoCrossWarehouse &&
    process.env.ENABLE_DEMO_ROLE_SWITCH === "true" &&
    user.email.toLowerCase() === "soumyajitus@gmail.com"
  ) {
    return true;
  }
  const ownerWarehouseId = await resolveWarehouseId(user.warehouseId);
  return ownerWarehouseId === targetWarehouseId;
}

async function safeSyncEmbedding(productId: string): Promise<void> {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes("your-google")) {
    return;
  }
  try {
    await upsertProductEmbedding(productId);
  } catch (err) {
    console.warn("[warehouse] Embedding sync skipped:", err);
  }
}

router.get("/inventory", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const warehouseId = await resolveWarehouseId(req.user!.warehouseId);

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("warehouse_id", warehouseId)
      .order("updated_at", { ascending: false });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ products: data ?? [], warehouseId });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load inventory",
    });
  }
});

router.post("/products", async (req, res) => {
  const parsed = ProductUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid product payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const userWarehouseId = await resolveWarehouseId(req.user!.warehouseId);
    const warehouseId =
      req.user!.role === "admin"
        ? (parsed.data.warehouse_id ?? userWarehouseId)
        : userWarehouseId;

    const imageUrls = [...parsed.data.image_urls];

    if (parsed.data.imageBase64 && process.env.R2_ACCOUNT_ID && !process.env.R2_ACCOUNT_ID.includes("your-r2")) {
      const base64Data = parsed.data.imageBase64.replace(/^data:[^;]+;base64,/, "");
      const buf = Buffer.from(base64Data, "base64");
      const uploaded = await storageService.uploadBuffer(buf, {
        folder: "products",
        contentType: parsed.data.imageContentType || "image/jpeg",
      });
      imageUrls.unshift(uploaded.url);
    }

    const { data, error } = await supabase
      .from("products")
      .insert({
        warehouse_id: warehouseId,
        sku: parsed.data.sku,
        title: parsed.data.title,
        brand: parsed.data.brand,
        category: parsed.data.category,
        description: parsed.data.description,
        unit: parsed.data.unit,
        price_inr: parsed.data.price_inr,
        mrp_inr: parsed.data.mrp_inr,
        stock_qty: parsed.data.stock_qty,
        image_urls: imageUrls,
        source_platform: "warehouse_portal",
        is_active: true,
      })
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to create product" });
      return;
    }

    await safeSyncEmbedding(data.id);
    res.status(201).json({ product: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to create product",
    });
  }
});

router.patch("/products/:id/stock", async (req, res) => {
  const parsed = StockPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid stock quantity" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("products")
      .select("id, warehouse_id")
      .eq("id", req.params.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (!(await assertWarehouseAccess(req.user!, existing.warehouse_id))) {
      res.status(403).json({ error: "Forbidden: product belongs to another warehouse" });
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .update({ stock_qty: parsed.data.stock_qty })
      .eq("id", req.params.id)
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to update stock" });
      return;
    }

    res.json({ product: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to update stock",
    });
  }
});

router.put("/products/:id", async (req, res) => {
  const parsed = ProductUpsertSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid product update payload" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("products")
      .select("id, warehouse_id")
      .eq("id", req.params.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (!(await assertWarehouseAccess(req.user!, existing.warehouse_id))) {
      res.status(403).json({ error: "Forbidden: product belongs to another warehouse" });
      return;
    }

    const {
      imageBase64: _b,
      imageContentType: _c,
      warehouse_id: maybeWarehouseId,
      ...restFields
    } = parsed.data;
    const fields =
      req.user!.role === "admin"
        ? { ...restFields, ...(maybeWarehouseId ? { warehouse_id: maybeWarehouseId } : {}) }
        : restFields;

    const { data, error } = await supabase
      .from("products")
      .update(fields)
      .eq("id", req.params.id)
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to update product" });
      return;
    }

    await safeSyncEmbedding(data.id);
    res.json({ product: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to update product",
    });
  }
});

router.delete("/products/:id", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data: existing } = await supabase
      .from("products")
      .select("id, warehouse_id, image_urls")
      .eq("id", req.params.id)
      .maybeSingle();

    if (!existing) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (!(await assertWarehouseAccess(req.user!, existing.warehouse_id))) {
      res.status(403).json({ error: "Forbidden: product belongs to another warehouse" });
      return;
    }

    if (existing.image_urls && process.env.R2_PUBLIC_URL && !process.env.R2_PUBLIC_URL.includes("your-r2")) {
      for (const url of existing.image_urls as string[]) {
        if (url.startsWith(process.env.R2_PUBLIC_URL)) {
          await storageService.deleteObject(url).catch(() => {});
        }
      }
    }

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", req.params.id);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to delete product",
    });
  }
});

router.get("/orders", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const requestedWarehouseId =
      typeof req.query.warehouseId === "string" ? req.query.warehouseId : "";
    const isDemoOrAdmin =
      req.user!.role === "admin" ||
      (process.env.ENABLE_DEMO_ROLE_SWITCH === "true" &&
        req.user!.email.toLowerCase() === "soumyajitus@gmail.com");

    let query = supabase
      .from("orders")
      .select(
        "*, warehouses(id, name), order_items(id, product_id, title_snapshot, price_inr, quantity)"
      )
      .or("payment_status.eq.paid,razorpay_order_id.eq.cod")
      .in("order_status", ["placed", "packing", "ready_for_pickup"])
      .order("created_at", { ascending: true });

    if (isDemoOrAdmin) {
      if (requestedWarehouseId && requestedWarehouseId !== "all") {
        query = query.eq("warehouse_id", requestedWarehouseId);
      }
    } else {
      const warehouseId = await resolveWarehouseId(req.user!.warehouseId);
      query = query.eq("warehouse_id", warehouseId);
    }

    const { data, error } = await query;

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ orders: data ?? [] });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load orders",
    });
  }
});

router.patch("/orders/:id/status", async (req, res) => {
  const parsed = OrderStatusPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid status transition" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: existingOrder, error: fetchErr } = await supabase
      .from("orders")
      .select("id, warehouse_id")
      .eq("id", req.params.id)
      .maybeSingle();

    if (fetchErr || !existingOrder) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    if (!(await assertWarehouseAccess(req.user!, existingOrder.warehouse_id, true))) {
      res.status(403).json({ error: "Forbidden: order belongs to another warehouse" });
      return;
    }

    const { data, error } = await supabase
      .from("orders")
      .update({ order_status: parsed.data.order_status })
      .eq("id", req.params.id)
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to update order" });
      return;
    }

    res.json({ order: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to update order",
    });
  }
});

export default router;
