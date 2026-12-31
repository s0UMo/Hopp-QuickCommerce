import { Router } from "express";
import { z } from "zod";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const CreateTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1500),
  category: z
    .enum([
      "delivery",
      "missing_item",
      "damaged_item",
      "payment",
      "refund",
      "other",
    ])
    .default("other"),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  order_id: z.string().uuid().optional().nullable(),
});

router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("support_tickets")
      .select("*, orders(id, total_inr, order_status)")
      .eq("user_id", req.user!.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ tickets: data ?? [] });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load tickets",
    });
  }
});

router.post("/", async (req, res) => {
  const parsed = CreateTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please enter a valid subject and description.",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    let verifiedOrderId: string | null = null;
    if (parsed.data.order_id) {
      const { data: ord } = await supabase
        .from("orders")
        .select("id")
        .eq("id", parsed.data.order_id)
        .eq("customer_id", req.user!.id)
        .maybeSingle();
      if (ord?.id) verifiedOrderId = ord.id;
    }

    const { data, error } = await supabase
      .from("support_tickets")
      .insert({
        user_id: req.user!.id,
        order_id: verifiedOrderId,
        subject: parsed.data.subject,
        description: parsed.data.description,
        category: parsed.data.category,
        priority: parsed.data.priority,
        status: "open",
        source: "support_page",
      })
      .select("*, orders(id, total_inr, order_status)")
      .single();

    if (error || !data) {
      res.status(500).json({
        error: error?.message ?? "Failed to create support ticket",
      });
      return;
    }

    res.status(201).json({ ticket: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to create ticket",
    });
  }
});

export default router;
