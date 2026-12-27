import type { OrderStatus } from "@/lib/api/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Chờ xác nhận",
  processing: "Đang xử lý",
  shipping: "Đang giao",
  completed: "Hoàn tất",
  return_requested: "Yêu cầu hoàn trả",
  refunded: "Đã hoàn tiền",
  cancelled: "Đã hủy"
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Chờ thanh toán",
  paid: "Đã thanh toán",
  refunded: "Đã hoàn tiền",
  failed: "Thất bại"
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  processing: "bg-sky-100 text-sky-800 border-sky-200",
  shipping: "bg-teal-100 text-teal-800 border-teal-200",
  completed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  return_requested: "bg-orange-100 text-orange-800 border-orange-200",
  refunded: "bg-indigo-100 text-indigo-800 border-indigo-200",
  cancelled: "bg-rose-100 text-rose-800 border-rose-200"
};

export const PAYMENT_METHOD_LABELS = {
  COD: "Thanh toán khi nhận hàng",
  SEPAY: "Chuyển khoản VietQR (SePay)",
  MOCK: "Thanh toán trực tuyến giả lập"
} as const;

export const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  "pending",
  "processing",
  "shipping",
  "completed",
  "return_requested",
  "refunded",
  "cancelled"
];
