"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { CatalogPhoto, catalogImage } from "@/components/product/catalog-photo";
import type { ProductColorSwatch, ProductListItem } from "@/lib/api/types";
import { cn, formatCurrency } from "@/lib/utils";
import { useWishlist } from "@/providers/wishlist-provider";

export function ProductCard({ product }: { product: ProductListItem }) {
  const wishlist = useWishlist();
  const saved = wishlist.isWishlisted(product.id);
  const price = product.basePrice ?? product.price ?? 0;
  const hasPriceRange = typeof product.maxPrice === "number" && product.maxPrice > price;
  const outOfStock = (product.variantCount ?? 0) > 0 && product.stock != null && product.stock <= 0;
  const reviewCount = product.reviewCount ?? 0;

  const swatches: ProductColorSwatch[] = product.colorSwatches?.length
    ? product.colorSwatches
    : (product.colors ?? []).map((colorCode) => ({ name: colorCode, colorCode, imageUrl: null }));

  const visibleSwatches = swatches.slice(0, 6);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeIndex = hoveredIndex ?? selectedIndex;
  const activeSwatch = activeIndex !== null ? visibleSwatches[activeIndex] ?? null : null;

  const displayImage = catalogImage(
    product.name,
    activeSwatch?.imageUrl || product.primaryImage
  );

  const href =
    activeSwatch && product.colorSwatches?.length
      ? `/products/${product.id}?color=${encodeURIComponent(activeSwatch.name)}`
      : `/products/${product.id}`;

  const canPreviewColors = visibleSwatches.length > 1;

  return (
    <article className="product-tile">
      <div className="relative">
        <Link href={href} className="tile-photo" aria-label={`Xem ${product.name}`}>
          <CatalogPhoto
            source={displayImage}
            sizes="(min-width: 1344px) 304px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, (min-width: 430px) 50vw, 100vw"
            className="transition-opacity duration-300"
          />
        </Link>
        <button
          type="button"
          className="tile-save"
          aria-pressed={saved}
          aria-label={`Yêu thích ${product.name}`}
          onClick={() => void wishlist.toggleWishlist(product.id)}
        >
          <Icon name="heart" fill={saved ? "currentColor" : "none"} />
        </button>
        {outOfStock && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate">
            Tạm hết hàng
          </span>
        )}
        {activeSwatch && (
          <span
            className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-cloud/85 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-sm backdrop-blur-md transition-opacity"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
              style={{ backgroundColor: activeSwatch.colorCode }}
            />
            <span className="max-w-[160px] truncate">{activeSwatch.name}</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate">
          <span className="truncate">{product.category?.name ?? "Thiết bị"}</span>
          {visibleSwatches.length > 0 && (
            <div
              className="flex shrink-0 items-center gap-1.5"
              role="group"
              aria-label={`Xem trước ${visibleSwatches.length} màu sắc của ${product.name}`}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {visibleSwatches.map((swatch, index) => {
                const isActive = activeIndex === index;
                return (
                  <button
                    key={`${swatch.colorCode}-${swatch.name}-${index}`}
                    type="button"
                    title={canPreviewColors ? `Xem màu ${swatch.name}` : swatch.name}
                    aria-label={`Xem màu ${swatch.name}`}
                    aria-pressed={isActive}
                    onMouseEnter={() => {
                      if (swatch.imageUrl || canPreviewColors) setHoveredIndex(index);
                    }}
                    onFocus={() => {
                      if (swatch.imageUrl || canPreviewColors) setHoveredIndex(index);
                    }}
                    onBlur={() => setHoveredIndex(null)}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setSelectedIndex((prev) => (prev === index ? null : index));
                    }}
                    className={cn(
                      "grid h-5 w-5 place-items-center rounded-full border transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-moss",
                      isActive
                        ? "scale-110 border-moss bg-moss/10"
                        : "border-transparent hover:scale-110 hover:border-slate/40"
                    )}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/25 shadow-inner"
                      style={{ backgroundColor: swatch.colorCode }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <h3 className="mt-1 text-lg font-semibold leading-snug tracking-tight">
          <Link href={href} className="hover:text-moss hover:underline">
            {product.name}
          </Link>
        </h3>
        {product.description && (
          <p className="mt-1 line-clamp-2 text-sm text-slate">{product.description}</p>
        )}
        {reviewCount > 0 && (
          <div className="mt-2 flex items-center gap-1 text-xs text-slate">
            <Icon name="star" width="14" height="14" className="text-ember" fill="currentColor" />
            <strong className="text-ink">{(product.averageRating ?? 0).toFixed(1)}</strong>
            <span>({reviewCount} đánh giá)</span>
          </div>
        )}
        <div className="mt-auto pt-3.5">
          <div className="flex items-end justify-between gap-2 border-t border-mist pt-3">
            <div>
              <p className="text-xs text-slate">{hasPriceRange ? "Giá từ" : "Giá bán"}</p>
              <p className="text-base font-bold tabular-nums">{formatCurrency(price)}</p>
            </div>
            <Link
              href={href}
              className="tile-arrow shrink-0"
              aria-label={`Xem cấu hình ${product.name}`}
            >
              <Icon name="diagonal" width="18" height="18" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
