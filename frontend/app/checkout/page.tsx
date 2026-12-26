"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/api/client";
import { addressApi, cartApi, couponApi, orderApi } from "@/lib/api/services";
import type { Cart, PaymentMethod, ShippingMethod, UserAddress } from "@/lib/api/types";
import {
  calculateShippingFee,
  EXPRESS_DISCOUNT_THRESHOLD,
  FREE_STANDARD_SHIPPING_THRESHOLD
} from "@/lib/shipping";
import { cn, formatCurrency } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: "COD", label: "Thanh toán khi nhận hàng (COD)" },
  { value: "MOCK", label: "Thanh toán trực tuyến giả lập (MOCK)" }
];

type BuyNowSnapshot = {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  price: number;
  stock: number;
  quantity: number;
  imageUrl?: string;
  optionValues?: { optionType: string; value: string }[];
};

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk-${crypto.randomUUID()}`;
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function CheckoutPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const auth = useRequireAuth();

  const isBuyNowMode = searchParams.get("mode") === "buyNow";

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

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>("standard");
  const [note, setNote] = useState("");

  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [checkoutVoucherCode, setCheckoutVoucherCode] = useState("");
  const [isApplyingVoucher, setIsApplyingVoucher] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);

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

  // Restore buy-now item, partial cart selection, and applied voucher from sessionStorage
  useEffect(() => {
    try {
      if (isBuyNowMode) {
        const rawBuyNow = sessionStorage.getItem("om_buy_now_item");
        if (rawBuyNow) {
          setBuyNowItem(JSON.parse(rawBuyNow));
        }
      } else {
        const rawSelectedIds = sessionStorage.getItem("om_checkout_cart_item_ids");
        if (rawSelectedIds) {
          const parsed = JSON.parse(rawSelectedIds);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSelectedCartItemIds(parsed);
          }
        }
      }

      const storedVoucher = sessionStorage.getItem("om_applied_voucher");
      if (storedVoucher) {
        setAppliedVoucher(JSON.parse(storedVoucher));
      }
    } catch {
      // Ignore storage error
    }
  }, [isBuyNowMode]);

  // Load cart (if not Buy Now) + user's Address Book
  useEffect(() => {
    if (!auth.isAuthenticated || !auth.accessToken) return;

    const loadCheckoutData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [addressesRes, cartRes] = await Promise.all([
          addressApi.getAll(auth.accessToken!).catch(() => [] as UserAddress[]),
          isBuyNowMode ? Promise.resolve(null) : cartApi.getCart(auth.accessToken!)
        ]);

        if (cartRes) {
          setCart(cartRes);
        }

        setSavedAddresses(addressesRes);
        const defaultAddr =
          addressesRes.find((a) => a.isDefault) || addressesRes[0] || null;

        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
          setForm({
            fullName: defaultAddr.fullName,
            phone: defaultAddr.phone,
            address: defaultAddr.address,
            ward: defaultAddr.ward ?? "",
            district: defaultAddr.district ?? "",
            city: defaultAddr.city
          });
        } else {
          setSelectedAddressId("new");
          setForm((prev) => ({
            ...prev,
            fullName: auth.user?.fullName ?? prev.fullName,
            phone: auth.user?.phone ?? prev.phone
          }));
        }
      } catch (loadError) {
        setError(getErrorMessage(loadError, "Không thể tải thông tin thanh toán"));
      } finally {
        setIsLoading(false);
      }
    };

    void loadCheckoutData();
  }, [auth.accessToken, auth.isAuthenticated, auth.user?.fullName, auth.user?.phone, isBuyNowMode]);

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
      selectedCartItemIds && selectedCartItemIds.length > 0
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

  const applyCheckoutVoucher = async (codeToApply?: string) => {
    const rawCode = (codeToApply || checkoutVoucherCode).trim().toUpperCase();
    if (!rawCode || subtotal <= 0) return;
    setIsApplyingVoucher(true);
    setVoucherError(null);

    try {
      if (auth.accessToken) {
        const res = await couponApi.applyCoupon(auth.accessToken, {
          code: rawCode,
          orderTotal: subtotal
        });
        const applied = {
          code: res.coupon.code,
          discountAmount: res.discountAmount
        };
        setAppliedVoucher(applied);
        sessionStorage.setItem("om_applied_voucher", JSON.stringify(applied));
        setCheckoutVoucherCode("");
      }
    } catch (err) {
      setVoucherError(
        getErrorMessage(err, "Mã giảm giá không hợp lệ hoặc chưa đủ điều kiện")
      );
    } finally {
      setIsApplyingVoucher(false);
    }
  };

  const removeCheckoutVoucher = () => {
    setAppliedVoucher(null);
    sessionStorage.removeItem("om_applied_voucher");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken || checkoutItems.length === 0) return;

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

      sessionStorage.removeItem("om_applied_voucher");
      sessionStorage.removeItem("om_checkout_cart_item_ids");
      sessionStorage.removeItem("om_buy_now_item");
      router.push(`/orders/${created.id}`);
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Không thể tạo đơn hàng"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!auth.isReady || isLoading) {
    return (
      <Card className="py-16 text-center text-sm text-[#86868b]">
        Đang tải thông tin đơn hàng...
      </Card>
    );
  }

  if (checkoutItems.length === 0) {
    return (
      <Card className="space-y-4 py-16 text-center">
        <p className="text-sm text-[#86868b]">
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
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f]">
            {isBuyNowMode ? "Mua ngay" : "Thông tin đặt hàng"}
          </h1>
          <p className="mt-1 text-sm text-[#6e6e73]">
            {isBuyNowMode
              ? "Đặt trực tiếp sản phẩm đã chọn — giỏ hàng hiện tại của bạn được giữ nguyên."
              : isPartialCart
                ? `Đang thanh toán ${checkoutItems.length}/${cart.items.length} sản phẩm đã chọn — các sản phẩm còn lại vẫn giữ trong túi hàng.`
                : "Chọn địa chỉ giao hàng, phương thức vận chuyển và xác nhận đơn hàng."}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Address Book + Shipping Form + Shipping Method */}
        <Card className="p-6 space-y-6">
          {/* Saved Address Book Picker */}
          {savedAddresses.length > 0 && (
            <div className="space-y-3 border-b border-black/[0.06] pb-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#86868b]">
                  Chọn từ Sổ địa chỉ
                </span>
                <button
                  type="button"
                  onClick={handleUseNewAddress}
                  className={cn(
                    "text-xs font-semibold transition",
                    selectedAddressId === "new"
                      ? "text-[#0071e3]"
                      : "text-[#6e6e73] hover:text-[#1d1d1f]"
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
                          ? "border-[#0071e3] bg-[#0071e3]/[0.04] ring-1 ring-[#0071e3]"
                          : "border-black/[0.08] bg-[#fbfbfd] hover:border-black/20"
                      )}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-bold text-[#1d1d1f]">{addr.label}</span>
                        {addr.isDefault && (
                          <span className="rounded-full bg-[#0071e3]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0071e3]">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#1d1d1f] truncate">
                        {addr.fullName} · {addr.phone}
                      </p>
                      <p className="text-[11px] text-[#6e6e73] line-clamp-2 mt-0.5">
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
              <label className="text-xs font-semibold text-[#1d1d1f]">Họ và tên người nhận</label>
              <Input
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
              <label className="text-xs font-semibold text-[#1d1d1f]">Số điện thoại</label>
              <Input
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
              <label className="text-xs font-semibold text-[#1d1d1f]">Tỉnh / Thành phố</label>
              <Input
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
              <label className="text-xs font-semibold text-[#1d1d1f]">Địa chỉ nhận hàng</label>
              <Input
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
              <label className="text-xs font-semibold text-[#1d1d1f]">Phường / Xã</label>
              <Input
                value={form.ward}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, ward: event.target.value }));
                }}
                placeholder="Phường Bến Nghé"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1d1d1f]">Quận / Huyện</label>
              <Input
                value={form.district}
                onChange={(event) => {
                  setSelectedAddressId("new");
                  setForm((prev) => ({ ...prev, district: event.target.value }));
                }}
                placeholder="Quận 1"
              />
            </div>

            {selectedAddressId === "new" && (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-black/[0.06] bg-[#fbfbfd] px-3.5 py-2.5">
                <label className="flex items-center gap-2 text-xs font-medium text-[#1d1d1f]">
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
            <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-black/[0.06]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1d1d1f]">
                  Phương thức vận chuyển
                </label>
                {remainingForFreeShip > 0 ? (
                  <span className="text-[11px] text-[#0071e3] font-medium">
                    Mua thêm {formatCurrency(remainingForFreeShip)} để miễn phí giao tiêu chuẩn
                  </span>
                ) : (
                  <span className="text-[11px] text-[#30d158] font-semibold">
                    Đủ điều kiện miễn phí giao tiêu chuẩn
                  </span>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setShippingMethod("standard")}
                  className={cn(
                    "rounded-2xl border p-3.5 text-left transition",
                    shippingMethod === "standard"
                      ? "border-[#0071e3] bg-[#0071e3]/[0.04] ring-1 ring-[#0071e3]"
                      : "border-black/[0.08] bg-white hover:border-black/20"
                  )}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#1d1d1f]">
                    <span>Giao tiêu chuẩn</span>
                    <span className={standardFee === 0 ? "text-[#30d158]" : ""}>
                      {standardFee === 0 ? "Miễn phí" : formatCurrency(standardFee)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#6e6e73]">
                    Dự kiến 2–3 ngày · Miễn phí cho đơn từ{" "}
                    {formatCurrency(FREE_STANDARD_SHIPPING_THRESHOLD)}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setShippingMethod("express")}
                  className={cn(
                    "rounded-2xl border p-3.5 text-left transition",
                    shippingMethod === "express"
                      ? "border-[#0071e3] bg-[#0071e3]/[0.04] ring-1 ring-[#0071e3]"
                      : "border-black/[0.08] bg-white hover:border-black/20"
                  )}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#1d1d1f]">
                    <span>Giao hỏa tốc 2H</span>
                    <span>{formatCurrency(expressFee)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#6e6e73]">
                    Nhận trong 2–4 giờ · Ưu đãi 50% cho đơn từ{" "}
                    {formatCurrency(EXPRESS_DISCOUNT_THRESHOLD)}
                  </p>
                </button>
              </div>
            </div>

            {/* Payment Method & Note */}
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-[#1d1d1f]">Phương thức thanh toán</label>
              <Select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
              >
                {PAYMENT_METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-[#1d1d1f]">
                Ghi chú giao hàng (tuỳ chọn)
              </label>
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="VD: Giao giờ hành chính, gọi trước 15 phút..."
              />
            </div>

            {error && (
              <p className="sm:col-span-2 text-xs font-semibold text-[#ff3b30]">{error}</p>
            )}

            <Button
              type="submit"
              size="lg"
              className="sm:col-span-2 mt-2 w-full text-sm font-semibold rounded-full h-11"
              loading={isSubmitting}
            >
              Xác nhận đặt hàng · {formatCurrency(finalTotal)}
            </Button>
          </form>
        </Card>

        {/* Right Column: Order Summary */}
        <Card className="space-y-4 p-6 self-start">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#86868b]">
            Tóm tắt đơn hàng ({checkoutItems.length} mục)
          </h2>
          <div className="space-y-3 text-xs text-[#1d1d1f] max-h-64 overflow-y-auto pr-1">
            {checkoutItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 border-b border-black/[0.04] pb-2.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{item.name}</p>
                  {item.optionValues.length > 0 && (
                    <p className="text-[11px] text-[#6e6e73] truncate">
                      {item.optionValues.map((ov) => ov.value).join(" · ")}
                    </p>
                  )}
                  <p className="text-[11px] text-[#86868b]">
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
          <div className="border-t border-black/[0.06] pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1d1d1f]">Mã ưu đãi (Voucher):</span>
              <span className="text-[11px] text-[#0071e3] font-medium">Giảm đến 2.000.000 ₫</span>
            </div>

            {appliedVoucher ? (
              <div className="flex items-center justify-between rounded-[12px] bg-[#30d158]/10 border border-[#30d158]/30 px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#30d158]">
                  <span className="font-mono text-[#1d1d1f] font-bold">{appliedVoucher.code}</span>
                  <span className="[font-variant-numeric:tabular-nums]">
                    (-{formatCurrency(discount)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={removeCheckoutVoucher}
                  className="text-[11px] font-semibold text-[#86868b] hover:text-[#ff3b30]"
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
                    placeholder="Nhập mã (VD: APPLE10)"
                    className="h-8 flex-1 rounded-full border border-black/[0.08] bg-[#fbfbfd] px-3 text-xs uppercase font-mono text-[#1d1d1f] placeholder:normal-case placeholder:font-sans placeholder:text-[#86868b] focus:border-[#0071e3] focus:outline-none"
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
                {voucherError && <p className="text-[11px] text-[#ff3b30]">{voucherError}</p>}
              </div>
            )}
          </div>

          <div className="border-t border-black/[0.06] pt-3 space-y-2 text-xs text-[#6e6e73]">
            <div className="flex items-center justify-between">
              <span>Tạm tính:</span>
              <span className="font-semibold text-[#1d1d1f] [font-variant-numeric:tabular-nums]">
                {formatCurrency(subtotal)}
              </span>
            </div>
            {appliedVoucher && (
              <div className="flex items-center justify-between text-[#30d158] font-semibold">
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
                  shippingFee === 0 ? "text-[#30d158]" : "text-[#1d1d1f]"
                )}
              >
                {shippingFee === 0 ? "Miễn phí" : formatCurrency(shippingFee)}
              </span>
            </div>
            <div className="border-t border-black/[0.06] pt-2 flex items-center justify-between text-sm">
              <span className="font-bold text-[#1d1d1f]">Tổng thanh toán:</span>
              <span className="text-base font-bold text-[#1d1d1f] [font-variant-numeric:tabular-nums]">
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
        <Card className="py-16 text-center text-sm text-[#86868b]">
          Đang tải thông tin đơn hàng...
        </Card>
      }
    >
      <CheckoutPageContent />
    </Suspense>
  );
}
