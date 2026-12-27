"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { CatalogPhoto, catalogImage } from "@/components/product/catalog-photo";
import type { ProductListItem } from "@/lib/api/types";
import { formatCurrency } from "@/lib/utils";
import { useWishlist } from "@/providers/wishlist-provider";

export function ProductCard({ product }: { product: ProductListItem }) {
  const wishlist = useWishlist();
  const saved = wishlist.isWishlisted(product.id);
  const href = `/products/${product.id}`;
  const price = product.basePrice ?? product.price ?? 0;
  const hasPriceRange = typeof product.maxPrice === "number" && product.maxPrice > price;
  const outOfStock = (product.variantCount ?? 0) > 0 && product.stock != null && product.stock <= 0;
  const reviewCount = product.reviewCount ?? 0;
  const swatches = product.colorSwatches?.length
    ? product.colorSwatches
    : (product.colors ?? []).map((colorCode) => ({ name: colorCode, colorCode }));

  return (
    <article className="product-tile">
      <div className="relative">
        <Link href={href} className="tile-photo" aria-label={`Xem ${product.name}`}>
          <CatalogPhoto source={catalogImage(product.name, product.primaryImage)}
            sizes="(min-width: 1344px) 304px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, (min-width: 430px) 50vw, 100vw" />
        </Link>
        <button type="button" className="tile-save" aria-pressed={saved} aria-label={`Yêu thích ${product.name}`}
          onClick={() => void wishlist.toggleWishlist(product.id)}>
          <Icon name="heart" fill={saved ? "currentColor" : "none"} />
        </button>
        {outOfStock && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate">
            Tạm hết hàng
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate">
          <span className="truncate">{product.category?.name ?? "Thiết bị"}</span>
          {swatches.length > 0 && (
            <span className="flex shrink-0 items-center gap-1.5" aria-label={`${swatches.length} màu sắc`} role="img">
              {swatches.slice(0, 6).map(({ colorCode, name }, index) => (
                <span key={`${colorCode}-${index}`} title={name} className="h-2.5 w-2.5 rounded-full border border-black/20"
                  style={{ backgroundColor: colorCode }} />
              ))}
            </span>
          )}
        </div>
        <h3 className="mt-1 text-lg font-semibold leading-snug tracking-tight">
          <Link href={href} className="hover:text-moss hover:underline">{product.name}</Link>
        </h3>
        {product.description && <p className="mt-1 line-clamp-2 text-sm text-slate">{product.description}</p>}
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
            <Link href={href} className="tile-arrow shrink-0" aria-label={`Xem cấu hình ${product.name}`}>
              <Icon name="diagonal" width="18" height="18" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
