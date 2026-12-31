import { Router } from "express";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "*, warehouses(id, name, address, lat, lng), order_items(id, product_id, title_snapshot, price_inr, quantity, products(image_urls))"
      )
      .eq("customer_id", req.user!.id)
      .order("created_at", { ascending: false });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
    const staleIds: string[] = [];
    const normalized = (data ?? []).map((order) => {
      const isFailed = order.payment_status === "failed";
      const isStalePending =
        order.payment_status === "pending" &&
        order.razorpay_order_id !== "cod" &&
        new Date(order.created_at).getTime() < fiveMinsAgo;

      if ((isFailed || isStalePending) && order.order_status !== "cancelled") {
        staleIds.push(order.id);
        return { ...order, order_status: "cancelled" };
      }
      return order;
    });

    if (staleIds.length > 0) {
      await supabase
        .from("orders")
        .update({ order_status: "cancelled" })
        .in("id", staleIds);
    }

    res.json({ orders: normalized });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch orders";
    res.status(500).json({ error: message });
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "*, warehouses(id, name, address, lat, lng), order_items(id, product_id, title_snapshot, price_inr, quantity, products(image_urls))"
      )
      .eq("id", req.params.id)
      .single();

    if (error || !data) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    const isOwner = data.customer_id === req.user!.id;
    const isAgent = data.delivery_agent_id === req.user!.id;
    const isStaff = req.user!.role === "warehouse" || req.user!.role === "admin";

    if (!isOwner && !isAgent && !isStaff) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    res.json({ order: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch order";
    res.status(500).json({ error: message });
  }
});

export default router;
