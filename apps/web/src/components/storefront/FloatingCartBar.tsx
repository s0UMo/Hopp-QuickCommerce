"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, ShoppingBag } from "lucide-react";
import { useCartStore } from "@/store/cartStore";

interface FloatingCartBarProps {
  onOpenCart: () => void;
  hidden?: boolean;
}

/**
 * Persistent floating bottom cart summary pill shown on storefront pages
 * whenever the shopper has items in their basket.
 */
export function FloatingCartBar({
  onOpenCart,
  hidden = false,
}: FloatingCartBarProps) {
  const items = useCartStore((s) => s.items);

  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );
  const previewItems = items.slice(0, 3);
  const visible = !hidden && totalQty > 0;

  return (
    <AnimatePresence>
      {visible && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[900] flex justify-center px-4 pr-20 sm:px-6">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            whileTap={{ scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={onOpenCart}
            className="pointer-events-auto flex items-center gap-3.5 rounded-full bg-rausch px-3.5 py-2.5 text-white shadow-airbnb transition-colors duration-150 hover:bg-rausch-active"
          >
            <div className="flex -space-x-2">
              {previewItems.map(({ product }) => (
                <div
                  key={product.id}
                  className="h-8 w-8 overflow-hidden rounded-full border-2 border-rausch bg-canvas"
                >
                  {product.image_urls[0] ? (
                    <img
                      src={product.image_urls[0]}
                      alt={product.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted">
                      <ShoppingBag className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="text-left leading-tight">
              <div className="text-[12px] font-medium tabular-nums text-white/90">
                {totalQty} {totalQty === 1 ? "item" : "items"}
              </div>
              <div className="text-[14px] font-bold tabular-nums text-white">
                ₹{totalValue}
              </div>
            </div>

            <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white">
              View Cart
              <ChevronRight className="h-4 w-4" strokeWidth={2.25} />
            </span>
          </motion.button>
        </div>
      )}
    </AnimatePresence>
  );
}
