import { forwardRef } from "react";
import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          "h-11 w-full min-w-0 rounded-lg border border-slate/40 bg-cloud px-3 text-sm text-ink transition-colors [&_option]:bg-cloud [&_option]:text-ink [&_optgroup]:bg-cloud [&_optgroup]:text-slate",
          "focus:border-moss disabled:bg-canvas disabled:text-slate",
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);

Select.displayName = "Select";
