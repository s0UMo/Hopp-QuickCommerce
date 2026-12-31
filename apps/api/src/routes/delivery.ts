import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

const OTP_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_FAILURES = 5;
const otpFailureMap = new Map<string, { count: number; lockedUntil: number }>();

const deliverOtpLimiter = rateLimit({
  windowMs: OTP_LOCKOUT_WINDOW_MS,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.user?.id ?? req.ip}:${req.params.id ?? ""}`,
  message: { error: "Too many OTP verification attempts. Please try again later." },
});

router.use(requireAuth, requireRole("delivery", "admin"));

const LocationPatchSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const StatusPatchSchema = z.object({
  order_status: z.enum(["picked_up", "out_for_delivery"]),
});

const DeliverOtpSchema = z.object({
  otp: z.string().length(4),
});

router.get("/jobs", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();

    const { data: available, error: availErr } = await supabase
      .from("orders")
      .select(
        "*, warehouses(id, name, address, lat, lng), order_items(id, title_snapshot, quantity)"
      )
      .or("payment_status.eq.paid,razorpay_order_id.eq.cod")
      .eq("order_status", "ready_for_pickup")
      .is("delivery_agent_id", null)
      .order("created_at", { ascending: true });

    if (availErr) {
      res.status(500).json({ error: availErr.message });
      return;
    }

    const { data: active, error: activeErr } = await supabase
      .from("orders")
      .select(
        "*, warehouses(id, name, address, lat, lng), order_items(id, title_snapshot, quantity)"
      )
      .eq("delivery_agent_id", req.user!.id)
      .in("order_status", ["ready_for_pickup", "picked_up", "out_for_delivery"])
      .order("updated_at", { ascending: false });

    if (activeErr) {
      res.status(500).json({ error: activeErr.message });
      return;
    }

    res.json({
      available: available ?? [],
      active: active ?? [],
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load delivery jobs",
    });
  }
});

router.post("/jobs/:id/accept", async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();
    // Atomic assignment: only succeed if delivery_agent_id is still null
    const { data, error } = await supabase
      .from("orders")
      .update({
        delivery_agent_id: req.user!.id,
      })
      .eq("id", req.params.id)
      .eq("order_status", "ready_for_pickup")
      .is("delivery_agent_id", null)
      .select("*, warehouses(id, name, address, lat, lng)")
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    if (!data) {
      res.status(409).json({
        error: "Order was already accepted by another delivery partner.",
      });
      return;
    }

    res.json({ order: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to accept job",
    });
  }
});

router.patch("/jobs/:id/location", async (req, res) => {
  const parsed = LocationPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid coordinates" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .update({
        agent_lat: parsed.data.lat,
        agent_lng: parsed.data.lng,
      })
      .eq("id", req.params.id)
      .eq("delivery_agent_id", req.user!.id)
      .select("id, agent_lat, agent_lng")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to update location" });
      return;
    }

    res.json({ location: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to update location",
    });
  }
});

router.patch("/jobs/:id/status", async (req, res) => {
  const parsed = StatusPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid delivery status" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .update({ order_status: parsed.data.order_status })
      .eq("id", req.params.id)
      .eq("delivery_agent_id", req.user!.id)
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to update status" });
      return;
    }

    res.json({ order: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to update status",
    });
  }
});

router.post("/jobs/:id/deliver", deliverOtpLimiter, async (req, res) => {
  const parsed = DeliverOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the 4-digit delivery OTP" });
    return;
  }

  const attemptKey = `${req.user!.id}:${req.params.id}`;
  const now = Date.now();
  const tracker = otpFailureMap.get(attemptKey);
  if (tracker && tracker.lockedUntil > now) {
    res.status(429).json({
      error: "Too many incorrect OTP attempts for this delivery. Locked for 15 minutes.",
    });
    return;
  }
  if (tracker && tracker.lockedUntil > 0 && tracker.lockedUntil <= now) {
    otpFailureMap.delete(attemptKey);
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from("orders")
      .select("id, delivery_otp, delivery_agent_id, order_status")
      .eq("id", req.params.id)
      .single();

    if (fetchErr || !existing) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    if (existing.delivery_agent_id !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (existing.order_status === "delivered" || existing.order_status === "cancelled") {
      res.status(409).json({ error: `Order is already ${existing.order_status}` });
      return;
    }
    if (existing.delivery_otp && existing.delivery_otp !== parsed.data.otp) {
      const nextCount = (otpFailureMap.get(attemptKey)?.count ?? 0) + 1;
      const lockedUntil =
        nextCount >= MAX_OTP_FAILURES ? now + OTP_LOCKOUT_WINDOW_MS : 0;
      otpFailureMap.set(attemptKey, { count: nextCount, lockedUntil });

      if (lockedUntil > 0) {
        res.status(429).json({
          error: "Too many incorrect OTP attempts for this delivery. Locked for 15 minutes.",
        });
      } else {
        res.status(400).json({
          error: `Incorrect 4-digit delivery OTP (${MAX_OTP_FAILURES - nextCount} attempts remaining)`,
        });
      }
      return;
    }

    otpFailureMap.delete(attemptKey);

    const { data, error } = await supabase
      .from("orders")
      .update({ order_status: "delivered", payment_status: "paid" })
      .eq("id", req.params.id)
      .select("*")
      .single();

    if (error || !data) {
      res.status(500).json({ error: error?.message ?? "Failed to complete delivery" });
      return;
    }

    res.json({ order: data });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to complete delivery",
    });
  }
});

export default router;
