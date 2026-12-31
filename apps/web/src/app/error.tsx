"use client";

import * as React from "react";
import Link from "next/link";
import { Button, HoppLogo } from "@/components/ui";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <HoppLogo />
      <h1 className="mt-8 font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-[14px] leading-[1.5] text-muted">
        We ran into an unexpected hiccup loading this page. Try refreshing or head back to the storefront.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button type="button" variant="primary" size="sm" onClick={reset}>
          Try again
        </Button>
        <Link href="/">
          <Button variant="secondary" size="sm">
            Go home
          </Button>
        </Link>
      </div>
    </div>
  );
}
