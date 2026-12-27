import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-mist bg-cloud/75 backdrop-blur-md p-5",
        className
      )}
      {...props}
    />
  );
}
