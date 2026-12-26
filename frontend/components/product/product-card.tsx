"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ProductListItem } from "@/lib/api/types";
import { cn, formatCurrency } from "@/lib/utils";
import { useWishlist } from "@/providers/wishlist-provider";

type ProductCardProps = {
  product: ProductListItem;
  onAddToCart?: (product: ProductListItem) => void;
};

export function ProductCard({ product }: ProductCardProps) {
  const wishlist = useWishlist();
  const saved = wishlist.isWishlisted(product.id);

  const displayPrice = product.basePrice ?? product.price ?? 0;
  const hasPriceRange =
    typeof product.maxPrice === "number" && product.maxPrice > displayPrice;
  const variantCount = product.variantCount ?? 0;
  const totalStock = product.stock;
  const isOutOfStock =
    typeof totalStock === "number" && variantCount > 0 && totalStock <= 0;
  const reviewCount = product.reviewCount ?? 0;
  const averageRating = product.averageRating ?? 0;

  const swatches =
    product.colorSwatches && product.colorSwatches.length > 0
      ? product.colorSwatches
      : (product.colors ?? []).map((colorCode) => ({ name: colorCode, colorCode }));

  return (
    <Card className="group flex h-full flex-col overflow-hidden p-0 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] bg-white border border-black/[0.08] rounded-[18px]">
      <div className="relative overflow-hidden bg-[#fbfbfd]">
        <Link href={`/products/${product.id}`} className="block">
          <div className="relative aspect-[4/3] w-full overflow-hidden flex items-center justify-center p-4">
            {product.primaryImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.primaryImage}
                alt={product.name}
                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs font-medium text-[#86868b]">
                Chưa có hình ảnh
              </div>
            )}
          </div>
        </Link>

        {/* Wishlist Heart Button */}
        <button
          type="button"
          aria-label={saved ? "Bỏ yêu thích" : "Lưu vào yêu thích"}
          onClick={(e) => {
            e.preventDefault();
            void wishlist.toggleWishlist(product.id);
          }}
          className={cn(
            "absolute top-3 left-3 grid h-8 w-8 place-items-center rounded-full border backdrop-blur-sm transition active:scale-90",
            saved
              ? "border-[#ff3b30]/20 bg-white text-[#ff3b30] shadow-sm"
              : "border-black/[0.06] bg-white/85 text-[#86868b] hover:text-[#ff3b30]"
          )}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>

        {isOutOfStock ? (
          <span className="absolute top-3 right-3 rounded-full bg-[#1d1d1f]/80 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            Tạm hết hàng
          </span>
        ) : variantCount > 1 ? (
          <span className="absolute top-3 right-3 rounded-full border border-black/[0.06] bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-[#6e6e73] backdrop-blur-sm">
            {variantCount} cấu hình
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        {/* Category & Color Swatches */}
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b] truncate">
            {product.category?.name ?? "Thiết bị"}
          </div>

          {swatches.length > 0 && (
            <div
              className="flex items-center gap-1.5 shrink-0"
              title={`${swatches.length} màu sắc có sẵn`}
            >
              {swatches.slice(0, 6).map((swatch, idx) => (
                <span
                  key={`${swatch.colorCode}-${idx}`}
                  title={swatch.name}
                  className="h-2.5 w-2.5 rounded-full border border-black/20 shadow-inner transition-transform hover:scale-125"
                  style={{ backgroundColor: swatch.colorCode }}
                />
              ))}
            </div>
          )}
        </div>

        <Link href={`/products/${product.id}`}>
          <h3 className="mt-1.5 line-clamp-1 text-[15px] font-bold tracking-tight text-[#1d1d1f] transition group-hover:text-[#0071e3]">
            {product.name}
          </h3>
        </Link>

        {/* Star Rating Row */}
        {reviewCount > 0 && (
          <div className="mt-1 flex items-center gap-1 text-[11px]">
            <span className="text-[#ff9500]">★</span>
            <span className="font-semibold text-[#1d1d1f]">
              {averageRating.toFixed(1)}
            </span>
            <span className="text-[#86868b]">({reviewCount} đánh giá)</span>
          </div>
        )}

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6e6e73]">
          {product.description || "Sản phẩm công nghệ cao cấp chính hãng OrderMatrix."}
        </p>

        <div className="mt-auto pt-3 flex items-center justify-between border-t border-black/[0.06]">
          <div>
            <div className="text-[11px] font-medium text-[#86868b]">
              {hasPriceRange ? "Giá từ" : "Giá bán"}
            </div>
            <div className="text-[16px] font-bold tracking-tight text-[#1d1d1f] [font-variant-numeric:tabular-nums]">
              {formatCurrency(displayPrice)}
            </div>
          </div>
          <Link href={`/products/${product.id}`}>
            <Button size="sm" variant="secondary" className="text-xs rounded-full px-3.5">
              {variantCount > 1 ? "Cấu hình →" : "Xem →"}
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}
