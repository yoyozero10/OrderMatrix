import { ORDER_STATUS_LABELS, STATUS_COLORS } from "@/lib/constants";
import type { OrderStatus } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type StatusPillProps = {
  status: OrderStatus;
};

export function StatusPill({ status }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold",
        STATUS_COLORS[status]
      )}
    >
      {ORDER_STATUS_LABELS[status] ?? status}
    </span>
  );
}
