"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { adminCouponApi } from "@/lib/api/services";
import { getErrorMessage } from "@/lib/api/client";
import type { Coupon } from "@/lib/api/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

const emptyForm = {
  code: "", discountType: "percentage" as Coupon["discountType"],
  discountValue: "10", maxDiscountAmount: "", minOrderValue: "0",
  usageLimit: "100", startDate: "", endDate: ""
};

const numberFields = [
  { key: "discountValue", label: "Giá trị giảm", min: 0, required: true },
  { key: "maxDiscountAmount", label: "Giảm tối đa (₫)", min: 0 },
  { key: "minOrderValue", label: "Đơn tối thiểu (₫)", min: 0 },
  { key: "usageLimit", label: "Giới hạn lượt dùng", min: 1 }
] as const;

export default function AdminCouponsPage() {
  const { accessToken } = useRequireAuth({ adminOnly: true });
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    if (!accessToken) return;
    let current = true;
    setIsLoading(true);
    setLoadError(null);
    void adminCouponApi.getAllCoupons(accessToken).then((list) => {
      if (current) setCoupons(list);
    }).catch((cause) => {
      if (current) setLoadError(getErrorMessage(cause, "Chưa tải được mã giảm giá."));
    }).finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, [accessToken, attempt]);

  async function changeCoupon(coupon: Coupon, action: "toggle" | "delete") {
    if (!accessToken || busy) return;
    if (action === "delete" && !confirm(`Xóa mã ${coupon.code}?`)) return;
    setBusy(coupon.id);
    setError(null);
    setNotice(null);
    try {
      if (action === "toggle") {
        const saved = await adminCouponApi.toggleCoupon(accessToken, coupon.id);
        setCoupons((previous) => previous.map((entry) => entry.id === coupon.id ? saved : entry));
        setNotice(`Đã cập nhật trạng thái mã ${coupon.code}.`);
      } else {
        await adminCouponApi.deleteCoupon(accessToken, coupon.id);
        setCoupons((previous) => previous.filter((entry) => entry.id !== coupon.id));
        setNotice(`Đã xóa mã ${coupon.code}.`);
      }
    } catch (cause) {
      setError(getErrorMessage(cause, "Chưa lưu được thay đổi mã giảm giá."));
    } finally {
      setBusy(null);
    }
  }

  async function createCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken || busy) return;
    const code = form.code.trim().toUpperCase();
    if (!code || !form.startDate || !form.endDate || form.endDate < form.startDate) {
      setFormError("Nhập mã và khoảng ngày hiệu lực hợp lệ.");
      return;
    }
    setBusy("create");
    setFormError(null);
    setNotice(null);
    try {
      const saved = await adminCouponApi.createCoupon(accessToken, {
        code,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        maxDiscountAmount: form.discountType === "percentage" && form.maxDiscountAmount
          ? Number(form.maxDiscountAmount) : undefined,
        minOrderValue: Number(form.minOrderValue),
        usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
        startDate: new Date(`${form.startDate}T00:00:00`).toISOString(),
        endDate: new Date(`${form.endDate}T23:59:59.999`).toISOString()
      });
      setCoupons((previous) => [saved, ...previous]);
      setForm(emptyForm);
      setShowForm(false);
      setNotice(`Đã tạo mã ${saved.code}.`);
      if (loadError) setAttempt((value) => value + 1);
    } catch (cause) {
      setFormError(getErrorMessage(cause, "Chưa tạo được mã. Kiểm tra thông tin và thử lại."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeading title="Quản lý mã giảm giá" description="Thiết lập ưu đãi, thời hạn và lượt sử dụng."
        rightSlot={<Button aria-expanded={showForm} aria-controls="coupon-form" disabled={Boolean(busy)}
          onClick={() => setShowForm(!showForm)}>{showForm ? "Đóng biểu mẫu" : "Tạo mã giảm giá"}</Button>} />
      {notice && <Card role="status" className="border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{notice}</Card>}
      {error && <Card role="alert" className="border-rose-200 bg-rose-50 text-sm text-rose-800">{error}</Card>}

      <Card id="coupon-form" hidden={!showForm}>
        <h2 className="mb-4 font-heading">Tạo mã giảm giá mới</h2>
        <form onSubmit={createCoupon} className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold">
            <span>Mã giảm giá</span>
            <Input required value={form.code} placeholder="Ví dụ: SALE2026"
              onChange={(event) => setForm({ ...form, code: event.target.value })} />
          </label>
          <label className="space-y-1 text-sm font-semibold">
            <span>Loại giảm giá</span>
            <Select value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value as Coupon["discountType"] })}>
              <option value="percentage">Phần trăm (%)</option>
              <option value="fixed">Số tiền cố định (₫)</option>
            </Select>
          </label>
          {numberFields.filter(({ key }) => key !== "maxDiscountAmount" || form.discountType === "percentage").map((field) => (
            <label key={field.key} className="space-y-1 text-sm font-semibold">
              <span>{field.label}{field.key === "discountValue" && (form.discountType === "percentage" ? " (%)" : " (₫)")}</span>
              <Input type="number" min={field.min} max={field.key === "discountValue" && form.discountType === "percentage" ? 100 : undefined}
                required={"required" in field && field.required} value={form[field.key]}
                onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />
            </label>
          ))}
          <label className="space-y-1 text-sm font-semibold">
            <span>Ngày bắt đầu</span>
            <Input type="date" required value={form.startDate} max={form.endDate || undefined}
              onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
          </label>
          <label className="space-y-1 text-sm font-semibold">
            <span>Ngày kết thúc</span>
            <Input type="date" required value={form.endDate} min={form.startDate || undefined}
              onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
          </label>
          {formError && <p role="alert" className="text-sm text-rose-800 sm:col-span-2">{formError}</p>}
          <Button type="submit" loading={busy === "create"} disabled={Boolean(busy)} className="sm:col-span-2">Lưu mã giảm giá</Button>
        </form>
      </Card>

      {isLoading ? <Card role="status" className="text-sm text-slate">Đang tải mã giảm giá…</Card> : loadError ? (
        <Card role="alert" className="space-y-3">
          <p className="text-sm text-rose-800">{loadError}</p>
          <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Thử tải lại</Button>
        </Card>
      ) : coupons.length === 0 ? <Card className="text-sm text-slate">Chưa có mã giảm giá nào.</Card> : (
        <ul className="space-y-3">
          {coupons.map((coupon) => (
            <li key={coupon.id}>
              <Card className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1 break-words">
                  <p className="font-semibold">{coupon.code} · {coupon.discountType === "percentage" ? `${coupon.discountValue}%` : formatCurrency(coupon.discountValue)}</p>
                  <p className="text-xs text-slate">{coupon.usedCount ?? 0}/{coupon.usageLimit ?? "∞"} lượt dùng{coupon.minOrderValue ? ` · Đơn từ ${formatCurrency(coupon.minOrderValue)}` : ""}</p>
                  {coupon.startDate && coupon.endDate && (
                    <p className="text-xs text-slate">{formatDate(coupon.startDate)} – {formatDate(coupon.endDate)}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" aria-pressed={coupon.isActive} aria-label={`Kích hoạt mã ${coupon.code}`}
                    disabled={Boolean(busy)} onClick={() => void changeCoupon(coupon, "toggle")}>
                    {coupon.isActive ? "Đang bật" : "Đang tắt"}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={Boolean(busy)} className="text-rose-800"
                    aria-label={`Xóa mã ${coupon.code}`} onClick={() => void changeCoupon(coupon, "delete")}>Xóa</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
