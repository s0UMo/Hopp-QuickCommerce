"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductItem } from "@hopp/shared";
import { ProductCard } from "./ProductCard";

interface ProductShelfProps {
  title: string;
  subtitle?: string;
  products: ProductItem[];
  etaMinutes?: number;
  seeAllLabel?: string;
  onSeeAll?: () => void;
}

export function ProductShelf({
  title,
  subtitle,
  products,
  etaMinutes = 10,
  seeAllLabel = "see all",
  onSeeAll,
}: ProductShelfProps) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);

  if (products.length === 0) return null;

  const scrollTrack = (direction: "left" | "right") => {
    const el = trackRef.current;
    if (!el) return;
    const offset = direction === "left" ? -640 : 640;
    el.scrollBy({ left: offset, behavior: "smooth" });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="space-y-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-[21px] font-bold tracking-[-0.01em] text-ink">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>
          )}
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="shrink-0 text-[14px] font-semibold text-rausch hover:underline"
          >
            {seeAllLabel}
          </button>
        )}
      </div>

      <div className="relative">
        <div
          ref={trackRef}
          className="flex gap-3.5 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {products.slice(0, 12).map((product) => (
            <div key={product.id} className="w-[186px] shrink-0 sm:w-[196px]">
              <ProductCard product={product} etaMinutes={etaMinutes} />
            </div>
          ))}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          aria-label={`Scroll ${title} left`}
          onClick={() => scrollTrack("left")}
          className="absolute -left-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft lg:flex"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          aria-label={`Scroll ${title} right`}
          onClick={() => scrollTrack("right")}
          className="absolute -right-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft lg:flex"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </motion.button>
      </div>
    </motion.section>
  );
}
