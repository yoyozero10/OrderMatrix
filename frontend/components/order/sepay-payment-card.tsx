"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api/client";
import { orderApi, paymentApi } from "@/lib/api/services";
import type { Order, SepayPaymentInfo } from "@/lib/api/types";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SepayPaymentCardProps {
  order: Order;
  accessToken: string;
  admin?: boolean;
  onOrderUpdated: (updated: Order) => void;
}

export function SepayPaymentCard({
  order,
  accessToken,
  admin = false,
  onOrderUpdated
}: SepayPaymentCardProps) {
  const [info, setInfo] = useState<SepayPaymentInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simNotice, setSimNotice] = useState<string | null>(null);

  const isWaitingPayment =
    order.paymentStatus === "pending" &&
    !["cancelled", "refunded", "return_requested"].includes(order.orderStatus);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    void paymentApi
      .getSepayInfo(accessToken, order.id)
      .then((res) => {
        if (active) setInfo(res);
      })
      .catch((cause) => {
        if (active) setError(getErrorMessage(cause, "Không thể tải thông tin VietQR SePay"));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, order.id, order.paymentStatus]);

  // Auto-poll order status every 4 seconds while waiting for SePay webhook
  useEffect(() => {
    if (!isWaitingPayment || admin) return;

    const timer = window.setInterval(() => {
      void orderApi
        .getById(accessToken, order.id)
        .then((latest) => {
          if (latest.paymentStatus !== order.paymentStatus || latest.orderStatus !== order.orderStatus) {
            onOrderUpdated(latest);
          }
        })
        .catch(() => undefined);
    }, 4000);

    return () => window.clearInterval(timer);
  }, [accessToken, admin, isWaitingPayment, onOrderUpdated, order.id, order.orderStatus, order.paymentStatus]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {
      setCopiedField(null);
    }
  };

  const handleSimulateWebhook = async () => {
    if (isSimulating) return;
    setIsSimulating(true);
    setError(null);
    setSimNotice(null);
    try {
      const res = await paymentApi.simulateSepayWebhook(accessToken, order.id);
      setSimNotice(
        res.status === "matched"
          ? `Đã nhận webhook SePay thành công (Mã GD: ${res.referenceCode || "OK"}).`
          : `Webhook trả trạng thái: ${res.status}`
      );
      const latest = await orderApi.getById(accessToken, order.id);
      onOrderUpdated(latest);
    } catch (cause) {
      setError(getErrorMessage(cause, "Không thể giả lập webhook SePay"));
    } finally {
      setIsSimulating(false);
    }
  };

  if (order.paymentStatus === "paid") {
    return (
      <Card className="border-emerald-200 bg-emerald-50/70 p-5 space-y-2 text-sm text-emerald-900">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold">Đã xác nhận thanh toán qua SePay VietQR</p>
          <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
            Đã thanh toán
          </span>
        </div>
        <p className="text-xs text-emerald-800">
          Số tiền: <strong>{formatCurrency(order.totalAmount)}</strong>
          {order.paymentReference ? (
            <>
              {" "}
              · Mã GD ngân hàng: <strong className="font-mono">{order.paymentReference}</strong>
            </>
          ) : null}
          {order.paidAt ? <> · Lúc {formatDate(order.paidAt)}</> : null}
        </p>
      </Card>
    );
  }

  if (!isWaitingPayment) {
    return null;
  }

  if (isLoading) {
    return (
      <Card role="status" className="p-5 text-sm text-slate">
        Đang tạo mã VietQR SePay...
      </Card>
    );
  }

  if (error && !info) {
    return (
      <Card role="alert" className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error}
      </Card>
    );
  }

  if (!info) return null;

  return (
    <Card className="border-moss/25 bg-white p-5 sm:p-6 space-y-4 print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-black text-ink">
            Quét mã VietQR thanh toán qua SePay
          </h2>
          <p className="text-xs text-slate mt-0.5">
            Mở ứng dụng ngân hàng bất kỳ, quét mã bên dưới. Hệ thống tự động xác nhận trong vài giây sau khi nhận tiền.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
          Đang chờ chuyển khoản
        </span>
      </div>

      {!info.isConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
          <strong>Chế độ cấu hình mẫu (Dev):</strong> Chưa thiết lập{" "}
          <code className="font-mono">SEPAY_BANK_CODE</code>,{" "}
          <code className="font-mono">SEPAY_ACCOUNT_NUMBER</code> và{" "}
          <code className="font-mono">SEPAY_API_KEY</code> trong{" "}
          <code className="font-mono">backend/.env</code>. Cập nhật tài khoản SePay thật của bạn khi triển khai.
        </div>
      )}

      {simNotice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {simNotice}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-[220px_minmax(0,1fr)] items-center">
        {/* VietQR Code Box */}
        <div className="mx-auto flex w-[220px] flex-col items-center justify-center rounded-2xl border border-mist bg-panel p-3 text-center">
          {!qrFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={info.qrUrl}
              alt={`Mã VietQR SePay cho đơn hàng ${info.orderCode}`}
              width={196}
              height={196}
              className="qr-surface-white h-[196px] w-[196px] rounded-xl bg-white p-1.5 object-contain"
              onError={() => setQrFailed(true)}
            />
          ) : (
            <div className="flex h-[196px] w-[196px] flex-col items-center justify-center rounded-xl bg-white p-3 text-xs text-slate">
              <p className="font-semibold text-ink">Không tải được ảnh QR</p>
              <p className="mt-1">Vui lòng chuyển khoản thủ công theo thông tin bên cạnh.</p>
            </div>
          )}
          <span className="mt-2 text-[11px] font-medium text-slate">
            Hỗ trợ Napas 24/7 · VietQR
          </span>
        </div>

        {/* Manual Transfer Details with 1-Click Copy */}
        <div className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-mist bg-panel/60 px-3.5 py-2">
            <span className="text-xs text-slate">Ngân hàng</span>
            <span className="font-semibold text-ink">{info.bankCode}</span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-mist bg-panel/60 px-3.5 py-2">
            <span className="text-xs text-slate">Chủ tài khoản</span>
            <span className="font-semibold text-ink">{info.accountName}</span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-mist bg-panel/60 px-3.5 py-2">
            <div>
              <p className="text-[11px] text-slate">Số tài khoản</p>
              <p className="font-mono font-bold text-ink">{info.accountNumber}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleCopy("account", info.accountNumber)}
            >
              {copiedField === "account" ? "Đã chép" : "Sao chép"}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-mist bg-panel/60 px-3.5 py-2">
            <div>
              <p className="text-[11px] text-slate">Số tiền chính xác</p>
              <p className="font-bold text-ink [font-variant-numeric:tabular-nums]">
                {formatCurrency(info.amount)}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleCopy("amount", String(info.amount))}
            >
              {copiedField === "amount" ? "Đã chép" : "Sao chép"}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-moss/30 bg-moss/[0.05] px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-moss">
                Nội dung chuyển khoản (bắt buộc giữ nguyên)
              </p>
              <p className="font-mono text-base font-black tracking-wide text-ink break-all">
                {info.transferContent}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCopy("content", info.transferContent)}
            >
              {copiedField === "content" ? "Đã chép" : "Sao chép"}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mist pt-3 text-xs text-slate">
        <span>
          Đơn hàng chưa thanh toán sẽ tự động hủy sau{" "}
          <strong className="text-ink">{info.timeoutMinutes} phút</strong> (trước{" "}
          {formatDate(info.expiresAt)}).
        </span>

        {!admin && info.canSimulateWebhook && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={isSimulating}
            onClick={() => void handleSimulateWebhook()}
          >
            Giả lập nhận chuyển khoản SePay (Dev)
          </Button>
        )}
      </div>
    </Card>
  );
}
