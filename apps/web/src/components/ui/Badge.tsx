import * as React from "react";
import { cn } from "@/lib/cn";

export type BadgeVariant =
  | "default"
  | "new"
  | "rausch"
  | "outline"
  | "success"
  | "warning"
  | "error"
  | "brand";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const DOT_COLORS: Record<BadgeVariant, string> = {
  default: "bg-ink",
  new: "bg-ink",
  rausch: "bg-white",
  outline: "bg-muted",
  success: "bg-emerald-600",
  warning: "bg-amber-600",
  error: "bg-error",
  brand: "bg-rausch",
};

export function Badge({
  className,
  variant = "default",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold leading-tight",
        variant === "default" &&
          "bg-canvas px-2.5 py-1 text-[11px] text-ink shadow-airbnb",
        variant === "new" &&
          "bg-canvas px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.32px] text-ink shadow-airbnb",
        variant === "rausch" &&
          "bg-rausch px-2.5 py-1 text-[11px] text-white",
        variant === "outline" &&
          "border border-hairline bg-surface-soft px-2.5 py-1 text-[11px] text-ink",
        variant === "success" &&
          "border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] font-medium text-emerald-700",
        variant === "warning" &&
          "border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[12px] font-medium text-amber-800",
        variant === "error" &&
          "border border-red-200 bg-red-50 px-2.5 py-0.5 text-[12px] font-medium text-error",
        variant === "brand" &&
          "border border-rausch/25 bg-rausch-soft px-2.5 py-0.5 text-[12px] font-medium text-rausch",
        className
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_COLORS[variant])}
        />
      )}
      {children}
    </span>
  );
}
