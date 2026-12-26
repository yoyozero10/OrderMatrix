import type { Metadata } from "next";
import { HomeStorefrontClient } from "@/components/storefront/home-storefront-client";
import { fetchInitialCatalogServer } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Danh mục sản phẩm Apple chính hãng",
  description:
    "Khám phá iPhone 16 Pro Max, MacBook Pro M3 Max, iPad Pro M4, Apple Watch Ultra 2 và phụ kiện Apple chính hãng với ma trận cấu hình SKU thời gian thực."
};

export default async function HomePage() {
  const initial = await fetchInitialCatalogServer(8);

  return (
    <HomeStorefrontClient
      initialProducts={initial.products}
      initialMeta={initial.meta}
      initialCategories={initial.categories}
      initialFacets={initial.facets}
    />
  );
}
