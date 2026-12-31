"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  HelpCircle,
  KeyRound,
  MapPin,
  MessageSquare,
  Package,
  Receipt,
  ShoppingBag,
  Star,
  User,
  Wallet,
} from "lucide-react";
import type { OrderStatus, ProductItem } from "@hopp/shared";
import { Badge, Button, HoppLogo, Skeleton, TopNav } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { AddressModal } from "@/components/storefront/AddressModal";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

const OrderTrackingMap = dynamic(
  () => import("@/components/orders/OrderTrackingMap"),
  {
    ssr: false,
    loading: () => <Skeleton className="h-72 w-full" />,
  }
);

const TRACKING_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: "placed", label: "Placed" },
  { key: "packing", label: "Packing" },
  { key: "ready_for_pickup", label: "Ready for pickup" },
  { key: "picked_up", label: "Picked up" },
  { key: "out_for_delivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

interface OrderDetail {
  id: string;
  warehouse_id: string;
  order_status: OrderStatus;
  payment_status: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  subtotal_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  delivery_otp: string | null;
  agent_lat: number | null;
  agent_lng: number | null;
  created_at: string;
  address_snapshot: {
    label?: string;
    formatted_address?: string;
    lat?: number;
    lng?: number;
  };
  warehouses?: {
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
  } | null;
  order_items?: Array<{
    id: string;
    product_id: string;
    title_snapshot: string;
    price_inr: number;
    quantity: number;
    products?: { image_urls?: string[] } | null;
  }>;
}

export default function OrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orderId = params?.id ?? "";
  const { user, profile, session, loading: authLoading, signOut } = useAuth();
  const [balanceInr, setBalanceInr] = React.useState<number>(0);
  const [walletLoading, setWalletLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);
  const addItem = useCartStore((s) => s.addItem);

  const [order, setOrder] = React.useState<OrderDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState(false);

  const [cartOpen, setCartOpen] = React.useState(false);
  const [addressModalOpen, setAddressModalOpen] = React.useState(false);

  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );

  React.useEffect(() => {
    if (authLoading || !orderId) return;
    if (!session?.access_token) {
      setLoading(false);
      setWalletLoading(false);
      return;
    }

    fetch(`${getApiUrl()}/api/wallet`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { balance_inr?: number } | null) => {
        if (d && typeof d.balance_inr === "number") {
          setBalanceInr(d.balance_inr);
        }
      })
      .catch(() => {})
      .finally(() => setWalletLoading(false));

    fetch(`${getApiUrl()}/api/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("Unable to load order");
        return (await r.json()) as { order: OrderDetail };
      })
      .then((d) => setOrder(d.order))
      .catch(() => setError("Order not found or access denied."))
      .finally(() => setLoading(false));
  }, [authLoading, orderId, session?.access_token]);

  // Subscribe to Supabase Realtime updates on this order row
  React.useEffect(() => {
    if (!orderId || !isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`order-${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        (payload) => {
          const updated = payload.new as Partial<OrderDetail>;
          setOrder((prev) => (prev ? { ...prev, ...updated } : prev));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [orderId]);

  const currentStepIdx = order
    ? TRACKING_STEPS.findIndex((s) => s.key === order.order_status)
    : 0;

  const totalOrderQty = (order?.order_items ?? []).reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const handleCopyOrderId = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(`#${order.id.slice(0, 8).toUpperCase()}`);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleOrderAgain = () => {
    if (!order) return;
    for (const item of order.order_items ?? []) {
      const syntheticProduct: ProductItem = {
        id: item.product_id,
        warehouse_id: order.warehouse_id,
        sku: item.product_id,
        title: item.title_snapshot,
        brand: "Hopp",
        category: "Instant Food",
        description: item.title_snapshot,
        unit: "1 unit",
        price_inr: item.price_inr,
        mrp_inr: item.price_inr,
        stock_qty: 50,
        image_urls: item.products?.image_urls ?? [],
        source_platform: "reorder",
        metadata: {},
        is_active: true,
      };
      for (let q = 0; q < item.quantity; q++) {
        addItem(syntheticProduct);
      }
    }
    setCartOpen(true);
  };

  const handleDownloadInvoice = async () => {
    if (!order) return;

    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const loadImageAsJpeg = (url: string): Promise<string | null> =>
      new Promise((resolve) => {
        const attempt = (src: string, fallback?: string) => {
          const img = new window.Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            try {
              const canvas = document.createElement("canvas");
              canvas.width = 160;
              canvas.height = 160;
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                resolve(null);
                return;
              }
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, 160, 160);
              const scale = Math.min(
                144 / img.naturalWidth,
                144 / img.naturalHeight
              );
              const w = img.naturalWidth * scale;
              const h = img.naturalHeight * scale;
              ctx.drawImage(img, (160 - w) / 2, (160 - h) / 2, w, h);
              resolve(canvas.toDataURL("image/jpeg", 0.85));
            } catch {
              if (fallback) attempt(fallback);
              else resolve(null);
            }
          };
          img.onerror = () => {
            if (fallback) attempt(fallback);
            else resolve(null);
          };
          img.src = src;
        };
        attempt(
          url,
          `/_next/image?url=${encodeURIComponent(url)}&w=256&q=75`
        );
      });

    const lineItems = order.order_items ?? [];
    const logoPng = await new Promise<string | null>((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 1240;
          canvas.height = 476;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, 1240, 476);
          resolve(canvas.toDataURL("image/png"));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = "/Hopp-Logo.svg";
    });
    const thumbs = await Promise.all(
      lineItems.map((item) => {
        const url = item.products?.image_urls?.[0];
        return url ? loadImageAsJpeg(url) : Promise.resolve(null);
      })
    );

    const invoiceNo = `HOPP-${order.id.slice(0, 8).toUpperCase()}`;
    const orderDate = new Date(order.created_at).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const paymentMode = order.razorpay_payment_id?.startsWith("wallet_")
      ? "Hopp Wallet"
      : order.razorpay_payment_id
        ? "Razorpay (Online)"
        : order.payment_status === "paid"
          ? "Online Payment"
          : `Razorpay (${order.payment_status.toUpperCase()})`;

    const warehouseName = order.warehouses?.name || "Hopp Dark Store";
    const warehouseAddress =
      order.warehouses?.address || "Fulfillment Center, Hopp";

    const customerName =
      profile?.fullName || user?.email?.split("@")[0] || "Hopp Customer";
    const customerContact = user?.email || "";
    const customerAddress = [
      order.address_snapshot?.label ? `[${order.address_snapshot.label}]` : "",
      order.address_snapshot?.formatted_address || "Address not specified",
    ]
      .filter(Boolean)
      .join(" ");

    const left = 14;
    const right = 196;
    const pageBottom = 276;
    const colImg = 24;
    const colTitle = 42;
    const colQty = 138;
    const colUnit = 168;
    const colAmt = right - 3;
    const totalQty = lineItems.reduce((sum, i) => sum + i.quantity, 0);

    const drawFooter = (pageNo: number, pageCount: number) => {
      doc.setPage(pageNo);
      doc.setDrawColor(221, 221, 221);
      doc.line(left, 284, right, 284);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(106, 106, 106);
      doc.text("Thank you for ordering with Hopp.", left, 289);
      doc.text(
        `Invoice ${invoiceNo}  |  Page ${pageNo} of ${pageCount}`,
        right,
        289,
        { align: "right" }
      );
    };

    const drawTableHeader = (yy: number) => {
      doc.setFillColor(247, 247, 247);
      doc.setDrawColor(221, 221, 221);
      doc.roundedRect(left, yy, right - left, 9, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(34, 34, 34);
      doc.text("#", left + 4, yy + 5.8, { align: "center" });
      doc.text("ITEM", colImg, yy + 5.8);
      doc.text("QTY", colQty, yy + 5.8, { align: "center" });
      doc.text("UNIT PRICE", colUnit, yy + 5.8, { align: "right" });
      doc.text("AMOUNT", colAmt, yy + 5.8, { align: "right" });
      return yy + 12;
    };

    // Brand header band
    doc.setFillColor(255, 56, 92);
    doc.rect(0, 0, 210, 4, "F");

    let y = 22;
    if (logoPng) {
      doc.addImage(logoPng, "PNG", left, 10.5, 34, 13.05);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(28);
      doc.setTextColor(255, 56, 92);
      doc.text("Hopp", left, y);
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(106, 106, 106);
    doc.text("Groceries & daily essentials in minutes", left, y + 6);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(34, 34, 34);
    doc.text("TAX INVOICE", right, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(106, 106, 106);
    doc.text(invoiceNo, right, y + 6, { align: "right" });

    // Meta strip
    y += 13;
    doc.setFillColor(247, 247, 247);
    doc.setDrawColor(221, 221, 221);
    doc.roundedRect(left, y, right - left, 16, 2, 2, "FD");
    const metaW = (right - left) / 3;
    const metaItems: Array<[string, string]> = [
      ["ORDER ID", `#${order.id.slice(0, 8).toUpperCase()}`],
      ["ORDER DATE", orderDate],
      ["PAYMENT", paymentMode],
    ];
    metaItems.forEach(([label, value], i) => {
      const x = left + 5 + i * metaW;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(106, 106, 106);
      doc.text(label, x, y + 6);
      doc.setFontSize(10);
      doc.setTextColor(34, 34, 34);
      doc.text(value, x, y + 12);
    });

    // Address cards
    y += 22;
    const cardW = (right - left - 6) / 2;
    const whLines = doc.splitTextToSize(warehouseAddress, cardW - 10) as string[];
    const custLines = doc.splitTextToSize(
      customerContact ? `${customerContact}\n${customerAddress}` : customerAddress,
      cardW - 10
    ) as string[];
    const cardH = Math.max(whLines.length, custLines.length) * 4.4 + 18;

    const drawAddressCard = (
      x: number,
      heading: string,
      name: string,
      lines: string[]
    ) => {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(221, 221, 221);
      doc.roundedRect(x, y, cardW, cardH, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(106, 106, 106);
      doc.text(heading, x + 5, y + 6);
      doc.setFontSize(10);
      doc.setTextColor(34, 34, 34);
      doc.text(name, x + 5, y + 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(63, 63, 63);
      doc.text(lines, x + 5, y + 17);
    };
    drawAddressCard(left, "DISPATCHED FROM", warehouseName, whLines);
    drawAddressCard(left + cardW + 6, "BILLED & DELIVERED TO", customerName, custLines);

    // Items table
    y += cardH + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(34, 34, 34);
    doc.text(
      `Items (${totalQty} ${totalQty === 1 ? "unit" : "units"})`,
      left,
      y
    );
    y += 3;
    y = drawTableHeader(y);

    lineItems.forEach((item, idx) => {
      const titleLines = doc.splitTextToSize(
        item.title_snapshot,
        colQty - colTitle - 10
      ) as string[];
      const rowH = Math.max(18, titleLines.length * 4.4 + 8);

      if (y + rowH > pageBottom) {
        doc.addPage();
        y = drawTableHeader(18);
      }

      const rowMid = y + rowH / 2;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(106, 106, 106);
      doc.text(String(idx + 1), left + 4, rowMid + 1, { align: "center" });

      // Thumbnail
      doc.setDrawColor(235, 235, 235);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(colImg, y + 1.5, 14, 14, 1.5, 1.5, "FD");
      const thumb = thumbs[idx];
      if (thumb) {
        try {
          doc.addImage(thumb, "JPEG", colImg + 0.7, y + 2.2, 12.6, 12.6);
        } catch {
          // skip broken image
        }
      } else {
        doc.setFontSize(6.5);
        doc.setTextColor(180, 180, 180);
        doc.text("NO IMG", colImg + 7, y + 9.2, { align: "center" });
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(34, 34, 34);
      const titleY = rowMid - ((titleLines.length - 1) * 4.4) / 2 + 1;
      doc.text(titleLines, colTitle, titleY);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(34, 34, 34);
      doc.text(String(item.quantity), colQty, rowMid + 1, { align: "center" });
      doc.text(`Rs. ${item.price_inr.toLocaleString("en-IN")}`, colUnit, rowMid + 1, {
        align: "right",
      });
      doc.setFont("helvetica", "bold");
      doc.text(
        `Rs. ${(item.price_inr * item.quantity).toLocaleString("en-IN")}`,
        colAmt,
        rowMid + 1,
        { align: "right" }
      );

      y += rowH;
      doc.setDrawColor(235, 235, 235);
      doc.line(left, y, right, y);
    });

    // Totals section
    y += 8;
    if (y + 46 > pageBottom) {
      doc.addPage();
      y = 20;
    }

    // Payment box (left)
    doc.setFillColor(247, 247, 247);
    doc.setDrawColor(221, 221, 221);
    doc.roundedRect(left, y, 84, 28, 2, 2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(106, 106, 106);
    doc.text("PAYMENT DETAILS", left + 5, y + 6);
    doc.setFontSize(10);
    doc.setTextColor(34, 34, 34);
    doc.text(paymentMode, left + 5, y + 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(106, 106, 106);
    const statusText = `Status: ${order.payment_status.toUpperCase()}${
      order.razorpay_payment_id ? `\nRef: ${order.razorpay_payment_id}` : ""
    }`;
    doc.text(doc.splitTextToSize(statusText, 74) as string[], left + 5, y + 17);

    // Bill summary (right)
    const sumLeft = 122;
    const sumRight = right - 3;
    const summaryRow = (
      label: string,
      value: string,
      yy: number,
      green = false
    ) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(63, 63, 63);
      doc.text(label, sumLeft, yy);
      if (green) doc.setTextColor(5, 150, 105);
      doc.setFont("helvetica", green ? "bold" : "normal");
      doc.text(value, sumRight, yy, { align: "right" });
    };
    summaryRow(
      "Item Total",
      `Rs. ${order.subtotal_inr.toLocaleString("en-IN")}`,
      y + 4
    );
    summaryRow(
      "Delivery Fee",
      order.delivery_fee_inr === 0 ? "FREE" : `Rs. ${order.delivery_fee_inr}`,
      y + 11,
      order.delivery_fee_inr === 0
    );
    summaryRow("Handling Fee", "FREE", y + 18, true);

    doc.setFillColor(34, 34, 34);
    doc.roundedRect(sumLeft - 4, y + 23, right - sumLeft + 4, 11, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text("Final Price", sumLeft, y + 30.2);
    doc.text(
      `Rs. ${order.total_inr.toLocaleString("en-IN")}`,
      sumRight,
      y + 30.2,
      { align: "right" }
    );

    const pageCount = doc.getNumberOfPages();
    for (let p = 1; p <= pageCount; p += 1) drawFooter(p, pageCount);

    doc.save(`hopp-invoice-${order.id.slice(0, 8)}.pdf`);
  };

  return (
    <div className="min-h-screen bg-surface-soft text-ink">
      <TopNav
        cartCount={totalCartQty}
        cartTotal={totalCartValue}
        isSignedIn={Boolean(user)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLocationClick={() => setAddressModalOpen(true)}
        onCartClick={() => setCartOpen(true)}
        onAccountClick={() => router.push(user ? "/account" : "/login")}
      />

      <main className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8">
        {loading || authLoading ? (
          <div className="rounded-lg border border-hairline bg-canvas p-8">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="mt-4 h-64 w-full" />
          </div>
        ) : error || !order ? (
          <div className="rounded-lg border border-hairline bg-canvas p-10 text-center">
            <p className="text-[16px] font-semibold text-ink">
              {error ?? "Sign in to view this order."}
            </p>
            <Link href="/account" className="mt-4 inline-block">
              <Button variant="secondary" size="sm">
                Back to account
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-lg border border-hairline bg-canvas shadow-airbnb md:grid-cols-[310px_1fr]">
            {/* Left Sidebar (matching Account / Order History split window) */}
            <aside className="flex flex-col justify-between border-b border-hairline bg-canvas md:border-b-0 md:border-r">
              <div>
                <div className="flex items-center gap-3.5 px-5 pt-6 pb-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rausch/10 text-rausch">
                    <User className="h-6 w-6" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-[17px] font-bold text-ink">
                      {profile?.fullName || "Hopp Customer"}
                    </h2>
                    <p className="truncate text-[13px] text-muted">{user?.email}</p>
                  </div>
                </div>

                <div className="mx-4 mb-4 rounded-md border border-hairline bg-surface-soft">
                  <Link
                    href="/account?tab=wallet"
                    className="flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors hover:bg-surface-strong"
                  >
                    <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink">
                      <Wallet className="h-4 w-4 text-rausch" strokeWidth={1.75} />
                      Hopp Cash &amp; Wallet
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted" />
                  </Link>
                  <div className="flex items-center justify-between border-t border-dashed border-hairline px-3.5 py-3">
                    <div className="text-[13px] text-body">
                      Available Balance:{" "}
                      <span className="font-bold tabular-nums text-ink">
                        {walletLoading ? "..." : `₹${balanceInr.toFixed(0)}`}
                      </span>
                    </div>
                  </div>
                </div>

                <nav aria-label="Account sections" className="divide-y divide-hairline-soft border-t border-hairline-soft">
                  {[
                    { href: "/account?tab=orders", label: "Orders", active: true, icon: <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> },
                    { href: "/account?tab=support", label: "Customer Support", active: false, icon: <MessageSquare className="h-4 w-4" strokeWidth={1.75} /> },
                    { href: "/account?tab=addresses", label: "Saved Addresses", active: false, icon: <MapPin className="h-4 w-4" strokeWidth={1.75} /> },
                    { href: "/account?tab=profile", label: "Profile", active: false, icon: <User className="h-4 w-4" strokeWidth={1.75} /> },
                  ].map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={cn(
                        "flex w-full items-center gap-3 px-5 py-3.5 text-left text-[14px] transition-colors",
                        item.active
                          ? "bg-surface-strong font-semibold text-ink"
                          : "font-medium text-body hover:bg-surface-soft"
                      )}
                    >
                      <span className={item.active ? "text-ink" : "text-muted"}>
                        {item.icon}
                      </span>
                      {item.label}
                    </Link>
                  ))}
                </nav>
              </div>

              <div className="flex flex-col items-center gap-4 border-t border-hairline-soft px-5 py-6">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    await signOut();
                    router.push("/");
                  }}
                  className="border-rausch px-6 text-rausch hover:bg-rausch/5"
                >
                  Log Out
                </Button>
                <div className="opacity-60">
                  <HoppLogo href="/" />
                </div>
              </div>
            </aside>

            {/* Right Panel: Order Details */}
            <section className="flex min-h-[560px] flex-col bg-canvas">
              {/* Sub-Header */}
              <div className="flex items-center justify-between border-b border-hairline-soft px-6 py-4">
                <div className="flex items-center gap-3">
                  <Link
                    href="/account"
                    aria-label="Back to orders"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline text-ink transition-colors hover:bg-surface-soft"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={2} />
                  </Link>
                  <div>
                    <h1 className="text-[15px] font-bold tabular-nums text-ink">
                      Order #{order.id.slice(0, 8).toUpperCase()}
                    </h1>
                    <p className="text-[12px] tabular-nums text-muted">
                      {totalOrderQty} {totalOrderQty === 1 ? "item" : "items"}
                    </p>
                  </div>
                </div>

                <Link
                  href="/account?tab=support"
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3.5 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:bg-surface-soft"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-rausch" />
                  Get Help
                </Link>
              </div>

            <div className="divide-y divide-hairline-soft">
              {/* Status + Items Section */}
              <div className="px-6 py-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-4">
                  <div className="flex items-center gap-3">
                    {order.order_status === "delivered" ? (
                      <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-emerald-50 text-emerald-600">
                        <Check className="h-5 w-5" strokeWidth={2.5} />
                      </div>
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-rausch/10 text-rausch">
                        <Package className="h-5 w-5" strokeWidth={1.75} />
                      </div>
                    )}
                    <div>
                      <div className="text-[17px] font-bold text-ink">
                        {TRACKING_STEPS.find((s) => s.key === order.order_status)?.label ??
                          order.order_status}
                      </div>
                    </div>
                  </div>

                  {order.delivery_otp && order.order_status !== "delivered" && (
                    <div className="flex items-center gap-2.5 rounded-sm border border-hairline bg-surface-soft px-3 py-2">
                      <KeyRound className="h-4 w-4 text-rausch" strokeWidth={1.75} />
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Delivery OTP
                        </div>
                        <div className="text-[15px] font-bold tracking-[0.15em] tabular-nums text-ink">
                          {order.delivery_otp}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Tracking Steps & Map for Active Orders */}
                {order.order_status !== "delivered" && order.order_status !== "cancelled" && (
                  <div className="space-y-4 border-b border-hairline-soft py-4">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {TRACKING_STEPS.map((step, idx) => {
                        const completed = idx <= currentStepIdx;
                        return (
                          <div
                            key={step.key}
                            className={cn(
                              "border-t-2 pt-2",
                              completed ? "border-rausch" : "border-hairline"
                            )}
                          >
                            <span
                              className={cn(
                                "block text-[11px] font-medium",
                                completed ? "font-semibold text-ink" : "text-muted"
                              )}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <OrderTrackingMap
                      warehouseLat={order.warehouses?.lat ?? 12.9784}
                      warehouseLng={order.warehouses?.lng ?? 77.6408}
                      warehouseName={order.warehouses?.name}
                      customerLat={order.address_snapshot?.lat ?? 12.9784}
                      customerLng={order.address_snapshot?.lng ?? 77.6408}
                      agentLat={order.agent_lat}
                      agentLng={order.agent_lng}
                    />
                  </div>
                )}

                {/* Items in Order */}
                <div className="pt-4">
                  <div className="mb-3 text-[14px] font-bold text-ink">
                    {totalOrderQty} {totalOrderQty === 1 ? "item" : "items"} in order
                  </div>
                  <div className="divide-y divide-hairline-soft">
                    {(order.order_items ?? []).map((item) => {
                      const thumb = item.products?.image_urls?.[0];
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Link
                              href={`/products/${item.product_id}`}
                              className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-hairline-soft bg-surface-soft"
                            >
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={item.title_snapshot}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Package className="h-5 w-5 text-muted" />
                              )}
                            </Link>
                            <div className="min-w-0">
                              <Link
                                href={`/products/${item.product_id}`}
                                className="line-clamp-2 text-[13px] font-medium text-ink hover:underline"
                              >
                                {item.title_snapshot}
                              </Link>
                              <div className="mt-0.5 text-[12px] tabular-nums text-muted">
                                {item.quantity} {item.quantity === 1 ? "pc" : "pcs"} · ₹{item.price_inr} each
                              </div>
                              {order.order_status === "delivered" && (
                                <Link
                                  href={`/products/${item.product_id}`}
                                  className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-rausch hover:underline"
                                >
                                  <Star className="h-3 w-3" />
                                  Rate &amp; review
                                </Link>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 text-right tabular-nums">
                            <div className="text-[14px] font-bold text-ink">
                              ₹{item.price_inr * item.quantity}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bill Summary Section */}
              <div className="px-6 py-5">
                <div className="mb-3 flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-ink" strokeWidth={1.75} />
                  <h2 className="text-[15px] font-bold text-ink">Bill Summary</h2>
                </div>

                <div className="space-y-2.5 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-muted">Item Total</span>
                    <span className="font-medium tabular-nums text-ink">
                      ₹{order.subtotal_inr}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Delivery Fee</span>
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-[12px] text-muted line-through">₹35</span>
                      {order.delivery_fee_inr === 0 ? (
                        <span className="font-bold text-emerald-600">FREE</span>
                      ) : (
                        <span className="font-medium text-ink">
                          ₹{order.delivery_fee_inr}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Handling Fee</span>
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span className="text-[12px] text-muted line-through">₹10</span>
                      <span className="font-bold text-emerald-600">FREE</span>
                    </div>
                  </div>
                  <div className="flex justify-between border-t border-hairline-soft pt-2.5 text-[15px]">
                    <span className="font-bold text-ink">Total Bill</span>
                    <span className="font-bold tabular-nums text-ink">
                      ₹{order.total_inr}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={handleDownloadInvoice}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-rausch/10 px-3.5 py-2 text-[12px] font-semibold text-rausch transition-colors hover:bg-rausch/15"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Invoice / Summary
                  </button>
                </div>
              </div>

              {/* Order Details Section */}
              <div className="px-6 py-5">
                <h2 className="mb-3 text-[15px] font-bold text-ink">Order Details</h2>
                <div className="space-y-3 text-[13px]">
                  <div>
                    <div className="text-[12px] text-muted">Order ID</div>
                    <div className="mt-0.5 flex items-center gap-2 font-medium tabular-nums text-ink">
                      <span>#{order.id.slice(0, 8).toUpperCase()}</span>
                      <button
                        type="button"
                        onClick={handleCopyOrderId}
                        aria-label="Copy Order ID"
                        className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
                      >
                        {copiedId ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] text-muted">Delivery Address</div>
                    <div className="mt-0.5 text-ink">
                      {order.address_snapshot?.formatted_address ?? "Saved address"}
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] text-muted">Order Placed at</div>
                    <div className="mt-0.5 tabular-nums text-ink">
                      {new Date(order.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] text-muted">Payment Status</div>
                    <div className="mt-0.5 capitalize text-ink">
                      {order.payment_status}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Order Again Bar */}
            <div className="mt-auto border-t border-hairline-soft bg-canvas px-6 py-4">
              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={handleOrderAgain}
              >
                Order Again
              </Button>
            </div>
            </section>
          </div>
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
          setCartOpen(false);
          setAddressModalOpen(true);
        }}
      />

      <SupportChatWidget />
    </div>
  );
}
