"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Trash2,
  User,
  Wallet,
  XCircle,
} from "lucide-react";
import type { OrderStatus, ProductItem } from "@hopp/shared";
import { Badge, Button, EmptyState, HoppLogo, Input, Modal, Skeleton, TopNav } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { LoginPanel } from "@/components/auth/LoginPanel";
import { AddressModal } from "@/components/storefront/AddressModal";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { useCartStore, type SelectedLocation } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

type AccountTab = "orders" | "wallet" | "support" | "addresses" | "profile";

interface OrderListItem {
  id: string;
  warehouse_id: string;
  order_status: OrderStatus;
  payment_status: string;
  total_inr: number;
  created_at: string;
  order_items?: Array<{
    id: string;
    product_id: string;
    title_snapshot: string;
    price_inr: number;
    quantity: number;
    products?: { image_urls?: string[] } | null;
  }>;
}

interface WalletTransaction {
  id: string;
  type: "credit" | "debit";
  amount_inr: number;
  title: string;
  reference_id: string | null;
  status: string;
  created_at: string;
}

interface SupportTicketItem {
  id: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  source: string;
  order_id: string | null;
  resolution_note?: string | null;
  refund_amount_inr?: number | null;
  created_at: string;
  orders?: {
    id: string;
    total_inr: number;
    order_status: string;
  } | null;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Order placed",
  packing: "Packing order",
  ready_for_pickup: "Ready for pickup",
  picked_up: "Picked up",
  out_for_delivery: "Out for delivery",
  delivered: "Order delivered",
  cancelled: "Cancelled",
};

