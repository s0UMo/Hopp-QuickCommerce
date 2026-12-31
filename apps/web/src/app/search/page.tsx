"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { sortInStockFirst, type ProductItem } from "@hopp/shared";
import { Button, Footer, Modal, Skeleton, TopNav } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { ProductCard } from "@/components/storefront/ProductCard";
import { FloatingCartBar } from "@/components/storefront/FloatingCartBar";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";

const LoginPanel = dynamic(
  () => import("@/components/auth/LoginPanel").then((m) => m.LoginPanel),
  { ssr: false }
);
const AddressModal = dynamic(
  () =>
    import("@/components/storefront/AddressModal").then((m) => m.AddressModal),
  { ssr: false }
);
const CartDrawer = dynamic(
  () => import("@/components/storefront/CartDrawer").then((m) => m.CartDrawer),
  { ssr: false }
);
const SupportChatWidget = dynamic(
  () =>
    import("@/components/chat/SupportChatWidget").then(
      (m) => m.SupportChatWidget
    ),
  { ssr: false }
);

type SortMode = "relevance" | "price-asc" | "price-desc" | "discount";

function SearchResultsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const { user } = useAuth();
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);

  const [queryInput, setQueryInput] = React.useState(initialQuery);
  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [selectedBrands, setSelectedBrands] = React.useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>(
    []
  );
  const [minPriceLimit, setMinPriceLimit] = React.useState<number>(0);
  const [maxPriceLimit, setMaxPriceLimit] = React.useState<number>(2000);
  const [sortMode, setSortMode] = React.useState<SortMode>("relevance");
  const [showAllBrands, setShowAllBrands] = React.useState(false);

  const [addressModalOpen, setAddressModalOpen] = React.useState(false);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  React.useEffect(() => {
    setQueryInput(initialQuery);
    setSelectedBrands([]);
    setSelectedCategories([]);
  }, [initialQuery]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const qp = new URLSearchParams();
    if (initialQuery.trim()) {
      qp.set("q", initialQuery.trim());
    }

    fetch(`${getApiUrl()}/api/catalog/products?${qp.toString()}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((d: { products?: ProductItem[] }) => {
        const list = d.products ?? [];
        setProducts(list);
        const highest = list.reduce(
          (max, p) => Math.max(max, Number(p.price_inr) || 0),
          500
        );
        setMinPriceLimit(0);
        setMaxPriceLimit(Math.ceil(highest / 50) * 50);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [initialQuery]);

  const ceilingPrice = React.useMemo(
    () =>
      Math.max(
        500,
        Math.ceil(
          products.reduce(
            (max, p) => Math.max(max, Number(p.price_inr) || 0),
            500
          ) / 50
        ) * 50
      ),
    [products]
  );

  const availableBrands = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (!p.brand) continue;
      counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([brand]) => brand);
  }, [products]);

  const availableCategories = React.useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    let list = products.filter((p) => {
      const price = Number(p.price_inr);
      if (price < minPriceLimit || price > maxPriceLimit) return false;
      if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) {
        return false;
      }
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(p.category)
      ) {
        return false;
      }
      return true;
    });

    if (sortMode === "price-asc") {
      list = [...list].sort((a, b) => a.price_inr - b.price_inr);
    } else if (sortMode === "price-desc") {
      list = [...list].sort((a, b) => b.price_inr - a.price_inr);
    } else if (sortMode === "discount") {
      list = [...list].sort((a, b) => {
        const discA =
          a.mrp_inr > a.price_inr ? (a.mrp_inr - a.price_inr) / a.mrp_inr : 0;
        const discB =
          b.mrp_inr > b.price_inr ? (b.mrp_inr - b.price_inr) / b.mrp_inr : 0;
        return discB - discA;
      });
    }
    return sortInStockFirst(list);
  }, [
    products,
    minPriceLimit,
    maxPriceLimit,
    selectedBrands,
    selectedCategories,
    sortMode,
  ]);

  const toggleBrand = (brand: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const clearFilters = () => {
    setSelectedBrands([]);
    setSelectedCategories([]);
    setMinPriceLimit(0);
    setMaxPriceLimit(ceilingPrice);
    setSortMode("relevance");
  };

  const hasActiveFilters =
    selectedBrands.length > 0 ||
    selectedCategories.length > 0 ||
    minPriceLimit > 0 ||
    maxPriceLimit < ceilingPrice ||
    sortMode !== "relevance";

  const minPercent = ceilingPrice > 0 ? Math.min(100, (minPriceLimit / ceilingPrice) * 100) : 0;
  const maxPercent = ceilingPrice > 0 ? Math.min(100, (maxPriceLimit / ceilingPrice) * 100) : 100;

  const showSelectedLocation = Boolean(
    user && location.hasSelectedLocation && location.formatted_address
  );
  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );

  const visibleBrands = showAllBrands
    ? availableBrands
    : availableBrands.slice(0, 6);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav
        locationLabel={
          showSelectedLocation ? location.formatted_address : "Select Location"
        }
        etaMinutes={location.etaMinutes ?? 10}
        hasSelectedLocation={showSelectedLocation}
        cartCount={totalCartQty}
        cartTotal={totalCartValue}
        isSignedIn={Boolean(user)}
        searchQuery={queryInput}
        onSearchChange={setQueryInput}
        onSearchSubmit={() => {
          const trimmed = queryInput.trim();
          router.push(
            trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search"
          );
        }}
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

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10">
        <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
          {/* Left Filter Sidebar */}
          <aside className="space-y-6 border-b border-hairline pb-6 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
            {/* Double-Sided Price Range Slider */}
            <div>
              <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wide text-ink">
                <span>Price</span>
              </div>
              <div className="mt-3 text-[13px] font-medium tabular-nums text-ink">
                ₹{minPriceLimit} – ₹{maxPriceLimit}
              </div>
              <div className="relative mt-4 flex h-6 items-center">
                <div className="h-1 w-full rounded-full bg-hairline" />
                <div
                  className="absolute h-1 rounded-full bg-rausch"
                  style={{
                    left: `${minPercent}%`,
                    width: `${Math.max(0, maxPercent - minPercent)}%`,
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={ceilingPrice}
                  step={10}
                  value={minPriceLimit}
                  onChange={(e) => {
                    const next = Math.min(
                      Number(e.target.value),
                      maxPriceLimit - 10
                    );
                    setMinPriceLimit(Math.max(0, next));
                  }}
                  aria-label="Minimum price"
                  className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-rausch [&::-moz-range-thumb]:shadow-airbnb [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-rausch [&::-webkit-slider-thumb]:shadow-airbnb"
                />
                <input
                  type="range"
                  min={0}
                  max={ceilingPrice}
                  step={10}
                  value={maxPriceLimit}
                  onChange={(e) => {
                    const next = Math.max(
                      Number(e.target.value),
                      minPriceLimit + 10
                    );
                    setMaxPriceLimit(Math.min(ceilingPrice, next));
                  }}
                  aria-label="Maximum price"
                  className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-rausch [&::-moz-range-thumb]:shadow-airbnb [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-rausch [&::-webkit-slider-thumb]:shadow-airbnb"
                />
              </div>
            </div>

            {/* Brand Checkboxes */}
            {availableBrands.length > 0 && (
              <div className="border-t border-hairline-soft pt-5">
                <div className="text-[12px] font-bold uppercase tracking-wide text-ink">
                  Brand
                </div>
                <div className="mt-3 space-y-2.5">
                  {visibleBrands.map((brand) => (
                    <label
                      key={brand}
                      className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink"
                    >
                      <input
                        type="checkbox"
                        checked={selectedBrands.includes(brand)}
                        onChange={() => toggleBrand(brand)}
                        className="h-4 w-4 rounded-xs border-hairline accent-rausch"
                      />
                      <span className="truncate">{brand}</span>
                    </label>
                  ))}
                </div>
                {availableBrands.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllBrands((v) => !v)}
                    className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-rausch hover:underline"
                  >
                    {showAllBrands ? (
                      <>
                        Show less <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        +{availableBrands.length - 6} more{" "}
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Category Checkboxes */}
            {availableCategories.length > 0 && (
              <div className="border-t border-hairline-soft pt-5">
                <div className="text-[12px] font-bold uppercase tracking-wide text-ink">
                  Category
                </div>
                <div className="mt-3 space-y-2.5">
                  {availableCategories.map((cat) => (
                    <label
                      key={cat}
                      className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink"
                    >
                      <input
                        type="checkbox"
                        checked={selectedCategories.includes(cat)}
                        onChange={() => toggleCategory(cat)}
                        className="h-4 w-4 rounded-xs border-hairline accent-rausch"
                      />
                      <span className="truncate">{cat}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {hasActiveFilters && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            )}
          </aside>

          {/* Right Results Grid */}
          <section className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-[20px] font-semibold text-ink">
                  {initialQuery.trim() ? (
                    <>
                      Showing results for{" "}
                      <span className="font-bold">&ldquo;{initialQuery.trim()}&rdquo;</span>
                    </>
                  ) : (
                    "All products"
                  )}
                </h1>
                {!loading && (
                  <p className="mt-0.5 text-[13px] tabular-nums text-muted">
                    {filteredProducts.length} items
                  </p>
                )}
              </div>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sort results"
                className="h-10 rounded-sm border border-hairline bg-canvas px-3 text-[13px] font-medium text-ink focus:border-ink focus:outline-none"
              >
                <option value="relevance">Sort: Relevance</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Discount: High to Low</option>
              </select>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="space-y-3 rounded-[12px] border border-hairline p-3"
                  >
                    <Skeleton className="aspect-square w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3.5 w-1/2" />
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-md border border-hairline bg-surface-soft p-12 text-center">
                <Search className="mx-auto h-8 w-8 text-muted" strokeWidth={1.5} />
                <p className="mt-3 text-[16px] font-semibold text-ink">
                  No matching items found
                </p>
                <p className="mt-1 text-[14px] text-muted">
                  Try another search term or reset your active filters.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  {hasActiveFilters && (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Reset filters
                    </Button>
                  )}
                  <Link href="/">
                    <Button variant="primary" size="sm">
                      Back to home
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
              >
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    etaMinutes={location.etaMinutes ?? 10}
                  />
                ))}
              </motion.div>
            )}
          </section>
        </div>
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
        hidden={cartOpen || addressModalOpen || authModalOpen}
      />
      <SupportChatWidget />
      <Footer />
    </div>
  );
}

export default function SearchPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-canvas p-8">
          <Skeleton className="h-12 w-full" />
        </div>
      }
    >
      <SearchResultsContent />
    </React.Suspense>
  );
}
