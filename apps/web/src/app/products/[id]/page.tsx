"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Clock, Minus, Plus, Star, ShoppingBag, X, ZoomIn } from "lucide-react";
import {
  MAX_QTY_PER_SKU,
  type ProductItem,
  type ProductReview,
} from "@hopp/shared";
import { Badge, Button, Modal, Skeleton, StarRating, TopNav } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { LoginPanel } from "@/components/auth/LoginPanel";
import { AddressModal } from "@/components/storefront/AddressModal";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { FloatingCartBar } from "@/components/storefront/FloatingCartBar";
import { ProductShelf } from "@/components/storefront/ProductShelf";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

interface MacBookSpecs {
  model: string;
  display: string;
  chip: string;
  ram: string;
  ssd: string;
  os: string;
  color: string;
}

function parseMacBookSpecs(title: string): MacBookSpecs | null {
  const match = title.match(
    /^Apple\s+MacBook\s+([^(]+?)\s*\(([^,]+?)\s*inch,\s*([^,]+?),\s*([^,]+?),\s*([^,]+?),\s*([^,]+?),\s*([^)]+)\)/i
  );
  if (!match) return null;
  return {
    model: match[1]!.trim(),
    display: match[2]!.trim(),
    chip: match[3]!.trim(),
    ram: match[4]!.trim(),
    ssd: match[5]!.trim(),
    os: match[6]!.trim(),
    color: match[7]!.trim(),
  };
}

