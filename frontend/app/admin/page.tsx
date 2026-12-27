"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MetricCard } from "@/components/admin/metric-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { getErrorMessage } from "@/lib/api/client";
import { adminApi, adminInventoryApi } from "@/lib/api/services";
import type { AdminOrderSummary, LowStockVariant, OrderStats } from "@/lib/api/types";
import { ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

export default function AdminDashboardPage() {
  const auth = useRequireAuth({ adminOnly: true });
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [lowStock, setLowStock] = useState<LowStockVariant[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedRange, setAppliedRange] = useState<{ startDate?: string; endDate?: string }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async (range?: { startDate?: string; endDate?: string }) => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, lowRes] = await Promise.all([
        adminApi.getOrderStats(auth.accessToken, {
          startDate: range?.startDate || undefined,
          endDate: range?.endDate || undefined
        }),
        adminInventoryApi.getLowStock(auth.accessToken, 5).catch(() => [] as LowStockVariant[])
      ]);
      setStats(statsRes);
      setLowStock(lowRes);
      setAppliedRange({ startDate: range?.startDate || undefined, endDate: range?.endDate || undefined });
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Không thể tải thống kê vận hành"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (auth.accessToken) {
      void loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken]);

  const applyPresetDays = (days: number | null) => {
    if (days === null) {
      setStartDate("");
      setEndDate("");
      void loadDashboard({});
      return;
    }
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    const s = start.toISOString().slice(0, 10);
    const e = end.toISOString().slice(0, 10);
    setStartDate(s);
    setEndDate(e);
    void loadDashboard({ startDate: s, endDate: e });
  };

  const handleExportCsv = async () => {
    if (!auth.accessToken || !stats || isExporting || isLoading) return;
    setIsExporting(true);
    setError(null);
    try {
      const orders = new Map<string, AdminOrderSummary>();
      for (let page = 1, lastPage = 1; page <= lastPage; page += 1) {
        const response = await adminApi.getOrders(auth.accessToken, { ...appliedRange, page, limit: 50 });
        if (page === 1) lastPage = response.meta.totalPages;
        for (const order of response.data) orders.set(order.id, order);
      }

      const escapeCsv = (val: unknown) => {
        const s = String(val ?? "");
        return `"${s.replace(/"/g, '""')}"`;
      };

      const rows: string[] = [
        [
          "Mã đơn",
          "Khách hàng",
          "Email",
          "Trạng thái",
          "Phương thức thanh toán",
          "Phương thức giao",
          "Mã vận đơn",
          "Tổng tiền (VND)",
          "Ngày tạo"
        ]
          .map(escapeCsv)
          .join(",")
      ];

      for (const order of orders.values()) {
        rows.push(
          [
            order.orderCode,
            order.customer?.fullName ?? "",
            order.customer?.email ?? "",
            ORDER_STATUS_LABELS[order.orderStatus] ?? order.orderStatus,
            order.paymentMethod,
            order.shippingMethod ?? "standard",
            order.trackingCode ?? "",
            order.totalAmount,
            order.createdAt
          ]
            .map(escapeCsv)
            .join(",")
        );
      }

      // UTF-8 BOM for proper Vietnamese characters in Microsoft Excel
      const blob = new Blob(["\uFEFF" + rows.join("\n")], {
        type: "text/csv;charset=utf-8;"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ordermatrix-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể xuất báo cáo CSV"));
    } finally {
      setIsExporting(false);
    }
  };

  const maxRevenue = useMemo(() => {
    if (!stats?.revenueByMonth.length) return 0;
    return Math.max(...stats.revenueByMonth.map((item) => item.revenue));
  }, [stats?.revenueByMonth]);

  if (isLoading && !stats) {
    return <Card className="py-14 text-center text-sm text-slate">Đang tải bảng điều khiển...</Card>;
  }

  return (
    <div className="space-y-5">
      <SectionHeading
        title="Tổng quan vận hành"
        description="Theo dõi doanh thu, đơn hàng, sản phẩm bán chạy và cảnh báo tồn kho."
        rightSlot={
          <Button
            size="sm"
            variant="secondary"
            loading={isExporting}
            disabled={!stats || isLoading}
            onClick={() => void handleExportCsv()}
          >
            Xuất báo cáo CSV
          </Button>
        }
      />

      {/* Date Range Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <form className="grid min-w-0 grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap"
          onSubmit={(event) => {
            event.preventDefault();
            void loadDashboard({ startDate, endDate });
          }}>
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate">
            Từ ngày
            <Input type="date" value={startDate} max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)} className="sm:!w-36" />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate">
            Đến ngày
            <Input type="date" value={endDate} min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)} className="sm:!w-36" />
          </label>
          <Button type="submit" loading={isLoading} className="col-span-2 min-h-11">
            Áp dụng
          </Button>
        </form>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => applyPresetDays(30)}>
            30 ngày
          </Button>
          <Button size="sm" variant="ghost" onClick={() => applyPresetDays(90)}>
            90 ngày
          </Button>
          <Button size="sm" variant="ghost" onClick={() => applyPresetDays(null)}>
            Tất cả
          </Button>
        </div>
      </Card>

      {error ? (
        <Card className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      ) : null}

      {stats && (
        <>
          {/* KPI Grid */}
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))]">
            <MetricCard
              label="Doanh thu hoàn tất"
              value={formatCurrency(stats.totalRevenue)}
              emphasize
              hint={`${stats.completedOrders ?? 0} đơn hoàn tất`}
            />
            <MetricCard
              label="Tổng đơn hàng"
              value={stats.totalOrders.toString()}
              hint={`Trung bình ${formatCurrency(stats.averageOrderValue ?? 0)}/đơn`}
            />
            <MetricCard
              label="Tỷ lệ hủy đơn"
              value={`${stats.cancellationRate ?? 0}%`}
              hint={`${stats.cancelledOrders ?? 0} hủy · ${stats.refundedOrders ?? 0} hoàn tiền`}
            />
            <MetricCard
              label="SKU cần nhập kho"
              value={String(stats.lowStockCount ?? lowStock.length)}
              hint={`${stats.outOfStockCount ?? 0} SKU đang hết hàng`}
            />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Orders by Status */}
            <Card className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
                Đơn hàng theo trạng thái
              </p>
              <div className="space-y-2">
                {ORDER_STATUS_OPTIONS.map((status) => {
                  const count = stats.ordersByStatus[status] ?? 0;
                  return (
                    <div
                      key={status}
                      className="flex items-center justify-between rounded-xl border border-slate/20 p-3 text-xs"
                    >
                      <p className="font-medium text-slate">
                        {ORDER_STATUS_LABELS[status] ?? status}
                      </p>
                      <p className="font-bold text-ink [font-variant-numeric:tabular-nums]">
                        {count}
                      </p>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Revenue By Month */}
            <Card className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
                Doanh thu theo tháng
              </p>
              {stats.revenueByMonth.length === 0 ? (
                <p className="text-sm text-slate py-6">Chưa có doanh thu trong khoảng thời gian này.</p>
              ) : (
                <div className="space-y-3">
                  {stats.revenueByMonth.map((point) => {
                    const ratio = maxRevenue ? Math.round((point.revenue / maxRevenue) * 100) : 0;
                    return (
                      <div key={point.month} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <p className="font-semibold text-ink">
                            {point.month} ({point.orders} đơn)
                          </p>
                          <p className="font-semibold text-slate [font-variant-numeric:tabular-nums]">
                            {formatCurrency(point.revenue)}
                          </p>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-mist">
                          <div
                            className="h-full rounded-full bg-moss"
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Top Selling Products / SKUs */}
            <Card className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
                Top sản phẩm / SKU bán chạy
              </p>
              {!stats.topProducts || stats.topProducts.length === 0 ? (
                <p className="text-xs text-slate py-4">Chưa có dữ liệu bán chạy từ đơn hoàn tất.</p>
              ) : (
                <div className="space-y-2">
                  {stats.topProducts.map((item, idx) => (
                    <div
                      key={`${item.sku}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-mist bg-panel p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate">
                          #{idx + 1} · {item.productName}
                        </p>
                        <p className="font-mono text-[11px] text-slate">
                          {item.sku} · Đã bán {item.unitsSold}
                        </p>
                      </div>
                      <span className="font-bold text-ink [font-variant-numeric:tabular-nums] shrink-0">
                        {formatCurrency(item.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Low Stock Alert Widget */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-[0.17em] text-rose-700">
                  Cảnh báo SKU sắp hết (stock ≤ 5)
                </p>
                <Link
                  href="/admin/inventory"
                  className="text-xs font-semibold text-moss hover:underline"
                >
                  Quản lý kho →
                </Link>
              </div>
              {lowStock.length === 0 ? (
                <p className="text-xs text-emerald-700 py-4">
                  Tất cả SKU đều đang trên ngưỡng tồn kho an toàn.
                </p>
              ) : (
                <div className="space-y-2">
                  {lowStock.slice(0, 6).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-mist bg-panel p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-ink truncate">
                          {v.product?.name ?? "Sản phẩm"}
                        </p>
                        <p className="font-mono text-[11px] text-slate truncate">
                          {v.sku} · {v.optionValues.map((o) => o.value).join(" / ")}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${
                          v.stock === 0
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {v.stock === 0 ? "Hết hàng" : `Còn ${v.stock}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
