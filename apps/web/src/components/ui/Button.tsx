import * as React from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "pill";
export type ButtonSize = "md" | "sm";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
          variant === "primary" && [
            "rounded-sm bg-rausch text-white",
            "hover:bg-rausch-active active:bg-rausch-active",
            "disabled:cursor-not-allowed disabled:bg-rausch-disabled disabled:text-white",
            size === "md" ? "h-12 px-6 text-[16px] leading-[1.25]" : "h-10 px-4 text-[14px] leading-[1.29]",
          ],
          variant === "secondary" && [
            "rounded-sm border border-ink bg-canvas text-ink",
            "hover:bg-surface-soft active:bg-surface-strong",
            "disabled:cursor-not-allowed disabled:border-border-strong disabled:text-muted-soft",
            size === "md" ? "h-12 px-[23px] text-[16px] leading-[1.25]" : "h-10 px-4 text-[14px] leading-[1.29]",
          ],
          variant === "tertiary" && [
            "bg-transparent text-ink underline-offset-4 hover:underline",
            "disabled:cursor-not-allowed disabled:text-muted-soft",
            size === "md" ? "px-2 py-1.5 text-[16px] leading-[1.25]" : "px-2 py-1 text-[14px] leading-[1.29]",
          ],
          variant === "pill" && [
            "rounded-full bg-rausch text-white",
            "hover:bg-rausch-active active:bg-rausch-active",
            "disabled:cursor-not-allowed disabled:bg-rausch-disabled",
            size === "md" ? "px-5 py-2.5 text-[14px] leading-[1.29]" : "px-4 py-2 text-[13px] leading-[1.23]",
          ],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