function parseiPhoneSpecs(
  title: string
): { model: string; storage: string; color: string } | null {
  const match = title.match(
    /^Apple\s+(iPhone\s+[^(\n]+?)\s*\(([^,]+?),\s*([^)]+)\)/i
  );
  if (!match) return null;
  return {
    model: match[1]!.trim(),
    storage: match[2]!.trim(),
    color: match[3]!.trim(),
  };
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const productId = params?.id ?? "";
  const { user, session } = useAuth();
  const [searchQuery, setSearchQuery] = React.useState("");

  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);
  const addItem = useCartStore((s) => s.addItem);
  const decrementItem = useCartStore((s) => s.decrementItem);

  const [product, setProduct] = React.useState<ProductItem | null>(null);
  const [macbookVariants, setMacbookVariants] = React.useState<ProductItem[]>([]);
  const [iphoneVariants, setIphoneVariants] = React.useState<ProductItem[]>([]);
  const [reviews, setReviews] = React.useState<ProductReview[]>([]);
  const [activeImageIdx, setActiveImageIdx] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState("");
  const [submittingReview, setSubmittingReview] = React.useState(false);
  const [reviewError, setReviewError] = React.useState<string | null>(null);

  const [addressModalOpen, setAddressModalOpen] = React.useState(false);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [similarProducts, setSimilarProducts] = React.useState<ProductItem[]>([]);

  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);

  const fetchDetail = React.useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${getApiUrl()}/api/catalog/products/${encodeURIComponent(productId)}`
      );
      if (!res.ok) throw new Error("Product not found");
      const data = (await res.json()) as {
        product: ProductItem;
        reviews?: ProductReview[];
      };
      setProduct(data.product);
      setReviews(data.reviews ?? []);
      setActiveImageIdx(0);
    } catch {
      setError("Could not load this product.");
    } finally {
      setLoading(false);
    }
  }, [productId]);

  React.useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  React.useEffect(() => {
    if (!product?.category) {
      setSimilarProducts([]);
      return;
    }
    const controller = new AbortController();
    fetch(
      `${getApiUrl()}/api/catalog/products?category=${encodeURIComponent(
        product.category
      )}&limit=14`,
      { signal: controller.signal }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { products?: ProductItem[] } | null) => {
        if (!Array.isArray(d?.products)) return;
        setSimilarProducts(
          d.products.filter((p) => p.id !== product.id && p.stock_qty > 0)
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [product?.id, product?.category]);

  const currentMacSpecs = React.useMemo(
    () => (product ? parseMacBookSpecs(product.title) : null),
    [product]
  );

  const currentiPhoneSpecs = React.useMemo(
    () => (product ? parseiPhoneSpecs(product.title) : null),
    [product]
  );

  React.useEffect(() => {
    if (!currentiPhoneSpecs) {
      setIphoneVariants([]);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ q: "iPhone", allVariants: "1" });
    if (location.warehouse?.id) {
      params.set("warehouseId", location.warehouse.id);
    }
    fetch(`${getApiUrl()}/api/catalog/products?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { products?: ProductItem[] } | null) => {
        if (data?.products) {
          setIphoneVariants(
            data.products.filter((p) => parseiPhoneSpecs(p.title) !== null)
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentiPhoneSpecs, location.warehouse?.id]);

  const iphoneVariantOptions = React.useMemo(() => {
    if (!currentiPhoneSpecs || iphoneVariants.length === 0) return null;
    const parsed = iphoneVariants
      .map((p) => ({ product: p, specs: parseiPhoneSpecs(p.title)! }))
      .filter(
        (entry) =>
          entry.specs !== null &&
          entry.specs.model.toLowerCase() ===
            currentiPhoneSpecs.model.toLowerCase()
      );
    const parseNum = (s: string) => parseFloat(s.replace(/[^0-9.]/g, "")) || 0;
    const storageGb = (s: string) =>
      s.toUpperCase().includes("TB") ? parseNum(s) * 1024 : parseNum(s);

    return {
      parsed,
      storages: Array.from(new Set(parsed.map((e) => e.specs.storage))).sort(
        (a, b) => storageGb(a) - storageGb(b)
      ),
      colors: Array.from(new Set(parsed.map((e) => e.specs.color))),
    };
  }, [currentiPhoneSpecs, iphoneVariants]);

  const selectiPhoneVariant = (
    key: "storage" | "color",
    value: string
  ) => {
    if (!currentiPhoneSpecs || !iphoneVariantOptions) return;
    const candidates = iphoneVariantOptions.parsed.filter(
      (e) => e.specs[key] === value
    );
    if (candidates.length === 0) return;
    const best =
      candidates.find(
        (c) =>
          (key === "storage" && c.specs.color === currentiPhoneSpecs.color) ||
          (key === "color" && c.specs.storage === currentiPhoneSpecs.storage)
      ) ?? candidates[0]!;
    if (best.product.id !== product?.id) {
      router.push(`/products/${encodeURIComponent(best.product.id)}`);
    }
  };

  React.useEffect(() => {
    if (!currentMacSpecs) {
      setMacbookVariants([]);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ q: "MacBook", allVariants: "1" });
    if (location.warehouse?.id) {
      params.set("warehouseId", location.warehouse.id);
    }
    fetch(`${getApiUrl()}/api/catalog/products?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { products?: ProductItem[] } | null) => {
        if (data?.products) {
          setMacbookVariants(
            data.products.filter((p) => parseMacBookSpecs(p.title) !== null)
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentMacSpecs, location.warehouse?.id]);

  const macVariantOptions = React.useMemo(() => {
    if (!currentMacSpecs || macbookVariants.length === 0) return null;
    const parsed = macbookVariants
      .map((p) => ({ product: p, specs: parseMacBookSpecs(p.title)! }))
      .filter(
        (entry) =>
          entry.specs !== null &&
          entry.specs.model.toLowerCase() === currentMacSpecs.model.toLowerCase()
      );

    const uniqueOrdered = (vals: string[], sorter?: (a: string, b: string) => number) => {
      const set = Array.from(new Set(vals));
      return sorter ? set.sort(sorter) : set;
    };

    const parseNum = (s: string) => parseFloat(s.replace(/[^0-9.]/g, "")) || 0;
    const ssdSizeGb = (s: string) =>
      s.toUpperCase().includes("TB") ? parseNum(s) * 1024 : parseNum(s);

    return {
      parsed,
      rams: uniqueOrdered(
        parsed.map((e) => e.specs.ram),
        (a, b) => parseNum(a) - parseNum(b)
      ),
      colors: uniqueOrdered(parsed.map((e) => e.specs.color)),
      ssds: uniqueOrdered(
        parsed.map((e) => e.specs.ssd),
        (a, b) => ssdSizeGb(a) - ssdSizeGb(b)
      ),
      displays: uniqueOrdered(
        parsed.map((e) => e.specs.display),
        (a, b) => parseNum(a) - parseNum(b)
      ),
    };
  }, [currentMacSpecs, macbookVariants]);

  const selectMacVariant = (key: keyof MacBookSpecs, value: string) => {
    if (!currentMacSpecs || !macVariantOptions) return;
    const candidates = macVariantOptions.parsed.filter(
      (e) => e.specs[key] === value
    );
    if (candidates.length === 0) return;

    let best = candidates[0]!;
    let bestScore = -1;
    for (const c of candidates) {
      let score = 0;
      if (c.specs.model === currentMacSpecs.model) score += 4;
      if (c.specs.ram === currentMacSpecs.ram) score += 3;
      if (c.specs.ssd === currentMacSpecs.ssd) score += 3;
      if (c.specs.color === currentMacSpecs.color) score += 2;
      if (c.specs.display === currentMacSpecs.display) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best.product.id !== product?.id) {
      router.push(`/products/${encodeURIComponent(best.product.id)}`);
    }
  };

  const cartItem = product
    ? items.find((i) => i.product.id === product.id)
    : undefined;
  const quantity = cartItem?.quantity ?? 0;

  const avgRating = React.useMemo(() => {
    if (reviews.length === 0) return product?.avg_rating ?? 4.7;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / reviews.length).toFixed(2));
  }, [reviews, product?.avg_rating]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!user || !session?.access_token) {
      setAuthModalOpen(true);
      return;
    }

    setSubmittingReview(true);
    setReviewError(null);
    try {
      const res = await fetch(`${getApiUrl()}/api/catalog/reviews`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          product_id: product.id,
          rating,
          comment: comment.trim() || undefined,
        }),
      });
      const body = (await res.json()) as {
        review?: ProductReview;
        error?: string;
      };
      if (!res.ok || !body.review) {
        setReviewError(body.error ?? "Failed to submit review.");
      } else {
        setComment("");
        await fetchDetail();
      }
    } catch {
      setReviewError("Unable to reach API server.");
    } finally {
      setSubmittingReview(false);
    }
  };

  const metadataRows = React.useMemo(() => {
    if (!product?.metadata) return [];
    const hiddenKeys = new Set([
      "local_images",
      "source_url",
      "instamart_category",
      "spin_id",
      "offer_text",
    ]);
    return Object.entries(product.metadata).filter(
      ([k, v]) =>
        !hiddenKeys.has(k) &&
        (typeof v === "string" || typeof v === "number")
    );
  }, [product?.metadata]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav
        cartCount={totalCartQty}
        isSignedIn={Boolean(user)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLocationClick={() => {
          if (!user) {
            setAuthModalOpen(true);
          } else {
            setAddressModalOpen(true);
          }
        }}
        onCartClick={() => setCartOpen(true)}
        onAccountClick={() => {
          if (user) {
            router.push("/account");
          } else {
            setAuthModalOpen(true);
          }
        }}
      />

      <main className="mx-auto max-w-[1080px] px-4 pb-24 pt-8 sm:px-6 md:pb-12 lg:px-10">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-[14px] font-medium text-ink hover:underline"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Back to catalog
        </Link>

        {loading ? (
          <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Skeleton className="aspect-square w-full max-w-[520px]" />
            <div className="space-y-4">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-12 w-40" />
            </div>
          </div>
        ) : error || !product ? (
          <div className="rounded-md border border-hairline bg-surface-soft p-10 text-center">
            <p className="text-[16px] font-semibold text-ink">
              {error ?? "Product not found"}
            </p>
            <Link href="/" className="mt-4 inline-block">
              <Button variant="secondary" size="sm">
                Return to storefront
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {/* Two-column product showcase */}
            <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {/* Image Gallery */}
              <div className="min-w-0 space-y-3">
                <div className="group relative aspect-square w-full overflow-hidden rounded-md border border-hairline bg-surface-soft">
                  {product.image_urls[activeImageIdx] ? (
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="Zoom product image"
                      className="relative block h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <AnimatePresence mode="wait">
                        <motion.img
                          key={product.image_urls[activeImageIdx]}
                          src={product.image_urls[activeImageIdx]}
                          alt={product.title}
                          initial={{ opacity: 0, scale: 0.985 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.985 }}
                          transition={{ duration: 0.16, ease: "easeOut" }}
                          className="absolute inset-0 h-full w-full object-contain p-6 mix-blend-multiply"
                        />
                      </AnimatePresence>
                      <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-ink shadow-sm transition-opacity md:opacity-0 md:group-hover:opacity-100">
                        <ZoomIn className="h-3.5 w-3.5" />
                        Zoom
                      </span>
                    </button>
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted">
                      <ShoppingBag className="h-12 w-12" strokeWidth={1.5} />
                    </div>
                  )}
                </div>

                {product.image_urls.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {product.image_urls.map((url, idx) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={cn(
                          "h-16 w-16 shrink-0 overflow-hidden rounded-sm border bg-surface-soft transition-[border-color,transform] duration-150 active:scale-95",
                          activeImageIdx === idx
                            ? "border-2 border-ink"
                            : "border-hairline hover:border-border-strong"
                        )}
                      >
                        <img
                          src={url}
                          alt={`${product.title} view ${idx + 1}`}
                          className={cn(
                            "h-full w-full",
                            product.source_platform === "croma"
                              ? "bg-canvas object-contain p-1"
                              : "object-cover"
                          )}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Sticky Purchase Column */}
              <div className="min-w-0 space-y-6">
                <div className="border-b border-hairline-soft pb-5">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-muted">
                    <span>{product.brand}</span>
                    <span>·</span>
                    <span>{product.category}</span>
                  </div>
                  <h1 className="mt-1.5 font-display text-[24px] font-bold leading-[1.25] tracking-[-0.02em] text-ink">
                    {product.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[14px]">
                    <span className="whitespace-nowrap tabular-nums text-muted">
                      {product.unit}
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium tabular-nums text-ink">
                      <Star className="h-4 w-4 fill-ink text-ink" />
                      {avgRating}
                      <span className="text-muted">
                        ({reviews.length} reviews)
                      </span>
                    </span>
                  </div>
                </div>

                {/* Price & ETA */}
                <div className="space-y-3 border-b border-hairline-soft pb-5">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                      <span className="text-[26px] font-bold tracking-[-0.02em] text-ink">
                        ₹{product.price_inr.toLocaleString("en-IN")}
                      </span>
                      {product.mrp_inr > product.price_inr && (
                        <span className="text-[15px] text-muted line-through">
                          ₹{product.mrp_inr.toLocaleString("en-IN")}
                        </span>
                      )}
                      {product.mrp_inr > product.price_inr && (
                        <Badge variant="rausch" className="whitespace-nowrap">
                          {Math.round(
                            ((product.mrp_inr - product.price_inr) /
                              product.mrp_inr) *
                              100
                          )}
                          % OFF
                        </Badge>
                      )}
                    </div>
                    {(currentMacSpecs || currentiPhoneSpecs) && (
                      <p className="mt-0.5 text-[12px] tabular-nums text-muted">
                        (Incl. all Taxes)
                        {product.mrp_inr > product.price_inr && (
                          <span className="ml-2 font-medium text-ink">
                            Save ₹
                            {(
                              product.mrp_inr - product.price_inr
                            ).toLocaleString("en-IN")}
                          </span>
                        )}
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface-soft px-2.5 py-1 text-[12px] font-semibold tabular-nums text-ink">
                        <Clock className="h-3.5 w-3.5 text-rausch" strokeWidth={2} />
                        Delivery in {location.etaMinutes ?? 10} mins
                      </span>
                      {product.stock_qty > 0 && product.stock_qty <= 5 ? (
                        <Badge variant="rausch" className="tabular-nums">
                          Only {product.stock_qty} left
                        </Badge>
                      ) : product.stock_qty > 0 ? (
                        <span className="whitespace-nowrap text-[13px] tabular-nums text-muted">
                          · {product.stock_qty} in stock
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {currentiPhoneSpecs && iphoneVariantOptions && (
                    <div className="space-y-4 pt-3">
                      {[
                        {
                          label: "Storage",
                          key: "storage" as const,
                          values: iphoneVariantOptions.storages,
                          active: currentiPhoneSpecs.storage,
                        },
                        {
                          label: "Brand Color",
                          key: "color" as const,
                          values: iphoneVariantOptions.colors,
                          active: currentiPhoneSpecs.color,
                        },
                      ].map((group) => (
                        <div key={group.key} className="space-y-2">
                          <p className="text-[13px] font-semibold text-ink">
                            {group.label}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {group.values.map((val) => {
                              const isSelected = val === group.active;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() =>
                                    selectiPhoneVariant(group.key, val)
                                  }
                                  className={cn(
                                    "rounded-sm border px-3.5 py-2 text-[13px] font-medium transition-colors",
                                    isSelected
                                      ? "border-rausch bg-rausch-soft font-semibold text-rausch"
                                      : "border-hairline bg-canvas text-ink hover:border-ink"
                                  )}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {currentMacSpecs && macVariantOptions && (
                    <div className="space-y-4 pt-3">
                      {[
                        {
                          label: "RAM",
                          key: "ram" as const,
                          values: macVariantOptions.rams,
                          active: currentMacSpecs.ram,
                        },
                        {
                          label: "Brand Color",
                          key: "color" as const,
                          values: macVariantOptions.colors,
                          active: currentMacSpecs.color,
                        },
                        {
                          label: "SSD Capacity",
                          key: "ssd" as const,
                          values: macVariantOptions.ssds,
                          active: currentMacSpecs.ssd,
                        },
                        {
                          label: "Display Size (In Inches)",
                          key: "display" as const,
                          values: macVariantOptions.displays,
                          active: currentMacSpecs.display,
                        },
                      ].map((group) => (
                        <div key={group.key} className="space-y-2">
                          <p className="text-[13px] font-semibold text-ink">
                            {group.label}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {group.values.map((val) => {
                              const isSelected = val === group.active;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() =>
                                    selectMacVariant(group.key, val)
                                  }
                                  className={cn(
                                    "rounded-sm border px-3.5 py-2 text-[13px] font-medium transition-colors",
                                    isSelected
                                      ? "border-rausch bg-rausch-soft font-semibold text-rausch"
                                      : "border-hairline bg-canvas text-ink hover:border-ink"
                                  )}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2">
                    <AnimatePresence mode="wait" initial={false}>
                      {quantity > 0 ? (
                        <motion.div
                          key="stepper"
                          initial={{ scale: 0.94, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.94, opacity: 0 }}
                          transition={{ duration: 0.15, ease: "easeOut" }}
                          className="inline-flex h-12 items-center rounded-sm bg-rausch text-white"
                        >
                          <button
                            type="button"
                            onClick={() => decrementItem(product.id)}
                            className="flex h-12 w-12 items-center justify-center rounded-l-sm transition-colors hover:bg-rausch-active active:scale-95"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="min-w-[40px] text-center text-[16px] font-semibold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem(product)}
                            disabled={
                              quantity >=
                              Math.min(product.stock_qty, MAX_QTY_PER_SKU)
                            }
                            className="flex h-12 w-12 items-center justify-center rounded-r-sm transition-colors hover:bg-rausch-active active:scale-95 disabled:opacity-50"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="add-btn"
                          initial={{ scale: 0.96, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.96, opacity: 0 }}
                          transition={{ duration: 0.15, ease: "easeOut" }}
                        >
                          <Button
                            variant="primary"
                            className="w-full sm:w-auto"
                            disabled={product.stock_qty <= 0}
                            onClick={() => addItem(product)}
                          >
                            {product.stock_qty <= 0
                              ? "Out of stock"
                              : "Add to basket"}
                          </Button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {quantity >= MAX_QTY_PER_SKU && (
                      <p className="mt-2 text-[12px] font-medium text-muted">
                        Maximum {MAX_QTY_PER_SKU} units allowed per SKU.
                      </p>
                    )}
                  </div>
                </div>

                {/* Description & Specs */}
                <div className="space-y-3">
                  <h2 className="text-[16px] font-semibold text-ink">
                    Product details
                  </h2>
                  <p className="text-[14px] leading-[1.5] text-body">
                    {product.description ||
                      `${
                        product.title
                          .toLowerCase()
                          .startsWith(product.brand.toLowerCase())
                          ? product.title
                          : `${product.brand} ${product.title}`
                      } (${product.unit}) sourced fresh for rapid micro-warehouse dispatch.`}
                  </p>
                  {metadataRows.length > 0 && (
                    <dl className="divide-y divide-hairline-soft border-t border-hairline-soft text-[13px]">
                      {metadataRows.map(([key, val]) => (
                        <div
                          key={key}
                          className="flex justify-between py-2.5"
                        >
                          <dt className="capitalize text-muted">
                            {key.replace(/_/g, " ")}
                          </dt>
                          <dd className="font-medium text-ink">
                            {String(val)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>
            </div>

            {/* Similar Products Shelf */}
            {similarProducts.length > 0 && (
              <section className="mt-12 border-t border-hairline-soft pt-8">
                <ProductShelf
                  title="Similar products"
                  subtitle={`More in ${product.category}`}
                  products={similarProducts}
                  etaMinutes={location.etaMinutes ?? 10}
                />
              </section>
            )}

            {/* Customer Reviews Section */}
            <section className="mt-14 border-t border-hairline pt-10">
              <div className="grid gap-10 md:grid-cols-[0.8fr_1.2fr]">
                {/* Rating Summary + Form */}
                <div className="space-y-6">
                  <div>
                    <div className="font-display text-[64px] font-bold leading-[1.05] tracking-[-0.03em] tabular-nums text-ink">
                      {avgRating}
                    </div>
                    <p className="mt-1 text-[14px] text-muted tabular-nums">
                      Based on {reviews.length} customer{" "}
                      {reviews.length === 1 ? "review" : "reviews"}
                    </p>
                  </div>

                  <form
                    onSubmit={handleReviewSubmit}
                    className="space-y-4 border-t border-hairline-soft pt-6"
                  >
                    <h3 className="text-[16px] font-semibold text-ink">
                      Rate this item
                    </h3>
                    <StarRating value={rating} onChange={setRating} />
                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Share freshness, packaging, or delivery feedback..."
                      className="w-full rounded-sm border border-hairline bg-canvas p-3 text-[14px] text-ink placeholder:text-muted focus:border-2 focus:border-ink focus:outline-none"
                    />
                    {reviewError && (
                      <p className="text-[13px] text-error">{reviewError}</p>
                    )}
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={submittingReview}
                    >
                      {submittingReview
                        ? "Submitting..."
                        : user
                          ? "Submit review"
                          : "Sign in to review"}
                    </Button>
                  </form>
                </div>

                {/* Review List */}
                <div className="divide-y divide-hairline-soft">
                  {reviews.length === 0 ? (
                    <p className="py-6 text-[14px] text-muted">
                      No reviews yet. Be the first to review this item.
                    </p>
                  ) : (
                    reviews.map((rev) => (
                      <div key={rev.id} className="py-5 first:pt-0">
                        <div className="flex items-center justify-between">
                          <span className="text-[15px] font-semibold text-ink">
                            {rev.reviewer_name || "Verified buyer"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[13px] font-medium tabular-nums text-ink">
                            <Star className="h-3.5 w-3.5 fill-ink text-ink" />
                            {rev.rating}
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] text-muted">
                          {new Date(rev.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                        {rev.comment && (
                          <p className="mt-2 text-[14px] leading-[1.5] text-body">
                            {rev.comment}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <AddressModal
        open={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
      />
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onChangeLocation={() => {
          if (!user) {
            setAuthModalOpen(true);
          } else {
            setAddressModalOpen(true);
          }
        }}
        onRequireAuth={() => setAuthModalOpen(true)}
      />
      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Sign in"
      >
        <LoginPanel onSuccess={() => setAuthModalOpen(false)} />
      </Modal>

      <FloatingCartBar
        onOpenCart={() => setCartOpen(true)}
        hidden={cartOpen || addressModalOpen || authModalOpen || lightboxOpen}
      />

      {/* Mobile Sticky Add-to-Basket Bar */}
      {product && !cartOpen && !addressModalOpen && !authModalOpen && !lightboxOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-hairline bg-canvas px-4 py-3 shadow-airbnb md:hidden">
          <div className="min-w-0 tabular-nums">
            <div className="flex items-baseline gap-2">
              <span className="text-[18px] font-bold text-ink">
                ₹{product.price_inr.toLocaleString("en-IN")}
              </span>
              {product.mrp_inr > product.price_inr && (
                <span className="text-[12px] text-muted line-through">
                  ₹{product.mrp_inr.toLocaleString("en-IN")}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-muted">{product.unit}</p>
          </div>

          {quantity > 0 ? (
            <div className="flex h-10 items-center rounded-sm bg-rausch text-white">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => decrementItem(product.id)}
                className="flex h-10 w-10 items-center justify-center rounded-l-sm hover:bg-rausch-active"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-[28px] text-center text-[14px] font-bold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => addItem(product)}
                disabled={
                  quantity >= Math.min(product.stock_qty, MAX_QTY_PER_SKU)
                }
                className="flex h-10 w-10 items-center justify-center rounded-r-sm hover:bg-rausch-active disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={product.stock_qty <= 0}
              onClick={() => addItem(product)}
            >
              {product.stock_qty <= 0 ? "Out of stock" : "Add to basket"}
            </Button>
          )}
        </div>
      )}

      {/* Image Zoom Lightbox */}
      {lightboxOpen && product?.image_urls[activeImageIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            aria-label="Close zoom"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-canvas text-ink shadow-airbnb hover:bg-surface-soft"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            className="relative max-h-[85vh] w-full max-w-[720px] overflow-hidden rounded-lg bg-canvas p-6 shadow-airbnb"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={product.image_urls[activeImageIdx]}
              alt={product.title}
              className="mx-auto max-h-[75vh] w-auto object-contain"
            />
          </div>
        </div>
      )}

      <SupportChatWidget />
    </div>
  );
}
