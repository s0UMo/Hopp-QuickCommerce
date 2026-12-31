import { Router } from "express";
import { z } from "zod";
import { OrderStatusSchema, UserRoleSchema } from "@hopp/shared";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { upsertProductEmbedding } from "../services/embeddings.js";
import {
  ensureTestModeHydrated,
  getTestModeStatus,
  setTestModeEnabled,
} from "../services/testModeSimulator.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

const UserRoleUpdateSchema = z.object({
  role: UserRoleSchema,
  warehouse_id: z.string().uuid().nullable().optional(),
});

const WarehouseInputSchema = z.object({
  name: z.string().min(2),
  address: z.string().min(5),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  is_active: z.boolean().default(true),
});

const OrderOverrideSchema = z.object({
  order_status: OrderStatusSchema.optional(),
  delivery_agent_id: z.string().uuid().nullable().optional(),
});

const TestModeToggleSchema = z.object({
  enabled: z.boolean(),
});

router.get("/test-mode", async (_req, res) => {
  await ensureTestModeHydrated();
  res.json(getTestModeStatus());
});

router.post("/test-mode", async (req, res) => {
  const parsed = TestModeToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid test mode payload" });
    return;
  }
  const status = await setTestModeEnabled(parsed.data.enabled);
  res.json(status);
});

router.get("/overview", async (_req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const todayIso = new Date();
    todayIso.setHours(0, 0, 0, 0);

    const [ordersRes, productsRes, agentsRes, lowStockRes] = await Promise.all([
      supabase.from("orders").select("total_inr, created_at, payment_status"),
      supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "delivery"),
      supabase.from("products").select("id", { count: "exact", head: true }).lt("stock_qty", 10),
    ]);

    const paidOrders = (ordersRes.data ?? []).filter(
      (o) => o.payment_status === "paid"
    );
    const totalGmv = paidOrders.reduce(
      (sum, o) => sum + Number(o.total_inr ?? 0),
      0
    );
    const ordersToday = paidOrders.filter(
      (o) => new Date(o.created_at) >= todayIso
    ).length;

    res.json({
      kpis: {
        totalGmv: Math.round(totalGmv),
        ordersToday,
        activeProducts: productsRes.count ?? 0,
        activeDeliveryAgents: agentsRes.count ?? 0,
        lowStockAlerts: lowStockRes.count ?? 0,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load KPIs",
    });
  }
});

router.get("/users", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, warehouse_id, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ users: data ?? [] });
});

router.patch("/users/:id/role", async (req, res) => {
  const parsed = UserRoleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid role payload" });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      role: parsed.data.role,
      warehouse_id:
        parsed.data.role === "warehouse"
          ? (parsed.data.warehouse_id ?? null)
          : null,
    })
    .eq("id", req.params.id)
    .select("*")
    .single();

  if (error || !data) {
    res.status(500).json({ error: error?.message ?? "Failed to update user" });
    return;
  }
  res.json({ user: data });
});

router.get("/warehouses", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("warehouses")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ warehouses: data ?? [] });
});

router.post("/warehouses", async (req, res) => {
  const parsed = WarehouseInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid warehouse payload" });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("warehouses")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error || !data) {
    res.status(500).json({ error: error?.message ?? "Failed to create warehouse" });
    return;
  }
  res.status(201).json({ warehouse: data });
});

router.get("/products", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("products")
    .select("id, title, brand, category, unit, price_inr, stock_qty, is_active, warehouse_id")
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ products: data ?? [] });
});

router.post("/products/reindex", async (_req, res) => {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes("your-google")) {
    res.status(400).json({ error: "GEMINI_API_KEY is not configured in apps/api/.env" });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: products, error } = await supabase
    .from("products")
    .select("id")
    .eq("is_active", true);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  let indexed = 0;
  for (const p of products ?? []) {
    await upsertProductEmbedding(p.id);
    indexed++;
  }

  res.json({ ok: true, indexed });
});

router.get("/orders", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("orders")
    .select("id, customer_id, warehouse_id, delivery_agent_id, total_inr, payment_status, order_status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ orders: data ?? [] });
});

router.patch("/orders/:id", async (req, res) => {
  const parsed = OrderOverrideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order override payload" });
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("orders")
    .update(parsed.data)
    .eq("id", req.params.id)
    .select("*")
    .single();

  if (error || !data) {
    res.status(500).json({ error: error?.message ?? "Failed to update order" });
    return;
  }
  res.json({ order: data });
});

router.get("/reviews", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("reviews")
    .select("id, product_id, rating, comment, created_at, products(title), profiles(email)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ reviews: data ?? [] });
});

router.delete("/reviews/:id", async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", req.params.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

export default router;
