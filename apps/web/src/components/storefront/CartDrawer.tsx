"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Banknote,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard as CreditCardIcon,
  MapPin,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useAuth } from "@/components/auth/AuthProvider";
import { MAX_QTY_PER_SKU, type ProductItem } from "@hopp/shared";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { playOrderSuccessSound, primeOrderSuccessSound } from "@/lib/sound";
import CreditCard from "@/components/shared-assets/credit-card/credit-card";
import { cn } from "@/lib/cn";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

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

const FREE_DELIVERY_THRESHOLD = 199;
const DELIVERY_FEE = 25;
const TIP_AMOUNTS = [10, 35, 50] as const;
const DELIVERY_INSTRUCTION_OPTIONS = [
  "Leave at door",
  "Don't ring bell",
  "Call on arrival",
] as const;

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onChangeLocation: () => void;
  onRequireAuth?: () => void;
}

export function CartDrawer({
  open,
  onClose,
  onChangeLocation,
  onRequireAuth,
}: CartDrawerProps) {
  const router = useRouter();
  const { user, profile, session } = useAuth();
  const items = useCartStore((s) => s.items);
  const location = useCartStore((s) => s.location);
  const addItem = useCartStore((s) => s.addItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const [step, setStep] = React.useState<"cart" | "payment">("cart");
  const [paymentMethod, setPaymentMethod] = React.useState<"card_upi" | "cod">("card_upi");
  const [showVirtualCard, setShowVirtualCard] = React.useState(false);
  const [walletBalance, setWalletBalance] = React.useState<number | null>(null);
  const [useWallet, setUseWallet] = React.useState(false);
  const [paying, setPaying] = React.useState(false);
  const [payError, setPayError] = React.useState<string | null>(null);

  const [couponApplied, setCouponApplied] = React.useState(false);
  const upsellTrackRef = React.useRef<HTMLDivElement | null>(null);

  const scrollUpsell = (direction: "left" | "right") => {
    upsellTrackRef.current?.scrollBy({
      left: direction === "left" ? -240 : 240,
      behavior: "smooth",
    });
  };
  const [partnerTab, setPartnerTab] = React.useState<"tip" | "instructions">("tip");
  const [tipAmount, setTipAmount] = React.useState<number>(0);
  const [selectedInstructions, setSelectedInstructions] = React.useState<string[]>([]);
  const [upsellCatalog, setUpsellCatalog] = React.useState<ProductItem[]>([]);

  React.useEffect(() => {
    if (!open || items.length === 0 || upsellCatalog.length > 0) return;
    let active = true;
    fetch(`${getApiUrl()}/api/catalog/products?limit=28`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { products?: ProductItem[] } | null) => {
        if (active && Array.isArray(d?.products)) {
          setUpsellCatalog(d.products);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, items.length, upsellCatalog.length]);

  const upsellItems = React.useMemo(() => {
    const cartIds = new Set(items.map((i) => i.product.id));
    return upsellCatalog
      .filter((p) => p.stock_qty > 0 && !cartIds.has(p.id))
      .sort((a, b) => {
        const aDaily = /milk|bread|egg|tomato|onion|coriander/i.test(a.title) ? 0 : 1;
        const bDaily = /milk|bread|egg|tomato|onion|coriander/i.test(b.title) ? 0 : 1;
        if (aDaily !== bDaily) return aDaily - bDaily;
        return a.price_inr - b.price_inr;
      })
      .slice(0, 6);
  }, [upsellCatalog, items]);

  React.useEffect(() => {
    if (!open) {
      setStep("cart");
      setPayError(null);
      setPaying(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  React.useEffect(() => {
    if (!open || step !== "payment" || !session?.access_token) return;
    fetch(`${getApiUrl()}/api/wallet`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { balance_inr?: number } | null) => {
        if (d && typeof d.balance_inr === "number") {
          setWalletBalance(d.balance_inr);
        }
      })
      .catch(() => {});
  }, [open, step, session?.access_token]);

  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const mrpTotal = items.reduce(
    (sum, item) => sum + Math.max(item.product.mrp_inr, item.product.price_inr) * item.quantity,
    0
  );
  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price_inr * item.quantity,
    0
  );
  const mrpSavings = Math.max(0, Math.round(mrpTotal - subtotal));
  const deliveryFee =
    subtotal === 0 || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const deliverySavings = subtotal >= FREE_DELIVERY_THRESHOLD ? 35 : 0;
  const couponDiscount = couponApplied && subtotal >= FREE_DELIVERY_THRESHOLD ? 20 : 0;
  const totalSavings = mrpSavings + deliverySavings + couponDiscount;
  const total = Math.max(0, subtotal + deliveryFee - couponDiscount + tipAmount);
  const originalToPay = mrpTotal + 35 + 5 + tipAmount;
  const remainingForFree = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const hasAddress = Boolean(
    location.hasSelectedLocation && location.formatted_address?.trim()
  );

  const availableWallet =
    user && walletBalance !== null ? Math.max(0, walletBalance) : 0;
  const canUseWallet = Boolean(user && availableWallet > 0);
  const rawWalletApplied =
    useWallet && canUseWallet
      ? Math.round(Math.min(availableWallet, total) * 100) / 100
      : 0;
  const rawPayable = Math.max(
    0,
    Math.round((total - rawWalletApplied) * 100) / 100
  );
  const walletApplied =
    rawPayable > 0 && rawPayable < 1 && total >= 1
      ? Math.max(0, Math.round((total - 1) * 100) / 100)
      : rawWalletApplied;
  const payableTotal = Math.max(
    0,
    Math.round((total - walletApplied) * 100) / 100
  );

  const buildOrderPayload = () => ({
    warehouse_id:
      location.warehouse?.id ??
      items[0]?.product.warehouse_id ??
      "00000000-0000-4000-8000-000000000001",
    address_id: location.id,
    address_snapshot: {
      label: location.label,
      formatted_address: location.formatted_address,
      landmark: location.landmark,
      lat: location.lat,
      lng: location.lng,
      is_default: true,
    },
    items: items.map((i) => ({
      product_id: i.product.id,
      quantity: i.quantity,
    })),
  });

  const handleConfirmPayment = async () => {
    if (!user || !session?.access_token) {
      onClose();
      if (onRequireAuth) onRequireAuth();
      else router.push("/login");
      return;
    }
    if (!hasAddress) {
      onClose();
      onChangeLocation();
      return;
    }
    if (items.length === 0) return;

    setPayError(null);
    setPaying(true);
    primeOrderSuccessSound();

    // 1. Full Hopp Wallet payment
    if (payableTotal === 0) {
      try {
        const res = await fetch(`${getApiUrl()}/api/wallet/pay-order`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(buildOrderPayload()),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          orderId?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.orderId) {
          setPayError(data.error ?? "Unable to pay with Hopp Wallet.");
          setPaying(false);
          return;
        }
        clearCart();
        playOrderSuccessSound();
        onClose();
        router.push(`/orders/${data.orderId}`);
      } catch {
        setPayError("Unable to complete wallet payment.");
        setPaying(false);
      }
      return;
    }

    // 2. Cash on Delivery (COD)
    if (paymentMethod === "cod") {
      try {
        const res = await fetch(`${getApiUrl()}/api/payments/cod-order`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(buildOrderPayload()),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          orderId?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.orderId) {
          setPayError(data.error ?? "Unable to place Cash on Delivery order.");
          setPaying(false);
          return;
        }
        clearCart();
        playOrderSuccessSound();
        onClose();
        router.push(`/orders/${data.orderId}`);
      } catch {
        setPayError("Unable to place Cash on Delivery order.");
        setPaying(false);
      }
      return;
    }

    // 3. Card / UPI via Razorpay
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setPayError("Failed to load Razorpay checkout.");
        setPaying(false);
        return;
      }

      const createRes = await fetch(`${getApiUrl()}/api/payments/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...buildOrderPayload(),
          use_wallet: useWallet && walletApplied > 0,
        }),
      });

      const orderPayload = (await createRes.json()) as {
        razorpayOrderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        internalOrderId?: string;
        error?: string;
      };

      if (!createRes.ok || !orderPayload.razorpayOrderId || !orderPayload.internalOrderId) {
        setPayError(orderPayload.error ?? "Unable to initialize payment order.");
        setPaying(false);
        return;
      }

      const cancelPendingOrder = async (reason: "dismissed" | "failed") => {
        try {
          await fetch(`${getApiUrl()}/api/payments/cancel`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              internalOrderId: orderPayload.internalOrderId,
              reason,
            }),
          });
        } catch {
          // Best-effort cancellation
        }
      };

      const rzp = new window.Razorpay({
        key: orderPayload.keyId ?? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: orderPayload.amount,
        currency: orderPayload.currency ?? "INR",
        name: "Hopp",
        description: `Order #${orderPayload.internalOrderId.slice(0, 8)}`,
        order_id: orderPayload.razorpayOrderId,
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
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch(`${getApiUrl()}/api/payments/verify`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                internalOrderId: orderPayload.internalOrderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = (await verifyRes.json()) as {
              ok?: boolean;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData.ok) {
              setPayError(verifyData.error ?? "Payment verification failed.");
              setPaying(false);
              return;
            }
            clearCart();
            playOrderSuccessSound();
            onClose();
            router.push(`/orders/${orderPayload.internalOrderId}`);
          } catch {
            setPayError("Payment verification request failed.");
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            void cancelPendingOrder("dismissed");
            setPayError("Payment was cancelled.");
            setPaying(false);
          },
        },
      });

      (
        rzp as unknown as {
          on?: (
            event: string,
            cb: (resp: { error?: { description?: string } }) => void
          ) => void;
        }
      ).on?.("payment.failed", (resp) => {
        void cancelPendingOrder("failed");
        setPayError(
          resp?.error?.description ?? "Payment failed. Please try again."
        );
        setPaying(false);
      });

      rzp.open();
    } catch {
      setPayError("Unable to complete payment.");
      setPaying(false);
    }
  };
  const freeDeliveryPct = Math.min(
    100,
    Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100)
  );

  const toggleInstruction = (inst: string) => {
    setSelectedInstructions((prev) =>
      prev.includes(inst) ? prev.filter((x) => x !== inst) : [...prev, inst]
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-[2000] flex justify-end bg-black/50"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
        >
          <motion.aside
            key="cart-drawer"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 36, mass: 0.9 }}
            className="flex h-full w-[390px] max-w-[92vw] shrink-0 flex-col bg-surface-soft text-ink shadow-airbnb"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-hairline bg-canvas px-4 py-3.5">
              <div className="flex items-center gap-2">
                {step === "payment" && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep("cart");
                      setPayError(null);
                    }}
                    aria-label="Back to cart"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-soft text-ink transition-colors hover:bg-surface-strong"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-ink">
                  {step === "payment" ? "Payment Method" : "Your Cart"}
                </h2>
                {step === "cart" && totalQty > 0 && (
                  <Badge variant="outline" className="tabular-nums">
                    {totalQty} {totalQty === 1 ? "item" : "items"}
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close cart"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-strong text-ink transition-colors hover:bg-hairline-soft"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {step === "payment" ? (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto p-4">
                  {/* Delivery Summary */}
                  <div className="rounded-md border border-hairline bg-canvas p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rausch" strokeWidth={1.75} />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-ink">
                            {location.label} · {location.etaMinutes ?? 10} mins
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">
                            {location.formatted_address}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[15px] font-bold tabular-nums text-ink">
                        ₹{total}
                      </span>
                    </div>
                  </div>

                  {/* Hopp Wallet Checkmark */}
                  <label
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-md border p-3.5 transition-colors",
                      !canUseWallet
                        ? "cursor-not-allowed border-hairline bg-surface-soft opacity-70"
                        : useWallet
                          ? "cursor-pointer border-rausch bg-rausch/5"
                          : "cursor-pointer border-hairline bg-canvas hover:bg-surface-soft"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        disabled={!canUseWallet}
                        checked={useWallet && canUseWallet}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUseWallet(checked);
                          if (checked) setPaymentMethod("card_upi");
                        }}
                        className="h-4 w-4 rounded border-hairline accent-rausch disabled:cursor-not-allowed"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                          <Wallet className="h-4 w-4 text-rausch" />
                          Use Hopp Wallet balance
                        </div>
                        <p className="text-[12px] tabular-nums text-muted">
                          {walletBalance === null
                            ? "Checking balance..."
                            : `Available: ₹${availableWallet.toFixed(2)}`}
                        </p>
                      </div>
                    </div>
                    {useWallet && walletApplied > 0 && (
                      <span className="text-[13px] font-semibold tabular-nums text-emerald-600">
                        −₹{walletApplied}
                      </span>
                    )}
                  </label>

                  {/* Payment Options */}
                  <div className="space-y-2.5">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">
                      Choose how to pay
                    </p>

                    <div
                      className={cn(
                        "overflow-hidden rounded-md border transition-colors",
                        paymentMethod === "card_upi" || payableTotal === 0
                          ? "border-rausch bg-rausch/5"
                          : "border-hairline bg-canvas hover:border-ink"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("card_upi")}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-soft text-rausch">
                            <CreditCardIcon className="h-5 w-5" strokeWidth={1.75} />
                          </div>
                          <div>
                            <p className="text-[14px] font-semibold text-ink">
                              Pay with Card / UPI
                            </p>
                            <p className="text-[12px] text-muted">
                              UPI, Credit/Debit Card via Razorpay
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                            paymentMethod === "card_upi" || payableTotal === 0
                              ? "border-rausch bg-rausch text-white"
                              : "border-hairline"
                          )}
                        >
                          {(paymentMethod === "card_upi" || payableTotal === 0) && (
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          )}
                        </span>
                      </button>

                      <div className="border-t border-hairline-soft bg-canvas/70 px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => setShowVirtualCard((v) => !v)}
                          className="flex w-full items-center justify-between text-[12px] font-semibold text-rausch"
                        >
                          <span>Virtual Hopp RuPay Debit Card</span>
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 transition-transform duration-150",
                              showVirtualCard && "rotate-180"
                            )}
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {showVirtualCard && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.18, ease: "easeOut" }}
                              className="overflow-hidden"
                            >
                              <div className="space-y-2.5 pb-1 pt-3">
                                <CreditCard
                                  type="brand-dark"
                                  company="Hopp"
                                  cardNumber="6070 9500 0000 0008"
                                  cardHolder={(
                                    profile?.fullName ||
                                    user?.email?.split("@")[0] ||
                                    "HOPP MEMBER"
                                  ).toUpperCase()}
                                  cardExpiration="12/30"
                                  cvv="123"
                                />
                                <p className="text-[11px] tabular-nums text-muted">
                                  Test OTP: <span className="font-semibold text-ink">123456</span> · Test UPI:{" "}
                                  <span className="font-semibold text-ink">success@razorpay</span>
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={useWallet && payableTotal > 0}
                      onClick={() => setPaymentMethod("cod")}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-md border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                        paymentMethod === "cod" && payableTotal > 0
                          ? "border-rausch bg-rausch/5"
                          : "border-hairline bg-canvas hover:border-ink"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-soft text-ink">
                          <Banknote className="h-5 w-5" strokeWidth={1.75} />
                        </div>
                        <div>
                          <p className="text-[14px] font-semibold text-ink">
                            Cash on Delivery (COD)
                          </p>
                          <p className="text-[12px] text-muted">
                            {useWallet && payableTotal > 0
                              ? "Uncheck Hopp Wallet to pay via COD"
                              : "Pay in cash or UPI at your doorstep"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          paymentMethod === "cod" && payableTotal > 0
                            ? "border-rausch bg-rausch text-white"
                            : "border-hairline"
                        )}
                      >
                        {paymentMethod === "cod" && payableTotal > 0 && (
                          <Check className="h-3 w-3" strokeWidth={2.5} />
                        )}
                      </span>
                    </button>
                  </div>

                  {payError && (
                    <p className="rounded-sm bg-error/10 px-3 py-2 text-[13px] font-medium text-error">
                      {payError}
                    </p>
                  )}
                </div>

                {/* Sticky Bottom Pay Action */}
                <div className="border-t border-hairline bg-canvas px-4 py-3.5">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={paying}
                    onClick={handleConfirmPayment}
                    className="flex w-full items-center justify-center gap-1.5"
                  >
                    {paying ? (
                      <span>Processing...</span>
                    ) : payableTotal === 0 ? (
                      <>
                        <span>Pay with Hopp Wallet</span>
                        <span className="font-bold tabular-nums">₹{total}</span>
                      </>
                    ) : paymentMethod === "cod" ? (
                      <>
                        <span>Place COD Order</span>
                        <span className="font-bold tabular-nums">₹{total}</span>
                      </>
                    ) : (
                      <>
                        <span>Pay via Card / UPI</span>
                        <span className="font-bold tabular-nums">₹{payableTotal}</span>
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              <>
            {/* Drop-point address bar */}
            <button
              type="button"
              onClick={() => {
                onClose();
                if (!user) {
                  if (onRequireAuth) {
                    onRequireAuth();
                  } else {
                    router.push("/login");
                  }
                  return;
                }
                onChangeLocation();
              }}
              className="flex w-full items-center justify-between gap-3 border-b border-hairline bg-canvas px-4 py-2.5 text-left transition-colors hover:bg-surface-soft"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                <MapPin className="h-4 w-4 shrink-0 text-rausch" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold text-ink">
                    {!user
                      ? "Sign in required"
                      : hasAddress
                        ? location.label
                        : "Select Location"}
                  </div>
                  <p className="truncate text-[12px] text-muted">
                    {!user
                      ? "Sign in to add your delivery address"
                      : hasAddress
                        ? location.formatted_address
                        : "Add a delivery address"}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-rausch">
                {!user ? "Sign in" : hasAddress ? "Change" : "Add"}
                <ChevronDown className="h-3.5 w-3.5" />
              </span>
            </button>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-md border border-hairline bg-canvas px-6 py-16 text-center">
                  <ShoppingBag className="h-10 w-10 text-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[16px] font-semibold text-ink">
                    Your cart is empty
                  </p>
                  <p className="mt-1 text-[14px] text-muted">
                    Add groceries or daily essentials to get started.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="mt-5"
                    onClick={onClose}
                  >
                    Browse products
                  </Button>
                </div>
              ) : (
                <>
                  {/* Free Delivery Progress Bar */}
                  <div className="rounded-md border border-hairline bg-canvas px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold">
                      <span className="flex items-center gap-1.5 text-ink">
                        {remainingForFree === 0 ? (
                          <>
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                            <span>Free delivery unlocked</span>
                          </>
                        ) : (
                          <span className="tabular-nums">
                            Add{" "}
                            <span className="text-rausch">
                              ₹{remainingForFree}
                            </span>{" "}
                            more for free delivery
                          </span>
                        )}
                      </span>
                      <span className="tabular-nums text-[11px] text-muted">
                        ₹{Math.min(subtotal, FREE_DELIVERY_THRESHOLD)} / ₹
                        {FREE_DELIVERY_THRESHOLD}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-strong">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300 ease-out",
                          remainingForFree === 0
                            ? "bg-emerald-600"
                            : "bg-rausch"
                        )}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Card 1: Delivery ETA + Items + Forgot Something */}
                  <div className="overflow-hidden rounded-md border border-hairline bg-canvas">
                    <div className="flex items-center gap-2.5 border-b border-hairline-soft px-3.5 py-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface-soft text-rausch">
                        <Clock className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div>
                        <div className="text-[14px] font-bold text-ink tabular-nums">
                          Delivering in {location.etaMinutes ?? 10} mins
                        </div>
                        <div className="text-[12px] text-muted tabular-nums">
                          {totalQty} {totalQty === 1 ? "item" : "items"}
                        </div>
                      </div>
                    </div>

                    <div className="divide-y divide-hairline-soft px-3.5">
                      {items.map(({ product, quantity }) => {
                        const lineMrp = Math.max(product.mrp_inr, product.price_inr) * quantity;
                        const linePrice = product.price_inr * quantity;
                        return (
                          <div
                            key={product.id}
                            className="flex items-center gap-3 py-3"
                          >
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-hairline-soft bg-surface-soft">
                              {product.image_urls[0] ? (
                                <img
                                  src={product.image_urls[0]}
                                  alt={product.title}
                                  className="h-full w-full object-contain p-1"
                                />
                              ) : null}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">
                                {product.title}
                              </div>
                              <div className="mt-0.5 text-[11px] text-muted">
                                {product.unit}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <div className="flex items-center gap-1.5">
                                <div className="flex h-7 items-center rounded-sm border border-rausch/40 bg-rausch/5">
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    onClick={() => decrementItem(product.id)}
                                    className="flex h-7 w-6 items-center justify-center text-rausch hover:bg-rausch/10"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-[20px] text-center text-[12px] font-bold tabular-nums text-ink">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Increase quantity"
                                    onClick={() => addItem(product)}
                                    disabled={
                                      quantity >=
                                      Math.min(product.stock_qty, MAX_QTY_PER_SKU)
                                    }
                                    className="flex h-7 w-6 items-center justify-center text-rausch hover:bg-rausch/10 disabled:opacity-40"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  aria-label={`Remove ${product.title}`}
                                  onClick={() => removeItem(product.id)}
                                  className="p-1 text-muted hover:text-error"
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </button>
                              </div>

                              <div className="flex items-baseline gap-1.5 tabular-nums">
                                {lineMrp > linePrice && (
                                  <span className="text-[11px] text-muted line-through">
                                    ₹{lineMrp}
                                  </span>
                                )}
                                <span className="text-[13px] font-bold text-emerald-600">
                                  ₹{linePrice}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="border-t border-hairline-soft bg-canvas px-3.5 py-3">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-ink">
                          Forgot something?
                        </span>
                        <button
                          type="button"
                          onClick={onClose}
                          className="text-[12px] font-semibold text-rausch hover:underline"
                        >
                          Browse catalog
                        </button>
                      </div>

                      {upsellItems.length > 0 && (
                        <div className="relative mt-2.5">
                          <div
                            ref={upsellTrackRef}
                            className="flex gap-2.5 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                          >
                            {upsellItems.map((prod) => (
                              <div
                                key={prod.id}
                                className="flex w-[112px] shrink-0 flex-col justify-between rounded-sm border border-hairline-soft bg-surface-soft p-2"
                              >
                                <div>
                                  <div className="relative h-14 w-full overflow-hidden rounded-xs bg-surface-soft">
                                    {prod.image_urls[0] ? (
                                      <img
                                        src={prod.image_urls[0]}
                                        alt={prod.title}
                                        className="h-full w-full object-contain p-1 mix-blend-multiply"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-muted">
                                        <ShoppingBag className="h-4 w-4" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-ink">
                                    {prod.title}
                                  </div>
                                  <div className="text-[10px] text-muted">
                                    {prod.unit}
                                  </div>
                                </div>

                                <div className="mt-1.5 flex items-center justify-between">
                                  <span className="text-[11px] font-bold tabular-nums text-ink">
                                    ₹{prod.price_inr}
                                  </span>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.92 }}
                                    aria-label={`Add ${prod.title}`}
                                    onClick={() => addItem(prod)}
                                    className="flex h-6 items-center gap-0.5 rounded-xs border border-rausch bg-canvas px-1.5 text-[11px] font-bold text-rausch transition-colors hover:bg-rausch hover:text-white"
                                  >
                                    <Plus className="h-3 w-3" strokeWidth={2.5} />
                                    Add
                                  </motion.button>
                                </div>
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            aria-label="Scroll upsell items left"
                            onClick={() => scrollUpsell("left")}
                            className="absolute -left-2 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft md:flex"
                          >
                            <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            aria-label="Scroll upsell items right"
                            onClick={() => scrollUpsell("right")}
                            className="absolute -right-2 top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-hairline bg-canvas text-ink shadow-airbnb transition-colors hover:bg-surface-soft md:flex"
                          >
                            <ChevronRight className="h-4 w-4" strokeWidth={2} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card 2: Coupons & Offers */}
                  <div className="overflow-hidden rounded-md border border-hairline bg-canvas">
                    <div className="border-b border-hairline-soft px-3.5 py-2.5 text-[14px] font-bold text-ink">
                      Coupons &amp; offers
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-hairline bg-surface-soft text-rausch">
                          <Tag className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div>
                          <div className="text-[13px] font-semibold text-ink">
                            Flat ₹20 off with HOPP20
                          </div>
                          <div className="text-[11px] text-muted">
                            {subtotal >= FREE_DELIVERY_THRESHOLD
                              ? "Applicable on this order"
                              : `Add ₹${remainingForFree} more to unlock`}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={subtotal < FREE_DELIVERY_THRESHOLD}
                        onClick={() => setCouponApplied((prev) => !prev)}
                        className={cn(
                          "rounded-sm border px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                          couponApplied && subtotal >= FREE_DELIVERY_THRESHOLD
                            ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                            : "border-rausch text-rausch hover:bg-rausch/5"
                        )}
                      >
                        {couponApplied && subtotal >= FREE_DELIVERY_THRESHOLD
                          ? "Applied"
                          : "Apply"}
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Bill Summary */}
                  <div className="overflow-hidden rounded-md border border-hairline bg-canvas">
                    <div className="flex items-center gap-2 border-b border-hairline-soft px-3.5 py-2.5">
                      <Receipt className="h-4 w-4 text-ink" strokeWidth={1.75} />
                      <span className="text-[14px] font-bold text-ink">
                        Bill Summary
                      </span>
                    </div>
                    <div className="space-y-2.5 px-3.5 py-3 text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="text-muted">Item Total</span>
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          {mrpTotal > subtotal && (
                            <span className="text-[12px] text-muted line-through">
                              ₹{mrpTotal}
                            </span>
                          )}
                          <span className="font-semibold text-ink">₹{subtotal}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted">Delivery Fee</span>
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span className="text-[12px] text-muted line-through">₹35</span>
                          {deliveryFee === 0 ? (
                            <span className="font-bold text-emerald-600">FREE</span>
                          ) : (
                            <span className="font-semibold text-ink">₹{deliveryFee}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-muted">Handling Fee</span>
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span className="text-[12px] text-muted line-through">₹5</span>
                          <span className="font-bold text-emerald-600">FREE</span>
                        </div>
                      </div>

                      {couponDiscount > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted">Coupon (HOPP20)</span>
                          <span className="font-bold tabular-nums text-emerald-600">
                            -₹{couponDiscount}
                          </span>
                        </div>
                      )}

                      {tipAmount > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-muted">Delivery Partner Tip</span>
                          <span className="font-semibold tabular-nums text-ink">
                            ₹{tipAmount}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-hairline-soft pt-2.5 text-[15px]">
                        <span className="font-bold text-ink">To Pay</span>
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          {originalToPay > total && (
                            <span className="text-[12px] text-muted line-through">
                              ₹{originalToPay}
                            </span>
                          )}
                          <span className="font-bold text-ink">₹{total}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 4: Savings on this order */}
                  {totalSavings > 0 && (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2.5">
                      <div className="flex items-center justify-between px-1.5 pb-2">
                        <span className="text-[13px] font-bold text-ink">
                          Savings on this order
                        </span>
                        <span className="rounded-sm bg-emerald-600 px-2 py-0.5 text-[12px] font-bold tabular-nums text-white">
                          ₹{totalSavings}
                        </span>
                      </div>
                      <div className="divide-y divide-dashed divide-hairline-soft rounded-sm border border-hairline-soft bg-canvas px-3">
                        {mrpSavings > 0 && (
                          <div className="flex items-center justify-between py-2 text-[12px]">
                            <span className="text-body">Discount on MRP</span>
                            <span className="font-semibold tabular-nums text-ink">
                              ₹{mrpSavings}
                            </span>
                          </div>
                        )}
                        {deliverySavings > 0 && (
                          <div className="flex items-center justify-between py-2 text-[12px]">
                            <span className="text-body">FREE delivery savings</span>
                            <span className="font-semibold tabular-nums text-ink">
                              ₹{deliverySavings}
                            </span>
                          </div>
                        )}
                        {couponDiscount > 0 && (
                          <div className="flex items-center justify-between py-2 text-[12px]">
                            <span className="text-body">Coupon savings</span>
                            <span className="font-semibold tabular-nums text-ink">
                              ₹{couponDiscount}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card 5: Give a Tip / Delivery Instructions */}
                  <div className="rounded-md border border-hairline bg-canvas p-3.5">
                    <div className="mb-3 flex rounded-full bg-surface-strong p-0.5 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setPartnerTab("tip")}
                        className={cn(
                          "relative flex-1 rounded-full py-1.5 font-semibold transition-colors",
                          partnerTab === "tip"
                            ? "text-ink"
                            : "text-muted hover:text-ink"
                        )}
                      >
                        {partnerTab === "tip" && (
                          <motion.span
                            layoutId="cart-partner-tab-pill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-canvas shadow-sm"
                          />
                        )}
                        <span className="relative z-10">Give a Tip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPartnerTab("instructions")}
                        className={cn(
                          "relative flex-1 rounded-full py-1.5 font-semibold transition-colors",
                          partnerTab === "instructions"
                            ? "text-ink"
                            : "text-muted hover:text-ink"
                        )}
                      >
                        {partnerTab === "instructions" && (
                          <motion.span
                            layoutId="cart-partner-tab-pill"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-canvas shadow-sm"
                          />
                        )}
                        <span className="relative z-10">Delivery Instructions</span>
                      </button>
                    </div>

                    {partnerTab === "tip" ? (
                      <div>
                        <div className="text-[13px] font-bold text-ink">
                          Tip Delivery Partner
                        </div>
                        <p className="mt-0.5 text-[12px] text-muted">
                          Help them earn a little extra for their effort. 100% of this tip goes to them.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {TIP_AMOUNTS.map((amt) => {
                            const selected = tipAmount === amt;
                            return (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setTipAmount(selected ? 0 : amt)}
                                className={cn(
                                  "rounded-sm border px-3 py-1.5 text-[12px] font-semibold tabular-nums transition-colors",
                                  selected
                                    ? "border-rausch bg-rausch/10 text-rausch"
                                    : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                                )}
                              >
                                ₹{amt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {DELIVERY_INSTRUCTION_OPTIONS.map((inst) => {
                          const active = selectedInstructions.includes(inst);
                          return (
                            <button
                              key={inst}
                              type="button"
                              onClick={() => toggleInstruction(inst)}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-[12px] font-medium transition-colors",
                                active
                                  ? "border-rausch bg-rausch/10 text-rausch"
                                  : "border-hairline bg-canvas text-body hover:bg-surface-soft"
                              )}
                            >
                              {active && <Check className="h-3 w-3" />}
                              {inst}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Sticky Bottom Checkout Bar */}
            {items.length > 0 && (
              <div className="border-t border-hairline bg-canvas px-4 py-3.5">
                <div className="mb-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium tabular-nums">
                    {remainingForFree > 0 ? (
                      <span className="text-body">
                        Add{" "}
                        <span className="font-semibold text-ink">
                          ₹{remainingForFree}
                        </span>{" "}
                        more for{" "}
                        <span className="font-semibold text-emerald-600">
                          FREE delivery
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        FREE delivery unlocked
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-muted">
                      {freeDeliveryPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-strong">
                    <motion.div
                      initial={false}
                      animate={{ width: `${freeDeliveryPct}%` }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      className={cn(
                        "h-full rounded-full",
                        remainingForFree === 0 ? "bg-emerald-600" : "bg-rausch"
                      )}
                    />
                  </div>
                </div>
                {!user ? (
                  <div className="space-y-2">
                    <p className="text-center text-[12px] font-medium text-rausch">
                      Please sign in first to add your address &amp; pay.
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        onClose();
                        if (onRequireAuth) {
                          onRequireAuth();
                        } else {
                          router.push("/login");
                        }
                      }}
                      className="flex w-full items-center justify-center gap-1.5"
                    >
                      <span>Sign in to continue</span>
                      <span className="font-bold tabular-nums">₹{total}</span>
                    </Button>
                  </div>
                ) : hasAddress ? (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setPayError(null);
                      setStep("payment");
                    }}
                    className="flex w-full items-center justify-center gap-1.5"
                  >
                    <span>Click to pay</span>
                    <span className="font-bold tabular-nums">₹{total}</span>
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-center text-[12px] font-medium text-rausch">
                      Please add a delivery address first to continue.
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        onClose();
                        onChangeLocation();
                      }}
                      className="flex w-full items-center justify-center gap-1.5"
                    >
                      <span>Add address &amp; pay</span>
                      <span className="font-bold tabular-nums">₹{total}</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
