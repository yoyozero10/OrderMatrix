"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/api/client";
import { addressApi, cartApi, orderApi, productApi } from "@/lib/api/services";
import type { Cart, PaymentMethod, ShippingMethod, UserAddress } from "@/lib/api/types";
import {
  calculateShippingFee,
  EXPRESS_DISCOUNT_THRESHOLD,
  FREE_STANDARD_SHIPPING_THRESHOLD
} from "@/lib/shipping";
import { cn, formatCurrency } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { ORDER_VOUCHER_KEY, useOrderVoucher } from "@/hooks/use-order-voucher";
import { loginHref } from "@/lib/auth-navigation";
import { BUY_NOW_KEY, CART_SELECTION_KEY, readBuyNow, type BuyNowSnapshot } from "@/lib/checkout-intent";

const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: "COD", label: "Thanh toán khi nhận hàng (COD)" },
  { value: "SEPAY", label: "Chuyển khoản VietQR tự động (SePay)" },
  { value: "MOCK", label: "Thanh toán trực tuyến giả lập (MOCK)" }
];

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk-${crypto.randomUUID()}`;
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function CheckoutPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNowMode = searchParams.get("mode") === "buyNow";
  const auth = useRequireAuth({ redirectTo: loginHref(isBuyNowMode ? "/checkout?mode=buyNow" : "/checkout") });

  const [cart, setCart] = useState<Cart | null>(null);
  const [selectedCartItemIds, setSelectedCartItemIds] = useState<string[] | null>(null);
  const [buyNowItem, setBuyNowItem] = useState<BuyNowSnapshot | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<UserAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState("Nhà riêng");

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>("standard");
  const [note, setNote] = useState("");

  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    address: "",
    ward: "",
    district: "",
    city: "TP. Hồ Chí Minh"
  });

  // Stable Idempotency-Key per unique checkout payload fingerprint
  const idempotencyRef = useRef<{ fingerprint: string; key: string }>({
    fingerprint: "",
    key: ""
  });

  useEffect(() => {
    if (!auth.isAuthenticated || !auth.accessToken) return;
    const token = auth.accessToken;
    let current = true;

    const loadCheckoutData = async () => {
      setIsLoading(true);
      setLoadError(null);
      setError(null);
      try {
        const snapshot = isBuyNowMode ? readBuyNow() : null;
        const rawSelection = isBuyNowMode ? null : sessionStorage.getItem(CART_SELECTION_KEY);
        const ids: unknown = rawSelection === null ? null : JSON.parse(rawSelection);
        const [addressesRes, cartRes, latestProduct] = await Promise.all([
          addressApi.getAll(token).catch(() => [] as UserAddress[]),
          isBuyNowMode ? null : cartApi.getCart(token),
          snapshot ? productApi.getProductById(snapshot.productId) : null
        ]);
        if (!current) return;
        const selection = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : null;
        if (selection?.some((id) => !cartRes?.items.some((item) => item.id === id))) {
          setLoadError("Một số sản phẩm đã chọn không còn trong túi hàng. Hãy quay lại túi hàng để chọn lại.");
        }
        setSelectedCartItemIds(selection);
        setCart(cartRes);
        setBuyNowItem(null);
        if (snapshot && latestProduct) {
          const variant = latestProduct.variants?.find((entry) => entry.id === snapshot.variantId && entry.status === "active");
          if (!variant || variant.stock < snapshot.quantity) {
            setLoadError("Cấu hình đã chọn không còn đủ hàng. Hãy quay lại sản phẩm để chọn số lượng hoặc cấu hình khác.");
          } else {
            setBuyNowItem({ ...snapshot, productName: latestProduct.name, sku: variant.sku, price: Number(variant.price), optionValues: variant.optionValues });
          }
        }
        setSavedAddresses(addressesRes);
        const address = addressesRes.find((entry) => entry.isDefault) ?? addressesRes[0];
        if (address) {
          setSelectedAddressId(address.id);
          setForm({ fullName: address.fullName, phone: address.phone, address: address.address,
            ward: address.ward ?? "", district: address.district ?? "", city: address.city });
        } else {
          setSelectedAddressId("new");
          setForm((previous) => ({ ...previous, fullName: auth.user?.fullName ?? previous.fullName,
            phone: auth.user?.phone ?? previous.phone }));
        }
      } catch (cause) {
        if (current) setLoadError(getErrorMessage(cause, "Không thể tải thông tin thanh toán"));
      } finally {
        if (current) setIsLoading(false);
      }
    };
    void loadCheckoutData();
    return () => { current = false; };
  }, [auth.accessToken, auth.isAuthenticated, auth.user?.fullName, auth.user?.phone, attempt, isBuyNowMode]);

  const checkoutItems = useMemo(() => {
    if (isBuyNowMode && buyNowItem) {
      return [
        {
          id: `buynow-${buyNowItem.variantId}`,
          name: buyNowItem.productName,
          sku: buyNowItem.sku,
          price: Number(buyNowItem.price),
          quantity: buyNowItem.quantity,
          subtotal: Number(buyNowItem.price) * buyNowItem.quantity,
          optionValues: buyNowItem.optionValues ?? []
        }
      ];
    }

    const allCartItems = cart?.items ?? [];
    const filtered =
      selectedCartItemIds !== null
        ? allCartItems.filter((item) => selectedCartItemIds.includes(item.id))
        : allCartItems;

    return filtered.map((item) => ({
      id: item.id,
      name: item.variant?.product?.name || item.product?.name || "Sản phẩm",
      sku: item.variant?.sku || "SKU",
      price: Number(item.variant?.price || item.product?.price || 0),
      quantity: item.quantity,
      subtotal: Number(item.subtotal),
      optionValues: item.variant?.optionValues ?? []
    }));
  }, [isBuyNowMode, buyNowItem, cart?.items, selectedCartItemIds]);

  const subtotal = useMemo(
    () => checkoutItems.reduce((sum, item) => sum + item.subtotal, 0),
    [checkoutItems]
  );

  const { applied: appliedVoucher, code: checkoutVoucherCode, setCode: setCheckoutVoucherCode,
    apply: applyCheckoutVoucher, remove: removeCheckoutVoucher, busy: isApplyingVoucher, error: voucherError,
    message: voucherMessage } = useOrderVoucher(isLoading || loadError ? null : subtotal, auth.user?.id, auth.accessToken);
  const discount = appliedVoucher
    ? Math.min(appliedVoucher.discountAmount, subtotal)
    : 0;
  const standardFee = calculateShippingFee("standard", subtotal);
  const expressFee = calculateShippingFee("express", subtotal);
  const shippingFee = shippingMethod === "express" ? expressFee : standardFee;
  const finalTotal = Math.max(0, subtotal - discount) + shippingFee;
  const remainingForFreeShip = Math.max(0, FREE_STANDARD_SHIPPING_THRESHOLD - subtotal);

  const handleSelectSavedAddress = (addr: UserAddress) => {
    setSelectedAddressId(addr.id);
    setSaveNewAddress(false);
    setForm({
      fullName: addr.fullName,
      phone: addr.phone,
      address: addr.address,
      ward: addr.ward ?? "",
      district: addr.district ?? "",
      city: addr.city
    });
  };

  const handleUseNewAddress = () => {
    setSelectedAddressId("new");
    setForm({
      fullName: auth.user?.fullName ?? "",
      phone: auth.user?.phone ?? "",
      address: "",
      ward: "",
      district: "",
      city: "TP. Hồ Chí Minh"
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken || checkoutItems.length === 0 || isSubmitting || isApplyingVoucher) return;

    setError(null);
    setIsSubmitting(true);

    try {
      // Optional: save newly typed address into user's Address Book
      if (selectedAddressId === "new" && saveNewAddress) {
        await addressApi
          .create(auth.accessToken, {
            label: newAddressLabel.trim() || "Nhà riêng",
            fullName: form.fullName.trim(),
            phone: form.phone.trim(),
            address: form.address.trim(),
            ward: form.ward.trim() || undefined,
            district: form.district.trim() || undefined,
            city: form.city.trim(),
            isDefault: savedAddresses.length === 0
          })
          .catch(() => undefined);
      }

      const payload = {
        shippingAddress: {
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          ward: form.ward.trim() || undefined,
          district: form.district.trim() || undefined,
          city: form.city.trim()
        },
        paymentMethod,
        shippingMethod,
        note: note.trim() || undefined,
        couponCode: appliedVoucher?.code || undefined,
        ...(isBuyNowMode && buyNowItem
          ? {
              buyNowItem: {
                variantId: buyNowItem.variantId,
                quantity: buyNowItem.quantity
              }
            }
          : selectedCartItemIds && selectedCartItemIds.length > 0
            ? { cartItemIds: checkoutItems.map((item) => item.id) }
            : {})
      };

      // Generate stable Idempotency-Key for this exact payload (prevents double-submit duplicates)
      const fingerprint = JSON.stringify(payload);
      if (idempotencyRef.current.fingerprint !== fingerprint) {
        idempotencyRef.current = {
          fingerprint,
          key: generateIdempotencyKey()
        };
      }

      const created = await orderApi.create(
        auth.accessToken,
        payload,
        idempotencyRef.current.key
      );

      sessionStorage.removeItem(ORDER_VOUCHER_KEY);
      sessionStorage.removeItem(CART_SELECTION_KEY);
      sessionStorage.removeItem(BUY_NOW_KEY);
      router.push(`/orders/${created.id}`);
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Không thể tạo đơn hàng"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!auth.isReady || isLoading) {
    return (
      <Card role="status" className="py-16 text-center text-sm text-slate">
        Đang tải thông tin đơn hàng...
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card role="alert" className="space-y-4 py-14 text-center">
        <p className="text-sm text-rose-800">{loadError}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => setAttempt((value) => value + 1)}>Thử tải lại</Button>
          <Button variant="secondary" onClick={() => router.push(isBuyNowMode ? "/#catalog" : "/cart")}>Quay lại</Button>
        </div>
      </Card>
    );
  }

  if (checkoutItems.length === 0) {
    return (
      <Card className="space-y-4 py-16 text-center">
        <p className="text-sm text-slate">
          {isBuyNowMode
            ? "Phiên Mua ngay đã hết hạn. Vui lòng chọn lại sản phẩm."
            : "Không có sản phẩm nào được chọn để thanh toán."}
        </p>
        <Button onClick={() => router.push("/")}>Quay lại danh mục</Button>
      </Card>
    );
  }

  const isPartialCart =
    !isBuyNowMode &&
    cart &&
    cart.items.length > checkoutItems.length;

  return (
    <div className="space-y-6">
      <div className="page-heading flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="page-title">
            {isBuyNowMode ? "Mua ngay" : "Thông tin đặt hàng"}
          </h1>
          <p className="mt-1 text-sm text-slate">
            {isBuyNowMode
              ? "Đặt trực tiếp sản phẩm đã chọn — giỏ hàng hiện tại của bạn được giữ nguyên."
              : isPartialCart
                ? `Đang thanh toán ${checkoutItems.length}/${cart.items.length} sản phẩm đã chọn — các sản phẩm còn lại vẫn giữ trong túi hàng.`
                : "Chọn địa chỉ giao hàng, phương thức vận chuyển và xác nhận đơn hàng."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Left Column: Address Book + Shipping Form + Shipping Method */}
        <Card className="min-w-0 space-y-6 p-4 sm:p-6">
          {/* Saved Address Book Picker */}
          {savedAddresses.length > 0 && (
            <div className="space-y-3 border-b border-mist pb-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate">
                  Chọn từ Sổ địa chỉ
                </span>
                <button
                  type="button"
                  onClick={handleUseNewAddress}
                  className={cn(
                    "text-xs font-semibold transition",
                    selectedAddressId === "new"
                      ? "text-moss"
                      : "text-slate hover:text-ink"
                  )}
                >
                  + Nhập địa chỉ mới
                </button>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {savedAddresses.map((addr) => {
                  const isActive = selectedAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => handleSelectSavedAddress(addr)}
                      className={cn(
                        "rounded-2xl border p-3 text-left transition",
                        isActive
                          ? "border-moss bg-moss/[0.04] ring-1 ring-moss"
                          : "border-mist bg-panel hover:border-black/20"
                      )}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-bold text-ink">{addr.label}</span>
                        {addr.isDefault && (
                          <span className="rounded-full bg-moss/10 px-2 py-0.5 text-[10px] font-semibold text-moss">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-ink truncate">
                        {addr.fullName} · {addr.phone}
                      </p>
                      <p className="text-[11px] text-slate line-clamp-2 mt-0.5">
                        {[addr.address, addr.ward, addr.district, addr.city]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="shipping-name" className="text-sm font-semibold text-ink">Họ và tên người nhận</label>
              <Input
                id="shipping-name"
                autoComplete="shipping name"
                required
                value={form.fullName}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, fullName: event.target.value }));
                }}
                placeholder="Nguyễn Văn A"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shipping-phone" className="text-sm font-semibold text-ink">Số điện thoại</label>
              <Input
                id="shipping-phone"
                autoComplete="shipping tel"
                type="tel"
                required
                value={form.phone}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, phone: event.target.value }));
                }}
                placeholder="0901234567"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shipping-city" className="text-sm font-semibold text-ink">Tỉnh / Thành phố</label>
              <Input
                id="shipping-city"
                autoComplete="shipping address-level1"
                required
                value={form.city}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, city: event.target.value }));
                }}
                placeholder="TP. Hồ Chí Minh"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="shipping-address" className="text-sm font-semibold text-ink">Địa chỉ nhận hàng</label>
              <Input
                id="shipping-address"
                autoComplete="shipping address-line1"
                required
                value={form.address}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, address: event.target.value }));
                }}
                placeholder="Số 123 Đường Nguyễn Huệ"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shipping-ward" className="text-sm font-semibold text-ink">Phường / Xã</label>
              <Input
                id="shipping-ward"
                autoComplete="shipping address-level3"
                value={form.ward}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, ward: event.target.value }));
                }}
                placeholder="Phường Bến Nghé"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="shipping-district" className="text-sm font-semibold text-ink">Quận / Huyện</label>
              <Input
                id="shipping-district"
                autoComplete="shipping address-level2"
                value={form.district}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, district: event.target.value }));
                }}
                placeholder="Quận 1"
              />
            </div>

            {selectedAddressId === "new" && (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-mist bg-panel px-3.5 py-2.5">
                <label className="flex items-center gap-2 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={saveNewAddress}
                    onChange={(e) => setSaveNewAddress(e.target.checked)}
                  />
                  Lưu vào Sổ địa chỉ
                </label>
                {saveNewAddress && (
                  <Input
                    value={newAddressLabel}
                    onChange={(e) => setNewAddressLabel(e.target.value)}
                    placeholder="Nhãn (Nhà riêng, Công ty...)"
                    className="h-8 max-w-[180px] text-xs"
                  />
                )}
              </div>
            )}

            {/* Shipping Method Picker */}
            <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-mist">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p id="shipping-method-heading" className="text-sm font-semibold text-ink">
                  Phương thức vận chuyển
                </p>
                {remainingForFreeShip > 0 ? (
                  <span className="text-[11px] text-moss font-medium">
                    Mua thêm {formatCurrency(remainingForFreeShip)} để miễn phí giao tiêu chuẩn
                  </span>
                ) : (
                  <span className="text-[11px] text-success font-semibold">
                    Đủ điều kiện miễn phí giao tiêu chuẩn
                  </span>
                )}
              </div>

              <div role="group" aria-labelledby="shipping-method-heading" className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={shippingMethod === "standard"}
                  onClick={() => setShippingMethod("standard")}
                  className={cn(
                    "rounded-2xl border p-3.5 text-left transition",
                    shippingMethod === "standard"
                      ? "border-moss bg-moss/[0.04] ring-1 ring-moss"
                      : "border-mist bg-white hover:border-black/20"
                  )}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span>Giao tiêu chuẩn</span>
                    <span className={standardFee === 0 ? "text-success" : ""}>
                      {standardFee === 0 ? "Miễn phí" : formatCurrency(standardFee)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate">
                    Dự kiến 2–3 ngày · Miễn phí cho đơn từ{" "}
                    {formatCurrency(FREE_STANDARD_SHIPPING_THRESHOLD)}
                  </p>
                </button>

                <button
                  type="button"
                  aria-pressed={shippingMethod === "express"}
                  onClick={() => setShippingMethod("express")}
                  className={cn(
                    "rounded-2xl border p-3.5 text-left transition",
                    shippingMethod === "express"
                      ? "border-moss bg-moss/[0.04] ring-1 ring-moss"
                      : "border-mist bg-white hover:border-black/20"
                  )}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-ink">
                    <span>Giao hỏa tốc 2H</span>
                    <span>{formatCurrency(expressFee)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate">
                    Nhận trong 2–4 giờ · Ưu đãi 50% cho đơn từ{" "}
                    {formatCurrency(EXPRESS_DISCOUNT_THRESHOLD)}
                  </p>
                </button>
              </div>
            </div>

            {/* Payment Method & Note */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="payment-method" className="text-sm font-semibold text-ink">Phương thức thanh toán</label>
              <Select
                id="payment-method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
              >
                {PAYMENT_METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              {paymentMethod === "SEPAY" && (
                <p className="rounded-xl border border-moss/20 bg-moss/[0.04] px-3.5 py-2.5 text-xs text-moss">
                  Sau khi xác nhận đơn, mã <strong>VietQR SePay</strong> kèm số tiền và nội dung chuyển khoản sẽ hiển thị ngay. Đơn hàng tự động chuyển sang <em>Đã thanh toán</em> ngay khi ngân hàng nhận tiền.
                </p>
              )}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="shipping-note" className="text-sm font-semibold text-ink">
                Ghi chú giao hàng (tuỳ chọn)
              </label>
              <Input
                id="shipping-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="VD: Giao giờ hành chính, gọi trước 15 phút..."
              />
            </div>

            {error && (
              <p role="alert" className="sm:col-span-2 text-sm font-semibold text-danger">{error}</p>
            )}

            <Button
              type="submit"
              size="lg"
              className="sm:col-span-2 mt-2 w-full"
              loading={isSubmitting}
              disabled={isApplyingVoucher}
            >
              Xác nhận đặt hàng · {formatCurrency(finalTotal)}
            </Button>
          </form>
        </Card>

        {/* Right Column: Order Summary */}
        <Card className="commerce-summary min-w-0 space-y-4 self-start p-4 sm:p-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate">
            Tóm tắt đơn hàng ({checkoutItems.length} mục)
          </h2>
          <div className="space-y-3 text-xs text-ink max-h-64 overflow-y-auto pr-1">
            {checkoutItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 border-b border-mist pb-2.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{item.name}</p>
                  {item.optionValues.length > 0 && (
                    <p className="text-[11px] text-slate truncate">
                      {item.optionValues.map((ov) => ov.value).join(" · ")}
                    </p>
                  )}
                  <p className="text-[11px] text-slate">
                    {item.quantity} × {formatCurrency(item.price)}
                  </p>
                </div>
                <p className="font-bold [font-variant-numeric:tabular-nums] shrink-0">
                  {formatCurrency(item.subtotal)}
                </p>
              </div>
            ))}
          </div>

          {/* Voucher Section */}
          <div className="border-t border-mist pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">Mã ưu đãi (Voucher):</span>
              <span className="text-[11px] text-moss font-medium">Giảm đến 2.000.000 ₫</span>
            </div>

            {appliedVoucher ? (
              <div className="flex items-center justify-between rounded-[12px] bg-success/10 border border-success/30 px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-success">
                  <span className="font-mono text-ink font-bold">{appliedVoucher.code}</span>
                  <span className="[font-variant-numeric:tabular-nums]">
                    (-{formatCurrency(discount)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={removeCheckoutVoucher}
                  className="text-[11px] font-semibold text-slate hover:text-danger"
                >
                  Gỡ bỏ
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={checkoutVoucherCode}
                    onChange={(e) => setCheckoutVoucherCode(e.target.value)}
                    aria-label="Mã giảm giá"
                    placeholder="Nhập mã giảm giá"
                    className="h-8 min-w-0 flex-1 rounded-full border border-mist bg-panel px-3 text-xs uppercase font-mono text-ink placeholder:normal-case placeholder:font-sans placeholder:text-slate focus:border-moss focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!checkoutVoucherCode.trim() || isApplyingVoucher}
                    onClick={() => void applyCheckoutVoucher()}
                    className="h-8 px-3 text-xs rounded-full"
                  >
                    Áp dụng
                  </Button>
                </div>

              </div>
            )}
          </div>

          {voucherError && <p role="alert" className="text-sm text-rose-800">{voucherError}</p>}
          {voucherMessage && <p role="status" className="text-sm text-moss">{voucherMessage}</p>}
          <div className="border-t border-mist pt-3 space-y-2 text-xs text-slate">
            <div className="flex items-center justify-between">
              <span>Tạm tính:</span>
              <span className="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                {formatCurrency(subtotal)}
              </span>
            </div>
            {appliedVoucher && (
              <div className="flex items-center justify-between text-success font-semibold">
                <span>Voucher ({appliedVoucher.code}):</span>
                <span className="[font-variant-numeric:tabular-nums]">
                  -{formatCurrency(discount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>
                Phí vận chuyển ({shippingMethod === "express" ? "Hỏa tốc" : "Tiêu chuẩn"}):
              </span>
              <span
                className={cn(
                  "font-semibold [font-variant-numeric:tabular-nums]",
                  shippingFee === 0 ? "text-success" : "text-ink"
                )}
              >
                {shippingFee === 0 ? "Miễn phí" : formatCurrency(shippingFee)}
              </span>
            </div>
            <div className="border-t border-mist pt-2 flex items-center justify-between text-sm">
              <span className="font-bold text-ink">Tổng thanh toán:</span>
              <span className="text-base font-bold text-ink [font-variant-numeric:tabular-nums]">
                {formatCurrency(finalTotal)}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <Card className="py-16 text-center text-sm text-slate">
          Đang tải thông tin đơn hàng...
        </Card>
      }
    >
      <CheckoutPageContent />
    </Suspense>
  );
}
