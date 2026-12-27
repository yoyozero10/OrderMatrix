"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/api/client";
import { adminInventoryApi } from "@/lib/api/services";
import type {
  InventoryChangeType,
  InventoryLogItem,
  LowStockVariant,
  PaginationMeta
} from "@/lib/api/types";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

const CHANGE_TYPE_LABELS: Record<InventoryChangeType, { label: string; badge: string }> = {
  order_deduct: {
    label: "Trừ kho (Đặt hàng)",
    badge: "bg-rose-100 text-rose-700 border-rose-200"
  },
  order_cancel_restore: {
    label: "Hoàn kho (Hủy đơn)",
    badge: "bg-amber-100 text-amber-800 border-amber-200"
  },
  order_refund_restore: {
    label: "Hoàn kho (Hoàn tiền)",
    badge: "bg-indigo-100 text-indigo-700 border-indigo-200"
  },
  restock: {
    label: "Nhập kho",
    badge: "bg-emerald-100 text-emerald-700 border-emerald-200"
  },
  admin_adjust: {
    label: "Admin điều chỉnh",
    badge: "bg-slate-100 text-slate-700 border-slate-200"
  }
};

export default function AdminInventoryPage() {
  const auth = useRequireAuth({ adminOnly: true });

  const [lowStock, setLowStock] = useState<LowStockVariant[]>([]);
  const [logs, setLogs] = useState<InventoryLogItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [skuSearch, setSkuSearch] = useState("");
  const [changeTypeFilter, setChangeTypeFilter] = useState("");
  const [adjustDrafts, setAdjustDrafts] = useState<Record<string, { qty: string; note: string }>>({});
  const [busyVariantId, setBusyVariantId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = async (page = 1) => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const [lowRes, logsRes] = await Promise.all([
        adminInventoryApi.getLowStock(auth.accessToken, 5),
        adminInventoryApi.getLogs(auth.accessToken, {
          page,
          limit: 15,
          sku: skuSearch.trim() || undefined,
          changeType: changeTypeFilter || undefined
        })
      ]);
      setLowStock(lowRes);
      setLogs(logsRes.data);
      setMeta(logsRes.meta);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải dữ liệu kho hàng"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (auth.accessToken) {
      void loadAll(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken, changeTypeFilter]);

  const handleAdjust = async (variantId: string, delta: number, note?: string) => {
    if (!auth.accessToken || delta === 0) return;
    setBusyVariantId(variantId);
    setError(null);
    setNotice(null);
    try {
      await adminInventoryApi.adjustStock(auth.accessToken, variantId, {
        quantityDelta: delta,
        note: note?.trim() || undefined
      });
      setNotice(`Đã cập nhật tồn kho (${delta > 0 ? `+${delta}` : delta}) và ghi vào nhật ký.`);
      setAdjustDrafts((prev) => {
        const next = { ...prev };
        delete next[variantId];
        return next;
      });
      await loadAll(meta?.page || 1);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể điều chỉnh tồn kho"));
    } finally {
      setBusyVariantId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Kho hàng & Nhật ký tồn kho (Inventory Audit)"
        description="Theo dõi cảnh báo SKU sắp hết hàng (stock ≤ 5), nhập kho nhanh và tra cứu lịch sử mọi biến động kho."
      />

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      ) : null}
      {notice ? (
        <Card role="status" className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">
          {notice}
        </Card>
      ) : null}

      {/* Low Stock Alert Table */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-rose-700">
              Cảnh báo SKU sắp hết / hết hàng (stock ≤ 5)
            </p>
            <p className="text-xs text-slate mt-0.5">
              {lowStock.length} biến thể cần bổ sung tồn kho.
            </p>
          </div>
        </div>

        {isLoading ? (
          <p className="text-xs text-slate">Đang kiểm tra tồn kho...</p>
        ) : lowStock.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs font-medium text-emerald-700">
            Tất cả biến thể SKU đang có tồn kho an toàn (&gt; 5 sản phẩm).
          </div>
        ) : (
          <div className="space-y-2.5">
            {lowStock.map((v) => {
              const draft = adjustDrafts[v.id] ?? { qty: "10", note: "" };
              return (
                <div
                  key={v.id}
                  className="flex flex-col gap-3 rounded-xl border border-mist bg-panel p-3.5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink">
                        {v.product?.name ?? "Sản phẩm"}
                      </span>
                      <span className="font-mono text-[11px] text-slate">{v.sku}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                          v.stock === 0
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        )}
                      >
                        {v.stock === 0 ? "Hết hàng (0)" : `Còn ${v.stock}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate">
                      {v.optionValues.map((ov) => ov.value).join(" · ")} ·{" "}
                      {formatCurrency(v.price)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label={"Số lượng nhập cho " + v.sku}
                      type="number"
                      className="w-20"
                      value={draft.qty}
                      onChange={(e) =>
                        setAdjustDrafts((prev) => ({
                          ...prev,
                          [v.id]: { ...draft, qty: e.target.value }
                        }))
                      }
                    />
                    <Input
                      aria-label={"Ghi chú nhập cho " + v.sku}
                      className="w-44"
                      placeholder="Ghi chú nhập kho..."
                      value={draft.note}
                      onChange={(e) =>
                        setAdjustDrafts((prev) => ({
                          ...prev,
                          [v.id]: { ...draft, note: e.target.value }
                        }))
                      }
                    />
                    <Button
                      size="sm"
                      loading={busyVariantId === v.id}
                      disabled={Boolean(busyVariantId) || !Number.isSafeInteger(Number(draft.qty)) || Number(draft.qty) < 1}
                      onClick={() =>
                        void handleAdjust(v.id, Number(draft.qty), draft.note)
                      }
                    >
                      Nhập kho
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Inventory Audit Log */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
            Nhật ký biến động tồn kho (Audit Trail)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Tìm nhật ký kho"
              className="w-56"
              placeholder="Tìm SKU, tên SP hoặc mã đơn..."
              value={skuSearch}
              onChange={(e) => setSkuSearch(e.target.value)}
            />
            <Select
              aria-label="Loại biến động kho"
              className="w-48"
              value={changeTypeFilter}
              onChange={(e) => setChangeTypeFilter(e.target.value)}
            >
              <option value="">Tất cả loại biến động</option>
              <option value="order_deduct">Trừ kho (Đặt hàng)</option>
              <option value="order_cancel_restore">Hoàn kho (Hủy đơn)</option>
              <option value="order_refund_restore">Hoàn kho (Hoàn tiền)</option>
              <option value="restock">Nhập kho</option>
              <option value="admin_adjust">Admin điều chỉnh</option>
            </Select>
            <Button variant="ghost" size="sm" onClick={() => void loadAll(1)}>
              Lọc
            </Button>
          </div>
        </div>

        {isLoading ? (
          <p className="text-xs text-slate">Đang tải nhật ký...</p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate py-6 text-center">
            Chưa có bản ghi biến động tồn kho nào.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => {
              const metaBadge = CHANGE_TYPE_LABELS[log.changeType] ?? {
                label: log.changeType,
                badge: "bg-slate-100 text-slate-700 border-slate-200"
              };
              const isPositive = log.quantityDelta > 0;

              return (
                <div
                  key={log.id}
                  className="flex flex-col gap-2 rounded-xl border border-mist bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          metaBadge.badge
                        )}
                      >
                        {metaBadge.label}
                      </span>
                      <span className="text-xs font-bold text-ink">
                        {log.productNameSnapshot}
                      </span>
                      <span className="font-mono text-[11px] text-slate">
                        {log.skuSnapshot}
                      </span>
                      {log.referenceCode && (
                        <span className="font-mono text-[11px] font-semibold text-moss">
                          #{log.referenceCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate">
                      {log.note || "Biến động tồn kho"} ·{" "}
                      {log.actor?.fullName ? `Bởi ${log.actor.fullName} · ` : ""}
                      {formatDate(log.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-xs">
                    <span
                      className={cn(
                        "font-mono font-bold text-sm",
                        isPositive ? "text-emerald-600" : "text-rose-600"
                      )}
                    >
                      {isPositive ? `+${log.quantityDelta}` : log.quantityDelta}
                    </span>
                    <span className="rounded-lg bg-black/[0.04] px-2.5 py-1 font-mono text-[11px] text-ink">
                      {log.previousStock} → <strong>{log.newStock}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-mist">
            <Button
              size="sm"
              variant="ghost"
              disabled={meta.page <= 1}
              onClick={() => void loadAll(meta.page - 1)}
            >
              Trang trước
            </Button>
            <span className="text-xs font-semibold text-slate">
              Trang {meta.page} / {meta.totalPages}
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={meta.page >= meta.totalPages}
              onClick={() => void loadAll(meta.page + 1)}
            >
              Trang sau
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
