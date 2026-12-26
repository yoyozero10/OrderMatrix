"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatusPill } from "@/components/order/status-pill";
import { getErrorMessage } from "@/lib/api/client";
import { orderApi } from "@/lib/api/services";
import type { Order } from "@/lib/api/types";
import { getShippingMethodLabel } from "@/lib/shipping";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

export default function OrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const auth = useRequireAuth();

  const orderId = params?.id as string;

  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchOrderDetails = async () => {
    if (!auth.accessToken || !orderId) return;

    setIsLoading(true);
    setError(null);
    try {
      const response = await orderApi.getById(auth.accessToken, orderId);
      setOrder(response);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải chi tiết đơn hàng"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (auth.isAuthenticated && orderId) {
      void fetchOrderDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isAuthenticated, auth.accessToken, orderId]);

  const handleCancelOrder = async () => {
    if (!order || !auth.accessToken) return;

    if (!confirm("Bạn có chắc muốn hủy đơn hàng này không?")) return;

    setIsCancelling(true);
    setError(null);
    setNotice(null);
    try {
      await orderApi.cancel(auth.accessToken, order.id);
      setNotice("Đã hủy đơn hàng và hoàn lại tồn kho.");
      void fetchOrderDetails();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể hủy đơn hàng"));
    } finally {
      setIsCancelling(false);
    }
  };

  const handleRequestReturn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order || !auth.accessToken || !returnReason.trim()) return;

    setIsSubmittingReturn(true);
    setError(null);
    setNotice(null);
    try {
      await orderApi.requestReturn(auth.accessToken, order.id, returnReason.trim());
      setShowReturnForm(false);
      setReturnReason("");
      setNotice("Đã gửi yêu cầu đổi trả / hoàn tiền. Quản trị viên sẽ xem xét trong thời gian sớm nhất.");
      void fetchOrderDetails();
    } catch (err) {
      setError(getErrorMessage(err, "Không thể gửi yêu cầu đổi trả / hoàn tiền"));
    } finally {
      setIsSubmittingReturn(false);
    }
  };

  if (!auth.isReady || isLoading) {
    return <Card className="py-14 text-center text-sm text-slate">Đang tải chi tiết đơn hàng...</Card>;
  }

  if (error && !order) {
    return (
      <div className="space-y-4">
        <Card className="border-rose-200 bg-rose-50 py-4 text-center text-sm text-rose-700">{error}</Card>
        <Button onClick={() => router.push("/orders")}>Quay lại danh sách đơn</Button>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <Card className="py-14 text-center text-sm text-slate">Không tìm thấy đơn hàng</Card>
        <Button onClick={() => router.push("/orders")}>Quay lại danh sách đơn</Button>
      </div>
    );
  }

  const { shippingAddress } = order;
  const subtotalAmount =
    order.subtotalAmount ??
    (order.items?.reduce((sum, item) => sum + Number(item.subtotal ?? 0), 0) || order.totalAmount);
  const discountAmount = Number(order.discountAmount ?? 0);
  const shippingFee = Number(order.shippingFee ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Button variant="ghost" size="sm" onClick={() => router.push("/orders")}>
          &larr; Danh sách đơn hàng
        </Button>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
          >
            In hóa đơn (PDF)
          </Button>
          {order.orderStatus === "pending" && (
            <Button
              variant="danger"
              size="sm"
              disabled={isCancelling}
              onClick={() => void handleCancelOrder()}
            >
              {isCancelling ? "Đang hủy..." : "Hủy đơn hàng"}
            </Button>
          )}
          {order.orderStatus === "completed" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowReturnForm((v) => !v)}
            >
              Yêu cầu đổi trả / hoàn tiền
            </Button>
          )}
        </div>
      </div>

      {/* Print-only Invoice Header */}
      <div className="hidden print:block border-b border-black/15 pb-4 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-lg font-bold text-[#1d1d1f]">ORDERMATRIX STORE</p>
            <p className="text-xs text-[#6e6e73]">Hóa đơn bán hàng điện tử</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-bold text-[#1d1d1f]">{order.orderCode}</p>
            <p className="text-[#6e6e73]">Ngày lập: {formatDate(order.createdAt)}</p>
          </div>
        </div>
      </div>

      {notice && (
        <Card className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">{notice}</Card>
      )}

      {error && (
        <Card className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      )}

      {showReturnForm && order.orderStatus === "completed" && (
        <Card className="p-5 space-y-3 border-orange-200 bg-orange-50/40">
          <h3 className="text-sm font-bold text-ink">Gửi yêu cầu đổi trả / hoàn tiền</h3>
          <form className="space-y-3" onSubmit={handleRequestReturn}>
            <textarea
              rows={3}
              required
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Mô tả lý do bạn muốn đổi trả hoặc hoàn tiền (VD: sản phẩm bị trầy xước, sai màu...)"
              className="w-full rounded-xl border border-black/10 bg-white p-3 text-xs text-ink focus:border-[#0071e3] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" loading={isSubmittingReturn}>
                Gửi yêu cầu
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowReturnForm(false)}
              >
                Đóng
              </Button>
            </div>
          </form>
        </Card>
      )}

      {order.orderStatus === "return_requested" && (
        <Card className="border-orange-200 bg-orange-50 p-4 text-xs text-orange-900 space-y-1">
          <p className="font-bold">Đang chờ duyệt yêu cầu đổi trả / hoàn tiền</p>
          {order.returnReason && <p>Lý do: {order.returnReason}</p>}
        </Card>
      )}

      {order.orderStatus === "refunded" && (
        <Card className="border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900 space-y-1">
          <p className="font-bold">Đơn hàng đã được phê duyệt hoàn tiền</p>
          {order.returnReason && <p>Lý do hoàn trả: {order.returnReason}</p>}
        </Card>
      )}

      {order.orderStatus === "completed" && order.returnRejectionNote && (
        <Card className="border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
          <p className="font-bold">Yêu cầu đổi trả trước đó chưa được phê duyệt</p>
          <p>Phản hồi từ cửa hàng: {order.returnRejectionNote}</p>
        </Card>
      )}

      <SectionHeading
        eyebrow={`Đặt ngày ${formatDate(order.createdAt)}`}
        title={`Đơn hàng ${order.orderCode}`}
        description="Chi tiết sản phẩm, thông tin giao vận và lịch sử trạng thái đơn hàng."
        rightSlot={
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate">Trạng thái:</span>
            <StatusPill status={order.orderStatus} />
          </div>
        }
      />

      <div className="grid gap-6 md:grid-cols-[1.5fr_1fr]">
        {/* Left Side: Order Items & Price Breakdown */}
        <Card className="p-6 space-y-4">
          <h2 className="font-heading text-lg font-black text-ink">Sản phẩm đã đặt</h2>
          <div className="divide-y divide-slate/10">
            {order.items?.map((item) => {
              const variantLabels = item.variantSnapshot
                ? Object.entries(item.variantSnapshot).map(([k, v]) => `${k}: ${v}`)
                : [];
              return (
                <div key={item.id} className="flex justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="space-y-1">
                    <p className="font-semibold text-ink text-sm">{item.productNameSnapshot}</p>
                    {variantLabels.length > 0 && (
                      <p className="text-xs text-slate">{variantLabels.join(" · ")}</p>
                    )}
                    {item.skuSnapshot && (
                      <p className="font-mono text-[11px] text-slate">SKU: {item.skuSnapshot}</p>
                    )}
                    <p className="text-xs text-slate">
                      {formatCurrency(item.unitPriceSnapshot)} × {item.quantity}
                    </p>
                  </div>
                  <p className="font-semibold text-ink text-sm shrink-0 [font-variant-numeric:tabular-nums]">
                    {formatCurrency(item.subtotal)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate/15 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate">
              <span>Tạm tính hàng hóa</span>
              <span className="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                {formatCurrency(subtotalAmount)}
              </span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>
                  Giảm giá{order.couponCodeSnapshot ? ` (${order.couponCodeSnapshot})` : ""}
                </span>
                <span className="[font-variant-numeric:tabular-nums]">
                  -{formatCurrency(discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate">
              <span>Phí vận chuyển ({getShippingMethodLabel(order.shippingMethod)})</span>
              <span className="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                {shippingFee === 0 ? "Miễn phí" : formatCurrency(shippingFee)}
              </span>
            </div>
            <div className="border-t border-slate/15 pt-3 flex justify-between items-center">
              <span className="font-bold text-ink">Tổng thanh toán</span>
              <span className="font-heading text-xl font-black text-ink [font-variant-numeric:tabular-nums]">
                {formatCurrency(order.totalAmount)}
              </span>
            </div>
          </div>
        </Card>

        {/* Right Side: Shipping, Tracking & Payment Info */}
        <div className="space-y-5">
          <Card className="p-6 space-y-3">
            <h2 className="font-heading text-lg font-black text-ink">Giao hàng & Vận đơn</h2>
            <div className="space-y-1.5 text-sm text-slate">
              <p className="font-semibold text-ink">{shippingAddress.fullName}</p>
              <p>SĐT: {shippingAddress.phone}</p>
              <p>
                {[
                  shippingAddress.address,
                  shippingAddress.ward,
                  shippingAddress.district,
                  shippingAddress.city
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              <div className="pt-2 mt-2 border-t border-slate/15 space-y-1">
                <p>
                  Phương thức:{" "}
                  <span className="font-semibold text-ink">
                    {getShippingMethodLabel(order.shippingMethod)}
                  </span>
                </p>
                {order.shippingCarrier && (
                  <p>
                    Đơn vị vận chuyển:{" "}
                    <span className="font-semibold text-ink">{order.shippingCarrier}</span>
                  </p>
                )}
                {order.trackingCode && (
                  <p>
                    Mã vận đơn:{" "}
                    <span className="font-mono font-bold text-[#0071e3]">{order.trackingCode}</span>
                  </p>
                )}
                {order.note && (
                  <p>
                    Ghi chú: <span className="italic text-ink">{order.note}</span>
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <h2 className="font-heading text-lg font-black text-ink">Thanh toán</h2>
            <div className="space-y-2 text-sm text-slate">
              <div className="flex justify-between">
                <span>Phương thức:</span>
                <span className="font-semibold text-ink">{order.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span>Trạng thái:</span>
                <span
                  className={`font-semibold uppercase ${order.paymentStatus === "paid" ? "text-emerald-700" : "text-amber-600"}`}
                >
                  {order.paymentStatus}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
