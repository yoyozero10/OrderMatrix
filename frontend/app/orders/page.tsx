"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatusPill } from "@/components/order/status-pill";
import { getErrorMessage } from "@/lib/api/client";
import { orderApi } from "@/lib/api/services";
import type { OrderStatus, OrderSummary, PaginationMeta } from "@/lib/api/types";
import { ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

export default function OrdersPage() {
  const { accessToken } = useRequireAuth();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [revision, setRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    let current = true;
    setIsLoading(true);
    setLoadError(null);
    void orderApi.getMine(accessToken, { page, limit: 20, orderStatus: status || undefined })
      .then((response) => {
        if (!current) return;
        if (page > 1 && response.data.length === 0) {
          setPage(Math.max(1, response.meta.totalPages));
          return;
        }
        setOrders(response.data);
        setMeta(response.meta);
      })
      .catch((cause) => {
        if (current) setLoadError(getErrorMessage(cause, "Chưa tải được lịch sử đơn hàng."));
      })
      .finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, [accessToken, page, revision, status]);

  async function cancel(order: OrderSummary) {
    if (!accessToken || busyId || !confirm(`Hủy đơn ${order.orderCode}?`)) return;
    setBusyId(order.id);
    setError(null);
    setNotice(null);
    try {
      await orderApi.cancel(accessToken, order.id);
      setNotice(`Đã hủy đơn ${order.orderCode}.`);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(getErrorMessage(cause, "Chưa hủy được đơn hàng."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeading title="Lịch sử đơn hàng" description="Theo dõi tiến độ giao hàng và xem chi tiết từng đơn." />
      <label className="block max-w-xs space-y-1 text-sm font-semibold">
        <span>Trạng thái đơn hàng</span>
        <Select value={status} onChange={(event) => {
          setStatus(event.target.value as OrderStatus | "");
          setPage(1);
        }}>
          <option value="">Tất cả trạng thái</option>
          {ORDER_STATUS_OPTIONS.map((value) => <option key={value} value={value}>{ORDER_STATUS_LABELS[value]}</option>)}
        </Select>
      </label>

      {notice && <Card role="status" className="border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{notice}</Card>}
      {error && <Card role="alert" className="border-rose-200 bg-rose-50 text-sm text-rose-800">{error}</Card>}

      {isLoading ? (
        <Card role="status" className="py-12 text-center text-sm text-slate">Đang tải lịch sử đơn hàng…</Card>
      ) : loadError ? (
        <Card role="alert" className="space-y-3 py-12 text-center">
          <p className="text-sm text-rose-800">{loadError}</p>
          <Button onClick={() => setRevision((value) => value + 1)}>Thử tải lại</Button>
        </Card>
      ) : orders.length === 0 ? (
        <Card className="space-y-4 py-12 text-center">
          <p className="text-sm text-slate">{status ? "Chưa có đơn ở trạng thái này." : "Bạn chưa có đơn hàng nào."}</p>
          {status
            ? <Button variant="secondary" onClick={() => { setStatus(""); setPage(1); }}>Xem tất cả đơn</Button>
            : <ButtonLink href="/#catalog">Bắt đầu mua sắm</ButtonLink>}
        </Card>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id}>
              <Card className="space-y-3 p-4">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold">#{order.orderCode}</p>
                    <p className="text-sm text-slate">{formatDate(order.createdAt)} · {formatCurrency(order.totalAmount)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={order.orderStatus} />
                    {order.orderStatus === "completed" && (
                      <ButtonLink
                        href={`/orders/${order.id}?review=1`}
                        size="sm"
                        variant="primary"
                        aria-label={`Đánh giá nhanh đơn ${order.orderCode}`}
                      >
                        ★ Đánh giá nhanh
                      </ButtonLink>
                    )}
                    <ButtonLink href={`/orders/${order.id}`} size="sm" variant="secondary"
                      aria-label={`Xem chi tiết đơn ${order.orderCode}`}>Chi tiết</ButtonLink>
                    {order.orderStatus === "pending" && (
                      <Button size="sm" variant="ghost" loading={busyId === order.id} disabled={Boolean(busyId)}
                        className="text-rose-800" onClick={() => void cancel(order)}>Hủy đơn</Button>
                    )}
                  </div>
                </div>

                {!!order.items?.length && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-mist pt-2.5 text-xs">
                    <span className="text-slate mr-1">Sản phẩm:</span>
                    {order.items.map((item) => {
                      const variantText = item.variantSnapshot
                        ? Object.values(item.variantSnapshot).join(" / ")
                        : "";
                      const label = `${item.productNameSnapshot}${variantText ? ` (${variantText})` : ""} ×${item.quantity}`;
                      return item.productId ? (
                        <Link
                          key={item.id}
                          href={`/products/${item.productId}`}
                          className="inline-flex items-center gap-1 rounded-full border border-mist bg-panel px-2.5 py-1 font-medium text-ink transition hover:border-moss hover:text-moss"
                          title="Xem lại trang sản phẩm"
                        >
                          <span className="max-w-[240px] truncate">{label}</span>
                          <span aria-hidden="true">↗</span>
                        </Link>
                      ) : (
                        <span
                          key={item.id}
                          className="inline-flex items-center rounded-full border border-mist bg-panel px-2.5 py-1 text-slate"
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      {!loadError && meta && meta.totalPages > 1 && (
        <nav aria-label="Phân trang đơn hàng" className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="secondary" disabled={isLoading || page <= 1} onClick={() => setPage(page - 1)}>Trang trước</Button>
          <span className="text-sm text-slate" aria-live="polite">Trang {page} / {meta.totalPages}</span>
          <Button variant="secondary" disabled={isLoading || page >= meta.totalPages} onClick={() => setPage(page + 1)}>Trang sau</Button>
        </nav>
      )}
    </div>
  );
}
