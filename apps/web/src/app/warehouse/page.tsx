"use client";

import * as React from "react";
import { Plus, Search, Trash2, Pencil, PackageCheck } from "lucide-react";
import { PRODUCT_CATEGORIES, type OrderStatus, type ProductItem } from "@hopp/shared";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge, Button, Input, Modal, Skeleton, TopNav } from "@/components/ui";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

interface WarehouseOrder {
  id: string;
  order_status: OrderStatus;
  total_inr: number;
  created_at: string;
  address_snapshot: { formatted_address?: string; label?: string };
  warehouses?: { id?: string; name?: string } | null;
  order_items?: Array<{ id: string; title_snapshot: string; quantity: number }>;
}

export default function WarehousePortalPage() {
  const { session, profile } = useAuth();
  const [products, setProducts] = React.useState<ProductItem[]>([]);
  const [orders, setOrders] = React.useState<WarehouseOrder[]>([]);
  const [warehouseId, setWarehouseId] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [productModalOpen, setProductModalOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<ProductItem | null>(
    null
  );
  const [formState, setFormState] = React.useState({
    sku: "",
    title: "",
    brand: "",
    category: PRODUCT_CATEGORIES[0] as string,
    unit: "500 g",
    price_inr: "49",
    mrp_inr: "60",
    stock_qty: "25",
    description: "",
    imageBase64: "",
    imageContentType: "",
  });
  const [saving, setSaving] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError(null);
    try {
      const [invRes, ordRes] = await Promise.all([
        fetch(`${getApiUrl()}/api/warehouse/inventory`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
        fetch(`${getApiUrl()}/api/warehouse/orders`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
      ]);

      const invData = (await invRes.json()) as {
        products?: ProductItem[];
        warehouseId?: string;
        error?: string;
      };
      const ordData = (await ordRes.json()) as {
        orders?: WarehouseOrder[];
        error?: string;
      };

      if (!invRes.ok) throw new Error(invData.error ?? "Failed to load inventory");
      setProducts(invData.products ?? []);
      setWarehouseId(invData.warehouseId ?? null);
      setOrders(ordData.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load warehouse data");
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  React.useEffect(() => {
    if (profile?.role === "warehouse" || profile?.role === "admin") {
      loadData();
    }
  }, [loadData, profile?.role]);

  // Realtime subscription for incoming paid orders
  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel("warehouse-orders-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
        },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  const filteredProducts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }, [products, search]);

  const openAddModal = () => {
    setEditingProduct(null);
    setFormState({
      sku: `HOPP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      title: "",
      brand: "",
      category: PRODUCT_CATEGORIES[0],
      unit: "500 g",
      price_inr: "49",
      mrp_inr: "60",
      stock_qty: "25",
      description: "",
      imageBase64: "",
      imageContentType: "",
    });
    setProductModalOpen(true);
  };

  const openEditModal = (p: ProductItem) => {
    setEditingProduct(p);
    setFormState({
      sku: p.sku,
      title: p.title,
      brand: p.brand,
      category: p.category,
      unit: p.unit,
      price_inr: String(p.price_inr),
      mrp_inr: String(p.mrp_inr),
      stock_qty: String(p.stock_qty),
      description: p.description,
      imageBase64: "",
      imageContentType: "",
    });
    setProductModalOpen(true);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFormState((s) => ({
        ...s,
        imageBase64: typeof reader.result === "string" ? reader.result : "",
        imageContentType: file.type || "image/jpeg",
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        sku: formState.sku.trim(),
        title: formState.title.trim(),
        brand: formState.brand.trim(),
        category: formState.category,
        unit: formState.unit.trim(),
        price_inr: Number(formState.price_inr),
        mrp_inr: Number(formState.mrp_inr),
        stock_qty: Number(formState.stock_qty),
        description: formState.description.trim(),
        ...(formState.imageBase64
          ? {
              imageBase64: formState.imageBase64,
              imageContentType: formState.imageContentType,
            }
          : {}),
      };

      const url = editingProduct
        ? `${getApiUrl()}/api/warehouse/products/${editingProduct.id}`
        : `${getApiUrl()}/api/warehouse/products`;

      const res = await fetch(url, {
        method: editingProduct ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = (await res.json()) as { error?: string };
        throw new Error(errBody.error ?? "Failed to save product");
      }
      setProductModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  const handleStockChange = async (productId: string, nextStock: number) => {
    if (!session?.access_token) return;
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stock_qty: nextStock } : p))
    );
    await fetch(`${getApiUrl()}/api/warehouse/products/${productId}/stock`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ stock_qty: Math.max(0, nextStock) }),
    });
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/warehouse/products/${productId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setProducts((prev) => prev.filter((p) => p.id !== productId));
  };

  const handleOrderStatus = async (
    orderId: string,
    order_status: "packing" | "ready_for_pickup"
  ) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/warehouse/orders/${orderId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ order_status }),
    });
    await loadData();
  };

  return (
    <RoleGuard allowedRoles={["warehouse", "admin"]}>
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav locationLabel="Warehouse Operations" />

        <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline-soft pb-6">
            <div>
              <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
                Warehouse operations
              </h1>
              <p className="mt-1 text-[14px] tabular-nums text-muted">
                {products.length} SKUs ·{" "}
                {products.filter((p) => p.stock_qty < 10).length} items low on stock
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={openAddModal}>
              <Plus className="mr-1.5 h-4 w-4" strokeWidth={2} />
              Add product
            </Button>
          </div>

          {error && (
            <p className="mt-4 text-[14px] font-medium text-error">{error}</p>
          )}

          {loading ? (
            <div className="mt-8 grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
              <Skeleton className="h-96 w-full" />
              <Skeleton className="h-96 w-full" />
            </div>
          ) : (
            <div className="mt-8 grid gap-10 lg:grid-cols-[1.35fr_0.65fr]">
              {/* Left: Inventory Table */}
              <section>
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="text-[18px] font-semibold text-ink">
                    Inventory
                  </h2>
                  <div className="relative w-64">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter SKU or title..."
                      className="h-10 w-full rounded-sm border border-hairline bg-canvas pl-9 pr-3 text-[14px] text-ink focus:border-2 focus:border-ink focus:outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto border-y border-hairline">
                  <table className="w-full text-left text-[14px]">
                    <thead className="border-b border-hairline bg-surface-soft text-[12px] font-semibold uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-3">Product</th>
                        <th className="px-3 py-3">Price</th>
                        <th className="px-3 py-3">Stock</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-soft">
                      {filteredProducts.slice(0, 50).map((p) => {
                        const lowStock = p.stock_qty < 10;
                        return (
                          <tr key={p.id} className="hover:bg-surface-soft/50">
                            <td className="px-3 py-3">
                              <div className="font-medium text-ink">
                                {p.title}
                              </div>
                              <div className="text-[12px] text-muted">
                                {p.sku} · {p.unit}
                              </div>
                            </td>
                            <td className="px-3 py-3 tabular-nums font-medium">
                              ₹{p.price_inr}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={p.stock_qty}
                                  onChange={(e) =>
                                    handleStockChange(
                                      p.id,
                                      Number.parseInt(e.target.value || "0", 10)
                                    )
                                  }
                                  className={cn(
                                    "h-8 w-16 rounded-xs border px-2 text-[13px] tabular-nums",
                                    lowStock
                                      ? "border-error text-error font-semibold"
                                      : "border-hairline text-ink"
                                  )}
                                />
                                {lowStock && (
                                  <span className="text-[11px] font-semibold text-error">
                                    Low
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={`Edit ${p.title}`}
                                  onClick={() => openEditModal(p)}
                                  className="p-1.5 text-muted hover:text-ink"
                                >
                                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${p.title}`}
                                  onClick={() => handleDeleteProduct(p.id)}
                                  className="p-1.5 text-muted hover:text-error"
                                >
                                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Right: Live Order Fulfillment Queue */}
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold text-ink">
                    Fulfillment queue
                  </h2>
                  <Badge variant="outline">{orders.length} active</Badge>
                </div>

                {orders.length === 0 ? (
                  <div className="rounded-md border border-hairline bg-surface-soft p-8 text-center">
                    <PackageCheck
                      className="mx-auto h-8 w-8 text-muted"
                      strokeWidth={1.5}
                    />
                    <p className="mt-2 text-[14px] font-medium text-ink">
                      No pending orders to pack
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      Paid orders assigned to this warehouse appear here live.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-hairline border-y border-hairline">
                    {orders.map((order) => (
                      <div key={order.id} className="space-y-3 py-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[14px] font-semibold tabular-nums text-ink">
                            Order #{order.id.slice(0, 8)}
                          </span>
                          <Badge
                            variant={
                              order.order_status === "ready_for_pickup"
                                ? "outline"
                                : "rausch"
                            }
                          >
                            {order.order_status.replace(/_/g, " ")}
                          </Badge>
                        </div>
                        {order.warehouses?.name && (
                          <div className="text-[12px] font-medium text-muted">
                            {order.warehouses.name}
                          </div>
                        )}
                        <p className="text-[13px] text-muted">
                          {(order.order_items ?? [])
                            .map((i) => `${i.title_snapshot} × ${i.quantity}`)
                            .join(", ")}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[14px] font-semibold tabular-nums">
                            ₹{order.total_inr}
                          </span>
                          {order.order_status === "placed" && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                handleOrderStatus(order.id, "packing")
                              }
                            >
                              Start packing
                            </Button>
                          )}
                          {order.order_status === "packing" && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                handleOrderStatus(order.id, "ready_for_pickup")
                              }
                            >
                              Mark ready for pickup
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>

        <Modal
          open={productModalOpen}
          onClose={() => setProductModalOpen(false)}
          title={editingProduct ? "Edit product" : "Add product"}
        >
          <form onSubmit={handleSaveProduct} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="SKU"
                value={formState.sku}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, sku: e.target.value }))
                }
                required
              />
              <Input
                label="Brand"
                value={formState.brand}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, brand: e.target.value }))
                }
                required
              />
            </div>

            <Input
              label="Title"
              value={formState.title}
              onChange={(e) =>
                setFormState((s) => ({ ...s, title: e.target.value }))
              }
              required
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-muted">
                  Category
                </label>
                <select
                  value={formState.category}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, category: e.target.value }))
                  }
                  className="h-14 w-full rounded-sm border border-hairline bg-canvas px-3 text-[15px] text-ink focus:border-2 focus:border-ink focus:outline-none"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Pack unit"
                value={formState.unit}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, unit: e.target.value }))
                }
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Price (₹)"
                type="number"
                value={formState.price_inr}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, price_inr: e.target.value }))
                }
                required
              />
              <Input
                label="MRP (₹)"
                type="number"
                value={formState.mrp_inr}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, mrp_inr: e.target.value }))
                }
                required
              />
              <Input
                label="Stock qty"
                type="number"
                value={formState.stock_qty}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, stock_qty: e.target.value }))
                }
                required
              />
            </div>

            {!editingProduct && (
              <div>
                <label className="mb-1.5 block text-[14px] font-medium text-muted">
                  Product image (uploads to Cloudflare R2)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFile}
                  className="text-[13px] text-muted"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setProductModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? "Saving..." : "Save product"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </RoleGuard>
  );
}
