"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { CatalogPhoto, catalogImage } from "@/components/product/catalog-photo";
import { Card } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api/client";
import { cartApi, productApi, reviewApi } from "@/lib/api/services";
import type {
  ProductDetail,
  ProductOption,
  ProductOptionValue,
  ProductReviewsResponse,
  ProductVariantItem,
  ReviewEligibility
} from "@/lib/api/types";
import { addToGuestCart, notifyCartUpdated } from "@/lib/guest-cart";
import { loginHref } from "@/lib/auth-navigation";
import { saveBuyNow } from "@/lib/checkout-intent";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useWishlist } from "@/providers/wishlist-provider";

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

type ProductDetailClientProps = {
  productId?: string;
  initialProduct?: ProductDetail | null;
  initialReviews?: ProductReviewsResponse | null;
};

export function ProductDetailClient({
  productId: propProductId,
  initialProduct = null,
  initialReviews = null
}: ProductDetailClientProps) {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedColor = searchParams.get("color")?.trim() || null;
  const auth = useAuth();
  const wishlist = useWishlist();

  const productId = propProductId || (params?.id as string);

  const pickInitialVariant = (
    prod: ProductDetail,
    preferredColor: string | null
  ): ProductVariantItem | null => {
    const activeVars = (prod.variants ?? []).filter((v) => v.status === "active");
    if (preferredColor) {
      const target = preferredColor.toLowerCase();
      const colorMatched = activeVars.filter((v) =>
        (v.optionValues ?? []).some(
          (ov) => ov.value.trim().toLowerCase() === target
        )
      );
      if (colorMatched.length > 0) {
        return colorMatched.find((v) => v.stock > 0) || colorMatched[0];
      }
    }
    return activeVars.find((v) => v.stock > 0) || activeVars[0] || null;
  };

  const [product, setProduct] = useState<ProductDetail | null>(initialProduct);
  const [activeImage, setActiveImage] = useState<string>(() => {
    if (!initialProduct) return "";
    const initVar = pickInitialVariant(initialProduct, requestedColor);
    const primary =
      initialProduct.images?.find((img) => img.isPrimary)?.imageUrl ||
      initialProduct.images?.[0]?.imageUrl ||
      "";
    return initVar?.imageUrl || primary;
  });
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() => {
    if (!initialProduct) return {};
    const initVar = pickInitialVariant(initialProduct, requestedColor);
    if (initVar?.optionValues?.length) {
      return selectionFromVariant(initVar);
    }
    return {};
  });
  const [quantity, setQuantity] = useState(1);
  const [isLoading, setIsLoading] = useState(!initialProduct);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoAdjustNote, setAutoAdjustNote] = useState<string | null>(null);

  // Reviews state
  const [reviewsData, setReviewsData] = useState<ProductReviewsResponse | null>(initialReviews);
  const [eligibility, setEligibility] = useState<ReviewEligibility | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const setupProductData = (prod: ProductDetail) => {
    setProduct(prod);
    setAutoAdjustNote(null);

    const primary =
      prod.images?.find((img) => img.isPrimary)?.imageUrl ||
      prod.images?.[0]?.imageUrl ||
      "";

    const initialVariant = pickInitialVariant(prod, requestedColor);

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
    if (initialProduct && initialProduct.id === productId) {
      setIsLoading(false);
      return;
    }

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, initialProduct]);

  const loadReviews = async () => {
    if (!productId) return;
    try {
      const data = await reviewApi.getProductReviews(productId);
      setReviewsData(data);
    } catch {
      // Ignore silent review load error
    }
  };

  useEffect(() => {
    if (initialReviews && initialProduct?.id === productId) return;
    void loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  useEffect(() => {
    if (!productId || !auth.isAuthenticated || !auth.accessToken) {
      setEligibility(null);
      return;
    }
    reviewApi
      .getEligibility(auth.accessToken, productId)
      .then((res) => {
        setEligibility(res);
        if (res.existingReview) {
          setReviewRating(res.existingReview.rating);
          setReviewComment(res.existingReview.comment);
        }
      })
      .catch(() => setEligibility(null));
  }, [productId, auth.isAuthenticated, auth.accessToken]);

  const handleSubmitReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!auth.accessToken || !productId) return;
    setIsSubmittingReview(true);
    setReviewError(null);
    setReviewNotice(null);
    try {
      await reviewApi.submitReview(auth.accessToken, productId, {
        rating: reviewRating,
        comment: reviewComment.trim()
      });
      setReviewNotice("Cảm ơn bạn đã gửi đánh giá sản phẩm!");
      await loadReviews();
      const updatedElig = await reviewApi.getEligibility(auth.accessToken, productId);
      setEligibility(updatedElig);
    } catch (err) {
      setReviewError(getErrorMessage(err, "Không thể gửi đánh giá"));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!auth.accessToken) return;
    setReviewError(null);
    setReviewNotice(null);
    try {
      await reviewApi.deleteReview(auth.accessToken, reviewId);
      setReviewNotice("Đã xóa đánh giá.");
      setReviewComment("");
      setReviewRating(5);
      await loadReviews();
      const updatedElig = await reviewApi.getEligibility(auth.accessToken, productId);
      setEligibility(updatedElig);
    } catch (err) {
      setReviewError(getErrorMessage(err, "Không thể xóa đánh giá"));
    }
  };

  const activeVariants: ProductVariantItem[] = useMemo(() => {
    return (product?.variants ?? []).filter((v) => v.status === "active");
  }, [product]);

  const optionGroups: ProductOption[] = useMemo(() => {
    return product?.options || product?.optionTypes || [];
  }, [product]);

  const interactiveOptionGroups = useMemo(
    () => optionGroups.filter((g) => (g.values?.length ?? 0) > 1),
    [optionGroups]
  );

  const fixedSpecGroups = useMemo(
    () => optionGroups.filter((g) => (g.values?.length ?? 0) === 1),
    [optionGroups]
  );

  const matchedVariant: ProductVariantItem | null = useMemo(() => {
    if (activeVariants.length === 0) return null;
    if (optionGroups.length === 0) return activeVariants[0];

    return (
      activeVariants.find((v) => variantMatchesSelection(v, selectedOptions)) || null
    );
  }, [activeVariants, optionGroups.length, selectedOptions]);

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

    return list.filter((source) => catalogImage(product.name, source));
  }, [product, activeVariants, optionGroups, activeImage]);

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

    setSelectedOptions(directSelection);
    if (val.imageUrl) {
      setActiveImage(val.imageUrl);
    }
  };

  const handleAddToCart = async () => {
    if (!product || !matchedVariant || currentStock <= 0) return;

    const primary =
      product.images?.find((img) => img.isPrimary)?.imageUrl ||
      product.images?.[0]?.imageUrl ||
      "";

    if (!auth.accessToken) {
      addToGuestCart({
        variantId: matchedVariant.id,
        productId: product.id,
        productName: product.name,
        sku: matchedVariant.sku,
        price: matchedVariant.price,
        stock: matchedVariant.stock,
        quantity,
        imageUrl: matchedVariant.imageUrl || activeImage || primary,
        optionValues: matchedVariant.optionValues ?? []
      });
      setNotice(
        `Đã thêm ${quantity} × "${product.name}" (${currentSku}) vào giỏ hàng tạm. Đăng nhập khi thanh toán để tự đồng bộ!`
      );
      return;
    }

    setIsAdding(true);
    setError(null);
    setNotice(null);

    try {
      await cartApi.addItem(auth.accessToken, {
        variantId: matchedVariant.id,
        quantity
      });
      notifyCartUpdated();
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

    try {
      saveBuyNow({
          productId: product.id,
          productName: product.name,
          variantId: matchedVariant.id,
          sku: matchedVariant.sku,
          price: matchedVariant.price,
          quantity,
          optionValues: matchedVariant.optionValues ?? []
      });
    } catch {
      setError("Chưa lưu được cấu hình đã chọn. Vui lòng thử lại hoặc thêm vào túi hàng.");
      return;
    }

    const checkout = "/checkout?mode=buyNow";
    router.push(auth.accessToken ? checkout : loginHref(checkout));
  };

  if (isLoading) {
    return (
      <Card className="py-20 text-center text-sm text-slate bg-white border border-mist rounded-[18px]">
        Đang tải thông tin cấu hình sản phẩm...
      </Card>
    );
  }

  if (!product) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-sm text-slate">
          {error || "Không tìm thấy thông tin sản phẩm."}
        </p>
        <ButtonLink href="/#catalog" size="sm">Quay lại danh mục</ButtonLink>
      </div>
    );
  }

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.imageUrl ||
    product.images?.[0]?.imageUrl ||
    "";

  const currentDisplayImage = catalogImage(product.name, activeImage) || catalogImage(product.name, primaryImage) || galleryImages[0] || "";

  const stockBadge = !matchedVariant
    ? { text: "Cấu hình không khả dụng", className: "text-danger" }
    : currentStock <= 0
      ? { text: "Tạm hết hàng", className: "text-danger" }
      : currentStock <= 5
        ? { text: `Sắp hết hàng · Chỉ còn ${currentStock}`, className: "text-ember" }
        : { text: `Còn hàng (${currentStock})`, className: "text-success" };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          href="/#catalog"
          className="text-xs font-medium text-slate hover:text-ink transition"
        >
          ← Danh mục sản phẩm
        </Link>
      </div>

      {notice && (
        <Card role="status" className="border-success/20 bg-success/5 py-3 px-4 text-xs font-semibold text-success">
          {notice}
        </Card>
      )}

      {error && (
        <Card role="alert" className="border-danger/20 bg-danger/5 py-3 px-4 text-xs font-semibold text-danger">
          {error}
        </Card>
      )}

      <div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-9">
          {/* Gallery View */}
          <div className="product-gallery flex min-w-0 flex-col space-y-3">
            <div className="studio-backdrop relative grid aspect-square place-items-center overflow-hidden rounded-2xl border border-mist">
              <CatalogPhoto source={currentDisplayImage} alt={product.name} priority
                sizes="(min-width: 1344px) 600px, (min-width: 1024px) 50vw, 100vw"
                className="h-full w-full object-cover" />
            </div>

            {galleryImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto px-1 py-1.5">
                {galleryImages.map((imgUrl, index) => {
                  const isCurrent = currentDisplayImage === imgUrl;
                  return (
                    <button
                      key={`${imgUrl}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(imgUrl)}
                      className={cn(
                        "studio-backdrop relative h-16 w-16 sm:h-20 sm:w-20 shrink-0 overflow-hidden rounded-[14px] transition-all duration-200 active:scale-95",
                        isCurrent
                          ? "border-transparent ring-2 ring-moss ring-offset-2 shadow-sm opacity-100"
                          : "border border-mist opacity-75 hover:opacity-100 hover:border-black/20"
                      )}
                      aria-label={`Xem hình ảnh ${index + 1}`}
                      aria-pressed={isCurrent}
                    >
                      <CatalogPhoto source={imgUrl} sizes="80px" thumbnail className="h-full w-full object-cover" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Configuration Form */}
          <Card className="min-w-0 space-y-6 p-4 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate">
                  {product.category?.name || "Thiết bị"}
                </div>
                {activeVariants.length > 1 && (
                  <span className="text-[11px] font-medium text-slate">
                    {activeVariants.length} phiên bản cấu hình
                  </span>
                )}
              </div>

              <div className="flex items-start justify-between gap-3">
                <h1 className="page-title">
                  {product.name}
                </h1>
                <button
                  type="button"
                  onClick={() => void wishlist.toggleWishlist(product.id)}
                  aria-label={wishlist.isWishlisted(product.id) ? "Bỏ yêu thích" : "Lưu yêu thích"}
                  aria-pressed={wishlist.isWishlisted(product.id)}
                  className={cn(
                    "shrink-0 grid h-10 w-10 place-items-center rounded-full border transition active:scale-90",
                    wishlist.isWishlisted(product.id)
                      ? "border-danger/25 bg-danger/10 text-danger"
                      : "border-mist bg-panel text-slate hover:text-danger"
                  )}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill={wishlist.isWishlisted(product.id) ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              {(reviewsData?.totalReviews ?? product.reviewCount ?? 0) > 0 && (
                <a
                  href="#reviews"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate hover:text-ink"
                >
                  <span className="text-ember">★</span>
                  <span className="font-bold text-ink">
                    {(reviewsData?.averageRating ?? product.averageRating ?? 0).toFixed(1)}
                  </span>
                  <span>
                    ({reviewsData?.totalReviews ?? product.reviewCount ?? 0} đánh giá đã xác thực)
                  </span>
                </a>
              )}

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <div aria-live="polite" className="font-heading text-3xl font-bold tabular-nums text-moss sm:text-4xl">
                  {formatCurrency(currentPrice)}
                </div>
                {typeof product.maxPrice === "number" &&
                  typeof product.basePrice === "number" &&
                  product.maxPrice > product.basePrice && (
                    <span className="text-xs text-slate [font-variant-numeric:tabular-nums]">
                      ({formatCurrency(product.basePrice)} – {formatCurrency(product.maxPrice)})
                    </span>
                  )}
              </div>

              {/* SKU & Stock Info */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-wash px-3.5 py-2.5 text-xs">
                <span className="font-mono text-slate">SKU: {currentSku}</span>
                <span className={cn("font-semibold", stockBadge.className)}>
                  {stockBadge.text}
                </span>
              </div>

              {/* Compact Fixed Spec Chips */}
              {fixedSpecGroups.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {fixedSpecGroups.map((ot) => {
                    const onlyVal = ot.values[0];
                    return (
                      <div
                        key={ot.id}
                        className="inline-flex items-center gap-2 rounded-full border border-mist bg-panel px-3 py-1 text-xs text-slate"
                      >
                        <span className="font-medium text-ink">{ot.name}:</span>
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

              {autoAdjustNote && (
                <div className="rounded-[12px] border border-moss/20 bg-moss/5 px-3 py-2 text-[11.5px] font-medium text-moss">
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
                      <div key={ot.id} className="space-y-2.5 pt-2 border-t border-mist">
                        <div className="text-xs font-semibold text-ink">
                          {ot.name}:{" "}
                          <span className="font-normal text-slate">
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
                                  aria-pressed={isSelected}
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
                                      ? "bg-white text-ink shadow-sm ring-2 ring-moss ring-offset-2 border border-black/10"
                                      : !state.isCompatible
                                        ? "border border-dashed border-black/20 bg-panel text-slate opacity-75 hover:opacity-100"
                                        : state.isOutOfStock
                                          ? "border border-mist bg-panel text-slate hover:border-black/20"
                                          : "border border-mist bg-white text-ink hover:bg-black/[0.03] hover:border-black/20"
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
                                    <span className="text-[10px] font-semibold text-danger">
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
                                aria-pressed={isSelected}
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
                                    ? "bg-moss text-white shadow-sm ring-2 ring-moss ring-offset-2"
                                    : !state.isCompatible
                                      ? "border border-dashed border-black/20 bg-panel text-slate opacity-75 hover:opacity-100"
                                      : state.isOutOfStock
                                        ? "border border-mist bg-panel text-slate hover:border-black/20"
                                        : "border border-mist bg-white text-ink hover:bg-black/[0.03] hover:border-black/20"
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
                                      isSelected ? "text-white/90" : "text-danger"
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
              <div className="space-y-2 pt-2 border-t border-mist">
                <div className="text-xs font-semibold text-ink">Số lượng</div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-9 !p-0"
                    aria-label="Giảm số lượng"
                    disabled={quantity <= 1 || currentStock <= 0}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    −
                  </Button>
                  <input
                    type="number"
                    aria-label="Số lượng"
                    readOnly
                    value={currentStock <= 0 ? 0 : quantity}
                    className="h-8 w-12 rounded-[10px] border border-mist bg-black/[0.03] text-center text-xs font-bold text-ink"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-9 !p-0"
                    aria-label="Tăng số lượng"
                    disabled={quantity >= currentStock || currentStock <= 0}
                    onClick={() => setQuantity((q) => Math.min(currentStock, q + 1))}
                  >
                    +
                  </Button>
                </div>
              </div>

              <div className="border-t border-mist pt-3 text-xs leading-relaxed text-slate">
                <p>{product.description}</p>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <Button
                size="lg"
                variant="secondary"
                disabled={isAdding || !matchedVariant || currentStock <= 0}
                onClick={() => void handleAddToCart()}
                className="w-full"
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
                className="w-full"
              >
                {currentStock > 0 && matchedVariant ? "Mua ngay" : "Tạm hết hàng"}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Verified Purchase Reviews & Ratings Section */}
      <Card
        id="reviews"
        className="p-6 sm:p-8 bg-white border border-mist rounded-[22px] space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              Đánh giá từ khách hàng
            </h2>
            <p className="text-xs text-slate mt-0.5">
              100% đánh giá được xác thực từ đơn hàng đã hoàn tất (Verified Purchase).
            </p>
          </div>
          {reviewsData && reviewsData.totalReviews > 0 && (
            <div className="flex items-center gap-2 rounded-full bg-panel border border-mist px-4 py-1.5">
              <span className="text-lg text-ember">★</span>
              <span className="text-lg font-bold text-ink">
                {reviewsData.averageRating.toFixed(1)}
              </span>
              <span className="text-xs text-slate">
                / 5 ({reviewsData.totalReviews} đánh giá)
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <div className="space-y-5">
            <div className="rounded-2xl border border-mist bg-panel p-4 space-y-2">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewsData?.distribution?.[star] ?? 0;
                const total = reviewsData?.totalReviews ?? 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-8 font-semibold text-ink">{star} ★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.06]">
                      <div
                        className="h-full rounded-full bg-ember"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-slate [font-variant-numeric:tabular-nums]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-mist bg-white p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-ink">
                {eligibility?.hasReviewed ? "Cập nhật đánh giá của bạn" : "Viết đánh giá"}
              </p>

              {!auth.isAuthenticated ? (
                <div className="space-y-2 text-xs text-slate">
                  <p>Đăng nhập để kiểm tra đơn hàng và gửi đánh giá cho sản phẩm này.</p>
                  <Button size="sm" variant="secondary" onClick={() => router.push(loginHref(window.location.pathname + "#reviews"))}>
                    Đăng nhập ngay
                  </Button>
                </div>
              ) : !eligibility?.canReview ? (
                <p className="text-xs leading-relaxed text-slate">
                  Chỉ khách hàng có đơn hàng ở trạng thái <strong>Hoàn tất</strong> chứa sản phẩm
                  này mới có thể gửi đánh giá (Verified Purchase).
                </p>
              ) : (
                <form className="space-y-3" onSubmit={handleSubmitReview}>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className={cn(
                          "text-2xl transition active:scale-90",
                          star <= reviewRating ? "text-ember" : "text-black/15"
                        )}
                        aria-label={`Chọn ${star} sao`}
                        aria-pressed={star === reviewRating}
                      >
                        ★
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-semibold text-slate">
                      {reviewRating}/5 sao
                    </span>
                  </div>

                  <label htmlFor="review-comment" className="block text-xs font-semibold text-ink">
                    Nội dung đánh giá
                  </label>
                  <textarea
                    id="review-comment"
                    rows={3}
                    required
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Chia sẻ trải nghiệm thực tế của bạn về sản phẩm..."
                    className="w-full rounded-xl border border-mist bg-panel p-3 text-xs text-ink placeholder:text-slate focus:border-moss focus:outline-none"
                  />

                  {reviewError && (
                    <p role="alert" className="text-xs font-semibold text-danger">{reviewError}</p>
                  )}
                  {reviewNotice && (
                    <p role="status" className="text-xs font-semibold text-success">{reviewNotice}</p>
                  )}

                  <Button
                    type="submit"
                    size="sm"
                    loading={isSubmittingReview}
                    className="w-full rounded-full"
                  >
                    {eligibility.hasReviewed ? "Cập nhật đánh giá" : "Gửi đánh giá"}
                  </Button>
                </form>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {!reviewsData || reviewsData.reviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/10 bg-panel py-12 text-center text-xs text-slate">
                Chưa có đánh giá nào cho sản phẩm này.
              </div>
            ) : (
              reviewsData.reviews.map((review) => {
                const canDelete =
                  auth.isAdmin || (auth.user && review.user?.id === auth.user.id);
                return (
                  <div
                    key={review.id}
                    className="rounded-2xl border border-mist bg-panel p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-ink">
                          {review.user?.fullName || "Khách hàng"}
                        </span>
                        {review.isVerifiedPurchase && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
                            ✓ Đã mua hàng
                          </span>
                        )}
                        {review.variantLabel && (
                          <span className="rounded-full border border-mist bg-white px-2 py-0.5 text-[10px] text-slate">
                            {review.variantLabel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate">
                          {formatDate(review.createdAt)}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(review.id)}
                            className="text-[11px] font-semibold text-slate hover:text-danger"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-ember tracking-wider">
                      {"★".repeat(review.rating)}
                      <span className="text-black/15">{"★".repeat(5 - review.rating)}</span>
                    </div>

                    <p className="text-xs leading-relaxed text-ink">{review.comment}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
