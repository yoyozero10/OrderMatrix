"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatusPill } from "@/components/order/status-pill";
import { SepayPaymentCard } from "@/components/order/sepay-payment-card";
import { getErrorMessage } from "@/lib/api/client";
import { adminApi, orderApi, reviewApi } from "@/lib/api/services";
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import type { Order, OrderItem, ReviewEligibility } from "@/lib/api/types";
import { getShippingMethodLabel } from "@/lib/shipping";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

const RATING_LABELS: Record<number, string> = {
  1: "Rất tệ",
  2: "Không hài lòng",
  3: "Bình thường",
  4: "Hài lòng",
  5: "Tuyệt vời"
};

function getOrderItemProductId(item: OrderItem): string | null {
  return item.productId ?? item.variant?.product?.id ?? item.product?.id ?? null;
}

export function OrderDetail({ orderId, admin = false }: { orderId: string; admin?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wantsQuickReview = searchParams.get("review") === "1";
  const auth = useRequireAuth({ adminOnly: admin });
  const ordersPath = admin ? "/admin/orders" : "/orders";

  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Quick review state for completed customer orders
  const [eligibilityByProduct, setEligibilityByProduct] = useState<Record<string, ReviewEligibility>>({});
  const [activeReviewProductId, setActiveReviewProductId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const fetchOrderDetails = async () => {
    if (!auth.accessToken || !orderId) return;

    setIsLoading(true);
    setError(null);
    try {
      const response = await (admin ? adminApi.getOrderById : orderApi.getById)(auth.accessToken, orderId);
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
  }, [admin, auth.isAuthenticated, auth.accessToken, orderId]);

  // Load review eligibility for each purchased product when order is completed
  useEffect(() => {
    if (admin || !auth.accessToken || !order || order.orderStatus !== "completed") return;
    const token = auth.accessToken;
    const uniqueProductIds = Array.from(
      new Set(
        (order.items ?? [])
          .map((item) => getOrderItemProductId(item))
          .filter((id): id is string => Boolean(id))
      )
    );
    if (uniqueProductIds.length === 0) return;

    let active = true;
    void Promise.all(
      uniqueProductIds.map(async (productId) => {
        try {
          const eligibility = await reviewApi.getEligibility(token, productId);
          return [productId, eligibility] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (!active) return;
      const map: Record<string, ReviewEligibility> = {};
      for (const entry of entries) {
        if (entry) map[entry[0]] = entry[1];
      }
      setEligibilityByProduct(map);

      if (wantsQuickReview) {
        const firstReviewable = uniqueProductIds.find((pid) => map[pid]?.canReview);
        if (firstReviewable) {
          setActiveReviewProductId(firstReviewable);
          setReviewRating(5);
          setReviewComment("");
          setReviewError(null);
          window.setTimeout(() => {
            document.getElementById("order-items")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        }
      }
    });

    return () => {
      active = false;
    };
  }, [admin, auth.accessToken, order, wantsQuickReview]);

  const openQuickReview = (productId: string) => {
    setActiveReviewProductId((prev) => (prev === productId ? null : productId));
    setReviewRating(5);
    setReviewComment("");
    setReviewError(null);
  };

  const handleSubmitQuickReview = async (
    event: React.FormEvent<HTMLFormElement>,
    productId: string
  ) => {
    event.preventDefault();
    if (!auth.accessToken || isSubmittingReview) return;
    setIsSubmittingReview(true);
    setReviewError(null);
    setNotice(null);
    try {
      const created = await reviewApi.submitReview(auth.accessToken, productId, {
        rating: reviewRating,
        comment: reviewComment.trim()
      });
      setEligibilityByProduct((prev) => ({
        ...prev,
        [productId]: {
          hasPurchased: true,
          hasReviewed: true,
          canReview: false,
          existingReview: created
        }
      }));
      setActiveReviewProductId(null);
      setReviewComment("");
      setNotice("Cảm ơn bạn đã gửi đánh giá sản phẩm!");
    } catch (err) {
      setReviewError(getErrorMessage(err, "Không thể gửi đánh giá sản phẩm"));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleCancelOrder = async () => {
    if (admin || !order || !auth.accessToken || isCancelling) return;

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
    if (admin || !order || !auth.accessToken || isSubmittingReturn || !returnReason.trim()) return;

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

  const handlePay = async () => {
    if (admin || !order || !auth.accessToken || isPaying) return;
    setIsPaying(true);
    setError(null);
    setNotice(null);
    try {
      const paid = await orderApi.pay(auth.accessToken, order.id);
      setOrder((previous) => ({ ...paid, statusHistory: paid.statusHistory ?? previous?.statusHistory }));
      setNotice("Thanh toán giả lập thành công.");
      await fetchOrderDetails();
    } catch (cause) {
      setError(getErrorMessage(cause, "Chưa hoàn tất thanh toán. Vui lòng thử lại."));
    } finally {
      setIsPaying(false);
    }
  };

  if (!auth.isReady || isLoading) {
    return <Card className="py-14 text-center text-sm text-slate">Đang tải chi tiết đơn hàng...</Card>;
  }

  if (error && !order) {
    return (
      <div className="space-y-4">
        <Card role="alert" className="border-rose-200 bg-rose-50 py-4 text-center text-sm text-rose-700">{error}</Card>
        <Button onClick={() => router.push(ordersPath)}>Quay lại danh sách đơn</Button>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <Card className="py-14 text-center text-sm text-slate">Không tìm thấy đơn hàng</Card>
        <Button onClick={() => router.push(ordersPath)}>Quay lại danh sách đơn</Button>
      </div>
    );
  }

  const { shippingAddress } = order;
  const canPay = !admin && order.paymentMethod === "MOCK" && order.paymentStatus === "pending" &&
    !["cancelled", "refunded", "return_requested"].includes(order.orderStatus);
  const subtotalAmount =
    order.subtotalAmount ??
    (order.items?.reduce((sum, item) => sum + Number(item.subtotal ?? 0), 0) || order.totalAmount);
  const discountAmount = Number(order.discountAmount ?? 0);
  const shippingFee = Number(order.shippingFee ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" size="sm" onClick={() => router.push(ordersPath)}>
          &larr; Danh sách đơn hàng
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
          >
            In hóa đơn (PDF)
          </Button>
          {!admin && order.orderStatus === "pending" && (
            <Button
              variant="danger"
              size="sm"
              disabled={isCancelling}
              onClick={() => void handleCancelOrder()}
            >
              {isCancelling ? "Đang hủy..." : "Hủy đơn hàng"}
            </Button>
          )}
          {!admin && order.orderStatus === "completed" && (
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
            <p className="text-lg font-bold text-ink">ORDERMATRIX STORE</p>
            <p className="text-xs text-slate">Hóa đơn bán hàng điện tử</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-bold text-ink">{order.orderCode}</p>
            <p className="text-slate">Ngày lập: {formatDate(order.createdAt)}</p>
          </div>
        </div>
      </div>

      {notice && (
        <Card role="status" className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">{notice}</Card>
      )}

      {error && (
        <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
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
              aria-label="Lý do đổi trả hoặc hoàn tiền"
              className="w-full rounded-xl border border-black/10 bg-white p-3 text-xs text-ink focus:border-moss focus:outline-none"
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
        title={`Đơn hàng ${order.orderCode}`}
        description={`Đặt ngày ${formatDate(order.createdAt)}`}
        rightSlot={
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate">Trạng thái:</span>
            <StatusPill status={order.orderStatus} />
          </div>
        }
      />

      {order.paymentMethod === "SEPAY" && auth.accessToken && (
        <SepayPaymentCard
          order={order}
          accessToken={auth.accessToken}
          admin={admin}
          onOrderUpdated={(updated) => {
            setOrder(updated);
            if (updated.paymentStatus === "paid") {
              setNotice("Thanh toán SePay VietQR đã được xác nhận tự động.");
            }
          }}
        />
      )}

      <div className="grid gap-6 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Left Side: Order Items & Price Breakdown */}
        <Card id="order-items" className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-black text-ink">Sản phẩm đã đặt</h2>
            {!admin && order.orderStatus === "completed" && (
              <span className="text-xs font-medium text-moss print:hidden">
                Đơn đã hoàn thành — bạn có thể đánh giá nhanh bên dưới
              </span>
            )}
          </div>
          <div className="divide-y divide-slate/10">
            {order.items?.map((item, idx) => {
              const productId = getOrderItemProductId(item);
              const isFirstRowForProduct =
                Boolean(productId) &&
                order.items.findIndex((entry) => getOrderItemProductId(entry) === productId) === idx;
              const eligibility = productId ? eligibilityByProduct[productId] : undefined;
              const isReviewOpen = Boolean(productId && activeReviewProductId === productId && isFirstRowForProduct);
              const variantLabels = item.variantSnapshot
                ? Object.entries(item.variantSnapshot).map(([k, v]) => `${k}: ${v}`)
                : [];
              return (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex justify-between gap-4">
                    <div className="min-w-0 space-y-1 break-words">
                      {productId ? (
                        <Link
                          href={`/products/${productId}`}
                          className="group inline-flex items-center gap-1.5 font-semibold text-ink text-sm transition hover:text-moss"
                        >
                          <span className="group-hover:underline">{item.productNameSnapshot}</span>
                          <span className="text-xs text-slate group-hover:text-moss print:hidden" aria-hidden="true">↗</span>
                        </Link>
                      ) : (
                        <p className="font-semibold text-ink text-sm">{item.productNameSnapshot}</p>
                      )}
                      {variantLabels.length > 0 && (
                        <p className="text-xs text-slate">{variantLabels.join(" · ")}</p>
                      )}
                      {item.skuSnapshot && (
                        <p className="font-mono text-[11px] text-slate">SKU: {item.skuSnapshot}</p>
                      )}
                      <p className="text-xs text-slate">
                        {formatCurrency(item.unitPriceSnapshot)} × {item.quantity}
                      </p>

                      {/* Quick Access & Quick Review Actions */}
                      {!admin && productId && (
                        <div className="flex flex-wrap items-center gap-2 pt-1.5 print:hidden">
                          <Link
                            href={`/products/${productId}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-mist bg-panel px-2.5 py-1 text-xs font-semibold text-ink transition hover:border-moss hover:text-moss"
                          >
                            Xem sản phẩm ↗
                          </Link>

                          {order.orderStatus === "completed" && isFirstRowForProduct && eligibility?.canReview && (
                            <Button
                              type="button"
                              size="sm"
                              variant={isReviewOpen ? "secondary" : "primary"}
                              onClick={() => openQuickReview(productId)}
                            >
                              {isReviewOpen ? "Đóng khung đánh giá" : "★ Đánh giá ngay"}
                            </Button>
                          )}

                          {order.orderStatus === "completed" && isFirstRowForProduct && eligibility?.hasReviewed && (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                ✓ Đã đánh giá
                                {eligibility.existingReview?.rating
                                  ? ` (${eligibility.existingReview.rating}★)`
                                  : ""}
                              </span>
                              <Link
                                href={`/products/${productId}#reviews`}
                                className="text-xs font-semibold text-moss hover:underline"
                              >
                                Xem đánh giá
                              </Link>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="font-semibold text-ink text-sm shrink-0 [font-variant-numeric:tabular-nums]">
                      {formatCurrency(item.subtotal)}
                    </p>
                  </div>

                  {/* Inline Quick Review Form */}
                  {isReviewOpen && productId && (
                    <form
                      onSubmit={(e) => void handleSubmitQuickReview(e, productId)}
                      className="rounded-2xl border border-moss/30 bg-panel p-4 space-y-3 print:hidden"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-ink">
                          Đánh giá nhanh · {item.productNameSnapshot}
                        </p>
                        <span className="text-xs font-semibold text-moss">
                          {reviewRating}/5 sao — {RATING_LABELS[reviewRating]}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Chọn số sao đánh giá">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            role="radio"
                            aria-checked={reviewRating === star}
                            aria-label={`${star} sao`}
                            onClick={() => setReviewRating(star)}
                            className={`text-2xl leading-none transition hover:scale-110 ${
                              star <= reviewRating ? "text-amber-400" : "text-slate/40"
                            }`}
                          >
                            ★
                          </button>
                        ))}
                      </div>

                      <textarea
                        rows={3}
                        required
                        minLength={5}
                        maxLength={1000}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Chia sẻ cảm nhận của bạn về thiết kế, hiệu năng, màu sắc hoặc giao hàng..."
                        aria-label="Nội dung đánh giá sản phẩm"
                        className="w-full rounded-xl border border-mist bg-cloud p-3 text-xs text-ink focus:border-moss focus:outline-none"
                      />

                      {reviewError && (
                        <p role="alert" className="text-xs font-medium text-rose-700">
                          {reviewError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="submit" size="sm" loading={isSubmittingReview}>
                          Gửi đánh giá
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setActiveReviewProductId(null)}
                        >
                          Hủy
                        </Button>
                      </div>
                    </form>
                  )}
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
                    <span className="font-mono font-bold text-moss">{order.trackingCode}</span>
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
              <div className="flex flex-wrap justify-between gap-2">
                <span>Phương thức:</span>
                <span className="font-semibold text-ink">{PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span>Trạng thái:</span>
                <span
                  className={`font-semibold uppercase ${order.paymentStatus === "paid" ? "text-emerald-800" : "text-amber-800"}`}
                >
                  {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? order.paymentStatus}
                </span>
              </div>
              {order.paymentReference && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span>Mã giao dịch:</span>
                  <span className="font-mono font-semibold text-ink">{order.paymentReference}</span>
                </div>
              )}
              {order.paidAt && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span>Thời gian thanh toán:</span>
                  <span className="font-semibold text-ink">{formatDate(order.paidAt)}</span>
                </div>
              )}
            </div>
            {canPay && <Button type="button" loading={isPaying} onClick={() => void handlePay()}>Thanh toán giả lập</Button>}
          </Card>
        </div>
      </div>
      {!!order.statusHistory?.length && (
        <Card className="space-y-3">
          <h2 className="font-heading text-lg text-ink">Lịch sử trạng thái</h2>
          <ol className="divide-y divide-mist text-sm">
            {order.statusHistory.map((entry) => (
              <li key={entry.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{ORDER_STATUS_LABELS[entry.toStatus]}</span>
                  <time dateTime={entry.createdAt} className="text-xs text-slate">{formatDate(entry.createdAt)}</time>
                </div>
                {entry.note && <p className="break-words text-slate">{entry.note}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
