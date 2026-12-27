import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  title: string;
  description?: string;
  className?: string;
  rightSlot?: ReactNode;
  as?: "h1" | "h2";
};

export function SectionHeading({
  title,
  description,
  className,
  rightSlot,
  as: Heading = "h1"
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "page-heading flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div>
        <Heading className="page-title">{title}</Heading>
        {description ? <p className="mt-2 max-w-2xl text-sm text-slate">{description}</p> : null}
      </div>
      {rightSlot}
    </div>
  );
}
