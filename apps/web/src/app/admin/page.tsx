"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Crosshair,
  IndianRupee,
  MapPin,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import {
  ORDER_STATUSES,
  USER_ROLES,
  type OrderStatus,
  type UserRole,
  type WarehouseInfo,
} from "@hopp/shared";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  Badge,
  Button,
  CountUp,
  Input,
  MetricCard,
  SegmentedTabs,
  Skeleton,
  TopNav,
} from "@/components/ui";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

const LeafletPinMap = dynamic(
  () => import("@/components/storefront/LeafletPinMap"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-60 w-full rounded-md" />,
  }
);

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

type AdminTab = "users" | "warehouses" | "products" | "orders" | "reviews";

interface AdminKpis {
  totalGmv: number;
  ordersToday: number;
  activeProducts: number;
  activeDeliveryAgents: number;
  lowStockAlerts: number;
}

interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  warehouse_id: string | null;
}

interface AdminProduct {
  id: string;
  title: string;
  brand: string;
  category: string;
  unit: string;
  price_inr: number;
  stock_qty: number;
}

interface AdminOrder {
  id: string;
  total_inr: number;
  payment_status: string;
  order_status: OrderStatus;
  created_at: string;
}

interface AdminReview {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  products?: { title?: string } | null;
  profiles?: { email?: string } | null;
}

interface TestModeState {
  enabled: boolean;
  activeOrdersCount: number;
  completedOrdersCount: number;
  lastEvent: string | null;
}

