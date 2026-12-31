import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@hopp/shared";
import { getSupabaseAdmin } from "../lib/supabase.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string | null;
  avatarUrl: string | null;
  warehouseId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header" });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Empty bearer token" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: userData, error: authError } = await supabase.auth.getUser(token);

    if (authError || !userData.user) {
      res.status(401).json({ error: "Invalid or expired session token" });
      return;
    }

    const { data: initialProfile } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role, warehouse_id")
      .eq("id", userData.user.id)
      .maybeSingle();

    let profile = initialProfile;

    if (!profile) {
      const meta = userData.user.user_metadata as
        | Record<string, string | undefined>
        | undefined;
      const { data: createdProfile, error: createError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userData.user.id,
            email: userData.user.email ?? "",
            full_name: meta?.full_name ?? meta?.name ?? null,
            avatar_url: meta?.avatar_url ?? null,
            role: "customer",
          },
          { onConflict: "id" }
        )
        .select("id, email, full_name, avatar_url, role, warehouse_id")
        .single();

      if (createError || !createdProfile) {
        res.status(403).json({
          error:
            createError?.message ??
            "User profile not found. Ensure the Supabase SQL migration has been run.",
        });
        return;
      }
      profile = createdProfile;
    }

    req.user = {
      id: profile.id,
      email: profile.email,
      role: profile.role as UserRole,
      fullName: profile.full_name,
      avatarUrl: profile.avatar_url,
      warehouseId: profile.warehouse_id,
    };

    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Authentication error";
    res.status(500).json({ error: message });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: requires one of [${allowedRoles.join(", ")}]`,
      });
      return;
    }
    next();
  };
}
