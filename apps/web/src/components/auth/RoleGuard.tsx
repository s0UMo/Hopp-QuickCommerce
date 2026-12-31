"use client";

import * as React from "react";
import Link from "next/link";
import type { UserRole } from "@hopp/shared";
import { ShieldAlert } from "lucide-react";
import { Button, Skeleton, TopNav } from "@/components/ui";
import { useAuth } from "./AuthProvider";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { user, profile, loading, configured } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas">
        <TopNav />
        <div className="mx-auto max-w-[1280px] space-y-4 px-4 py-10 sm:px-6 lg:px-10">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav />
        <main className="mx-auto max-w-lg px-4 py-16 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rausch" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[22px] font-semibold tracking-[-0.02em]">
            Supabase configuration required
          </h1>
          <p className="mt-2 text-[14px] text-muted">
            Configure your Supabase environment variables in{" "}
            <code className="font-medium text-ink">.env.local</code> to access
            role-protected portals.
          </p>
          <div className="mt-6">
            <Link href="/">
              <Button variant="secondary">Return to storefront</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav />
        <main className="mx-auto max-w-lg px-4 py-16 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rausch" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[22px] font-semibold tracking-[-0.02em]">
            Sign in required
          </h1>
          <p className="mt-2 text-[14px] text-muted">
            Sign in to continue to this Hopp operations portal.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/login">
              <Button variant="primary">Sign in</Button>
            </Link>
            <Link href="/">
              <Button variant="secondary">Back home</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const role = profile?.role ?? "customer";
  if (!allowedRoles.includes(role)) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav />
        <main className="mx-auto max-w-lg px-4 py-16 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rausch" strokeWidth={1.75} />
          <h1 className="mt-4 font-display text-[22px] font-semibold tracking-[-0.02em]">
            Access restricted
          </h1>
          <p className="mt-2 text-[14px] text-muted">
            Your current role is{" "}
            <span className="font-semibold text-ink">{role}</span>. This area
            requires{" "}
            <span className="font-semibold text-ink">
              {allowedRoles.join(" or ")}
            </span>{" "}
            access.
          </p>
          <div className="mt-6">
            <Link href="/">
              <Button variant="secondary">Back to storefront</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return <>{children}</>;
}
