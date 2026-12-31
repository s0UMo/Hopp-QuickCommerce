"use client";

import * as React from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import type { ProductItem } from "@hopp/shared";
import { PRODUCT_CATEGORIES } from "@hopp/shared";
import { TopNav, Button, Modal, Skeleton, Footer } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  CategoryTileGrid,
  CATEGORY_TILES,
  type CategoryTile,
} from "@/components/storefront/CategoryTileGrid";
import { ProductCard } from "@/components/storefront/ProductCard";
import { ProductShelf } from "@/components/storefront/ProductShelf";
import { PromoBannerCarousel } from "@/components/storefront/PromoBannerCarousel";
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

const ALL_TILE: CategoryTile = {
  id: "all",
  label: "All Essentials",
  hoppCategory: "All",
  localImage: "/categories/fruits-vegetables.png",
};

/**
 * Arranges products so consecutive items do not share the same brand
 * whenever multiple brands are available.
 */
function interleaveByBrand(list: ProductItem[]): ProductItem[] {
  const buckets = new Map<string, ProductItem[]>();
  for (const item of list) {
    const key = (item.brand || "generic").trim().toLowerCase();
    const arr = buckets.get(key) ?? [];
    arr.push(item);
    buckets.set(key, arr);
  }

  const result: ProductItem[] = [];
  let lastBrand = "";

  while (buckets.size > 0) {
    let chosenKey: string | null = null;
    let maxLen = -1;

    for (const [key, arr] of buckets.entries()) {
      if (key !== lastBrand && arr.length > maxLen) {
        maxLen = arr.length;
        chosenKey = key;
      }
    }

    if (!chosenKey) {
      chosenKey = buckets.keys().next().value ?? null;
    }
    if (!chosenKey) break;

    const arr = buckets.get(chosenKey)!;
    const nextItem = arr.shift()!;
    result.push(nextItem);
    lastBrand = chosenKey;

    if (arr.length === 0) {
      buckets.delete(chosenKey);
    }
  }

  return result;
}

