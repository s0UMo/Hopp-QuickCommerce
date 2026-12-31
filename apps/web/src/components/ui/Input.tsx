import * as React from "react";
import { cn } from "@/lib/cn";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  floatingLabel?: boolean;
  floatingTopLabel?: string;
  error?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      floatingLabel = true,
      floatingTopLabel,
      error,
      helperText,
      id,
      value,
      defaultValue,
      onFocus,
      onBlur,
      placeholder,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const [focused, setFocused] = React.useState(false);

    const hasValue =
      value !== undefined
        ? String(value).length > 0
        : defaultValue !== undefined
          ? String(defaultValue).length > 0
          : false;
    const isFloated = focused || hasValue;

    if (floatingLabel && label) {
      const displayLabel = isFloated && floatingTopLabel ? floatingTopLabel : label;

      return (
        <div className="flex w-full flex-col gap-1.5">
          <div className="relative w-full">
            <input
              ref={ref}
              id={inputId}
              value={value}
              defaultValue={defaultValue}
              placeholder=""
              onFocus={(e) => {
                setFocused(true);
                onFocus?.(e);
              }}
              onBlur={(e) => {
                setFocused(false);
                onBlur?.(e);
              }}
              className={cn(
                "h-14 w-full rounded-[12px] border bg-canvas px-3.5 py-3.5 text-[16px] leading-[1.5] text-ink caret-rausch placeholder:text-muted/60",
                "transition-colors duration-150 focus:outline-none",
                error
                  ? "border-error"
                  : focused
                    ? "border-rausch"
                    : "border-hairline hover:border-border-strong",
                "disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-muted-soft",
                className
              )}
              {...props}
            />
            <label
              htmlFor={inputId}
              className={cn(
                "pointer-events-none absolute left-3 origin-left select-none transition-all duration-150 ease-out",
                isFloated
                  ? "-top-2.5 bg-canvas px-1.5 text-[12px] font-semibold leading-none"
                  : "top-1/2 -translate-y-1/2 px-0.5 text-[15px] font-normal",
                error
                  ? "text-error"
                  : focused
                    ? "text-rausch"
                    : isFloated
                      ? "text-ink"
                      : "text-muted"
              )}
            >
              {displayLabel}
            </label>
          </div>
          {error ? (
            <p className="text-[13px] font-medium text-error">{error}</p>
          ) : helperText ? (
            <p className="text-[13px] text-muted">{helperText}</p>
          ) : null}
        </div>
      );
    }

    return (
      <div className="flex w-full flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-[14px] font-medium leading-[1.29] text-muted"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          value={value}
          defaultValue={defaultValue}
          placeholder={placeholder}
          onFocus={onFocus}
          onBlur={onBlur}
          className={cn(
            "h-14 w-full rounded-sm border bg-canvas px-3 py-3.5 text-[16px] leading-[1.5] text-ink placeholder:text-muted",
            "transition-colors focus:border-2 focus:border-ink focus:outline-none",
            error
              ? "border-error focus:border-error"
              : "border-hairline hover:border-border-strong",
            "disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-muted-soft",
            className
          )}
          {...props}
        />
        {error ? (
          <p className="text-[13px] font-medium text-error">{error}</p>
        ) : helperText ? (
          <p className="text-[13px] text-muted">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
Input.displayName = "Input";