export default function AdminPortalPage() {
  const { session, profile } = useAuth();
  const [tab, setTab] = React.useState<AdminTab>("users");
  const [kpis, setKpis] = React.useState<AdminKpis | null>(null);
  const [users, setUsers] = React.useState<AdminUser[]>([]);
  const [warehouses, setWarehouses] = React.useState<WarehouseInfo[]>([]);
  const [products, setProducts] = React.useState<AdminProduct[]>([]);
  const [orders, setOrders] = React.useState<AdminOrder[]>([]);
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [testMode, setTestMode] = React.useState<TestModeState>({
    enabled: false,
    activeOrdersCount: 0,
    completedOrdersCount: 0,
    lastEvent: null,
  });
  const [togglingTestMode, setTogglingTestMode] = React.useState(false);

  const [newWh, setNewWh] = React.useState({
    name: "",
    address: "",
    lat: "12.9716",
    lng: "77.5946",
  });
  const [whSearch, setWhSearch] = React.useState("");
  const [whSuggestions, setWhSuggestions] = React.useState<NominatimResult[]>([]);
  const [whLocating, setWhLocating] = React.useState(false);

  React.useEffect(() => {
    if (tab !== "warehouses" || whSearch.trim().length < 3) {
      setWhSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(whSearch.trim())}&countrycodes=in&limit=5`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          setWhSuggestions((await res.json()) as NominatimResult[]);
        }
      } catch {
        setWhSuggestions([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [whSearch, tab]);

  const handleWarehouseMapMove = React.useCallback(
    async (nextLat: number, nextLng: number) => {
      setNewWh((s) => ({
        ...s,
        lat: nextLat.toFixed(6),
        lng: nextLng.toFixed(6),
      }));
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${nextLat}&lon=${nextLng}`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = (await res.json()) as { display_name?: string };
          if (data.display_name) {
            setNewWh((s) => ({ ...s, address: data.display_name! }));
          }
        }
      } catch {
        // Keep existing address if offline
      }
    },
    []
  );

  const handleWarehouseCurrentLocation = () => {
    if (!navigator.geolocation) return;
    setWhLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setWhLocating(false);
        void handleWarehouseMapMove(pos.coords.latitude, pos.coords.longitude);
      },
      () => setWhLocating(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const loadAll = React.useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    const headers = { Authorization: `Bearer ${session.access_token}` };
    try {
      const [kpiRes, uRes, wRes, pRes, oRes, rRes, tmRes] = await Promise.all([
        fetch(`${getApiUrl()}/api/admin/overview`, { headers }),
        fetch(`${getApiUrl()}/api/admin/users`, { headers }),
        fetch(`${getApiUrl()}/api/admin/warehouses`, { headers }),
        fetch(`${getApiUrl()}/api/admin/products`, { headers }),
        fetch(`${getApiUrl()}/api/admin/orders`, { headers }),
        fetch(`${getApiUrl()}/api/admin/reviews`, { headers }),
        fetch(`${getApiUrl()}/api/admin/test-mode`, { headers }),
      ]);

      if (kpiRes.ok) setKpis(((await kpiRes.json()) as { kpis: AdminKpis }).kpis);
      if (uRes.ok) setUsers(((await uRes.json()) as { users: AdminUser[] }).users);
      if (wRes.ok)
        setWarehouses(((await wRes.json()) as { warehouses: WarehouseInfo[] }).warehouses);
      if (pRes.ok)
        setProducts(((await pRes.json()) as { products: AdminProduct[] }).products);
      if (oRes.ok) setOrders(((await oRes.json()) as { orders: AdminOrder[] }).orders);
      if (rRes.ok) setReviews(((await rRes.json()) as { reviews: AdminReview[] }).reviews);
      if (tmRes.ok) setTestMode((await tmRes.json()) as TestModeState);
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  React.useEffect(() => {
    if (profile?.role === "admin") {
      loadAll();
    }
  }, [loadAll, profile?.role]);

  React.useEffect(() => {
    if (!testMode.enabled || !session?.access_token || profile?.role !== "admin") {
      return;
    }
    const headers = { Authorization: `Bearer ${session.access_token}` };
    const timer = setInterval(async () => {
      try {
        const [tmRes, oRes] = await Promise.all([
          fetch(`${getApiUrl()}/api/admin/test-mode`, { headers }),
          fetch(`${getApiUrl()}/api/admin/orders`, { headers }),
        ]);
        if (tmRes.ok) {
          setTestMode((await tmRes.json()) as TestModeState);
        }
        if (oRes.ok) {
          setOrders(((await oRes.json()) as { orders: AdminOrder[] }).orders);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 3500);

    return () => clearInterval(timer);
  }, [testMode.enabled, session?.access_token, profile?.role]);

  const handleToggleTestMode = async () => {
    if (!session?.access_token || togglingTestMode) return;
    setTogglingTestMode(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/admin/test-mode`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ enabled: !testMode.enabled }),
      });
      if (res.ok) {
        const next = (await res.json()) as TestModeState;
        setTestMode(next);
      }
    } finally {
      setTogglingTestMode(false);
    }
  };

  const handleRoleUpdate = async (
    userId: string,
    role: UserRole,
    warehouseId?: string | null
  ) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/admin/users/${userId}/role`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ role, warehouse_id: warehouseId ?? null }),
    });
    await loadAll();
  };

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/admin/warehouses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        name: newWh.name.trim(),
        address: newWh.address.trim(),
        lat: Number.parseFloat(newWh.lat),
        lng: Number.parseFloat(newWh.lng),
        is_active: true,
      }),
    });
    setNewWh({ name: "", address: "", lat: "12.9716", lng: "77.5946" });
    await loadAll();
  };

  const handleReindexRag = async () => {
    if (!session?.access_token) return;
    setStatusMessage("Re-indexing RAG embeddings...");
    const res = await fetch(`${getApiUrl()}/api/admin/products/reindex`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const data = (await res.json()) as { indexed?: number; error?: string };
    setStatusMessage(
      res.ok
        ? `Re-indexed ${data.indexed ?? 0} product embeddings.`
        : data.error ?? "Failed to re-index."
    );
  };

  const handleOrderOverride = async (orderId: string, order_status: OrderStatus) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/admin/orders/${orderId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ order_status }),
    });
    await loadAll();
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!session?.access_token) return;
    await fetch(`${getApiUrl()}/api/admin/reviews/${reviewId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  };

  return (
    <RoleGuard allowedRoles={["admin"]}>
      <div className="min-h-screen bg-canvas text-ink">
        <TopNav locationLabel="Admin Console" />

        <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
            <div>
              <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
                Admin console
              </h1>
              <p className="mt-1 text-[14px] text-muted">
                Platform metrics, role management, dark stores, and catalog moderation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {statusMessage && (
                <Badge variant="outline">{statusMessage}</Badge>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={testMode.enabled}
                disabled={togglingTestMode}
                onClick={() => void handleToggleTestMode()}
                className={cn(
                  "inline-flex items-center gap-3 rounded-full border px-3.5 py-2 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-60",
                  testMode.enabled
                    ? "border-ink bg-surface-soft"
                    : "border-hairline bg-canvas hover:border-border-strong"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150",
                    testMode.enabled ? "bg-rausch" : "bg-border-strong"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-canvas transition-transform duration-150",
                      testMode.enabled ? "translate-x-4" : "translate-x-0.5"
                    )}
                  />
                </span>
                <span className="leading-tight">
                  <span className="block text-[13px] font-semibold text-ink">
                    Test Mode{" "}
                    <span
                      className={cn(
                        "ml-1 text-[11px] font-bold",
                        testMode.enabled ? "text-rausch" : "text-muted"
                      )}
                    >
                      {testMode.enabled ? "ON" : "OFF"}
                    </span>
                  </span>
                  <span className="block text-[11px] tabular-nums text-muted">
                    {testMode.enabled
                      ? testMode.lastEvent ||
                        `${testMode.activeOrdersCount} active · Auto-pack & deliver`
                      : "Auto-pack & deliver orders"}
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Untitled UI KPI Metric Strip */}
          {loading || !kpis ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-md" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MetricCard
                label="Total GMV"
                value={<CountUp to={kpis.totalGmv} prefix="₹" />}
                icon={<IndianRupee className="h-4 w-4" strokeWidth={1.75} />}
              />
              <MetricCard
                label="Orders today"
                value={<CountUp to={kpis.ordersToday} />}
                icon={<ShoppingBag className="h-4 w-4" strokeWidth={1.75} />}
              />
              <MetricCard
                label="Active products"
                value={<CountUp to={kpis.activeProducts} />}
                icon={<Package className="h-4 w-4" strokeWidth={1.75} />}
              />
              <MetricCard
                label="Delivery agents"
                value={<CountUp to={kpis.activeDeliveryAgents} />}
                icon={<Truck className="h-4 w-4" strokeWidth={1.75} />}
              />
              <MetricCard
                label="Low stock alerts"
                value={<CountUp to={kpis.lowStockAlerts} />}
                tone={kpis.lowStockAlerts > 0 ? "rausch" : "default"}
                icon={<AlertTriangle className="h-4 w-4" strokeWidth={1.75} />}
              />
            </div>
          )}

          {/* Untitled UI Segmented Tabs */}
          <div className="mt-6">
            <SegmentedTabs
              value={tab}
              onChange={(next) => setTab(next)}
              items={[
                { id: "users", label: "Users & Roles", count: users.length },
                { id: "warehouses", label: "Warehouses", count: warehouses.length },
                { id: "products", label: "Catalog & RAG", count: products.length },
                { id: "orders", label: "Orders", count: orders.length },
                { id: "reviews", label: "Reviews", count: reviews.length },
              ]}
            />
          </div>

          <div className="mt-6">
            {tab === "users" && (
              <div className="overflow-x-auto border-y border-hairline">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-hairline bg-surface-soft text-[12px] font-semibold uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-3 py-3">User</th>
                      <th className="px-3 py-3">Role</th>
                      <th className="px-3 py-3">Warehouse</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-3">
                          <div className="font-medium text-ink">
                            {u.full_name || "Hopp User"}
                          </div>
                          <div className="text-[12px] text-muted">{u.email}</div>
                        </td>
                        <td className="px-3 py-3">
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u.id,
                                e.target.value as UserRole,
                                u.warehouse_id
                              )
                            }
                            className="h-9 rounded-xs border border-hairline bg-canvas px-2 text-[13px]"
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          {u.role === "warehouse" ? (
                            <select
                              value={u.warehouse_id ?? ""}
                              onChange={(e) =>
                                handleRoleUpdate(
                                  u.id,
                                  u.role,
                                  e.target.value || null
                                )
                              }
                              className="h-9 rounded-xs border border-hairline bg-canvas px-2 text-[13px]"
                            >
                              <option value="">Default warehouse</option>
                              {warehouses.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[13px] text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "warehouses" && (
              <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
                <div className="divide-y divide-hairline border-y border-hairline">
                  {warehouses.map((w) => (
                    <div key={w.id} className="py-4">
                      <div className="font-semibold text-ink">{w.name}</div>
                      <div className="text-[13px] text-muted">{w.address}</div>
                      <div className="mt-1 text-[12px] tabular-nums text-muted">
                        {w.lat.toFixed(4)}, {w.lng.toFixed(4)}
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleCreateWarehouse}
                  className="space-y-4 rounded-md border border-hairline p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-semibold text-ink">
                      Add dark store
                    </h3>
                    <button
                      type="button"
                      onClick={handleWarehouseCurrentLocation}
                      disabled={whLocating}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-hairline px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-surface-soft disabled:opacity-50"
                    >
                      <Crosshair className="h-3.5 w-3.5 text-rausch" />
                      {whLocating ? "Locating..." : "Current location"}
                    </button>
                  </div>

                  {/* Map Location Search */}
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted"
                      strokeWidth={1.75}
                    />
                    <input
                      type="text"
                      value={whSearch}
                      onChange={(e) => setWhSearch(e.target.value)}
                      placeholder="Search area or city to place pin..."
                      className="h-10 w-full rounded-sm border border-hairline bg-surface-soft pl-9 pr-3 text-[13px] text-ink placeholder:text-muted focus:border-ink focus:bg-canvas focus:outline-none"
                    />
                    {whSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-11 z-[1000] max-h-44 overflow-y-auto rounded-md border border-hairline bg-canvas shadow-airbnb">
                        {whSuggestions.map((s) => (
                          <button
                            key={s.place_id}
                            type="button"
                            onClick={() => {
                              setNewWh((prev) => ({
                                ...prev,
                                lat: Number.parseFloat(s.lat).toFixed(6),
                                lng: Number.parseFloat(s.lon).toFixed(6),
                                address: s.display_name,
                              }));
                              setWhSuggestions([]);
                              setWhSearch("");
                            }}
                            className="flex w-full items-start gap-2 border-b border-hairline-soft px-3 py-2 text-left text-[12px] text-body hover:bg-surface-soft"
                          >
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rausch" />
                            <span className="line-clamp-2">{s.display_name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Interactive Center-Pin Map */}
                  <div className="relative">
                    <LeafletPinMap
                      lat={Number.parseFloat(newWh.lat) || 12.9716}
                      lng={Number.parseFloat(newWh.lng) || 77.5946}
                      onChange={(nextLat, nextLng) => {
                        void handleWarehouseMapMove(nextLat, nextLng);
                      }}
                      className="h-56"
                    />
                    <div className="pointer-events-none absolute left-1/2 top-2 z-[500] -translate-x-1/2 rounded-sm bg-ink/90 px-2.5 py-1 text-[11px] font-medium text-canvas">
                      Move map to set warehouse pin
                    </div>
                  </div>

                  <Input
                    label="Warehouse name"
                    placeholder="Hopp Dark Store — HSR Layout"
                    value={newWh.name}
                    onChange={(e) =>
                      setNewWh((s) => ({ ...s, name: e.target.value }))
                    }
                    required
                  />
                  <Input
                    label="Address"
                    placeholder="27th Main Rd, HSR Layout, Bengaluru"
                    value={newWh.address}
                    onChange={(e) =>
                      setNewWh((s) => ({ ...s, address: e.target.value }))
                    }
                    required
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Latitude"
                      value={newWh.lat}
                      onChange={(e) =>
                        setNewWh((s) => ({ ...s, lat: e.target.value }))
                      }
                      className="tabular-nums"
                      required
                    />
                    <Input
                      label="Longitude"
                      value={newWh.lng}
                      onChange={(e) =>
                        setNewWh((s) => ({ ...s, lng: e.target.value }))
                      }
                      className="tabular-nums"
                      required
                    />
                  </div>
                  <Button type="submit" variant="primary" size="sm">
                    Create warehouse
                  </Button>
                </form>
              </div>
            )}

            {tab === "products" && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleReindexRag}
                  >
                    <RefreshCw className="mr-1.5 h-4 w-4" strokeWidth={1.75} />
                    Re-index all RAG embeddings
                  </Button>
                </div>
                <div className="overflow-x-auto border-y border-hairline">
                  <table className="w-full text-left text-[14px]">
                    <thead className="border-b border-hairline bg-surface-soft text-[12px] font-semibold uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-3">Product</th>
                        <th className="px-3 py-3">Category</th>
                        <th className="px-3 py-3">Price</th>
                        <th className="px-3 py-3">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline-soft">
                      {products.slice(0, 60).map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-3 font-medium text-ink">
                            {p.title}{" "}
                            <span className="text-[12px] text-muted">
                              ({p.unit})
                            </span>
                          </td>
                          <td className="px-3 py-3 text-muted">{p.category}</td>
                          <td className="px-3 py-3 tabular-nums">
                            ₹{p.price_inr}
                          </td>
                          <td className="px-3 py-3 tabular-nums">
                            {p.stock_qty}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "orders" && (
              <div className="overflow-x-auto border-y border-hairline">
                <table className="w-full text-left text-[14px]">
                  <thead className="border-b border-hairline bg-surface-soft text-[12px] font-semibold uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-3 py-3">Order</th>
                      <th className="px-3 py-3">Payment</th>
                      <th className="px-3 py-3">Total</th>
                      <th className="px-3 py-3">Status override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline-soft">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-3 font-medium tabular-nums">
                          #{o.id.slice(0, 8)}
                        </td>
                        <td className="px-3 py-3">{o.payment_status}</td>
                        <td className="px-3 py-3 tabular-nums">
                          ₹{o.total_inr}
                        </td>
                        <td className="px-3 py-3">
                          <select
                            value={o.order_status}
                            onChange={(e) =>
                              handleOrderOverride(
                                o.id,
                                e.target.value as OrderStatus
                              )
                            }
                            className="h-9 rounded-xs border border-hairline bg-canvas px-2 text-[13px]"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "reviews" && (
              <div className="divide-y divide-hairline border-y border-hairline">
                {reviews.length === 0 ? (
                  <p className="py-6 text-[14px] text-muted">
                    No customer reviews yet.
                  </p>
                ) : (
                  reviews.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-4 py-4"
                    >
                      <div>
                        <div className="text-[14px] font-semibold text-ink">
                          {r.products?.title ?? "Product"} ·{" "}
                          <span className="tabular-nums">{r.rating}/5</span>
                        </div>
                        <div className="text-[12px] text-muted">
                          {r.profiles?.email ?? "Customer"}
                        </div>
                        {r.comment && (
                          <p className="mt-1 text-[13px] text-body">
                            {r.comment}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label="Delete review"
                        onClick={() => handleDeleteReview(r.id)}
                        className="p-2 text-muted hover:text-error"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </RoleGuard>
  );
}
