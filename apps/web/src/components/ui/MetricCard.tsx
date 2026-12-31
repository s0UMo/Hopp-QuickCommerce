import * as React from "react";
import { cn } from "@/lib/cn";

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone?: "default" | "rausch";
  subtext?: string;
  className?: string;
}

/**
 * Untitled UI-inspired KPI metric card with a bordered icon frame and tabular-nums value.
 */
export function MetricCard({
  label,
  value,
  icon,
  tone = "default",
  subtext,
  className,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        "rounded-md border border-hairline bg-canvas p-4 transition-colors",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">{label}</span>
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-hairline bg-surface-soft",
            tone === "rausch" ? "text-rausch" : "text-ink"
          )}
        >
          {icon}
        </span>
      </div>
      <div
        className={cn(
          "mt-2.5 font-display text-[22px] font-bold leading-none tabular-nums",
          tone === "rausch" ? "text-rausch" : "text-ink"
        )}
      >
        {value}
      </div>
      {subtext && (
        <p className="mt-1.5 text-[11px] text-muted">{subtext}</p>
      )}
    </div>
  );
}
