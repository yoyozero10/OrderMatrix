import type { Metadata } from "next";
import { ProductDetailClient } from "@/components/product/product-detail-client";
import { fetchProductDetailServer } from "@/lib/api/server";

type PageProps = {
  params: { id: string };
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { product } = await fetchProductDetailServer(params.id);

  if (!product) {
    return {
      title: "Chi tiết sản phẩm",
      description: "Cấu hình chi tiết biến thể SKU và kiểm tra tồn kho trực tuyến tại OrderMatrix."
    };
  }

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.imageUrl ||
    product.images?.[0]?.imageUrl;
  const priceText = product.basePrice
    ? `Giá từ ${new Intl.NumberFormat("vi-VN").format(product.basePrice)} ₫. `
    : "";
  const description = `${priceText}${product.description}`.slice(0, 160);

  return {
    title: product.name,
    description,
    openGraph: {
      title: `${product.name} | OrderMatrix`,
      description,
      type: "website",
      images: primaryImage ? [{ url: primaryImage, alt: product.name }] : undefined
    }
  };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const { product, reviews } = await fetchProductDetailServer(params.id);

  const primaryImage =
    product?.images?.find((img) => img.isPrimary)?.imageUrl ||
    product?.images?.[0]?.imageUrl;

  const jsonLd = product
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.description,
        image: primaryImage ? [primaryImage] : undefined,
        brand: { "@type": "Brand", name: "Apple" },
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "VND",
          lowPrice: product.basePrice ?? 0,
          highPrice: product.maxPrice ?? product.basePrice ?? 0,
          availability:
            (product.stock ?? 0) > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock"
        },
        ...(reviews && reviews.totalReviews > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: reviews.averageRating,
                reviewCount: reviews.totalReviews
              }
            }
          : {})
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <ProductDetailClient
        productId={params.id}
        initialProduct={product}
        initialReviews={reviews}
      />
    </>
  );
}
