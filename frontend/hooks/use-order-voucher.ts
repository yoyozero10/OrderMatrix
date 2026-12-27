"use client";

import { useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/api/client";
import { couponApi } from "@/lib/api/services";
import { formatCurrency } from "@/lib/utils";

export const ORDER_VOUCHER_KEY = "om_applied_voucher";

type AppliedVoucher = {
  code: string;
  discountAmount: number;
  subtotal: number;
  userId: string;
};

export function useOrderVoucher(subtotal: number | null, userId?: string, token?: string | null) {
  const [validated, setValidated] = useState<AppliedVoucher | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const context = useRef({ subtotal, userId });
  const request = useRef(false);
  context.current = { subtotal, userId };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ORDER_VOUCHER_KEY);
      setValidated(raw ? JSON.parse(raw) as AppliedVoucher : null);
    } catch {
      setValidated(null);
    }
  }, []);

  const applied = validated && validated.subtotal === subtotal && validated.userId === userId
    ? validated
    : null;

  useEffect(() => {
    if (subtotal === null || !validated || applied) return;
    setValidated(null);
    setMessage(null);
    sessionStorage.removeItem(ORDER_VOUCHER_KEY);
    if (validated.userId === userId) {
      setCode(validated.code);
      setError("Giá trị đơn đã thay đổi. Vui lòng áp dụng lại mã giảm giá.");
    }
  }, [subtotal, userId, validated, applied]);

  async function apply(value = code) {
    if (!value.trim() || request.current) return;
    setError(null);
    setMessage(null);
    if (!token || !userId) {
      setError("Đăng nhập để áp dụng mã giảm giá.");
      return;
    }
    if (subtotal === null || subtotal <= 0) {
      setError("Chọn sản phẩm để áp dụng mã giảm giá.");
      return;
    }
    request.current = true;
    setBusy(true);
    try {
      const result = await couponApi.applyCoupon(token, { code: value.trim().toUpperCase(), orderTotal: subtotal });
      if (context.current.subtotal !== subtotal || context.current.userId !== userId) {
        setError("Giỏ hàng đã thay đổi. Vui lòng áp dụng lại mã giảm giá.");
        return;
      }
      const next = { code: result.coupon.code, discountAmount: result.discountAmount, subtotal, userId };
      setValidated(next);
      sessionStorage.setItem(ORDER_VOUCHER_KEY, JSON.stringify(next));
      setCode("");
      setMessage(`Đã áp dụng mã ${next.code} và giảm ${formatCurrency(next.discountAmount)}.`);
    } catch (cause) {
      setError(getErrorMessage(cause, "Chưa áp dụng được mã giảm giá. Vui lòng thử lại."));
    } finally {
      request.current = false;
      setBusy(false);
    }
  }

  function remove() {
    setValidated(null);
    setCode("");
    setMessage(null);
    setError(null);
    sessionStorage.removeItem(ORDER_VOUCHER_KEY);
  }

  return { applied, apply, busy, code, error, message, remove, setCode };
}
