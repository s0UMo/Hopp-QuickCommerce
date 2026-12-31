import { Router } from "express";
import { z } from "zod";
import { UserRoleSchema } from "@hopp/shared";
import { getSupabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const DemoRoleSwitchSchema = z.object({
  role: UserRoleSchema,
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

const UpdateProfileSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(80),
});

router.patch("/profile", requireAuth, async (req, res) => {
  const parsed = UpdateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? "Invalid profile payload",
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", req.user!.id)
      .select("id, email, full_name, avatar_url, role, warehouse_id")
      .single();

    if (error || !updated) {
      res.status(500).json({ error: error?.message ?? "Failed to update profile" });
      return;
    }

    res.json({
      user: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        fullName: updated.full_name,
        avatarUrl: updated.avatar_url,
        warehouseId: updated.warehouse_id,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update profile";
    res.status(500).json({ error: message });
  }
});

router.post("/demo-role", requireAuth, async (req, res) => {
  if (process.env.ENABLE_DEMO_ROLE_SWITCH !== "true") {
    res.status(403).json({ error: "Demo role switching is disabled" });
    return;
  }

  if ((req.user?.email ?? "").toLowerCase() !== "soumyajitus@gmail.com") {
    res.status(403).json({ error: "Demo role switching is restricted" });
    return;
  }

  const parsed = DemoRoleSwitchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid role payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    let warehouseId: string | null = req.user?.warehouseId ?? null;

    if (parsed.data.role === "warehouse" && !warehouseId) {
      const { data: firstWarehouse } = await supabase
        .from("warehouses")
        .select("id")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      warehouseId = firstWarehouse?.id ?? null;
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({
        role: parsed.data.role,
        warehouse_id: parsed.data.role === "warehouse" ? warehouseId : null,
      })
      .eq("id", req.user!.id)
      .select("id, email, full_name, avatar_url, role, warehouse_id")
      .single();

    if (error || !updated) {
      res.status(500).json({ error: error?.message ?? "Failed to update role" });
      return;
    }

    res.json({
      user: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        fullName: updated.full_name,
        avatarUrl: updated.avatar_url,
        warehouseId: updated.warehouse_id,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to switch role";
    res.status(500).json({ error: message });
  }
});

router.delete("/account", requireAuth, async (req, res) => {
  const userId = req.user!.id;

  try {
    const supabase = getSupabaseAdmin();

    // Detach delivery assignments and clear user-owned rows so RESTRICT FKs never block deletion.
    await Promise.all([
      supabase
        .from("orders")
        .update({ delivery_agent_id: null })
        .eq("delivery_agent_id", userId),
      supabase.from("addresses").delete().eq("user_id", userId),
      supabase.from("reviews").delete().eq("user_id", userId),
      supabase.from("wallet_transactions").delete().eq("user_id", userId),
    ]);

    const { error: ordersErr } = await supabase
      .from("orders")
      .delete()
      .eq("customer_id", userId);

    if (ordersErr) {
      res.status(500).json({ error: ordersErr.message });
      return;
    }

    const { error: profileErr } = await supabase
      .from("profiles")
      .delete()
      .eq("id", userId);

    if (profileErr) {
      res.status(500).json({ error: profileErr.message });
      return;
    }

    const { error: authErr } = await supabase.auth.admin.deleteUser(userId);
    if (authErr) {
      res.status(500).json({ error: authErr.message });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete account";
    res.status(500).json({ error: message });
  }
});

export default router;
