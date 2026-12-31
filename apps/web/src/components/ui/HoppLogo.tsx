import Link from "next/link";
import { cn } from "@/lib/cn";

interface HoppLogoProps {
  className?: string;
  href?: string;
  variant?: "dark" | "light";
}

export function HoppLogo({
  className,
  href = "/",
  variant = "dark",
}: HoppLogoProps) {
  return (
    <Link
      href={href}
      aria-label="Hopp home"
      className={cn(
        "inline-flex items-center select-none focus:outline-none",
        className
      )}
    >
      <span
        className={cn(
          "font-[family-name:var(--font-chillax)] text-[28px] font-bold leading-none tracking-[-0.04em]",
          variant === "light" ? "text-white" : "text-rausch"
        )}
      >
        Hopp
      </span>
    </Link>
  );
}
