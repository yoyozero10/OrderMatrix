"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { CatalogPhoto, catalogImage } from "@/components/product/catalog-photo";
import { Card } from "@/components/ui/card";
import { cartApi, couponApi } from "@/lib/api/services";
import type { Cart, Coupon } from "@/lib/api/types";
import { getErrorMessage } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useOrderVoucher } from "@/hooks/use-order-voucher";
import { loginHref } from "@/lib/auth-navigation";
import { BUY_NOW_KEY, CART_SELECTION_KEY, saveGuestSelection } from "@/lib/checkout-intent";
import {
  CART_UPDATED_EVENT,
  getGuestCartItems,
  mergeGuestCartToServer,
  type GuestCartItem,
  guestItemsToCart,
  notifyCartUpdated,
  removeGuestCartItem,
  updateGuestCartItem
} from "@/lib/guest-cart";

export default function CartPage() {
  const router = useRouter();
  const auth = useAuth();
  const isGuest = auth.isReady && !auth.isAuthenticated;

  const [cart, setCart] = useState<Cart | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  const [pendingGuest, setPendingGuest] = useState<GuestCartItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [availableCoupons, setAvailableCoupons] = useState<Coupon[]>([]);
  const [couponError, setCouponError] = useState(false);

  useEffect(() => {
    let current = true;
    void couponApi.getActiveCoupons().then((list) => {
      if (current) { setAvailableCoupons(list); setCouponError(false); }
    }).catch(() => { if (current) setCouponError(true); });
    return () => { current = false; };
  }, [loadAttempt]);

  useEffect(() => {
    const update = () => setPendingGuest(auth.isAuthenticated ? getGuestCartItems() : []);
    update();
    window.addEventListener(CART_UPDATED_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, [auth.isAuthenticated]);

  useEffect(() => {
    if (!auth.isReady) return;

    if (!auth.isAuthenticated || !auth.accessToken) {
      const guestCart = guestItemsToCart(getGuestCartItems());
      setCart(guestCart);
      setSelectedItemIds((guestCart.items ?? []).map((it) => it.id));
      setIsLoading(false);
      return;
    }

    let current = true;
    const loadCart = async () => {
      setError(null);
      setIsLoading(true);
      try {
        const response = await cartApi.getCart(auth.accessToken!);
        if (!current) return;
        setCart(response);
        setSelectedItemIds((response.items ?? []).map((it) => it.id));
      } catch (loadError) {
        if (current) {
          setCart(null);
          setError(getErrorMessage(loadError, "Không thể tải giỏ hàng"));
        }
      } finally {
        if (current) setIsLoading(false);
      }
    };

    void loadCart();
    return () => { current = false; };
  }, [auth.isReady, auth.accessToken, auth.isAuthenticated, loadAttempt]);

  const refreshCart = async () => {
    if (!auth.accessToken) {
      const guestCart = guestItemsToCart(getGuestCartItems());
      setCart(guestCart);
      const validIds = new Set((guestCart.items ?? []).map((it) => it.id));
      setSelectedItemIds((prev) => {
        const kept = prev.filter((id) => validIds.has(id));
        return kept;
      });
      return;
    }
    const updated = await cartApi.getCart(auth.accessToken);
    setCart(updated);
    notifyCartUpdated();
    const validIds = new Set((updated.items ?? []).map((it) => it.id));
    setSelectedItemIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      return kept;
    });
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    if (!auth.accessToken) {
      updateGuestCartItem(itemId, quantity);
      await refreshCart();
      return;
    }
    setBusyItemId(itemId);
    setError(null);
    try {
      await cartApi.updateItem(auth.accessToken, itemId, quantity);
      await refreshCart();
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Không thể cập nhật số lượng"));
    } finally {
      setBusyItemId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    if (!auth.accessToken) {
      removeGuestCartItem(itemId);
      await refreshCart();
      return;
    }
    setBusyItemId(itemId);
    setError(null);
    try {
      await cartApi.removeItem(auth.accessToken, itemId);
      await refreshCart();
    } catch (removeError) {
      setError(getErrorMessage(removeError, "Không thể xóa sản phẩm"));
    } finally {
      setBusyItemId(null);
    }
  };

  const items = cart?.items || [];
  const selectedSet = new Set(selectedItemIds);
  const selectedItems = items.filter((item) => selectedSet.has(item.id));
  const allSelected = items.length > 0 && selectedItems.length === items.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(items.map((it) => it.id));
    }
  };

  const toggleSelectItem = (itemId: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const selectedQuantity = selectedItems.reduce((sum, it) => sum + it.quantity, 0);
  const subtotal = selectedItems.reduce((sum, it) => sum + Number(it.subtotal ?? 0), 0);
  const { applied: appliedVoucher, apply: handleApplyVoucher, busy: isApplyingVoucher, code: voucherCode,
    error: voucherError, message: voucherMessage, remove: removeVoucher, setCode: setVoucherCode } =
    useOrderVoucher(isLoading ? null : subtotal, auth.user?.id, auth.accessToken);
  const discount = appliedVoucher
    ? Math.min(appliedVoucher.discountAmount, subtotal)
    : 0;
  const finalTotal = Math.max(0, subtotal - discount);

  const retrySync = async () => {
    if (!auth.accessToken || isSyncing) return;
    setIsSyncing(true);
    setError(null);
    try {
      await mergeGuestCartToServer(auth.accessToken);
      await refreshCart();
    } catch (cause) {
      setError(getErrorMessage(cause, "Chưa đồng bộ được túi hàng."));
    } finally {
      setIsSyncing(false);
    }
  };

  if (!auth.isReady || isLoading) return (
    <Card role="status" className="py-16 text-center text-sm text-slate">Đang tải túi hàng…</Card>
  );

  return (
    <div className="space-y-6">
      <div className="page-heading flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Túi hàng của bạn</h1>
          <p className="mt-2 text-sm text-slate">
            {items.length === 0
              ? "Túi hàng trống"
              : `Bạn đang có ${cart?.totalItems ?? items.length} sản phẩm`}
          </p>
        </div>
        <ButtonLink href="/" variant="secondary" size="sm" className="text-xs">
            Tiếp tục mua sắm
          </ButtonLink>
      </div>

      {isGuest && items.length > 0 && (
        <Card className="border-moss/20 bg-moss/5 py-3 px-4 flex flex-wrap items-center justify-between gap-2 text-xs text-moss">
          <span className="font-medium">
            Bạn đang xem giỏ hàng khách vãng lai. Đăng nhập để tự động đồng bộ giỏ hàng vào tài khoản và tiến hành đặt hàng.
          </span>
          <Button size="sm" onClick={() => router.push(loginHref("/cart"))} className="rounded-full text-xs">
            Đăng nhập ngay
          </Button>
        </Card>
      )}

      {pendingGuest.length > 0 && (
        <Card className="space-y-3">
          <p role="status" className="font-semibold">Một số sản phẩm trong túi khách chưa được đồng bộ.</p>
          <ul className="space-y-2 text-sm">
            {pendingGuest.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{row.productName} · {row.sku} × {row.quantity}</span>
                <Button size="sm" variant="ghost" disabled={isSyncing} aria-label={"Bỏ " + row.productName + " khỏi túi khách"}
                  onClick={() => removeGuestCartItem(row.id)}>Bỏ khỏi túi khách</Button>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" loading={isSyncing} onClick={() => void retrySync()}>Thử đồng bộ lại</Button>
        </Card>
      )}

      {voucherMessage && (
        <Card role="status" className="border-success/20 bg-success/5 py-3 px-4 text-xs font-semibold text-success">
          {voucherMessage}
        </Card>
      )}

      {error && (
        <Card role="alert" className="space-y-2 border-rose-200 bg-rose-50 py-3 text-sm text-rose-800">
          <p>{error}</p>
          {!cart && <Button size="sm" variant="secondary" onClick={() => setLoadAttempt((value) => value + 1)}>Thử tải lại</Button>}
        </Card>
      )}

      {!cart && error ? null : items.length === 0 ? (
        <Card className="py-20 text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-black/[0.04] mx-auto grid place-items-center text-slate">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">Chưa có sản phẩm nào trong túi</p>
            <p className="text-xs text-slate mt-1">Khám phá các thiết bị Apple đỉnh cao ngay hôm nay.</p>
          </div>
          <ButtonLink href="/" size="sm">Xem sản phẩm</ButtonLink>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Cart Items List */}
          <div className="space-y-3">
            <Card className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
              <label className="flex items-center gap-2.5 font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded accent-moss"
                />
                <span>
                  Chọn tất cả ({selectedItems.length}/{items.length} sản phẩm)
                </span>
              </label>
              <span className="text-slate">
                Các sản phẩm không chọn sẽ được giữ lại trong túi
              </span>
            </Card>

            {items.map((item) => {
              const productName = item.variant?.product?.name || item.product?.name || "Thiết bị Apple";
              const sku = item.variant?.sku || "SKU-N/A";
              const unitPrice = Number(item.variant?.price || item.product?.price || 0);
              const optionTags = item.variant?.optionValues ?? [];
              const isChecked = selectedSet.has(item.id);
              const imgUrl =
                item.variant?.imageUrl ||
                item.variant?.product?.primaryImage ||
                item.product?.primaryImage;

              return (
                <Card
                  key={item.id}
                  className={`p-4 flex flex-col sm:flex-row items-center gap-4 transition ${
                    isChecked ? "border-mist" : "opacity-65"
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Chọn ${productName}`}
                    checked={isChecked}
                    onChange={() => toggleSelectItem(item.id)}
                    className="h-4 w-4 shrink-0 rounded accent-moss cursor-pointer"
                  />
                  <div className="studio-backdrop grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-mist">
                    <CatalogPhoto source={catalogImage(productName, imgUrl)} thumbnail sizes="80px" className="h-full w-full object-cover" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1 text-center sm:text-left">
                    <h2 className="text-sm font-bold text-ink truncate">{productName}</h2>
                    {optionTags.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                        {optionTags.map((opt, idx) => (
                          <span
                            key={`${opt.optionType}-${opt.value}-${idx}`}
                            className="inline-flex items-center rounded-full border border-mist bg-panel px-2 py-0.5 text-[10.5px] font-medium text-ink"
                          >
                            {opt.value}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="font-mono text-[11px] text-slate">SKU: {sku}</p>
                    <p className="text-xs font-semibold text-ink [font-variant-numeric:tabular-nums]">
                      {formatCurrency(unitPrice)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center rounded-full border border-mist bg-panel p-1">
                      <button
                        type="button"
                        aria-label="Giảm"
                        disabled={busyItemId === item.id || item.quantity <= 1}
                        onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                        className="h-6 w-6 grid place-items-center rounded-full text-xs text-slate hover:text-ink disabled:opacity-30"
                      >
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="5" y1="12" x2="19" y2="12" />
                        </svg>
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-bold text-ink">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Tăng"
                        disabled={busyItemId === item.id}
                        onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                        className="h-6 w-6 grid place-items-center rounded-full text-xs text-slate hover:text-ink disabled:opacity-30"
                      >
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="12" y1="5" x2="12" y2="19" />
                          <line x1="5" y1="12" x2="19" y2="12" />
                        </svg>
                      </button>
                    </div>

                    <div className="min-w-[100px] text-right text-sm font-bold text-ink [font-variant-numeric:tabular-nums]">
                      {formatCurrency(item.subtotal)}
                    </div>

                    <button
                      type="button"
                      aria-label="Xóa"
                      disabled={busyItemId === item.id}
                      onClick={() => void removeItem(item.id)}
                      className="p-1.5 text-slate hover:text-danger transition"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                        <path d="M3 6h18" />
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Cart Summary & Voucher Box */}
          <div className="commerce-summary min-w-0 self-start space-y-4">
            <Card className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate">
                  Mã khuyến mãi & Ưu đãi
                </h2>
                <span className="flex items-center gap-1 rounded-full bg-moss/10 px-2 py-0.5 text-[10px] font-bold text-moss">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                    <line x1="7" y1="7" x2="7.01" y2="7" />
                  </svg>
                  Tối đa 2.000.000 ₫
                </span>
              </div>

              {/* Applied Voucher or Input Pill */}
              {appliedVoucher ? (
                <div className="flex items-center justify-between rounded-[14px] border border-success/30 bg-success/10 p-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-full bg-success grid place-items-center text-white shrink-0">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-ink tracking-wide">
                          {appliedVoucher.code}
                        </span>
                        <span className="rounded bg-success/20 px-1.5 py-0.5 text-[10px] font-bold text-success">
                          Đã áp dụng
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-success mt-0.5 [font-variant-numeric:tabular-nums]">
                        Giảm -{formatCurrency(appliedVoucher.discountAmount)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeVoucher}
                    aria-label="Gỡ mã"
                    className="text-xs font-semibold text-slate hover:text-danger px-2 py-1 transition"
                  >
                    Gỡ bỏ
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value)}
                    aria-label="Mã giảm giá"
                    placeholder="Nhập mã ưu đãi"
                    className="h-10 min-w-0 flex-1 rounded-full border border-mist bg-panel px-4 text-xs uppercase font-mono text-ink placeholder:normal-case placeholder:font-sans placeholder:text-slate focus:border-moss focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isGuest || !voucherCode.trim() || isApplyingVoucher || selectedItems.length === 0}
                    onClick={() => void handleApplyVoucher()}
                    className="h-10 px-4 text-xs font-semibold rounded-full"
                  >
                    {isApplyingVoucher ? "..." : "Áp dụng"}
                  </Button>
                </div>
              )}

              {isGuest && <p className="text-sm text-slate">Đăng nhập để áp dụng mã giảm giá.</p>}
              {voucherError && <p role="alert" className="text-sm text-rose-800">{voucherError}</p>}
              {couponError && (
                <Button size="sm" variant="ghost" onClick={() => setLoadAttempt((value) => value + 1)}>Thử tải ưu đãi lại</Button>
              )}
              {availableCoupons.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-mist">
                <div className="flex items-center justify-between text-[11px] text-slate">
                  <span className="font-medium">Ưu đãi có sẵn dành cho bạn</span>
                  <span>(Chọn 1-click)</span>
                </div>

                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-0.5">
                  {availableCoupons.map((coupon) => {
                    const isSelected = appliedVoucher?.code === coupon.code;
                    const minOrder = Number(coupon.minOrderValue || 0);
                    const isEligible = subtotal >= minOrder;
                    const diffToEligible = minOrder - subtotal;

                    const discountText =
                      coupon.discountType === "percentage"
                        ? `Giảm ${coupon.discountValue}%${
                            coupon.maxDiscountAmount
                              ? ` (tối đa ${formatCurrency(Number(coupon.maxDiscountAmount))})`
                              : ""
                          }`
                        : `Giảm ${formatCurrency(Number(coupon.discountValue))}`;

                    return (
                      <div
                        key={coupon.id}
                        className={`rounded-[14px] border p-2.5 transition-all text-xs flex items-center justify-between gap-2.5 ${
                          isSelected
                            ? "border-success bg-success/5"
                            : isEligible
                            ? "border-mist bg-panel hover:border-moss/40 hover:bg-white"
                            : "border-mist bg-black/[0.01] opacity-60"
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-ink tracking-wide">
                              {coupon.code}
                            </span>
                            <span className="font-semibold text-moss text-[11px]">
                              {discountText}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate">
                            {minOrder > 0
                              ? `Đơn tối thiểu ${formatCurrency(minOrder)}`
                              : "Áp dụng cho mọi giá trị đơn"}
                          </p>
                        </div>

                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-success shrink-0">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                            Đang dùng
                          </span>
                        ) : isEligible ? (
                          <button
                            type="button"
                            onClick={() => void handleApplyVoucher(coupon.code)}
                            disabled={isGuest || isApplyingVoucher || selectedItems.length === 0}
                            className="rounded-full bg-moss px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-moss-strong active:scale-95 shrink-0"
                          >
                            Áp dụng
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate text-right shrink-0">
                            Cần thêm {formatCurrency(diffToEligible)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              )}

              {/* Price Calculation Summary */}
              <div className="border-t border-mist pt-4 space-y-2.5 text-xs text-slate">
                <div className="flex items-center justify-between">
                  <span>Sản phẩm đã chọn:</span>
                  <span className="font-semibold text-ink">{selectedQuantity}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Tạm tính:</span>
                  <span className="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
                {appliedVoucher && (
                  <div className="flex items-center justify-between text-success font-semibold">
                    <span className="flex items-center gap-1">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                        <line x1="7" y1="7" x2="7.01" y2="7" />
                      </svg>
                      Giảm giá voucher ({appliedVoucher.code}):
                    </span>
                    <span className="[font-variant-numeric:tabular-nums]">
                      -{formatCurrency(discount)}
                    </span>
                  </div>
                )}
                <div className="border-t border-mist pt-2.5 flex items-center justify-between text-sm">
                  <span className="font-bold text-ink">Tổng thanh toán:</span>
                  <span className="text-base font-bold text-ink [font-variant-numeric:tabular-nums]">
                    {formatCurrency(finalTotal)}
                  </span>
                </div>
              </div>

              <Button
                size="lg"
                disabled={selectedItems.length === 0 || isApplyingVoucher || isSyncing}
                className="w-full text-sm font-semibold rounded-full"
                onClick={() => {
                  if (selectedItems.length === 0) return;
                  try {
                    sessionStorage.removeItem(BUY_NOW_KEY);
                    if (isGuest) {
                      sessionStorage.removeItem(CART_SELECTION_KEY);
                      saveGuestSelection(selectedItems.flatMap((item) => item.variant ? [item.variant.id] : []));
                      router.push(loginHref("/checkout"));
                    } else {
                      sessionStorage.setItem(CART_SELECTION_KEY, JSON.stringify(selectedItems.map((item) => item.id)));
                      router.push("/checkout");
                    }
                  } catch {
                    setError("Chưa lưu được sản phẩm đã chọn. Vui lòng thử lại.");
                  }
                }}
              >
                {selectedItems.length === 0
                  ? "Chọn sản phẩm để đặt hàng"
                  : isGuest
                    ? `Đăng nhập để đặt hàng (${selectedItems.length} mục)`
                    : `Tiến hành đặt hàng (${selectedItems.length} mục)`}
              </Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
