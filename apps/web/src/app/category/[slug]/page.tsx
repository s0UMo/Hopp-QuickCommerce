"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { sortInStockFirst, type ProductItem } from "@hopp/shared";
import { Button, Modal, Skeleton, TopNav } from "@/components/ui";
import { LoginPanel } from "@/components/auth/LoginPanel";
import { useAuth } from "@/components/auth/AuthProvider";
import { CATEGORY_TILES, type CategoryTile } from "@/components/storefront/CategoryTileGrid";
import { ProductCard } from "@/components/storefront/ProductCard";
import { AddressModal } from "@/components/storefront/AddressModal";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { FloatingCartBar } from "@/components/storefront/FloatingCartBar";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

type PriceFilter = "all" | "under-100" | "100-300" | "above-300";
type SortMode = "default" | "price-asc" | "price-desc" | "discount";

const ALL_ESSENTIALS_TILE: CategoryTile = {
  id: "all",
  label: "All Essentials",
  hoppCategory: "All",
  group: "grocery",
  localImage: "/categories/fruits-vegetables.png",
};

export default function CategorySubPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);

  const slug = params?.slug ?? "all";
  const activeTile =
    slug === "all"
      ? ALL_ESSENTIALS_TILE
      : CATEGORY_TILES.find((t) => t.id === slug) ?? ALL_ESSENTIALS_TILE;

  const sidebarTiles = React.useMemo(() => {
    if (slug === "all") return [ALL_ESSENTIALS_TILE, ...CATEGORY_TILES];
    return CATEGORY_TILES.filter((t) => t.group === activeTile.group);
  }, [slug, activeTile.group]);

  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedBrand, setSelectedBrand] = React.useState<string>("all");
  const [priceFilter, setPriceFilter] = React.useState<PriceFilter>("all");
  const [sortMode, setSortMode] = React.useState<SortMode>("default");

  const [addressModalOpen, setAddressModalOpen] = React.useState(false);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );

  React.useEffect(() => {
    setSelectedBrand("all");
    setPriceFilter("all");
    setSortMode("default");
  }, [slug]);

  React.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);

      const trimmedSearch = searchQuery.trim();
      const qp = new URLSearchParams();
      if (trimmedSearch) {
        qp.set("q", trimmedSearch);
      } else {
        if (activeTile.hoppCategory !== "All") {
          qp.set("category", activeTile.hoppCategory);
        }
        if (activeTile.subCategory) {
          qp.set("subCategory", activeTile.subCategory);
        }
      }
      if (location.warehouse?.id) {
        qp.set("warehouseId", location.warehouse.id);
      }

      fetch(`${getApiUrl()}/api/catalog/products?${qp.toString()}`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : { products: [] }))
        .then((d: { products?: ProductItem[] }) => {
          setProducts(d.products ?? []);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTile.hoppCategory, activeTile.subCategory, location.warehouse?.id, searchQuery]);

  const availableBrands = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([brand]) => brand);
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    let list = [...products];

    if (selectedBrand !== "all") {
      list = list.filter((p) => p.brand === selectedBrand);
    }

    if (priceFilter === "under-100") {
      list = list.filter((p) => p.price_inr < 100);
    } else if (priceFilter === "100-300") {
      list = list.filter((p) => p.price_inr >= 100 && p.price_inr <= 300);
    } else if (priceFilter === "above-300") {
      list = list.filter((p) => p.price_inr > 300);
    }

    if (sortMode === "price-asc") {
      list.sort((a, b) => a.price_inr - b.price_inr);
    } else if (sortMode === "price-desc") {
      list.sort((a, b) => b.price_inr - a.price_inr);
    } else if (sortMode === "discount") {
      list.sort((a, b) => {
        const da = a.mrp_inr > a.price_inr ? (a.mrp_inr - a.price_inr) / a.mrp_inr : 0;
        const db = b.mrp_inr > b.price_inr ? (b.mrp_inr - b.price_inr) / b.mrp_inr : 0;
        return db - da;
      });
    }

    return sortInStockFirst(list);
  }, [products, selectedBrand, priceFilter, sortMode]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav
        cartCount={totalCartQty}
        cartTotal={totalCartValue}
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

      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex flex-wrap items-center gap-1.5 text-[13px] text-muted"
        >
          <Link href="/" className="hover:text-ink hover:underline">
            Home
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span>{activeTile.hoppCategory === "All" ? "Grocery" : activeTile.hoppCategory}</span>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold text-ink">{activeTile.label}</span>
        </nav>

        {/* Mobile Category Strip */}
        <div className="mb-4 flex gap-2 overflow-x-auto pb-2 lg:hidden">
          {sidebarTiles.map((tile) => {
            const isActive = tile.id === activeTile.id;
            return (
              <Link
                key={tile.id}
                href={`/category/${tile.id}`}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97]",
                  isActive
                    ? "border-rausch bg-rausch/10 text-rausch"
                    : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                )}
              >
                <img
                  src={tile.localImage}
                  alt={tile.label}
                  className="h-5 w-5 rounded-full object-contain"
                />
                <span>{tile.label}</span>
              </Link>
            );
          })}
        </div>

        {/* 2-Column Split Layout: Left Category Sidebar + Right Product Grid */}
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          {/* Left Category Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-md border border-hairline bg-canvas">
              {sidebarTiles.map((tile) => {
                const isActive = tile.id === activeTile.id;
                return (
                  <Link
                    key={tile.id}
                    href={`/category/${tile.id}`}
                    className={cn(
                      "flex items-center gap-3 border-b border-hairline-soft px-3.5 py-3 text-[13px] transition-[background-color,color,transform] duration-150 active:scale-[0.99] last:border-b-0",
                      isActive
                        ? "bg-rausch/10 font-semibold text-rausch"
                        : "font-medium text-body hover:bg-surface-soft"
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-soft p-1">
                      <img
                        src={tile.localImage}
                        alt={tile.label}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <span className="line-clamp-2 leading-snug">{tile.label}</span>
                  </Link>
                );
              })}
            </div>
          </aside>

          {/* Right Main Content */}
          <main className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
                {searchQuery.trim()
                  ? `Search results for “${searchQuery.trim()}”`
                  : activeTile.label}
              </h1>
              <span className="text-[13px] tabular-nums text-muted">
                {loading ? "Loading..." : `${filteredProducts.length} products`}
              </span>
            </div>

            {/* Filter & Brand Pill Bar */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-hairline-soft pb-4">
              <span className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-hairline bg-canvas px-3 text-[13px] font-medium text-ink">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
              </span>

              <select
                aria-label="Sort products"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="h-9 rounded-sm border border-hairline bg-canvas px-3 text-[13px] font-medium text-ink focus:border-ink focus:outline-none"
              >
                <option value="default">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Biggest Discount</option>
              </select>

              <select
                aria-label="Filter by price"
                value={priceFilter}
                onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
                className="h-9 rounded-sm border border-hairline bg-canvas px-3 text-[13px] font-medium text-ink focus:border-ink focus:outline-none"
              >
                <option value="all">Price: All</option>
                <option value="under-100">Under ₹100</option>
                <option value="100-300">₹100 – ₹300</option>
                <option value="above-300">Above ₹300</option>
              </select>

              {availableBrands.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedBrand("all")}
                  className={cn(
                    "h-9 rounded-sm border px-3 text-[13px] font-medium transition-colors",
                    selectedBrand === "all"
                      ? "border-ink bg-ink text-canvas"
                      : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                  )}
                >
                  All Brands
                </button>
              )}

              {availableBrands.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() =>
                    setSelectedBrand((prev) => (prev === brand ? "all" : brand))
                  }
                  className={cn(
                    "h-9 rounded-sm border px-3 text-[13px] font-medium transition-colors",
                    selectedBrand === brand
                      ? "border-rausch bg-rausch/10 text-rausch"
                      : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                  )}
                >
                  {brand}
                </button>
              ))}
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-[260px] w-full rounded-[12px]" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="mt-6 rounded-md border border-hairline bg-surface-soft p-10 text-center">
                <p className="text-[16px] font-semibold text-ink">
                  No products match these filters
                </p>
                <p className="mt-1 text-[14px] text-muted">
                  Try clearing your brand or price filter to see all items in{" "}
                  {activeTile.label}.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSelectedBrand("all");
                    setPriceFilter("all");
                    setSortMode("default");
                    setSearchQuery("");
                  }}
                >
                  Reset filters
                </Button>
              </div>
            ) : (
              <motion.div
                key={activeTile.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5"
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
          </main>
        </div>
      </div>

      <AddressModal
        open={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onChangeLocation={() => {
          setCartOpen(false);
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
        title="Sign in to Hopp"
      >
        <LoginPanel onSuccess={() => setAuthModalOpen(false)} redirectTo={`/category/${slug}`} />
      </Modal>

      <FloatingCartBar
        onOpenCart={() => setCartOpen(true)}
        hidden={cartOpen || addressModalOpen || authModalOpen}
      />
      <SupportChatWidget />
    </div>
  );
}
