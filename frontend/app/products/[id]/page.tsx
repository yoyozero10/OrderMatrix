"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api/client";
import { cartApi, productApi } from "@/lib/api/services";
import type {
  ProductDetail,
  ProductOption,
  ProductOptionValue,
  ProductVariantItem
} from "@/lib/api/types";
import { cn, formatCurrency } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=900";

function variantMatchesSelection(
  variant: ProductVariantItem,
  selection: Record<string, string>
): boolean {
  const opts = variant.optionValues ?? [];
  if (opts.length === 0) return false;
  return opts.every((ov) => selection[ov.optionType] === ov.value);
}

function selectionFromVariant(variant: ProductVariantItem): Record<string, string> {
  const next: Record<string, string> = {};
  (variant.optionValues ?? []).forEach((ov) => {
    next[ov.optionType] = ov.value;
  });
  return next;
}

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const auth = useAuth();

  const productId = params?.id as string;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [activeImage, setActiveImage] = useState<string>("");
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoAdjustNote, setAutoAdjustNote] = useState<string | null>(null);

  const setupProductData = (prod: ProductDetail) => {
    setProduct(prod);
    setAutoAdjustNote(null);

    const primary =
      prod.images?.find((img) => img.isPrimary)?.imageUrl ||
      prod.images?.[0]?.imageUrl ||
      FALLBACK_IMAGE;

    const activeVariants = (prod.variants ?? []).filter((v) => v.status === "active");
    const initialVariant =
      activeVariants.find((v) => v.stock > 0) || activeVariants[0] || null;

    if (initialVariant && initialVariant.optionValues?.length) {
      setSelectedOptions(selectionFromVariant(initialVariant));
      setActiveImage(initialVariant.imageUrl || primary);
      setQuantity(1);
      return;
    }

    const groups = prod.options || prod.optionTypes || [];
    if (groups.length) {
      const init: Record<string, string> = {};
      groups.forEach((ot) => {
        if (ot.values?.length) {
          init[ot.name] = ot.values[0].value;
        }
      });
      setSelectedOptions(init);
    } else {
      setSelectedOptions({});
    }
    setActiveImage(primary);
    setQuantity(1);
  };

  useEffect(() => {
    if (!productId) return;

    const fetchProduct = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await productApi.getProductById(productId);
        setupProductData(response);
      } catch (err) {
        setProduct(null);
        setError(getErrorMessage(err, "Không thể tải thông tin sản phẩm"));
      } finally {
        setIsLoading(false);
      }
    };

    void fetchProduct();
  }, [productId]);

  const activeVariants: ProductVariantItem[] = useMemo(() => {
    return (product?.variants ?? []).filter((v) => v.status === "active");
  }, [product]);

  const optionGroups: ProductOption[] = useMemo(() => {
    return product?.options || product?.optionTypes || [];
  }, [product]);

  // Separate real multi-choice option groups from single-value fixed specs
  const interactiveOptionGroups = useMemo(
    () => optionGroups.filter((g) => (g.values?.length ?? 0) > 1),
    [optionGroups]
  );

  const fixedSpecGroups = useMemo(
    () => optionGroups.filter((g) => (g.values?.length ?? 0) === 1),
    [optionGroups]
  );

  // Exact variant matching current selection — NEVER silently fall back to variants[0]
  const matchedVariant: ProductVariantItem | null = useMemo(() => {
    if (activeVariants.length === 0) return null;
    if (optionGroups.length === 0) return activeVariants[0];

    return (
      activeVariants.find((v) => variantMatchesSelection(v, selectedOptions)) || null
    );
  }, [activeVariants, optionGroups.length, selectedOptions]);

  // Clamp quantity whenever matched variant stock changes
  useEffect(() => {
    const maxStock = matchedVariant?.stock ?? 0;
    if (maxStock <= 0) {
      setQuantity(1);
    } else {
      setQuantity((prev) => Math.min(Math.max(1, prev), maxStock));
    }
  }, [matchedVariant?.id, matchedVariant?.stock]);

  const currentPrice = matchedVariant
    ? matchedVariant.price
    : (product?.basePrice ?? product?.price ?? 0);
  const currentStock = matchedVariant ? matchedVariant.stock : 0;
  const currentSku = matchedVariant ? matchedVariant.sku : "KHÔNG KHẢ DỤNG";

  // Build complete list of images for thumbnail gallery
  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];

    if (product.images?.length) {
      const sorted = [...product.images].sort(
        (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
      );
      sorted.forEach((img) => {
        if (img.imageUrl && !list.includes(img.imageUrl)) {
          list.push(img.imageUrl);
        }
      });
    }

    activeVariants.forEach((v) => {
      if (v.imageUrl && !list.includes(v.imageUrl)) {
        list.push(v.imageUrl);
      }
    });

    optionGroups.forEach((group) => {
      group.values?.forEach((val) => {
        if (val.imageUrl && !list.includes(val.imageUrl)) {
          list.push(val.imageUrl);
        }
      });
    });

    if (activeImage && !list.includes(activeImage)) {
      list.push(activeImage);
    }

    return list;
  }, [product, activeVariants, optionGroups, activeImage]);

  // Evaluate state of each option button relative to current selection
  const getOptionState = (groupName: string, value: string) => {
    const candidateSelection = { ...selectedOptions, [groupName]: value };
    const exactMatch = activeVariants.find((v) =>
      variantMatchesSelection(v, candidateSelection)
    );

    if (exactMatch) {
      return {
        isCompatible: true,
        isOutOfStock: exactMatch.stock <= 0,
        hasAnyVariant: true
      };
    }

    // Sparse matrix: does ANY variant support this value (with different other options)?
    const matchingAny = activeVariants.filter((v) =>
      (v.optionValues ?? []).some(
        (ov) => ov.optionType === groupName && ov.value === value
      )
    );

    return {
      isCompatible: false,
      isOutOfStock: matchingAny.length > 0 && matchingAny.every((v) => v.stock <= 0),
      hasAnyVariant: matchingAny.length > 0
    };
  };

  // Handle option click with Apple-Store-style sparse matrix auto-resolution
  const handleSelectOption = (groupName: string, val: ProductOptionValue) => {
    setAutoAdjustNote(null);
    setError(null);

    const directSelection = { ...selectedOptions, [groupName]: val.value };
    const directMatch = activeVariants.find((v) =>
      variantMatchesSelection(v, directSelection)
    );

    if (directMatch) {
      setSelectedOptions(directSelection);
      if (directMatch.imageUrl) {
        setActiveImage(directMatch.imageUrl);
      } else if (val.imageUrl) {
        setActiveImage(val.imageUrl);
      }
      return;
    }

    // Sparse matrix: find the closest valid variant that contains (groupName, val.value)
    const candidates = activeVariants.filter((v) =>
      (v.optionValues ?? []).some(
        (ov) => ov.optionType === groupName && ov.value === val.value
      )
    );

    if (candidates.length > 0) {
      const scored = candidates
        .map((variant) => {
          let overlap = 0;
          (variant.optionValues ?? []).forEach((ov) => {
            if (ov.optionType !== groupName && selectedOptions[ov.optionType] === ov.value) {
              overlap += 1;
            }
          });
          return {
            variant,
            overlap,
            inStock: variant.stock > 0 ? 1 : 0
          };
        })
        .sort((a, b) => {
          if (b.overlap !== a.overlap) return b.overlap - a.overlap;
          if (b.inStock !== a.inStock) return b.inStock - a.inStock;
          return a.variant.price - b.variant.price;
        });

      const bestVariant = scored[0].variant;
      const resolvedSelection = selectionFromVariant(bestVariant);
      const changedGroups = Object.keys(resolvedSelection)
        .filter(
          (k) => k !== groupName && selectedOptions[k] && selectedOptions[k] !== resolvedSelection[k]
        )
        .map((k) => `${k} → ${resolvedSelection[k]}`);

      setSelectedOptions(resolvedSelection);
      if (bestVariant.imageUrl) {
        setActiveImage(bestVariant.imageUrl);
      } else if (val.imageUrl) {
        setActiveImage(val.imageUrl);
      }

      if (changedGroups.length > 0) {
        setAutoAdjustNote(
          `Cấu hình ${val.value} đã tự động điều chỉnh ${changedGroups.join(", ")} cho tương thích.`
        );
      }
      return;
    }

    // Fallback when no variant has this option value
    setSelectedOptions(directSelection);
    if (val.imageUrl) {
      setActiveImage(val.imageUrl);
    }
  };

  const handleAddToCart = async () => {
    if (!product || !matchedVariant || currentStock <= 0) return;

    if (!auth.accessToken) {
      router.push("/login");
      return;
    }

    setIsAdding(true);
    setError(null);
    setNotice(null);

    try {
      await cartApi.addItem(auth.accessToken, {
        variantId: matchedVariant.id,
        productId: product.id,
        quantity
      });
      setNotice(`Đã thêm ${quantity} × "${product.name}" (${currentSku}) vào túi hàng.`);
      setTimeout(() => router.push("/cart"), 600);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể thêm sản phẩm vào túi hàng"));
    } finally {
      setIsAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (!product || !matchedVariant || currentStock <= 0) return;

    if (!auth.accessToken) {
      router.push("/login");
      return;
    }

    const primary =
      product.images?.find((img) => img.isPrimary)?.imageUrl ||
      product.images?.[0]?.imageUrl ||
      FALLBACK_IMAGE;

    try {
      sessionStorage.setItem(
        "om_buy_now_item",
        JSON.stringify({
          productId: product.id,
          productName: product.name,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          price: matchedVariant.price,
          stock: matchedVariant.stock,
          quantity,
          imageUrl: matchedVariant.imageUrl || activeImage || primary,
          optionValues: matchedVariant.optionValues ?? []
        })
      );
      sessionStorage.removeItem("om_checkout_cart_item_ids");
    } catch {
      // Ignore storage error
    }

    router.push("/checkout?mode=buyNow");
  };

  if (isLoading) {
    return (
      <Card className="py-20 text-center text-sm text-[#86868b] bg-white border border-black/[0.08] rounded-[18px]">
        Đang tải thông tin cấu hình sản phẩm...
      </Card>
    );
  }

  if (!product) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-sm text-[#86868b]">
          {error || "Không tìm thấy thông tin sản phẩm."}
        </p>
        <Link href="/">
          <Button size="sm">Quay lại danh mục</Button>
        </Link>
      </div>
    );
  }

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.imageUrl ||
    product.images?.[0]?.imageUrl ||
    FALLBACK_IMAGE;

  const currentDisplayImage = activeImage || primaryImage;

  const stockBadge = !matchedVariant
    ? { text: "Cấu hình không khả dụng", className: "text-[#ff3b30]" }
    : currentStock <= 0
      ? { text: "Tạm hết hàng", className: "text-[#ff3b30]" }
      : currentStock <= 5
        ? { text: `Sắp hết hàng · Chỉ còn ${currentStock}`, className: "text-[#ff9500]" }
        : { text: `Còn hàng (${currentStock})`, className: "text-[#30d158]" };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          className="text-xs font-medium text-[#6e6e73] hover:text-[#1d1d1f] transition"
        >
          ← Danh mục sản phẩm
        </Link>
      </div>

      {notice && (
        <Card className="border-[#30d158]/20 bg-[#30d158]/5 py-3 px-4 text-xs font-semibold text-[#30d158]">
          {notice}
        </Card>
      )}

      {error && (
        <Card className="border-[#ff3b30]/20 bg-[#ff3b30]/5 py-3 px-4 text-xs font-semibold text-[#ff3b30]">
          {error}
        </Card>
      )}

      <Card className="p-6 sm:p-8 bg-white border border-black/[0.08] rounded-[22px]">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          {/* Gallery View */}
          <div className="flex flex-col space-y-4">
            <div className="relative flex items-center justify-center rounded-[20px] bg-[#fbfbfd] border border-black/[0.06] p-8 min-h-[360px] sm:min-h-[460px] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentDisplayImage}
                alt={product.name}
                key={currentDisplayImage}
                className="max-h-[380px] w-auto max-w-full object-contain transition-all duration-300 hover:scale-105"
              />
            </div>

            {galleryImages.length > 1 && (
              <div className="flex items-center justify-center gap-2.5 overflow-x-auto py-1 px-1">
                {galleryImages.map((imgUrl, index) => {
                  const isCurrent = currentDisplayImage === imgUrl;
                  return (
                    <button
                      key={`${imgUrl}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(imgUrl)}
                      className={cn(
                        "relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-[14px] bg-[#fbfbfd] p-1.5 transition-all duration-200 active:scale-95",
                        isCurrent
                          ? "border-transparent ring-2 ring-[#0071e3] ring-offset-2 shadow-sm opacity-100"
                          : "border border-black/[0.08] opacity-70 hover:opacity-100 hover:border-black/20"
                      )}
                      aria-label={`Xem hình ảnh ${index + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={`${product.name} góc chụp ${index + 1}`}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Configuration Form */}
          <div className="flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#86868b]">
                  {product.category?.name || "Thiết bị"}
                </div>
                {activeVariants.length > 1 && (
                  <span className="text-[11px] font-medium text-[#86868b]">
                    {activeVariants.length} phiên bản cấu hình
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1d1d1f] leading-tight">
                {product.name}
              </h1>

              <div className="flex items-baseline gap-3">
                <div className="text-2xl sm:text-3xl font-bold text-[#1d1d1f] [font-variant-numeric:tabular-nums]">
                  {formatCurrency(currentPrice)}
                </div>
                {typeof product.maxPrice === "number" &&
                  typeof product.basePrice === "number" &&
                  product.maxPrice > product.basePrice && (
                    <span className="text-xs text-[#86868b] [font-variant-numeric:tabular-nums]">
                      ({formatCurrency(product.basePrice)} – {formatCurrency(product.maxPrice)})
                    </span>
                  )}
              </div>

              {/* SKU & Stock Info */}
              <div className="flex items-center justify-between rounded-[12px] bg-black/[0.03] px-3.5 py-2 text-xs">
                <span className="font-mono text-[#6e6e73]">SKU: {currentSku}</span>
                <span className={cn("font-semibold", stockBadge.className)}>
                  {stockBadge.text}
                </span>
              </div>

              {/* Promotional Voucher Banner */}
              <div className="rounded-[14px] border border-[#0071e3]/20 bg-[#0071e3]/5 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0071e3]">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                      <line x1="7" y1="7" x2="7.01" y2="7" />
                    </svg>
                    <span>Ưu đãi thanh toán độc quyền</span>
                  </div>
                  <span className="text-[10px] text-[#6e6e73]">Áp dụng tại giỏ hàng</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <div className="flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 py-1 shadow-sm text-xs">
                    <span className="font-mono font-bold text-[#0071e3]">APPLE10</span>
                    <span className="text-[#1d1d1f] text-[11px]">Giảm 10% (tối đa 2.000.000 ₫)</span>
                  </div>
                  {currentPrice >= 10000000 && (
                    <div className="flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3 py-1 shadow-sm text-xs">
                      <span className="font-mono font-bold text-[#30d158]">APPLE500K</span>
                      <span className="text-[#1d1d1f] text-[11px]">Giảm 500.000 ₫</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Compact Fixed Spec Chips (for single-value attributes) */}
              {fixedSpecGroups.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {fixedSpecGroups.map((ot) => {
                    const onlyVal = ot.values[0];
                    return (
                      <div
                        key={ot.id}
                        className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#fbfbfd] px-3 py-1 text-xs text-[#6e6e73]"
                      >
                        <span className="font-medium text-[#1d1d1f]">{ot.name}:</span>
                        {onlyVal.colorCode && (
                          <span
                            className="h-3 w-3 rounded-full border border-black/15"
                            style={{ backgroundColor: onlyVal.colorCode }}
                          />
                        )}
                        <span>{onlyVal.value}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Auto-adjusted sparse matrix hint */}
              {autoAdjustNote && (
                <div className="rounded-[12px] border border-[#0071e3]/20 bg-[#0071e3]/5 px-3 py-2 text-[11.5px] font-medium text-[#0071e3]">
                  {autoAdjustNote}
                </div>
              )}

              {/* Interactive Multi-Dimensional Option Groups */}
              {interactiveOptionGroups.length > 0 && (
                <div className="space-y-4 pt-1">
                  {interactiveOptionGroups.map((ot) => {
                    const isColorGroup =
                      ot.name.toLowerCase().includes("màu") ||
                      ot.name.toLowerCase().includes("color") ||
                      ot.values?.some((v) => Boolean(v.colorCode));

                    return (
                      <div key={ot.id} className="space-y-2.5 pt-2 border-t border-black/[0.06]">
                        <div className="text-xs font-semibold text-[#1d1d1f]">
                          {ot.name}:{" "}
                          <span className="font-normal text-[#6e6e73]">
                            {selectedOptions[ot.name] || "Chưa chọn"}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2.5 items-center">
                          {ot.values?.map((val) => {
                            const isSelected = selectedOptions[ot.name] === val.value;
                            const state = getOptionState(ot.name, val.value);

                            if (isColorGroup && val.colorCode) {
                              return (
                                <button
                                  key={val.id}
                                  type="button"
                                  onClick={() => handleSelectOption(ot.name, val)}
                                  title={
                                    !state.isCompatible
                                      ? `${val.value} (chuyển sang cấu hình phù hợp)`
                                      : state.isOutOfStock
                                        ? `${val.value} (tạm hết hàng)`
                                        : val.value
                                  }
                                  className={cn(
                                    "group relative flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95",
                                    isSelected
                                      ? "bg-white text-[#1d1d1f] shadow-sm ring-2 ring-[#0071e3] ring-offset-2 border border-black/10"
                                      : !state.isCompatible
                                        ? "border border-dashed border-black/20 bg-[#fbfbfd] text-[#86868b] opacity-75 hover:opacity-100"
                                        : state.isOutOfStock
                                          ? "border border-black/[0.08] bg-[#fbfbfd] text-[#86868b] hover:border-black/20"
                                          : "border border-black/[0.1] bg-white text-[#1d1d1f] hover:bg-black/[0.03] hover:border-black/20"
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "h-3.5 w-3.5 rounded-full border border-black/20 shrink-0 transition-transform shadow-inner",
                                      isSelected ? "scale-110" : "group-hover:scale-105",
                                      state.isOutOfStock && "opacity-50"
                                    )}
                                    style={{ backgroundColor: val.colorCode }}
                                  />
                                  <span
                                    className={cn(
                                      isSelected ? "font-semibold" : "font-normal",
                                      state.isOutOfStock && !isSelected && "line-through"
                                    )}
                                  >
                                    {val.value}
                                  </span>
                                  {state.isOutOfStock && (
                                    <span className="text-[10px] font-semibold text-[#ff3b30]">
                                      Hết
                                    </span>
                                  )}
                                </button>
                              );
                            }

                            return (
                              <button
                                key={val.id}
                                type="button"
                                onClick={() => handleSelectOption(ot.name, val)}
                                title={
                                  !state.isCompatible
                                    ? `${val.value} (chuyển sang cấu hình phù hợp)`
                                    : state.isOutOfStock
                                      ? `${val.value} (tạm hết hàng)`
                                      : val.value
                                }
                                className={cn(
                                  "flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95",
                                  isSelected
                                    ? "bg-[#0071e3] text-white shadow-sm ring-2 ring-[#0071e3] ring-offset-2"
                                    : !state.isCompatible
                                      ? "border border-dashed border-black/20 bg-[#fbfbfd] text-[#86868b] opacity-75 hover:opacity-100"
                                      : state.isOutOfStock
                                        ? "border border-black/[0.08] bg-[#fbfbfd] text-[#86868b] hover:border-black/20"
                                        : "border border-black/[0.1] bg-white text-[#1d1d1f] hover:bg-black/[0.03] hover:border-black/20"
                                )}
                              >
                                <span
                                  className={cn(
                                    state.isOutOfStock && !isSelected && "line-through"
                                  )}
                                >
                                  {val.value}
                                </span>
                                {state.isOutOfStock && (
                                  <span
                                    className={cn(
                                      "text-[10px] font-semibold",
                                      isSelected ? "text-white/90" : "text-[#ff3b30]"
                                    )}
                                  >
                                    Hết
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quantity Stepper */}
              <div className="space-y-2 pt-2 border-t border-black/[0.06]">
                <div className="text-xs font-semibold text-[#1d1d1f]">Số lượng</div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 w-8 p-0 rounded-full"
                    disabled={quantity <= 1 || currentStock <= 0}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    −
                  </Button>
                  <input
                    type="number"
                    readOnly
                    value={currentStock <= 0 ? 0 : quantity}
                    className="h-8 w-12 rounded-[10px] border border-black/[0.1] bg-black/[0.03] text-center text-xs font-bold text-[#1d1d1f]"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 w-8 p-0 rounded-full"
                    disabled={quantity >= currentStock || currentStock <= 0}
                    onClick={() => setQuantity((q) => Math.min(currentStock, q + 1))}
                  >
                    +
                  </Button>
                </div>
              </div>

              {/* Description */}
              <div className="border-t border-black/[0.06] pt-3 text-xs leading-relaxed text-[#6e6e73]">
                <p>{product.description}</p>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <Button
                size="lg"
                variant="secondary"
                disabled={isAdding || !matchedVariant || currentStock <= 0}
                onClick={() => void handleAddToCart()}
                className="w-full text-sm font-semibold rounded-full h-11"
              >
                {isAdding
                  ? "Đang thêm..."
                  : !matchedVariant
                    ? "Không khả dụng"
                    : currentStock > 0
                      ? "Thêm vào túi hàng"
                      : "Tạm hết hàng"}
              </Button>
              <Button
                size="lg"
                disabled={isAdding || !matchedVariant || currentStock <= 0}
                onClick={handleBuyNow}
                className="w-full text-sm font-semibold rounded-full h-11"
              >
                {currentStock > 0 && matchedVariant ? "Mua ngay" : "Tạm hết hàng"}
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
