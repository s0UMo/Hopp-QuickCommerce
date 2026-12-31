"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { MessageSquare, Send, X, Plus, Check, Ticket } from "lucide-react";
import type { ProductItem } from "@hopp/shared";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCartStore } from "@/store/cartStore";
import { getApiUrl } from "@/lib/api";
import { cn } from "@/lib/cn";

interface SupportTicketSummary {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  order_id?: string | null;
  resolution_note?: string | null;
  refund_amount_inr?: number | null;
  created_at: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: ProductItem[];
  ticket?: SupportTicketSummary | null;
  ticketRequiresAuth?: boolean;
}

const STARTER_PROMPTS = [
  "What snacks are under ₹100?",
  "Do you have milk in stock?",
  "Where is my latest order?",
];

export function SupportChatWidget() {
  const { session } = useAuth();
  const location = useCartStore((s) => s.location);
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);

  const [open, setOpen] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Ask about product availability, prices, or your recent order status.",
    },
  ]);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setSending(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${getApiUrl()}/api/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.content })),
          warehouseId: location.warehouse?.id,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        products?: ProductItem[];
        createdTicket?: SupportTicketSummary | null;
        ticketRequiresAuth?: boolean;
        error?: string;
      };

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            res.ok && data.reply
              ? data.reply
              : data.error ?? "Unable to answer right now.",
          products: data.products ?? [],
          ticket: data.createdTicket ?? null,
          ticketRequiresAuth: Boolean(data.ticketRequiresAuth),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: "Unable to reach Hopp assistant.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[1500]">
      <AnimatePresence>
        {open && (
          <motion.div
            key="support-chat-window"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mb-3 flex h-[480px] w-[350px] max-w-[calc(100vw-2.5rem)] origin-bottom-right flex-col overflow-hidden rounded-lg border border-hairline bg-canvas shadow-airbnb"
          >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
            <h2 className="text-[15px] font-semibold text-ink">
              Hopp Assistant
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-strong text-ink hover:bg-hairline-soft"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
          >
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className={cn(
                  "flex flex-col gap-2",
                  msg.role === "user" ? "items-end" : "items-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-md px-3.5 py-2.5 text-[13px] leading-[1.45]",
                    msg.role === "user"
                      ? "bg-ink text-white"
                      : "bg-surface-soft text-ink"
                  )}
                >
                  {msg.content}
                </div>

                {msg.products && msg.products.length > 0 && (
                  <div className="w-full divide-y divide-hairline-soft border-y border-hairline-soft">
                    {msg.products.map((prod) => {
                      const inCart = cartItems.some(
                        (i) => i.product.id === prod.id
                      );
                      return (
                        <div
                          key={prod.id}
                          className="flex items-center justify-between gap-2.5 py-2"
                        >
                          <Link
                            href={`/products/${prod.id}`}
                            className="flex min-w-0 flex-1 items-center gap-2.5"
                          >
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xs bg-surface-soft">
                              {prod.image_urls[0] && (
                                <img
                                  src={prod.image_urls[0]}
                                  alt={prod.title}
                                  className="h-full w-full object-contain p-0.5"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[12px] font-semibold text-ink hover:underline">
                                {prod.title}
                              </div>
                              <div className="text-[12px] tabular-nums text-muted">
                                {prod.unit} · ₹{prod.price_inr}
                              </div>
                            </div>
                          </Link>

                          <button
                            type="button"
                            disabled={prod.stock_qty <= 0}
                            onClick={() => addItem(prod)}
                            className={cn(
                              "flex h-7 shrink-0 items-center gap-1 rounded-xs px-2 text-[12px] font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-95",
                              inCart
                                ? "bg-ink text-white"
                                : "border border-hairline bg-canvas text-ink hover:border-ink"
                            )}
                          >
                            {inCart ? (
                              <>
                                <Check className="h-3 w-3" />
                                Added
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                Add
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {msg.ticket && (
                  <div className="mt-2.5 rounded-sm border border-hairline bg-canvas p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink">
                        <Ticket className="h-3.5 w-3.5 text-rausch" />
                        Ticket #{msg.ticket.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize",
                          msg.ticket.status === "resolved"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rausch/10 text-rausch"
                        )}
                      >
                        {msg.ticket.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] font-medium text-ink">
                      {msg.ticket.subject}
                    </p>
                    {msg.ticket.resolution_note && (
                      <p className="mt-1 text-[11px] text-emerald-700">
                        {msg.ticket.resolution_note}
                      </p>
                    )}
                    <Link
                      href="/account?tab=support"
                      onClick={() => setOpen(false)}
                      className="mt-2 inline-block text-[12px] font-semibold text-rausch hover:underline"
                    >
                      View in Customer Support →
                    </Link>
                  </div>
                )}

                {msg.ticketRequiresAuth && (
                  <div className="mt-2.5 rounded-sm border border-hairline bg-canvas p-2.5">
                    <p className="text-[12px] text-muted">
                      Sign in to raise and track this support ticket.
                    </p>
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="mt-1 inline-block text-[12px] font-semibold text-rausch hover:underline"
                    >
                      Sign in →
                    </Link>
                  </div>
                )}
              </motion.div>
            ))}

            {sending && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                aria-label="Assistant is thinking"
                className="inline-flex items-center gap-1.5 rounded-md bg-surface-soft px-3.5 py-3"
              >
                {[0, 1, 2].map((dot) => (
                  <motion.span
                    key={dot}
                    animate={{ y: [0, -4, 0], opacity: [0.35, 1, 0.35] }}
                    transition={{
                      duration: 0.75,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: dot * 0.15,
                    }}
                    className="h-1.5 w-1.5 rounded-full bg-muted"
                  />
                ))}
              </motion.div>
            )}
          </div>

          {/* Starter Prompts */}
          {messages.length <= 2 && (
            <div className="flex flex-wrap gap-1.5 border-t border-hairline-soft px-3 py-2">
              {STARTER_PROMPTS.map((prompt) => (
                <motion.button
                  key={prompt}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => sendMessage(prompt)}
                  className="rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-ink"
                >
                  {prompt}
                </motion.button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-hairline px-3 py-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about items or orders..."
              className="h-9 flex-1 bg-transparent px-1 text-[13px] text-ink placeholder:text-muted focus:outline-none"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.92 }}
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rausch text-white transition-colors hover:bg-rausch-active disabled:bg-rausch-disabled"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
            </motion.button>
          </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((o) => !o)}
        aria-label="Open Hopp Assistant"
        className="ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-rausch text-white shadow-airbnb transition-colors hover:bg-rausch-active"
      >
        {open ? (
          <X className="h-5 w-5" strokeWidth={1.75} />
        ) : (
          <MessageSquare className="h-5 w-5" strokeWidth={1.75} />
        )}
      </motion.button>
    </div>
  );
}
