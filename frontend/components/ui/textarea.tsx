import { forwardRef } from "react";
import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          "w-full min-w-0 rounded-lg border border-slate/40 bg-cloud px-3 py-2.5 text-sm text-ink transition-colors placeholder:text-slate",
          "focus:border-moss disabled:bg-canvas disabled:text-slate",
          className
        )}
        {...props}
      />
    );
  }
);

Textarea.displayName = "Textarea";
