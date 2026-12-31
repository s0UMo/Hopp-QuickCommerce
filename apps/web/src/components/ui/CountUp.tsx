"use client";

import * as React from "react";

export interface CountUpProps {
  to: number;
  from?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  format?: (val: number) => string;
}

/**
 * React Bits-inspired smooth numeric counter for KPIs and totals.
 */
export function CountUp({
  to,
  from = 0,
  durationMs = 550,
  prefix = "",
  suffix = "",
  format,
}: CountUpProps) {
  const [display, setDisplay] = React.useState(from);

  React.useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (to - from) * eased);
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [to, from, durationMs]);

  const formatted = format ? format(display) : display.toLocaleString("en-IN");
  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
