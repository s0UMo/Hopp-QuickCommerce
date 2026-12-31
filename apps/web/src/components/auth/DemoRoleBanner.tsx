"use client";

import * as React from "react";
import Link from "next/link";
import { USER_ROLES, type UserRole } from "@hopp/shared";
import { useAuth } from "./AuthProvider";
import { cn } from "@/lib/cn";

const ROLE_ROUTES: Record<UserRole, { label: string; href: string }> = {
  customer: { label: "Customer", href: "/" },
  warehouse: { label: "Warehouse", href: "/warehouse" },
  delivery: { label: "Delivery", href: "/delivery" },
  admin: { label: "Admin", href: "/admin" },
};

const ALLOWED_DEMO_EMAIL = "soumyajitus@gmail.com";

export function DemoRoleBanner() {
  const enabled = process.env.NEXT_PUBLIC_ENABLE_DEMO_ROLE_SWITCH === "true";
  const { user, profile, switchDemoRole } = useAuth();
  const [switching, setSwitching] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const userEmail = (user?.email ?? profile?.email ?? "").toLowerCase();
  if (!enabled || userEmail !== ALLOWED_DEMO_EMAIL) return null;

  const currentRole = profile?.role ?? "customer";

  const handleSwitch = async (role: UserRole) => {
    setError(null);
    setSwitching(true);
    const res = await switchDemoRole(role);
    if (res.error) setError(res.error);
    setSwitching(false);
  };

  return (
    <div className="border-b border-hairline bg-surface-soft text-[13px] text-ink">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink">Demo role:</span>
          {user ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {USER_ROLES.map((role) => {
                const active = currentRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    disabled={switching}
                    onClick={() => handleSwitch(role)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[12px] font-medium transition-colors",
                      active
                        ? "bg-ink text-white"
                        : "border border-hairline bg-canvas text-ink hover:border-border-strong"
                    )}
                  >
                    {ROLE_ROUTES[role].label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-muted">
              <Link href="/login" className="font-medium text-ink underline">
                Sign in
              </Link>{" "}
              to switch between Customer, Warehouse, Delivery, and Admin views.
            </span>
          )}
          {error && <span className="text-error">{error}</span>}
        </div>

        <nav className="flex items-center gap-4 text-[12px] font-medium text-muted">
          {USER_ROLES.map((role) => (
            <Link
              key={role}
              href={ROLE_ROUTES[role].href}
              className="transition-colors hover:text-ink"
            >
              {ROLE_ROUTES[role].label} view
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
