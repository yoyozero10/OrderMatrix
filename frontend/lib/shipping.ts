import type { ShippingMethod } from "@/lib/api/types";

export const FREE_STANDARD_SHIPPING_THRESHOLD = 5_000_000;
export const STANDARD_SHIPPING_FEE = 30_000;
export const EXPRESS_DISCOUNT_THRESHOLD = 20_000_000;
export const EXPRESS_SHIPPING_FEE = 80_000;
export const EXPRESS_DISCOUNTED_FEE = 40_000;

export function calculateShippingFee(
  method: ShippingMethod,
  subtotalAmount: number
): number {
  if (method === "express") {
    return subtotalAmount >= EXPRESS_DISCOUNT_THRESHOLD
      ? EXPRESS_DISCOUNTED_FEE
      : EXPRESS_SHIPPING_FEE;
  }
  return subtotalAmount >= FREE_STANDARD_SHIPPING_THRESHOLD
    ? 0
    : STANDARD_SHIPPING_FEE;
}

export function getShippingMethodLabel(method?: ShippingMethod | string | null): string {
  if (method === "express") return "Giao hàng hỏa tốc (2–4 giờ)";
  return "Giao hàng tiêu chuẩn (2–3 ngày)";
}
