import { forwardRef } from "react";
import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(({ className, ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-slate/40 bg-cloud px-3 text-sm text-ink transition-colors placeholder:text-slate",
        "focus:border-moss disabled:bg-canvas disabled:text-slate",
        className
      )}
      {...props}
    />
  );
});

Input.displayName = "Input";
