"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, Package, RotateCcw, XCircle } from "lucide-react";
import { MAX_QTY_PER_SKU, type OrderStatus, type ProductItem } from "@hopp/shared";
import { Badge, Button, Skeleton, TopNav } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";

interface OrderListItem {
  id: string;
  order_status: OrderStatus;
  payment_status: string;
  total_inr: number;
  created_at: string;
  warehouses?: { name?: string } | null;
  order_items?: Array<{
    id: string;
    product_id?: string;
    title_snapshot: string;
    quantity: number;
  }>;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  packing: "Packing",
  ready_for_pickup: "Ready for pickup",
  picked_up: "Picked up",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export default function OrdersListPage() {
  const router = useRouter();
  const { user, session, loading: authLoading } = useAuth();
  const addItem = useCartStore((s) => s.addItem);
  const [orders, setOrders] = React.useState<OrderListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [reorderingId, setReorderingId] = React.useState<string | null>(null);

  const handleReorder = async (
    e: React.MouseEvent,
    order: OrderListItem
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const orderItems = order.order_items ?? [];
    if (orderItems.length === 0 || reorderingId) return;
    setReorderingId(order.id);
    try {
      const results = await Promise.all(
        orderItems
          .filter((item) => Boolean(item.product_id))
          .map(async (item) => {
            const res = await fetch(
              `${getApiUrl()}/api/catalog/products/${encodeURIComponent(
                item.product_id!
              )}`
            );
            if (!res.ok) return null;
            const data = (await res.json()) as { product?: ProductItem };
            return data.product
              ? { product: data.product, quantity: item.quantity }
              : null;
          })
      );

      let addedAny = false;
      for (const entry of results) {
        if (!entry || entry.product.stock_qty <= 0) continue;
        const count = Math.min(
          entry.quantity,
          entry.product.stock_qty,
          MAX_QTY_PER_SKU
        );
        for (let i = 0; i < count; i += 1) {
          addItem(entry.product);
        }
        addedAny = true;
      }

      if (addedAny) {
        router.push("/");
      }
    } finally {
      setReorderingId(null);
    }
  };

  React.useEffect(() => {
    if (authLoading) return;
    if (!session?.access_token) {
      setLoading(false);
      return;
    }

    fetch(`${getApiUrl()}/api/orders`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((r) => r.json())
      .then((d: { orders?: OrderListItem[] }) => {
        setOrders(d.orders ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [authLoading, session?.access_token]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopNav locationLabel="Order history" />

      <main className="mx-auto max-w-[960px] px-4 py-8 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-[14px] font-medium text-ink hover:underline"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Back to storefront
        </Link>

        <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
          Your orders
        </h1>

        {loading || authLoading ? (
          <div className="mt-6 space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : !user ? (
          <div className="mt-6 rounded-md border border-hairline bg-surface-soft p-10 text-center">
            <p className="text-[15px] font-medium text-ink">
              Sign in to view your orders and live delivery tracking.
            </p>
            <Link href="/login" className="mt-4 inline-block">
              <Button variant="primary" size="sm">
                Sign in
              </Button>
            </Link>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-6 rounded-md border border-hairline bg-surface-soft p-10 text-center">
            <Package className="mx-auto h-9 w-9 text-muted" strokeWidth={1.5} />
            <p className="mt-3 text-[16px] font-semibold text-ink">
              No orders yet
            </p>
            <p className="mt-1 text-[14px] text-muted">
              Your recent deliveries will appear here.
            </p>
            <Link href="/" className="mt-4 inline-block">
              <Button variant="primary" size="sm">
                Start shopping
              </Button>
            </Link>
          </div>
        ) : (
          <div className="mt-6 divide-y divide-hairline border-y border-hairline">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="flex items-center justify-between gap-4 py-5 transition-colors hover:bg-surface-soft"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[15px] font-semibold tabular-nums text-ink">
                      Order #{order.id.slice(0, 8)}
                    </span>
                    <Badge
                      variant={
                        order.order_status === "delivered" ||
                        order.order_status === "cancelled"
                          ? "outline"
                          : "rausch"
                      }
                    >
                      {STATUS_LABELS[order.order_status]}
                    </Badge>
                    {order.order_status === "cancelled" && (
                      <XCircle className="h-4 w-4 text-error" />
                    )}
                  </div>
                  <p className="truncate text-[13px] text-muted">
                    {order.order_items
                      ?.map((i) => `${i.title_snapshot} × ${i.quantity}`)
                      .join(", ")}
                  </p>
                  <p className="text-[12px] text-muted">
                    {new Date(order.created_at).toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {order.order_items && order.order_items.length > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={reorderingId === order.id}
                      onClick={(e) => handleReorder(e, order)}
                      className="gap-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                      {reorderingId === order.id ? "Adding..." : "Reorder"}
                    </Button>
                  )}
                  <span className="text-[16px] font-semibold tabular-nums text-ink">
                    ₹{order.total_inr}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