export default function StorefrontPage() {
  const router = useRouter();
  const { user, session } = useAuth();
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);

  const [selectedTile, setSelectedTile] = React.useState<CategoryTile>(ALL_TILE);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [buyAgain, setBuyAgain] = React.useState<ProductItem[]>([]);
  const [recommended, setRecommended] = React.useState<ProductItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const [addressModalOpen, setAddressModalOpen] = React.useState(false);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  const catalogRef = React.useRef<HTMLElement | null>(null);

  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );

  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setSearchQuery(q);
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const trimmedSearch = searchQuery.trim();
        const params = new URLSearchParams();
        if (trimmedSearch) {
          params.set("q", trimmedSearch);
        } else {
          if (selectedTile.hoppCategory !== "All") {
            params.set("category", selectedTile.hoppCategory);
          }
          if (selectedTile.subCategory) {
            params.set("subCategory", selectedTile.subCategory);
          }
        }
        if (location.warehouse?.id) {
          params.set("warehouseId", location.warehouse.id);
        }

        const res = await fetch(
          `${getApiUrl()}/api/catalog/products?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Failed to load catalog");
        const data = (await res.json()) as { products?: ProductItem[] };
        setProducts(data.products ?? []);
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setFetchError("Unable to load products right now.");
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedTile, searchQuery, location.warehouse?.id]);

  const jumpToCategory = (tileId: string) => {
    if (tileId === "all") {
      setSelectedTile(ALL_TILE);
    } else {
      const found = CATEGORY_TILES.find((t) => t.id === tileId);
      if (found) setSelectedTile(found);
    }
    catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const inStockProducts = React.useMemo(
    () => interleaveByBrand(products.filter((p) => p.stock_qty > 0)),
    [products]
  );

  const showShelves = selectedTile.id === "all" && !searchQuery.trim();

  React.useEffect(() => {
    const token = session?.access_token;
    if (!user || !token || !showShelves) {
      if (!user) {
        setBuyAgain([]);
        setRecommended([]);
      }
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (location.warehouse?.id) {
      params.set("warehouseId", location.warehouse.id);
    }

    fetch(`${getApiUrl()}/api/catalog/recommendations?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            buyAgain?: ProductItem[];
            recommended?: ProductItem[];
          } | null
        ) => {
          if (!data) return;
          setBuyAgain(data.buyAgain ?? []);
          setRecommended(data.recommended ?? []);
        }
      )
      .catch(() => {
        // Non-blocking: storefront shelves remain visible without recommendations
      });

    return () => controller.abort();
  }, [user, session?.access_token, showShelves, location.warehouse?.id]);

  const shelfGroups = React.useMemo(() => {
    if (!showShelves) return [];
    return PRODUCT_CATEGORIES.map((cat) => ({
      category: cat,
      items: interleaveByBrand(inStockProducts.filter((p) => p.category === cat)),
    })).filter((g) => g.items.length > 0);
  }, [inStockProducts, showShelves]);

  const showSelectedLocation = Boolean(
    user && location.hasSelectedLocation && location.formatted_address
  );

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
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={() => {
          const trimmed = searchQuery.trim();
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

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-8 pt-5 sm:px-6 lg:px-10">
        {/* Hero Banner */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            transition={{ duration: 0.14 }}
            onClick={() => jumpToCategory("all")}
            aria-label="Stock up on daily essentials — Shop Now"
            className="block w-full overflow-hidden rounded-[20px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <Image
              src="/banners/hero-essentials.jpg"
              alt="Stock up on daily essentials — Get farm-fresh goodness and a range of exotic fruits, vegetables, eggs and more"
              width={1280}
              height={475}
              priority
              sizes="(max-width: 1440px) 100vw, 1360px"
              className="h-[190px] w-full object-cover object-[center_56%] sm:h-[260px] md:h-[320px] lg:h-[390px]"
            />
          </motion.button>
        </motion.section>

        {/* Auto-Scrolling Compact Promo Carousel */}
        <PromoBannerCarousel onSelectTile={jumpToCategory} />

        {/* Visual Category Tile Grid */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[20px] font-bold tracking-[-0.01em] text-ink">
              Shop by category
            </h2>
            {selectedTile.id !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedTile(ALL_TILE)}
                className="text-[13px] font-semibold text-rausch hover:underline"
              >
                Reset filter
              </button>
            )}
          </div>

          <CategoryTileGrid
            selectedTileId={selectedTile.id}
            onSelect={(tile) => {
              router.push(`/category/${tile.id}`);
            }}
          />
        </section>

        {/* Product Catalog Shelves / Filtered Grid */}
        <section
          ref={catalogRef}
          className="scroll-mt-24 space-y-10 border-t border-hairline-soft pt-8"
        >
          {fetchError ? (
            <div className="rounded-md border border-hairline bg-surface-soft p-8 text-center">
              <p className="text-[15px] font-medium text-ink">{fetchError}</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => setSearchQuery((q) => q)}
              >
                Retry
              </Button>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-[12px] border border-hairline p-3"
                >
                  <Skeleton className="aspect-square w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                  <div className="flex items-center justify-between pt-1">
                    <Skeleton className="h-5 w-12" />
                    <Skeleton className="h-9 w-16 rounded-sm" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-md border border-hairline bg-surface-soft p-10 text-center">
              <p className="text-[16px] font-semibold text-ink">
                No matching products
              </p>
              <p className="mt-1 text-[14px] text-muted">
                Try clearing your search or switching categories.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setSelectedTile(ALL_TILE);
                  setSearchQuery("");
                }}
              >
                Show all items
              </Button>
            </div>
          ) : showShelves ? (
            <>
              <ProductShelf
                title="Buy again"
                subtitle="Your frequent picks"
                products={buyAgain}
                etaMinutes={location.etaMinutes ?? 10}
                seeAllLabel="view orders"
                onSeeAll={() => router.push("/orders")}
              />
              <ProductShelf
                title="Recommended for you"
                subtitle="Based on your previous purchases"
                products={recommended}
                etaMinutes={location.etaMinutes ?? 10}
              />
              {shelfGroups.map((group) => (
                <ProductShelf
                  key={group.category}
                  title={group.category}
                  products={group.items}
                  etaMinutes={location.etaMinutes ?? 10}
                  onSeeAll={() => {
                    const tile =
                      CATEGORY_TILES.find(
                        (t) => t.hoppCategory === group.category
                      ) ?? CATEGORY_TILES[0]!;
                    router.push(`/category/${tile.id}`);
                  }}
                />
              ))}
            </>
          ) : (
            <div>
              <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-[21px] font-bold tracking-[-0.01em] text-ink">
                  {searchQuery.trim()
                    ? `Results for "${searchQuery.trim()}"`
                    : selectedTile.label}
                </h2>
                <span className="text-[13px] font-medium tabular-nums text-muted">
                  {inStockProducts.length} items
                </span>
              </div>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
              >
                {inStockProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    etaMinutes={location.etaMinutes ?? 10}
                  />
                ))}
              </motion.div>
            </div>
          )}
        </section>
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
