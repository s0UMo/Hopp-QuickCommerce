"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, Minus, Plus, ShoppingBag } from "lucide-react";
import { MAX_QTY_PER_SKU, type ProductItem } from "@hopp/shared";
import { Badge } from "@/components/ui";
import { useCartStore } from "@/store/cartStore";
import { cn } from "@/lib/cn";

interface ProductCardProps {
  product: ProductItem;
  etaMinutes?: number;
}

export function ProductCard({ product, etaMinutes = 10 }: ProductCardProps) {
  const items = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const decrementItem = useCartStore((s) => s.decrementItem);

  const cartItem = items.find((i) => i.product.id === product.id);
  const quantity = cartItem?.quantity ?? 0;

  const discountPct =
    product.mrp_inr > product.price_inr
      ? Math.round(
          ((product.mrp_inr - product.price_inr) / product.mrp_inr) * 100
        )
      : 0;

  const primaryImage = product.image_urls[0];
  const outOfStock = product.stock_qty <= 0;

  return (
    <div className="flex h-full flex-col justify-between rounded-[12px] border border-hairline bg-canvas p-3 transition-shadow duration-150 hover:shadow-airbnb">
      <div>
        <Link
          href={`/products/${encodeURIComponent(product.id)}`}
          className="group relative block aspect-square w-full overflow-hidden rounded-[12px] border border-hairline-soft bg-surface-soft"
        >
          {primaryImage ? (
            <Image
              src={primaryImage}
              alt={product.title}
              fill
              sizes="(max-width: 640px) 45vw, 200px"
              loading="lazy"
              className={cn(
                "object-contain p-2.5 mix-blend-multiply transition-transform duration-150 ease-out group-hover:scale-[1.04]",
                outOfStock && "grayscale opacity-65"
              )}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted">
              <ShoppingBag className="h-8 w-8" strokeWidth={1.75} />
            </div>
          )}

          {outOfStock ? (
            <div className="absolute left-1 top-1">
              <Badge variant="outline">Out of stock</Badge>
            </div>
          ) : discountPct >= 5 ? (
            <div className="absolute left-1 top-1">
              <Badge variant="rausch" className="tabular-nums">
                {discountPct}% OFF
              </Badge>
            </div>
          ) : null}
        </Link>

        <div className="mt-2 space-y-1">
          <div className="inline-flex items-center gap-1 rounded-xs bg-surface-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide tabular-nums text-ink">
            <Clock className="h-2.5 w-2.5 text-ink" strokeWidth={2} />
            {etaMinutes} MINS
          </div>

          <Link
            href={`/products/${encodeURIComponent(product.id)}`}
            className="line-clamp-2 min-h-[36px] text-[14px] font-semibold leading-[1.3] text-ink hover:underline"
          >
            {product.title}
          </Link>

          <p className="text-[12px] tabular-nums text-muted">{product.unit}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-col tabular-nums leading-tight">
          <span className="text-[14px] font-semibold text-ink">
            ₹{product.price_inr}
          </span>
          {product.mrp_inr > product.price_inr && (
            <span className="text-[12px] text-muted line-through">
              ₹{product.mrp_inr}
            </span>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {quantity > 0 ? (
            <motion.div
              key="stepper"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="flex h-8 items-center rounded-sm bg-rausch text-white"
            >
              <button
                type="button"
                aria-label={`Remove one ${product.title}`}
                onClick={() => decrementItem(product.id)}
                className="flex h-8 w-7 items-center justify-center rounded-l-sm transition-colors hover:bg-rausch-active"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
              <span className="min-w-[20px] text-center text-[13px] font-semibold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label={`Add one ${product.title}`}
                onClick={() => addItem(product)}
                disabled={quantity >= Math.min(product.stock_qty, MAX_QTY_PER_SKU)}
                className="flex h-8 w-7 items-center justify-center rounded-r-sm transition-colors hover:bg-rausch-active disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </motion.div>
          ) : (
            <motion.button
              key="add-btn"
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              disabled={outOfStock}
              onClick={() => addItem(product)}
              className="h-8 rounded-sm border border-rausch bg-canvas px-3.5 text-[12px] font-bold uppercase tracking-wide text-rausch transition-colors hover:bg-rausch hover:text-white disabled:cursor-not-allowed disabled:border-hairline disabled:text-muted-soft"
            >
              ADD
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
