"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export interface SegmentedTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

interface SegmentedTabsProps<T extends string = string> {
  items: ReadonlyArray<SegmentedTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Untitled UI-inspired segmented button-group tab bar.
 */
export function SegmentedTabs<T extends string = string>({
  items,
  value,
  onChange,
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[10px] border border-hairline bg-surface-soft p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-1.5 text-[13px] font-semibold transition-all duration-150",
              active
                ? "bg-canvas text-ink shadow-xs"
                : "text-muted hover:text-ink"
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
                  active
                    ? "bg-rausch-soft text-rausch"
                    : "bg-surface-strong text-muted"
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
