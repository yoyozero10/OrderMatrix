import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ProductListItem } from "@/lib/api/types";
import { formatCurrency } from "@/lib/utils";

type ProductCardProps = {
  product: ProductListItem;
  onAddToCart?: (product: ProductListItem) => void;
};

export function ProductCard({ product }: ProductCardProps) {
  const displayPrice = product.basePrice ?? product.price ?? 0;
  const hasPriceRange =
    typeof product.maxPrice === "number" && product.maxPrice > displayPrice;
  const variantCount = product.variantCount ?? 0;
  const totalStock = product.stock;
  const isOutOfStock = typeof totalStock === "number" && variantCount > 0 && totalStock <= 0;

  const swatches =
    product.colorSwatches && product.colorSwatches.length > 0
      ? product.colorSwatches
      : (product.colors ?? []).map((colorCode) => ({ name: colorCode, colorCode }));

  return (
    <Card className="group flex h-full flex-col overflow-hidden p-0 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] bg-white border border-black/[0.08] rounded-[18px]">
      <Link href={`/products/${product.id}`} className="block overflow-hidden bg-[#fbfbfd]">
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
      </Link>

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
