"use client";

import * as React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PromoBannerItem {
  id: string;
  src: string;
  alt: string;
  tileId: string;
}

export const PROMO_BANNERS: PromoBannerItem[] = [
  {
    id: "electronics",
    src: "/banners/promo-electronics.jpg",
    alt: "Tech at doorstep speed — MacBooks, iPhones, earbuds and accessories",
    tileId: "electronics-and-appliances",
  },
  {
    id: "pharmacy",
    src: "/banners/promo-pharmacy.jpg",
    alt: "Pharmacy at your doorstep — Pain relief, cold care, vitamins and first aid",
    tileId: "beauty-personal-care",
  },
  {
    id: "petcare",
    src: "/banners/promo-petcare.png",
    alt: "Pet care supplies at your door — Dry food, treats, toys and grooming",
    tileId: "pet-supplies",
  },
  {
    id: "babycare",
    src: "/banners/promo-babycare.png",
    alt: "No time for a diaper run? Diapers, gentle wipes, baby lotion and care",
    tileId: "skincare",
  },
  {
    id: "icecream",
    src: "/banners/promo-icecream.jpg",
    alt: "Craving something sweet? Artisanal ice creams, chocolates and desserts",
    tileId: "ice-creams-more",
  },
  {
    id: "breakfast",
    src: "/banners/promo-breakfast.jpg",
    alt: "Morning brew and breakfast — Specialty coffee, fresh bakery, oats and spreads",
    tileId: "tea-coffee-more",
  },
];

interface PromoBannerCarouselProps {
  onSelectTile: (tileId: string) => void;
}

export function PromoBannerCarousel({ onSelectTile }: PromoBannerCarouselProps) {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = React.useState(false);
  const [activeIdx, setActiveIdx] = React.useState(0);

  const scrollStep = React.useCallback((direction: "left" | "right") => {
    const el = trackRef.current;
    if (!el) return;
    const step = 274;
    if (direction === "right") {
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      el.scrollTo({
        left: atEnd ? 0 : el.scrollLeft + step,
        behavior: "smooth",
      });
    } else {
      const atStart = el.scrollLeft <= 8;
      el.scrollTo({
        left: atStart ? el.scrollWidth : Math.max(0, el.scrollLeft - step),
        behavior: "smooth",
      });
    }
  }, []);

  React.useEffect(() => {
    if (paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      scrollStep("right");
    }, 3200);
    return () => clearInterval(timer);
  }, [paused, scrollStep]);

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const idx = Math.min(
      PROMO_BANNERS.length - 1,
      Math.max(0, Math.round(el.scrollLeft / 274))
    );
    setActiveIdx(idx);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.04, ease: "easeOut" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative"
      aria-label="Featured category promotions"
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {PROMO_BANNERS.map((banner) => (
          <motion.button
            key={banner.id}
            type="button"
            whileTap={{ scale: 0.985 }}
            transition={{ duration: 0.14 }}
            onClick={() => onSelectTile(banner.tileId)}
            aria-label={banner.alt}
            className="w-[240px] shrink-0 overflow-hidden rounded-[12px] border border-hairline-soft bg-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:w-[256px] lg:w-[262px]"
          >
            <Image
              src={banner.src}
              alt={banner.alt}
              width={262}
              height={148}
              sizes="262px"
              className="aspect-video h-auto w-full object-cover"
            />
          </motion.button>
        ))}
      </div>

      <button
        type="button"
        aria-label="Scroll banners left"
        onClick={() => scrollStep("left")}
        className="absolute -left-3 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft lg:flex"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2} />
      </button>

      <button
        type="button"
        aria-label="Scroll banners right"
        onClick={() => scrollStep("right")}
        className="absolute -right-3 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft lg:flex"
      >
        <ChevronRight className="h-4 w-4" strokeWidth={2} />
      </button>

      {/* Pagination Dots */}
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {PROMO_BANNERS.map((banner, idx) => (
          <button
            key={banner.id}
            type="button"
            aria-label={`Go to banner ${idx + 1}`}
            onClick={() => {
              trackRef.current?.scrollTo({
                left: idx * 274,
                behavior: "smooth",
              });
            }}
            className={`h-1.5 rounded-full transition-all duration-200 ${
              activeIdx === idx
                ? "w-4 bg-rausch"
                : "w-1.5 bg-hairline hover:bg-muted-soft"
            }`}
          />
        ))}
      </div>
    </motion.section>
  );
}
