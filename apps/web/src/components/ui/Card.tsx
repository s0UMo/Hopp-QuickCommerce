import * as React from "react";
import { cn } from "@/lib/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  bordered?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, hoverable = false, bordered = true, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "rounded-md bg-surface-card text-ink",
          bordered && "border border-hairline",
          hoverable && "transition-shadow duration-200 hover:shadow-airbnb",
          className
        )}
        {...props}
      />
    );
  }
);
Card.displayName = "Card";