const QUICK_TOPUP_AMOUNTS = [100, 200, 500, 1000] as const;

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function AccountPage() {
  const router = useRouter();
  const { user, profile, session, loading: authLoading, signOut, refreshProfile } = useAuth();
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);
  const savedAddresses = useCartStore((s) => s.savedAddresses);
  const setLocation = useCartStore((s) => s.setLocation);
  const removeSavedAddress = useCartStore((s) => s.removeSavedAddress);
  const addItem = useCartStore((s) => s.addItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const [activeTab, setActiveTab] = React.useState<AccountTab>("orders");

  React.useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (
      tabParam === "orders" ||
      tabParam === "wallet" ||
      tabParam === "support" ||
      tabParam === "addresses" ||
      tabParam === "profile"
    ) {
      setActiveTab(tabParam);
    }
  }, []);
  const [orders, setOrders] = React.useState<OrderListItem[]>([]);
  const [ordersLoading, setOrdersLoading] = React.useState(true);

  const [balanceInr, setBalanceInr] = React.useState<number>(0);
  const [transactions, setTransactions] = React.useState<WalletTransaction[]>([]);
  const [walletLoading, setWalletLoading] = React.useState(true);

  const [tickets, setTickets] = React.useState<SupportTicketItem[]>([]);
  const [ticketsLoading, setTicketsLoading] = React.useState(true);
  const [ticketSubject, setTicketSubject] = React.useState("");
  const [ticketDescription, setTicketDescription] = React.useState("");
  const [ticketCategory, setTicketCategory] = React.useState("delivery");
  const [ticketOrderId, setTicketOrderId] = React.useState("");
  const [ticketSubmitting, setTicketSubmitting] = React.useState(false);
  const [ticketError, setTicketError] = React.useState<string | null>(null);
  const [ticketSuccess, setTicketSuccess] = React.useState<string | null>(null);

  const [topupModalOpen, setTopupModalOpen] = React.useState(false);
  const [topupAmount, setTopupAmount] = React.useState<string>("500");
  const [topupSubmitting, setTopupSubmitting] = React.useState(false);
  const [topupError, setTopupError] = React.useState<string | null>(null);

  const [fullNameInput, setFullNameInput] = React.useState("");
  const [profileSaving, setProfileSaving] = React.useState(false);
  const [profileMessage, setProfileMessage] = React.useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const [addressModalOpen, setAddressModalOpen] = React.useState(false);
  const [editingAddress, setEditingAddress] = React.useState<SelectedLocation | null>(null);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [authModalOpen, setAuthModalOpen] = React.useState(false);

  const totalCartQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartValue = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );

  React.useEffect(() => {
    setFullNameInput(profile?.fullName ?? "");
  }, [profile?.fullName]);

  const fetchWallet = React.useCallback(async (token: string) => {
    setWalletLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/wallet`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          balance_inr?: number;
          transactions?: WalletTransaction[];
        };
        setBalanceInr(Number(data.balance_inr ?? 0));
        setTransactions(data.transactions ?? []);
      }
    } catch {
      // Keep default 0 balance if offline
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const fetchTickets = React.useCallback(async (token: string) => {
    setTicketsLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/tickets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { tickets?: SupportTicketItem[] };
        setTickets(data.tickets ?? []);
      }
    } catch {
      // Non-fatal
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (authLoading) return;
    if (!session?.access_token) {
      setOrdersLoading(false);
      setWalletLoading(false);
      setTicketsLoading(false);
      return;
    }

    const token = session.access_token;

    fetch(`${getApiUrl()}/api/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d: { orders?: OrderListItem[] }) => {
        setOrders(d.orders ?? []);
      })
      .catch(() => {})
      .finally(() => setOrdersLoading(false));

    fetchWallet(token);
    fetchTickets(token);
  }, [authLoading, session?.access_token, fetchWallet, fetchTickets]);

  React.useEffect(() => {
    if (activeTab === "support" && session?.access_token) {
      void fetchTickets(session.access_token);
    }
  }, [activeTab, session?.access_token, fetchTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) {
      setAuthModalOpen(true);
      return;
    }
    setTicketError(null);
    setTicketSuccess(null);
    setTicketSubmitting(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/tickets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          subject: ticketSubject.trim(),
          description: ticketDescription.trim(),
          category: ticketCategory,
          order_id: ticketOrderId || null,
        }),
      });
      const data = (await res.json()) as {
        ticket?: SupportTicketItem;
        error?: string;
      };
      if (!res.ok || !data.ticket) {
        setTicketError(data.error ?? "Unable to submit support ticket.");
        return;
      }
      setTickets((prev) => [data.ticket!, ...prev]);
      setTicketSubject("");
      setTicketDescription("");
      setTicketOrderId("");
      setTicketSuccess(
        `Ticket #${data.ticket.id.slice(0, 8).toUpperCase()} submitted.`
      );
    } catch {
      setTicketError("Unable to submit support ticket.");
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleOrderAgain = (order: OrderListItem) => {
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

  const handleAddBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token || !user) {
      setAuthModalOpen(true);
      return;
    }

    const parsedAmount = Number(topupAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 50 || parsedAmount > 10000) {
      setTopupError("Enter an amount between ₹50 and ₹10,000.");
      return;
    }

    setTopupError(null);
    setTopupSubmitting(true);

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setTopupError("Failed to load Razorpay checkout script.");
        setTopupSubmitting(false);
        return;
      }

      const createRes = await fetch(`${getApiUrl()}/api/wallet/topup/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ amount_inr: parsedAmount }),
      });

      const payload = (await createRes.json()) as {
        razorpayOrderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };

      if (!createRes.ok || !payload.razorpayOrderId) {
        setTopupError(payload.error ?? "Unable to start Razorpay top-up.");
        setTopupSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: payload.keyId ?? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: payload.amount,
        currency: payload.currency ?? "INR",
        name: "Hopp Wallet",
        description: `Add ₹${parsedAmount} to Hopp Cash`,
        order_id: payload.razorpayOrderId,
        prefill: {
          name: profile?.fullName ?? "Hopp Customer",
          email: user.email ?? "",
        },
        method: {
          card: true,
          upi: true,
          netbanking: false,
          wallet: false,
        },
        theme: { color: "#ff385c" },
        modal: {
          ondismiss: () => setTopupSubmitting(false),
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch(`${getApiUrl()}/api/wallet/topup/verify`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              amount_inr: parsedAmount,
              ...response,
            }),
          });

          const verifyData = (await verifyRes.json()) as {
            ok?: boolean;
            balance_inr?: number;
            error?: string;
          };

          if (!verifyRes.ok || !verifyData.ok) {
            setTopupError(verifyData.error ?? "Top-up verification failed.");
            setTopupSubmitting(false);
            return;
          }

          setTopupSubmitting(false);
          setTopupModalOpen(false);
          setActiveTab("wallet");
          await fetchWallet(session.access_token);
        },
      });

      rzp.open();
    } catch {
      setTopupError("Unable to complete wallet top-up.");
      setTopupSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) return;

    setProfileSaving(true);
    setProfileMessage(null);

    try {
      const res = await fetch(`${getApiUrl()}/api/auth/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ fullName: fullNameInput }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setProfileMessage(data.error ?? "Failed to update profile.");
      } else {
        await refreshProfile();
        setProfileMessage("Profile updated.");
      }
    } catch {
      setProfileMessage("Unable to reach server.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    router.push("/");
  };

  const navItems: Array<{ id: AccountTab; label: string; icon: React.ReactNode }> = [
    { id: "orders", label: "Orders", icon: <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> },
    { id: "support", label: "Customer Support", icon: <MessageSquare className="h-4 w-4" strokeWidth={1.75} /> },
    { id: "addresses", label: "Saved Addresses", icon: <MapPin className="h-4 w-4" strokeWidth={1.75} /> },
    { id: "profile", label: "Profile", icon: <User className="h-4 w-4" strokeWidth={1.75} /> },
  ];

  const tabTitles: Record<AccountTab, string> = {
    orders: "Orders",
    wallet: "Hopp Cash & Wallet",
    support: "Customer Support",
    addresses: "Saved Addresses",
    profile: "Profile",
  };

  return (
    <div className="min-h-screen bg-surface-soft text-ink">
      <TopNav
        cartCount={totalCartQty}
        cartTotal={totalCartValue}
        isSignedIn={Boolean(user)}
        onLocationClick={() => setAddressModalOpen(true)}
        onCartClick={() => setCartOpen(true)}
        onAccountClick={() => {
          if (!user) setAuthModalOpen(true);
        }}
      />

      <main className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8">
        {authLoading ? (
          <div className="rounded-lg border border-hairline bg-canvas p-8">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="mt-4 h-64 w-full" />
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-lg border border-hairline bg-canvas p-8 shadow-airbnb">
            <LoginPanel onSuccess={() => setAuthModalOpen(false)} redirectTo="/account" />
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-lg border border-hairline bg-canvas shadow-airbnb md:grid-cols-[310px_1fr]">
            {/* Left Sidebar */}
            <aside className="flex flex-col justify-between border-b border-hairline bg-canvas md:border-b-0 md:border-r">
              <div>
                {/* User Header */}
                <div className="flex items-center gap-3.5 px-5 pt-6 pb-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rausch/10 text-rausch">
                    <User className="h-6 w-6" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h1 className="truncate font-display text-[17px] font-bold text-ink">
                      {profile?.fullName || "Hopp Customer"}
                    </h1>
                    <p className="truncate text-[13px] text-muted">{user.email}</p>
                  </div>
                </div>

                {/* Hopp Cash & Wallet Summary Card */}
                <div className="mx-4 mb-4 rounded-md border border-hairline bg-surface-soft">
                  <button
                    type="button"
                    onClick={() => setActiveTab("wallet")}
                    className="flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors hover:bg-surface-strong"
                  >
                    <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink">
                      <Wallet className="h-4 w-4 text-rausch" strokeWidth={1.75} />
                      Hopp Cash &amp; Wallet
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted" />
                  </button>
                  <div className="flex items-center justify-between border-t border-dashed border-hairline px-3.5 py-3">
                    <div className="text-[13px] text-body">
                      Available Balance:{" "}
                      <span className="font-bold tabular-nums text-ink">
                        {walletLoading ? "..." : `₹${balanceInr.toFixed(0)}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sidebar Navigation */}
                <nav aria-label="Account sections" className="divide-y divide-hairline-soft border-t border-hairline-soft">
                  {navItems.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={cn(
                          "flex w-full items-center gap-3 px-5 py-3.5 text-left text-[14px] transition-colors",
                          isActive
                            ? "bg-surface-strong font-semibold text-ink"
                            : "font-medium text-body hover:bg-surface-soft"
                        )}
                      >
                        <span className={isActive ? "text-ink" : "text-muted"}>
                          {item.icon}
                        </span>
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Log Out & Brand Footer */}
              <div className="flex flex-col items-center gap-4 border-t border-hairline-soft px-5 py-6">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleLogout}
                  className="border-rausch px-6 text-rausch hover:bg-rausch/5"
                >
                  Log Out
                </Button>
                <div className="opacity-60">
                  <HoppLogo href="/" />
                </div>
              </div>
            </aside>

            {/* Right Panel */}
            <section className="flex min-h-[560px] flex-col bg-canvas md:h-[calc(100vh-140px)] md:max-h-[760px]">
              <div className="flex items-center justify-between border-b border-hairline-soft px-5 py-4 sm:px-7">
                <div className="flex items-center gap-2">
                  <Link
                    href="/"
                    aria-label="Back to storefront"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-surface-soft"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                  </Link>
                  <h2 className="font-display text-[17px] font-semibold text-ink">
                    {tabTitles[activeTab]}
                  </h2>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 sm:p-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                  >
                {/* ORDERS TAB */}
                {activeTab === "orders" && (
                  <div className="space-y-4">
                    {ordersLoading ? (
                      <>
                        <Skeleton className="h-32 w-full" />
                        <Skeleton className="h-32 w-full" />
                      </>
                    ) : orders.length === 0 ? (
                      <div className="rounded-md border border-hairline bg-surface-soft p-10 text-center">
                        <Package className="mx-auto h-9 w-9 text-muted" strokeWidth={1.5} />
                        <p className="mt-3 text-[16px] font-semibold text-ink">
                          No orders yet
                        </p>
                        <p className="mt-1 text-[14px] text-muted">
                          Your past and active deliveries will appear here.
                        </p>
                        <Link href="/" className="mt-4 inline-block">
                          <Button variant="primary" size="sm">
                            Start shopping
                          </Button>
                        </Link>
                      </div>
                    ) : (
                      orders.map((order) => (
                        <div
                          key={order.id}
                          className="overflow-hidden rounded-md border border-hairline bg-canvas"
                        >
                          <div className="p-4 sm:p-5">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[15px] font-semibold text-ink">
                                    {STATUS_LABELS[order.order_status]}
                                  </span>
                                  {order.order_status === "delivered" ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                  ) : order.order_status === "cancelled" ? (
                                    <XCircle className="h-4 w-4 text-error" />
                                  ) : (
                                    <Badge variant="rausch">Live</Badge>
                                  )}
                                </div>
                                <p className="mt-0.5 text-[12px] text-muted">
                                  Placed at{" "}
                                  {new Date(order.created_at).toLocaleString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                    hour: "numeric",
                                    minute: "2-digit",
                                  })}
                                </p>
                              </div>

                              <Link
                                href={`/orders/${order.id}`}
                                className="inline-flex items-center gap-1 text-[15px] font-bold tabular-nums text-ink hover:text-rausch"
                              >
                                ₹{order.total_inr}
                                <ChevronRight className="h-4 w-4 text-muted" />
                              </Link>
                            </div>

                            {/* Order item thumbnails */}
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {(order.order_items ?? []).slice(0, 5).map((item) => {
                                const thumb = item.products?.image_urls?.[0];
                                return (
                                  <div
                                    key={item.id}
                                    title={`${item.title_snapshot} × ${item.quantity}`}
                                    className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-sm border border-hairline-soft bg-surface-soft"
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
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOrderAgain(order)}
                            className="w-full border-t border-hairline-soft py-3 text-center text-[14px] font-semibold text-rausch transition-colors hover:bg-surface-soft"
                          >
                            Order Again
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* WALLET TAB */}
                {activeTab === "wallet" && (
                  <div className="space-y-6">
                    {/* Flat Ink Hero Wallet Card */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-md bg-ink p-6 text-canvas">
                      <div>
                        <p className="text-[13px] font-medium text-canvas/80">
                          Available Balance
                        </p>
                        <p className="mt-1 font-display text-[36px] font-bold leading-none tabular-nums">
                          ₹{balanceInr.toFixed(0)}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setTopupError(null);
                            setTopupModalOpen(true);
                          }}
                        >
                          Add Balance via Razorpay
                        </Button>
                        <img
                          src="/icons/hopp-cash.png"
                          alt="Hopp Cash"
                          className="h-14 w-14 shrink-0 object-contain select-none"
                        />
                      </div>
                    </div>

                    {/* 3-Column Wallet Benefits */}
                    <div className="grid grid-cols-3 gap-3 border-b border-hairline-soft pb-5 text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-soft text-rausch">
                          <Wallet className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <span className="text-[12px] font-medium text-body">
                          Easy &amp; Fast Payments
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-soft text-rausch">
                          <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <span className="text-[12px] font-medium text-body">
                          Instant Refunds
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-soft text-rausch">
                          <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <span className="text-[12px] font-medium text-body">
                          1-Tap Checkout
                        </span>
                      </div>
                    </div>

                    {/* Recent Transactions */}
                    <div>
                      <h3 className="text-[15px] font-semibold text-ink">
                        Recent Transactions
                      </h3>
                      {transactions.length === 0 ? (
                        <div className="mt-3 rounded-md border border-hairline bg-surface-soft p-6 text-center text-[13px] text-muted">
                          No wallet transactions yet. Add balance via Razorpay for instant 1-tap orders.
                        </div>
                      ) : (
                        <div className="mt-3 divide-y divide-hairline-soft rounded-md border border-hairline">
                          {transactions.map((tx) => (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-4 px-4 py-3.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-medium text-ink">
                                  {tx.title}
                                </p>
                                <p className="text-[12px] text-muted">
                                  {new Date(tx.created_at).toLocaleString("en-IN", {
                                    day: "2-digit",
                                    month: "2-digit",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "shrink-0 text-[15px] font-semibold tabular-nums",
                                  tx.type === "credit" ? "text-emerald-600" : "text-ink"
                                )}
                              >
                                {tx.type === "credit" ? "+" : "-"}₹{Number(tx.amount_inr).toFixed(0)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* CUSTOMER SUPPORT TAB */}
                {activeTab === "support" && (
                  <div className="space-y-6">
                    <div className="rounded-md border border-hairline bg-surface-soft p-5">
                      <h3 className="text-[16px] font-semibold text-ink">
                        Need help with an order or payment?
                      </h3>
                      <p className="mt-1 text-[14px] text-body">
                        Use the Hopp Support Assistant in the bottom-right corner — if you report an issue there, it can raise a ticket automatically, or submit one below.
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("orders")}
                        >
                          View My Orders
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("wallet")}
                        >
                          Check Wallet Transactions
                        </Button>
                      </div>
                    </div>

                    {/* Support Tickets List */}
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-[15px] font-semibold text-ink">
                          Your Support Tickets ({tickets.length})
                        </h3>
                        {session?.access_token && (
                          <button
                            type="button"
                            onClick={() => fetchTickets(session.access_token)}
                            className="text-[13px] font-semibold text-rausch hover:underline"
                          >
                            Refresh
                          </button>
                        )}
                      </div>

                      {ticketsLoading ? (
                        <div className="mt-3 space-y-3">
                          <Skeleton className="h-20 w-full rounded-md" />
                          <Skeleton className="h-20 w-full rounded-md" />
                        </div>
                      ) : tickets.length === 0 ? (
                        <EmptyState
                          className="mt-3"
                          icon={<Ticket className="h-5 w-5" strokeWidth={1.75} />}
                          title="No support tickets yet"
                          description="Any issue you report in the Hopp Support Assistant or submit below will appear here."
                        />
                      ) : (
                        <div className="mt-3 space-y-3">
                          {tickets.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-md border border-hairline bg-canvas p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Ticket className="h-4 w-4 text-rausch" />
                                  <span className="text-[13px] font-bold tabular-nums text-ink">
                                    #{t.id.slice(0, 8).toUpperCase()}
                                  </span>
                                  <span className="rounded-full bg-surface-soft px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                                    {t.category.replace(/_/g, " ")}
                                  </span>
                                  <span className="rounded-full bg-surface-soft px-2 py-0.5 text-[11px] font-medium text-muted">
                                    {t.source === "chatbot" ? "Via Assistant" : "Support Form"}
                                  </span>
                                </div>
                                <Badge
                                  dot
                                  variant={
                                    t.status === "resolved" || t.status === "closed"
                                      ? "success"
                                      : t.status === "in_progress"
                                        ? "warning"
                                        : "brand"
                                  }
                                  className="capitalize"
                                >
                                  {t.status.replace(/_/g, " ")}
                                </Badge>
                              </div>

                              <p className="mt-2 text-[14px] font-semibold text-ink">
                                {t.subject}
                              </p>
                              <p className="mt-1 text-[13px] text-body">
                                {t.description}
                              </p>
                              {t.resolution_note && (
                                <p className="mt-2 rounded-sm bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800">
                                  {t.resolution_note}
                                </p>
                              )}

                              <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-muted">
                                <span>
                                  {new Date(t.created_at).toLocaleString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                                {t.order_id && (
                                  <Link
                                    href={`/orders/${t.order_id}`}
                                    className="font-semibold text-rausch hover:underline"
                                  >
                                    Order #{t.order_id.slice(0, 8).toUpperCase()}
                                  </Link>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Raise a Ticket Form */}
                    <form
                      onSubmit={handleCreateTicket}
                      className="space-y-4 rounded-md border border-hairline bg-canvas p-5"
                    >
                      <h3 className="text-[15px] font-semibold text-ink">
                        Raise a Support Ticket
                      </h3>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label className="text-[12px] font-semibold text-ink">
                            Issue Category
                          </label>
                          <select
                            value={ticketCategory}
                            onChange={(e) => setTicketCategory(e.target.value)}
                            className="h-11 w-full rounded-sm border border-hairline bg-canvas px-3 text-[14px] text-ink focus:border-ink focus:outline-none"
                          >
                            <option value="delivery">Delivery delay / issue</option>
                            <option value="missing_item">Missing or wrong item</option>
                            <option value="damaged_item">Damaged or expired item</option>
                            <option value="payment">Payment issue</option>
                            <option value="refund">Refund status</option>
                            <option value="other">Other</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[12px] font-semibold text-ink">
                            Related Order (optional)
                          </label>
                          <select
                            value={ticketOrderId}
                            onChange={(e) => setTicketOrderId(e.target.value)}
                            className="h-11 w-full rounded-sm border border-hairline bg-canvas px-3 text-[14px] text-ink focus:border-ink focus:outline-none"
                          >
                            <option value="">No specific order</option>
                            {orders.slice(0, 10).map((ord) => (
                              <option key={ord.id} value={ord.id}>
                                #{ord.id.slice(0, 8).toUpperCase()} · ₹{ord.total_inr} ({ord.order_status.replace(/_/g, " ")})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <Input
                        label="Subject"
                        value={ticketSubject}
                        onChange={(e) => setTicketSubject(e.target.value)}
                        required
                      />

                      <div className="space-y-1">
                        <label className="text-[12px] font-semibold text-ink">
                          Describe your issue
                        </label>
                        <textarea
                          rows={3}
                          value={ticketDescription}
                          onChange={(e) => setTicketDescription(e.target.value)}
                          required
                          className="w-full rounded-sm border border-hairline bg-canvas p-3 text-[14px] text-ink focus:border-ink focus:outline-none"
                        />
                      </div>

                      {ticketError && (
                        <p className="text-[13px] font-medium text-error">
                          {ticketError}
                        </p>
                      )}
                      {ticketSuccess && (
                        <p className="text-[13px] font-medium text-emerald-600">
                          {ticketSuccess}
                        </p>
                      )}

                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={ticketSubmitting}
                      >
                        {ticketSubmitting ? "Submitting..." : "Submit Ticket"}
                      </Button>
                    </form>
                  </div>
                )}

                {/* SAVED ADDRESSES TAB */}
                {activeTab === "addresses" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] text-muted">
                        Manage your saved delivery locations ({savedAddresses.length})
                      </p>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setEditingAddress(null);
                          setAddressModalOpen(true);
                        }}
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        Add New Address
                      </Button>
                    </div>

                    {savedAddresses.map((addr) => {
                      const isCurrent =
                        addr.id === location.id ||
                        addr.formatted_address === location.formatted_address;
                      return (
                        <div
                          key={addr.id ?? addr.formatted_address}
                          className={cn(
                            "flex items-start justify-between gap-4 rounded-md border p-4",
                            isCurrent
                              ? "border-rausch bg-rausch/5"
                              : "border-hairline bg-canvas"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <MapPin
                              className={cn(
                                "mt-0.5 h-5 w-5 shrink-0",
                                isCurrent ? "text-rausch" : "text-muted"
                              )}
                              strokeWidth={1.75}
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[15px] font-semibold text-ink">
                                  {addr.label}
                                </span>
                                {isCurrent && <Badge variant="rausch">Active</Badge>}
                              </div>
                              <p className="mt-1 text-[14px] text-body">
                                {addr.formatted_address}
                              </p>
                              {addr.landmark && (
                                <p className="mt-0.5 text-[12px] text-muted">
                                  Landmark: {addr.landmark}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              title="Edit address"
                              aria-label="Edit address"
                              onClick={() => {
                                setEditingAddress(addr);
                                setAddressModalOpen(true);
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition-colors hover:border-ink hover:bg-surface-soft"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            {!isCurrent && (
                              <button
                                type="button"
                                title="Deliver here"
                                aria-label="Deliver here"
                                onClick={() => setLocation(addr)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-canvas text-ink transition-colors hover:border-rausch hover:bg-surface-soft hover:text-rausch"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                              </button>
                            )}
                            {savedAddresses.length > 1 && addr.id && (
                              <button
                                type="button"
                                title="Remove address"
                                aria-label="Remove address"
                                onClick={() => removeSavedAddress(addr.id!)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-canvas text-muted transition-colors hover:border-error hover:bg-surface-soft hover:text-error"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* PROFILE TAB */}
                {activeTab === "profile" && (
                  <div className="max-w-md space-y-8">
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <Input
                        label="Full name"
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                      />
                      <Input
                        label="Email address"
                        value={user.email ?? ""}
                        disabled
                      />
                      {profileMessage && (
                        <p className="text-[13px] font-medium text-ink">{profileMessage}</p>
                      )}
                      <Button type="submit" variant="primary" disabled={profileSaving}>
                        {profileSaving ? "Saving..." : "Save changes"}
                      </Button>
                    </form>

                    <div className="border-t border-hairline-soft pt-6">
                      <h3 className="text-[15px] font-semibold text-ink">
                        Delete account
                      </h3>
                      <p className="mt-1 text-[13px] text-muted">
                        Permanently delete your Hopp account, saved addresses, order history, and wallet balance. This cannot be undone.
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setDeleteConfirmText("");
                          setDeleteError(null);
                          setDeleteModalOpen(true);
                        }}
                        className="mt-4 border-error/40 text-error hover:bg-error/5"
                      >
                        Delete my account
                      </Button>
                    </div>
                  </div>
                )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Add Balance Modal */}
      <Modal
        open={topupModalOpen}
        onClose={() => setTopupModalOpen(false)}
        title="Add balance to Hopp Wallet"
      >
        <form onSubmit={handleAddBalance} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_TOPUP_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setTopupAmount(String(amt));
                  setTopupError(null);
                }}
                className={cn(
                  "rounded-sm border px-3.5 py-2 text-[14px] font-semibold tabular-nums transition-colors",
                  topupAmount === String(amt)
                    ? "border-rausch bg-rausch/10 text-rausch"
                    : "border-hairline bg-canvas text-ink hover:bg-surface-soft"
                )}
              >
                +₹{amt}
              </button>
            ))}
          </div>

          <Input
            label="Amount (INR)"
            type="number"
            min={50}
            max={10000}
            step={1}
            value={topupAmount}
            onChange={(e) => {
              setTopupAmount(e.target.value);
              if (topupError) setTopupError(null);
            }}
            className="tabular-nums"
            error={topupError ?? undefined}
          />

          <p className="text-[12px] text-muted">
            Instant top-up via Razorpay (UPI, Debit/Credit Cards). Balance never expires.
          </p>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={topupSubmitting}
          >
            {topupSubmitting ? "Opening Razorpay..." : `Add ₹${topupAmount || 0} via Razorpay`}
          </Button>
        </form>
      </Modal>

      <AddressModal
        open={addressModalOpen}
        onClose={() => {
          setAddressModalOpen(false);
          setEditingAddress(null);
        }}
        editingAddress={editingAddress}
        initialView={editingAddress ? "map" : "picker"}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onChangeLocation={() => {
          setCartOpen(false);
          setAddressModalOpen(true);
        }}
      />

      <Modal
        open={deleteModalOpen}
        onClose={() => {
          if (!deletingAccount) setDeleteModalOpen(false);
        }}
        title="Delete your account?"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!session?.access_token || deleteConfirmText.trim() !== "DELETE") {
              return;
            }
            setDeleteError(null);
            setDeletingAccount(true);
            try {
              const res = await fetch(`${getApiUrl()}/api/auth/account`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${session.access_token}` },
              });
              const data = (await res.json()) as { ok?: boolean; error?: string };
              if (!res.ok || !data.ok) {
                setDeleteError(data.error ?? "Unable to delete account.");
                setDeletingAccount(false);
                return;
              }
              clearCart();
              await signOut();
              setDeleteModalOpen(false);
              router.push("/");
            } catch {
              setDeleteError("Unable to reach server. Please try again.");
              setDeletingAccount(false);
            }
          }}
          className="space-y-4"
        >
          <p className="text-[14px] leading-[1.45] text-body">
            This will permanently remove your profile, saved addresses, order history, and any remaining Hopp Wallet balance.
          </p>
          <Input
            label="Type DELETE to confirm"
            autoComplete="off"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            error={deleteError ?? undefined}
          />
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={deletingAccount}
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={deletingAccount || deleteConfirmText.trim() !== "DELETE"}
            >
              {deletingAccount ? "Deleting..." : "Permanently delete"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Sign in to Hopp"
      >
        <LoginPanel onSuccess={() => setAuthModalOpen(false)} redirectTo="/account" />
      </Modal>

      <SupportChatWidget />
    </div>
  );
}
