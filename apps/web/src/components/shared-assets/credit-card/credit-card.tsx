"use client";

import * as React from "react";
import { Check, Copy, Wifi } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CreditCardProps {
  type?: "brand-dark" | "brand-light";
  company?: string;
  cardNumber?: string;
  cardHolder?: string;
  cardExpiration?: string;
  cvv?: string;
  className?: string;
}

export default function CreditCard({
  type = "brand-dark",
  company = "Hopp",
  cardNumber = "6070 9500 0000 0008",
  cardHolder = "HOPP MEMBER",
  cardExpiration = "12/30",
  cvv = "123",
  className,
}: CreditCardProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(cardNumber.replace(/\s+/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const isDark = type === "brand-dark";

  return (
    <div
      className={cn(
        "relative flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-[16px] p-4 shadow-airbnb select-none",
        isDark
          ? "bg-[#1C1C1E] text-white"
          : "border border-hairline bg-canvas text-ink",
        className
      )}
    >
      {/* Brand Rausch geometric accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#ff385c]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 right-8 h-28 w-28 rounded-full bg-[#ff385c]/15"
      />

      {/* Top Row: Brand Wordmark + Contactless + Debit */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-[family-name:var(--font-chillax)] text-[20px] font-bold leading-none tracking-[-0.04em] text-[#ff385c]">
            {company}
          </span>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider",
              isDark
                ? "bg-white/10 text-white/80"
                : "bg-surface-soft text-muted"
            )}
          >
            Debit
          </span>
        </div>

        <Wifi
          className={cn(
            "h-4 w-4 rotate-90",
            isDark ? "text-white/60" : "text-muted"
          )}
          strokeWidth={1.75}
        />
      </div>

      {/* Middle Row: EMV Chip + Card Number */}
      <div className="relative z-10 space-y-2.5">
        <div className="flex items-center justify-between">
          {/* Realistic EMV Chip */}
          <svg
            viewBox="0 0 44 32"
            className="h-7 w-9"
            aria-hidden="true"
          >
            <rect
              x="0.5"
              y="0.5"
              width="43"
              height="31"
              rx="5"
              fill="#D4AF37"
              stroke="#B5922A"
            />
            <path
              d="M14 1v30M30 1v30M1 11h13M1 21h13M30 11h13M30 21h13M14 16h16"
              stroke="#8F7018"
              strokeWidth="1.1"
              fill="none"
            />
          </svg>

          <button
            type="button"
            onClick={handleCopyNumber}
            title="Copy card number"
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors",
              isDark
                ? "bg-white/10 text-white/80 hover:bg-white/20"
                : "bg-surface-soft text-ink hover:bg-surface-strong"
            )}
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#ff385c]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        </div>

        <p className="font-mono text-[16px] font-semibold tracking-[0.14em] tabular-nums sm:text-[17px]">
          {cardNumber}
        </p>
      </div>

      {/* Bottom Row: Card Holder, Expiry, CVV & RuPay Mark */}
      <div className="relative z-10 flex items-end justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-[9px] font-medium uppercase tracking-wider",
              isDark ? "text-white/55" : "text-muted"
            )}
          >
            Card Holder
          </p>
          <p className="truncate text-[12px] font-semibold uppercase tracking-wide">
            {cardHolder}
          </p>
        </div>

        <div className="flex items-end gap-3 tabular-nums">
          <div>
            <p
              className={cn(
                "text-[9px] font-medium uppercase tracking-wider",
                isDark ? "text-white/55" : "text-muted"
              )}
            >
              Expires
            </p>
            <p className="text-[12px] font-semibold">{cardExpiration}</p>
          </div>

          <div>
            <p
              className={cn(
                "text-[9px] font-medium uppercase tracking-wider",
                isDark ? "text-white/55" : "text-muted"
              )}
            >
              CVV
            </p>
            <p className="text-[12px] font-semibold">{cvv}</p>
          </div>

          {/* RuPay Mark */}
          <div className="pl-1 text-right leading-none">
            <span className="text-[13px] font-extrabold italic tracking-tight">
              <span className={isDark ? "text-white" : "text-ink"}>Ru</span>
              <span className="text-[#ff385c]">Pay</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
