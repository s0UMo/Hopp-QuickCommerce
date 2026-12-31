"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

const RATING_LABELS = ["Poor", "Fair", "Good", "Very good", "Excellent"] as const;

export interface StarRatingProps {
  value: number;
  onChange: (value: number) => void;
  size?: "sm" | "md";
  showLabel?: boolean;
  className?: string;
}

/**
 * React Bits-inspired spring-animated interactive star rating control.
 */
export function StarRating({
  value,
  onChange,
  size = "md",
  showLabel = true,
  className,
}: StarRatingProps) {
  const [hovered, setHovered] = React.useState<number | null>(null);
  const displayValue = hovered ?? value;
  const activeLabel =
    displayValue >= 1 && displayValue <= 5
      ? RATING_LABELS[displayValue - 1]
      : null;

  return (
    <div
      className={cn("inline-flex items-center gap-3", className)}
      onMouseLeave={() => setHovered(null)}
    >
      <div
        role="radiogroup"
        aria-label="Rating"
        className="inline-flex items-center gap-1"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayValue;
          return (
            <motion.button
              key={star}
              type="button"
              role="radio"
              aria-checked={star === value}
              aria-label={`Rate ${star} ${star === 1 ? "star" : "stars"}`}
              whileHover={{ scale: 1.18 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: "spring", stiffness: 460, damping: 22 }}
              onMouseEnter={() => setHovered(star)}
              onClick={() => onChange(star)}
              className="rounded-xs p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-rausch"
            >
              <Star
                className={cn(
                  "transition-colors duration-150",
                  size === "sm" ? "h-4 w-4" : "h-6 w-6",
                  filled
                    ? "fill-rausch text-rausch"
                    : "fill-transparent text-hairline"
                )}
                strokeWidth={1.75}
              />
            </motion.button>
          );
        })}
      </div>

      {showLabel && activeLabel && (
        <motion.span
          key={activeLabel}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14 }}
          className="text-[13px] font-semibold text-ink"
        >
          {activeLabel}
        </motion.span>
      )}
    </div>
  );
}
