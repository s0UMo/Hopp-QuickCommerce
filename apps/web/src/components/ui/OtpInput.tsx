"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";

export interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  autoFocus?: boolean;
  className?: string;
}

/**
 * React Bits-inspired segmented OTP input with spring digit pop,
 * auto-advance, backspace navigation, and clipboard paste support.
 */
export function OtpInput({
  length = 6,
  value,
  onChange,
  label,
  error,
  autoFocus = true,
  className,
}: OtpInputProps) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  React.useEffect(() => {
    if (autoFocus) {
      inputRefs.current[0]?.focus();
    }
  }, [autoFocus]);

  const updateAt = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, "");
    if (!clean) {
      const next = digits.slice();
      next[idx] = "";
      onChange(next.join(""));
      return;
    }

    // Handle multi-digit paste/autofill
    if (clean.length > 1) {
      const next = digits.slice();
      for (let i = 0; i < clean.length && idx + i < length; i++) {
        next[idx + i] = clean[i]!;
      }
      onChange(next.join("").slice(0, length));
      const focusIdx = Math.min(idx + clean.length, length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = digits.slice();
    next[idx] = clean;
    onChange(next.join(""));
    if (idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[idx]) {
        const next = digits.slice();
        next[idx] = "";
        onChange(next.join(""));
      } else if (idx > 0) {
        const next = digits.slice();
        next[idx - 1] = "";
        onChange(next.join(""));
        inputRefs.current[idx - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
      e.preventDefault();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      inputRefs.current[idx + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    updateAt(idx, pasted);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <label className="block text-[12px] font-semibold text-ink">
          {label}
        </label>
      )}
      <div className={cn("flex items-center justify-between", length > 6 ? "gap-1.5" : "gap-2")}>
        {digits.map((digit, idx) => (
          <motion.div
            key={idx}
            animate={digit ? { scale: [1, 1.06, 1] } : { scale: 1 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="flex-1"
          >
            <input
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              maxLength={length}
              value={digit}
              aria-label={`OTP digit ${idx + 1}`}
              onChange={(e) => updateAt(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={(e) => handlePaste(idx, e)}
              onFocus={(e) => e.target.select()}
              className={cn(
                "h-12 w-full rounded-sm border bg-canvas text-center font-display text-[18px] font-bold tabular-nums text-ink transition-colors focus:outline-none",
                error
                  ? "border-error focus:border-error"
                  : digit
                    ? "border-rausch bg-rausch-soft/40 focus:border-rausch"
                    : "border-hairline focus:border-ink"
              )}
            />
          </motion.div>
        ))}
      </div>
      {error && (
        <p className="text-[12px] font-medium text-error">{error}</p>
      )}
    </div>
  );
}
