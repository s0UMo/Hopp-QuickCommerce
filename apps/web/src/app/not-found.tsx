import Link from "next/link";
import { Button, HoppLogo } from "@/components/ui";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center text-ink">
      <HoppLogo />
      <p className="mt-8 text-[13px] font-bold uppercase tracking-wider text-rausch">
        404 · Page not found
      </p>
      <h1 className="mt-2 font-display text-[28px] font-bold tracking-[-0.02em] text-ink">
        We couldn&apos;t find that aisle
      </h1>
      <p className="mt-2 max-w-md text-[14px] leading-[1.5] text-muted">
        The page you&apos;re looking for may have moved or is no longer available.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/">
          <Button variant="primary" size="sm">
            Back to storefront
          </Button>
        </Link>
        <Link href="/search">
          <Button variant="secondary" size="sm">
            Search products
          </Button>
        </Link>
      </div>
    </div>
  );
}
