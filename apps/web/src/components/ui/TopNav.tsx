"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight, Minus, Plus, Search, ShoppingCart, User, Zap } from "lucide-react";
import { MAX_QTY_PER_SKU, type ProductItem } from "@hopp/shared";
import { HoppLogo } from "./HoppLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

const SEARCH_SUGGESTIONS = [
  "Cake",
  "Milk",
  "Paneer",
  "Bread",
  "Banana",
  "Coffee",
  "Oil",
] as const;

export interface TopNavProps {
  locationLabel?: string;
  etaMinutes?: number;
  hasSelectedLocation?: boolean;
  cartCount?: number;
  cartTotal?: number;
  isSignedIn?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: () => void;
  onLocationClick?: () => void;
  onCartClick?: () => void;
  onAccountClick?: () => void;
  className?: string;
}

function highlightMatch(title: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return title;
  const idx = title.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return title;
  return (
    <>
      {title.slice(0, idx)}
      <span className="font-bold text-ink">{title.slice(idx, idx + q.length)}</span>
      {title.slice(idx + q.length)}
    </>
  );
}

const PORTAL_LABELS = new Set([
  "Admin Console",
  "Delivery Partner",
  "Warehouse Operations",
  "Order history",
]);

export function TopNav({
  locationLabel,
  etaMinutes,
  hasSelectedLocation,
  cartCount,
  isSignedIn,
  searchQuery = "",
  onSearchChange,
  onSearchSubmit,
  onLocationClick,
  onCartClick,
  onAccountClick,
  className,
}: TopNavProps) {
  const router = useRouter();
  const { user } = useAuth();
  const storeLocation = useCartStore((s) => s.location);
  const storeItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const decrementItem = useCartStore((s) => s.decrementItem);

  const [cartHovered, setCartHovered] = React.useState(false);
  const hoverCloseTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const openCartHover = () => {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setCartHovered(true);
  };

  const scheduleCloseCartHover = () => {
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = setTimeout(() => {
      setCartHovered(false);
    }, 140);
  };

  React.useEffect(() => {
    return () => {
      if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    };
  }, []);

  const cartSubtotal = storeItems.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );
  const cartMrpTotal = storeItems.reduce(
    (sum, item) =>
      sum +
      Math.max(item.product.mrp_inr, item.product.price_inr) * item.quantity,
    0
  );
  const cartSavings = Math.max(0, Math.round(cartMrpTotal - cartSubtotal));

  const isPortal = Boolean(locationLabel && PORTAL_LABELS.has(locationLabel));
  const storeHasLocation = Boolean(
    user && storeLocation.hasSelectedLocation && storeLocation.formatted_address
  );

  const effectiveHasLocation =
    typeof hasSelectedLocation === "boolean"
      ? hasSelectedLocation
      : isPortal
        ? true
        : storeHasLocation;

  const effectiveLocationLabel = isPortal
    ? locationLabel!
    : effectiveHasLocation
      ? (locationLabel || storeLocation.formatted_address)
      : "Select Location";

  const effectiveEta = etaMinutes ?? storeLocation.etaMinutes ?? 10;
  const effectiveIsSignedIn = isSignedIn ?? Boolean(user);
  const effectiveCartCount =
    cartCount ?? storeItems.reduce((sum, i) => sum + i.quantity, 0);

  const [suggestionIdx, setSuggestionIdx] = React.useState(0);
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [results, setResults] = React.useState<ProductItem[]>([]);
  const [searching, setSearching] = React.useState(false);
  const searchBoxRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (searchQuery) return;
    const timer = setInterval(() => {
      setSuggestionIdx((prev) => (prev + 1) % SEARCH_SUGGESTIONS.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [searchQuery]);

  React.useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSearchFocused(false);
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  React.useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!searchFocused || trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `${getApiUrl()}/api/catalog/products?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { products?: ProductItem[] };
          setResults((data.products ?? []).slice(0, 7));
        }
      } catch {
        // Ignore abort errors
      } finally {
        setSearching(false);
      }
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchFocused]);

  const submitSearch = () => {
    setSearchFocused(false);
    if (onSearchSubmit) {
      onSearchSubmit();
      return;
    }
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  const currentSuggestion = SEARCH_SUGGESTIONS[suggestionIdx] ?? "Cake";
  const showDropdown = searchFocused && searchQuery.trim().length >= 2;

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-hairline bg-canvas",
        className
      )}
    >
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Left: Hopp Brand + Delivery ETA & Location */}
        <div className="flex shrink-0 items-center gap-5">
          <HoppLogo />

          <div className="hidden h-9 w-px bg-hairline sm:block" />

          <button
            type="button"
            onClick={onLocationClick}
            className="hidden max-w-[236px] text-left sm:block"
          >
            <div className="flex items-center gap-1.5 text-[15px] font-bold leading-tight tabular-nums text-ink">
              {!isPortal && (
                <Zap
                  className="h-4 w-4 shrink-0 fill-rausch text-rausch"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              <span>
                {isPortal
                  ? effectiveLocationLabel
                  : effectiveHasLocation
                    ? `Delivery in ${effectiveEta} minutes`
                    : "Delivery in minutes"}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
              <span className="truncate">
                {isPortal ? "Operations portal" : effectiveLocationLabel}
              </span>
              {!isPortal && (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink" />
              )}
            </div>
          </button>
        </div>

        {/* Center: Clean Search Bar with Live Suggestions Dropdown */}
        <div
          ref={searchBoxRef}
          className="relative hidden max-w-2xl flex-1 md:block"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch();
            }}
            className="flex h-12 w-full items-center gap-2.5 rounded-sm border border-hairline bg-surface-soft px-3.5 transition-colors focus-within:border-ink focus-within:bg-canvas"
          >
            <Search className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
            <div className="relative flex flex-1 items-center">
              {!searchQuery && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center gap-1 overflow-hidden text-[14px] text-muted select-none"
                >
                  <span>Search for</span>
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={currentSuggestion}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: "easeOut" }}
                      className="font-medium text-ink"
                    >
                      &ldquo;{currentSuggestion}&rdquo;
                    </motion.span>
                  </AnimatePresence>
                </div>
              )}
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchFocused(true);
                  onSearchChange?.(e.target.value);
                }}
                aria-label="Search products"
                className="relative z-10 w-full bg-transparent text-[14px] text-ink focus:outline-none"
              />
            </div>
          </form>

          <AnimatePresence>
            {showDropdown && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
                className="absolute left-0 right-0 top-14 z-50 overflow-hidden rounded-md border border-hairline bg-canvas shadow-airbnb"
              >
              {searching && results.length === 0 ? (
                <div className="px-4 py-3 text-[13px] text-muted">
                  Searching catalog...
                </div>
              ) : results.length === 0 ? (
                <div className="px-4 py-3 text-[13px] text-muted">
                  No matching items for &ldquo;{searchQuery.trim()}&rdquo;
                </div>
              ) : (
                <div className="divide-y divide-hairline-soft">
                  {results.map((item) => (
                    <Link
                      key={item.id}
                      href={`/products/${encodeURIComponent(item.id)}`}
                      onClick={() => setSearchFocused(false)}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-surface-soft"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xs border border-hairline-soft bg-surface-soft">
                          {item.image_urls[0] && (
                            <Image
                              src={item.image_urls[0]}
                              alt={item.title}
                              fill
                              sizes="36px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] text-ink">
                            {highlightMatch(item.title, searchQuery)}
                          </div>
                          <div className="text-[12px] text-muted">
                            {item.unit}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">
                        ₹{item.price_inr}
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={submitSearch}
                className="flex w-full items-center justify-between border-t border-hairline bg-surface-soft px-4 py-3 text-left transition-colors hover:bg-surface-strong"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-canvas text-rausch border border-hairline-soft">
                    <Search className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <div className="text-[12px] text-muted">
                      Show all results for
                    </div>
                    <div className="text-[14px] font-semibold text-ink">
                      {searchQuery.trim()}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-rausch" strokeWidth={2} />
              </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Account + Cart icon buttons */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onAccountClick}
            aria-label={effectiveIsSignedIn ? "Account" : "Login"}
            title={effectiveIsSignedIn ? "Account" : "Login"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 hover:bg-surface-soft active:scale-95"
          >
            <User className="h-5 w-5" strokeWidth={1.85} />
          </button>

          <div
            className="relative"
            onMouseEnter={openCartHover}
            onMouseLeave={scheduleCloseCartHover}
          >
            <button
              type="button"
              onClick={() => {
                setCartHovered(false);
                onCartClick?.();
              }}
              aria-label={
                effectiveCartCount > 0
                  ? `Open cart (${effectiveCartCount} items)`
                  : "Open cart"
              }
              title="Cart"
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 hover:bg-surface-soft active:scale-95"
            >
              <ShoppingCart className="h-5 w-5" strokeWidth={1.85} />
              <AnimatePresence mode="popLayout">
                {effectiveCartCount > 0 && (
                  <motion.span
                    key={effectiveCartCount}
                    initial={{ scale: 0.72, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.72, opacity: 0 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rausch px-1 text-[11px] font-bold leading-none tabular-nums text-white"
                  >
                    {effectiveCartCount > 99 ? "99+" : effectiveCartCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            {/* Hover Review Items Popover */}
            <AnimatePresence>
              {cartHovered && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute right-0 top-full z-50 hidden pt-2 md:block"
                >
                  <div className="relative w-[360px] rounded-[14px] border border-hairline bg-canvas shadow-airbnb">
                    {/* Top caret pointing to Cart icon */}
                    <div
                      aria-hidden="true"
                      className="absolute -top-[7px] right-4 h-3 w-3 rotate-45 border-l border-t border-hairline bg-canvas"
                    />

                    {storeItems.length === 0 ? (
                      <div className="p-5 text-center">
                        <p className="text-[14px] font-semibold text-ink">
                          Your cart is empty
                        </p>
                        <p className="mt-0.5 text-[12px] text-muted">
                          Add items to review them here.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between border-b border-hairline-soft px-4 py-3">
                          <h3 className="font-display text-[15px] font-bold tracking-[-0.01em] text-ink">
                            Review Items
                          </h3>
                          <span className="text-[12px] font-medium tabular-nums text-muted">
                            {effectiveCartCount}{" "}
                            {effectiveCartCount === 1 ? "item" : "items"}
                          </span>
                        </div>

                        <div className="max-h-[260px] divide-y divide-hairline-soft overflow-y-auto px-4">
                          {storeItems.map((item) => {
                            const maxAllowed = Math.min(
                              item.product.stock_qty,
                              MAX_QTY_PER_SKU
                            );
                            const lineTotal =
                              item.product.price_inr * item.quantity;
                            const lineMrp =
                              Math.max(
                                item.product.mrp_inr,
                                item.product.price_inr
                              ) * item.quantity;

                            return (
                              <div
                                key={item.product.id}
                                className="flex items-center justify-between gap-3 py-3"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-hairline-soft bg-surface-soft">
                                    {item.product.image_urls[0] && (
                                      <Image
                                        src={item.product.image_urls[0]}
                                        alt={item.product.title}
                                        fill
                                        sizes="48px"
                                        className="object-cover"
                                      />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="line-clamp-2 text-[13px] font-medium leading-[1.3] text-ink">
                                      {item.product.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-muted">
                                      {item.product.unit}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-col items-end gap-1">
                                  <div className="inline-flex h-7 items-center rounded-sm border border-hairline bg-canvas text-rausch">
                                    <button
                                      type="button"
                                      aria-label={`Decrease ${item.product.title}`}
                                      onClick={() =>
                                        decrementItem(item.product.id)
                                      }
                                      className="flex h-7 w-7 items-center justify-center transition-colors hover:bg-surface-soft"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="min-w-[20px] text-center text-[12px] font-bold tabular-nums text-ink">
                                      {item.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Increase ${item.product.title}`}
                                      disabled={item.quantity >= maxAllowed}
                                      onClick={() => addItem(item.product)}
                                      className="flex h-7 w-7 items-center justify-center transition-colors hover:bg-surface-soft disabled:opacity-40"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>

                                  <div className="flex items-baseline gap-1.5 text-[12px] tabular-nums">
                                    {lineMrp > lineTotal && (
                                      <span className="text-[11px] text-muted line-through">
                                        ₹{lineMrp}
                                      </span>
                                    )}
                                    <span className="font-bold text-ink">
                                      ₹{lineTotal}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="border-t border-hairline-soft p-3">
                          <button
                            type="button"
                            onClick={() => {
                              setCartHovered(false);
                              onCartClick?.();
                            }}
                            className="flex w-full items-center justify-between rounded-[10px] bg-rausch px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-rausch-active"
                          >
                            <div className="flex items-center gap-2 tabular-nums">
                              <span>
                                {effectiveCartCount}{" "}
                                {effectiveCartCount === 1 ? "item" : "items"} | ₹
                                {cartSubtotal}
                              </span>
                              {cartSavings > 0 && (
                                <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                                  ₹{cartSavings} SAVED
                                </span>
                              )}
                            </div>
                            <span className="font-bold">View Cart</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Mobile compact search + location bar */}
      <div className="space-y-2 px-4 pb-3 md:hidden">
        <button
          type="button"
          onClick={onLocationClick}
          className="flex w-full items-center justify-between gap-2 text-left text-[13px]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-1 font-semibold tabular-nums text-ink">
            {!isPortal && (
              <Zap
                className="h-3.5 w-3.5 shrink-0 fill-rausch text-rausch"
                strokeWidth={2}
                aria-hidden="true"
              />
            )}
            <span className="shrink-0">
              {isPortal
                ? effectiveLocationLabel
                : effectiveHasLocation
                  ? `Delivery in ${effectiveEta} mins · `
                  : "Delivery in minutes · "}
            </span>
            {!isPortal && (
              <span className="truncate font-normal text-muted">
                {effectiveLocationLabel}
              </span>
            )}
          </span>
          {!isPortal && <ChevronDown className="h-4 w-4 shrink-0 text-ink" />}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch();
          }}
          className="flex h-10 items-center gap-2 rounded-sm border border-hairline bg-surface-soft px-3"
        >
          <Search className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
          <div className="relative flex flex-1 items-center">
            {!searchQuery && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center gap-1 overflow-hidden text-[14px] text-muted select-none"
              >
                <span>Search for</span>
                <AnimatePresence mode="wait">
                  <motion.span
                    key={currentSuggestion}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: "easeOut" }}
                    className="font-medium text-ink"
                  >
                    &ldquo;{currentSuggestion}&rdquo;
                  </motion.span>
                </AnimatePresence>
              </div>
            )}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              aria-label="Search products"
              className="relative z-10 w-full bg-transparent text-[14px] text-ink focus:outline-none"
            />
          </div>
        </form>
      </div>
    </header>
  );
}
