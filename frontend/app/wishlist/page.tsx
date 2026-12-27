"use client";

import { useEffect, useState } from "react";
import { ProductCard } from "@/components/product/product-card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api/client";
import { wishlistApi } from "@/lib/api/services";
import type { ProductListItem } from "@/lib/api/types";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useWishlist } from "@/providers/wishlist-provider";

export default function WishlistPage() {
  const auth = useRequireAuth();
  const wishlist = useWishlist();
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWishlist = async () => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const list = await wishlistApi.getAll(auth.accessToken);
      setProducts(list);
    } catch (err) {
      setError(getErrorMessage(err, "Không thể tải danh sách yêu thích"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (auth.isAuthenticated && auth.accessToken) {
      void loadWishlist();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isAuthenticated, auth.accessToken]);

  // Keep local list in sync if user un-hearts a card directly on this page
  const visibleProducts = products.filter((p) => wishlist.isWishlisted(p.id));

  if (!auth.isReady || isLoading) {
    return (
      <Card className="py-16 text-center text-sm text-slate">
        Đang tải danh sách yêu thích...
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="page-heading flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">
            Sản phẩm yêu thích
          </h1>
          <p className="mt-2 text-sm text-slate">
            {visibleProducts.length === 0
              ? "Chưa có sản phẩm nào được lưu"
              : `Bạn đang lưu ${visibleProducts.length} sản phẩm yêu thích`}
          </p>
        </div>
        <ButtonLink href="/" variant="secondary" size="sm" className="text-xs">
            Khám phá thêm
          </ButtonLink>
      </div>

      {error && (
        <Card role="alert" className="flex flex-wrap items-center justify-between gap-3 border-rose-200 bg-rose-50 py-3 text-sm text-rose-800">
          <p>{error}</p>
          <Button size="sm" variant="secondary" onClick={() => void loadWishlist()}>Thử lại</Button>
        </Card>
      )}

      {!error && (visibleProducts.length === 0 ? (
        <Card className="py-20 text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-black/[0.04] mx-auto grid place-items-center text-slate">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">
              Danh sách yêu thích đang trống
            </p>
            <p className="text-xs text-slate mt-1">
              Nhấn biểu tượng trái tim trên bất kỳ sản phẩm nào để lưu lại xem sau.
            </p>
          </div>
          <ButtonLink href="/" size="sm">Xem danh mục sản phẩm</ButtonLink>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 min-[430px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ))}
    </div>
  );
}
