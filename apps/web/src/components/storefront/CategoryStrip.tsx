"use client";

import * as React from "react";
import {
  LayoutGrid,
  Apple,
  Milk,
  Cookie,
  CupSoda,
  Utensils,
  HeartHandshake,
  type LucideIcon,
} from "lucide-react";
import { PRODUCT_CATEGORIES } from "@hopp/shared";
import { cn } from "@/lib/cn";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  All: LayoutGrid,
  "Fruits & Veggies": Apple,
  "Dairy & Bakery": Milk,
  "Snacks & Munchies": Cookie,
  "Cold Drinks": CupSoda,
  "Instant Food": Utensils,
  "Personal Care": HeartHandshake,
};

interface CategoryStripProps {
  selected: string;
  onSelect: (category: string) => void;
}

export function CategoryStrip({ selected, onSelect }: CategoryStripProps) {
  const categories = ["All", ...PRODUCT_CATEGORIES];

  return (
    <div className="border-b border-hairline-soft bg-canvas">
      <div className="mx-auto flex max-w-[1440px] items-center gap-6 overflow-x-auto px-4 pt-3 sm:px-6 lg:px-10">
        {categories.map((category) => {
          const Icon = CATEGORY_ICONS[category] ?? LayoutGrid;
          const active = selected === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onSelect(category)}
              className={cn(
                "flex shrink-0 flex-col items-center gap-1.5 border-b-2 pb-3 text-[13px] font-medium transition-colors duration-150",
                active
                  ? "border-ink text-ink"
                  : "border-transparent text-muted hover:border-hairline hover:text-ink"
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
              <span className="whitespace-nowrap">{category}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
