import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const variantClass: Record<Variant, string> = {
  primary:
    "border-transparent bg-moss text-white hover:bg-moss-strong",
  secondary:
    "border-mist bg-cloud text-ink hover:border-moss/40 hover:bg-canvas",
  ghost:
    "border-transparent bg-transparent text-ink hover:bg-mist/40",
  danger:
    "border-transparent bg-danger text-white hover:bg-danger-strong"
};

const sizeClass: Record<Size, string> = {
  sm: "min-h-9 px-3.5 py-1.5 text-xs",
  md: "min-h-10 px-4 py-2 text-sm",
  lg: "min-h-12 px-5 py-2 text-sm"
};

const baseClass = "inline-flex items-center justify-center gap-2 rounded-lg border text-center font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55";

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(baseClass, variantClass[variant], sizeClass[size], className)}
        {...props}
      >
        {loading ? <><span className="control-spinner" aria-hidden="true" />Đang xử lý…</> : children}
      </button>
    );
  }
);

Button.displayName = "Button";

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant = "primary", size = "md", className, ...props }: ButtonLinkProps) {
  return <Link className={cn(baseClass, variantClass[variant], sizeClass[size], className)} {...props} />;
}
