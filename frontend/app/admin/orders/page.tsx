"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { StatusPill } from "@/components/order/status-pill";
import { adminApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import type { AdminOrderSummary, OrderStatus, PaginationMeta } from "@/lib/api/types";
import { ORDER_STATUS_OPTIONS } from "@/lib/constants";
import { getShippingMethodLabel } from "@/lib/shipping";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

export default function AdminOrdersPage() {
  const auth = useRequireAuth({ adminOnly: true });
  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [trackingDrafts, setTrackingDrafts] = useState<
    Record<string, { carrier: string; trackingCode: string }>
  >({});
  const [returnNotes, setReturnNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchOrders = async (page = 1) => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await adminApi.getOrders(auth.accessToken, {
        page,
        limit: 12,
        orderStatus: statusFilter || undefined,
        search: search || undefined
      });
      setOrders(response.data);
      setMeta(response.meta);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Không thể tải danh sách đơn hàng"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!auth.accessToken) return;
    void fetchOrders(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken, statusFilter]);

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    customNote?: string
  ) => {
    if (!auth.accessToken) return;
    setUpdatingId(orderId);
    setError(null);
    setNotice(null);
    const draft = trackingDrafts[orderId];
    try {
      const updated = await adminApi.updateOrderStatus(auth.accessToken, orderId, status, {
        note: customNote,
        shippingCarrier: draft?.carrier?.trim() || undefined,
        trackingCode: draft?.trackingCode?.trim() || undefined
      });
      setNotice(
        updated.trackingCode && status === "shipping"
          ? `Đã cập nhật đơn ${updated.orderCode} sang "${status}" (Mã vận đơn: ${updated.trackingCode}).`
          : status === "refunded"
            ? `Đã duyệt hoàn tiền và hoàn lại tồn kho cho đơn ${updated.orderCode}.`
            : `Đã cập nhật đơn ${updated.orderCode} sang "${status}".`
      );
      await fetchOrders(meta?.page || 1);
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Không thể cập nhật trạng thái đơn hàng"));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Admin"
        title="Quản lý Đơn hàng & Vận đơn"
        description="Tra cứu, cập nhật trạng thái đơn hàng, gắn mã vận đơn và xử lý yêu cầu đổi trả / hoàn tiền."
      />

      <Card className="flex flex-col gap-2 md:flex-row">
        <Input
          placeholder="Tìm theo mã đơn hoặc tên khách hàng..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="w-full md:w-56">
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as OrderStatus | "")}
          >
            <option value="">Tất cả trạng thái</option>
            {ORDER_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="ghost" onClick={() => void fetchOrders(1)}>
          Lọc
        </Button>
      </Card>

      {error ? (
        <Card className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      ) : null}
      {notice ? (
        <Card className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">
          {notice}
        </Card>
      ) : null}

      <Card className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-slate">Đang tải đơn hàng...</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-slate">Không có đơn hàng nào.</p>
        ) : (
          orders.map((order) => {
            const draft = trackingDrafts[order.id] ?? {
              carrier: order.shippingCarrier ?? "",
              trackingCode: order.trackingCode ?? ""
            };

            return (
              <div
                key={order.id}
                className="flex flex-col gap-3 rounded-xl border border-slate/20 bg-cloud p-3.5"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-sm font-bold text-ink underline"
                      >
                        {order.orderCode}
                      </Link>
                      <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-slate">
                        {getShippingMethodLabel(order.shippingMethod)}
                      </span>
                      {order.trackingCode && (
                        <span className="font-mono text-[11px] font-semibold text-[#0071e3]">
                          Vận đơn: {order.trackingCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate">
                      {order.customer?.fullName ?? "Khách hàng"} ·{" "}
                      {order.customer?.email ?? "Không có email"} · {formatDate(order.createdAt)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={order.orderStatus} />
                    <p className="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                      {formatCurrency(order.totalAmount)}
                    </p>
                    <Select
                      className="w-40"
                      value={order.orderStatus}
                      onChange={(event) =>
                        void updateOrderStatus(order.id, event.target.value as OrderStatus)
                      }
                      disabled={updatingId === order.id}
                    >
                      {ORDER_STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {/* Optional carrier & tracking inputs when order is ready to ship */}
                {order.orderStatus === "processing" && (
                  <div className="grid gap-2 pt-2 border-t border-slate/15 sm:grid-cols-3">
                    <Input
                      placeholder="Đơn vị vận chuyển (VD: GHN, GHTK...)"
                      value={draft.carrier}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...draft, carrier: e.target.value }
                        }))
                      }
                    />
                    <Input
                      placeholder="Mã vận đơn (bỏ trống sẽ tự sinh)"
                      value={draft.trackingCode}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...draft, trackingCode: e.target.value }
                        }))
                      }
                    />
                    <Button
                      size="sm"
                      loading={updatingId === order.id}
                      onClick={() => void updateOrderStatus(order.id, "shipping")}
                    >
                      Giao hàng &amp; tạo vận đơn
                    </Button>
                  </div>
                )}

                {/* Return / Refund approval panel when customer requested a return */}
                {order.orderStatus === "return_requested" && (
                  <div className="space-y-2.5 pt-2.5 border-t border-orange-200 bg-orange-50/50 rounded-xl p-3">
                    <div className="text-xs text-orange-950">
                      <span className="font-bold">Yêu cầu hoàn trả từ khách: </span>
                      <span>{order.returnReason || "Không có ghi chú lý do"}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="Ghi chú duyệt / lý do từ chối (tuỳ chọn)"
                        value={returnNotes[order.id] ?? ""}
                        onChange={(e) =>
                          setReturnNotes((prev) => ({
                            ...prev,
                            [order.id]: e.target.value
                          }))
                        }
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          loading={updatingId === order.id}
                          onClick={() =>
                            void updateOrderStatus(
                              order.id,
                              "refunded",
                              returnNotes[order.id]?.trim() ||
                                "Admin duyệt hoàn tiền & hoàn kho"
                            )
                          }
                        >
                          Duyệt hoàn tiền &amp; hoàn kho
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={updatingId === order.id}
                          onClick={() =>
                            void updateOrderStatus(
                              order.id,
                              "completed",
                              returnNotes[order.id]?.trim() ||
                                "Yêu cầu đổi trả không đủ điều kiện phê duyệt"
                            )
                          }
                        >
                          Từ chối
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </Card>

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-xl2 border border-slate/20 bg-cloud p-3">
          <Button
            variant="ghost"
            disabled={meta.page <= 1}
            onClick={() => void fetchOrders(meta.page - 1)}
          >
            Trang trước
          </Button>
          <p className="text-sm font-semibold text-slate">
            Trang {meta.page} / {meta.totalPages}
          </p>
          <Button
            variant="ghost"
            disabled={meta.page >= meta.totalPages}
            onClick={() => void fetchOrders(meta.page + 1)}
          >
            Trang sau
          </Button>
        </div>
      ) : null}
    </div>
  );
}
