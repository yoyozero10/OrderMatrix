import type {
  Category,
  PaginatedResponse,
  ProductDetail,
  ProductFilterFacets,
  ProductListItem,
  ProductReviewsResponse
} from "@/lib/api/types";

const SERVER_API_BASE = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:3001/api"
).replace(/\/$/, "");

async function safeServerFetch<T>(path: string, timeoutMs = 1500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SERVER_API_BASE}${path}`, {
      signal: controller.signal,
      next: { revalidate: 30 }
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchInitialCatalogServer(limit = 8) {
  const [productsRes, categories, facets] = await Promise.all([
    safeServerFetch<PaginatedResponse<ProductListItem>>(
      `/products?page=1&limit=${limit}&sortBy=newest`
    ),
    safeServerFetch<Category[]>("/categories"),
    safeServerFetch<ProductFilterFacets>("/products/filters")
  ]);

  return {
    products: productsRes?.data ?? null,
    meta: productsRes?.meta ?? null,
    categories: categories ?? null,
    facets: facets ?? null
  };
}

export async function fetchProductDetailServer(id: string) {
  const [product, reviews] = await Promise.all([
    safeServerFetch<ProductDetail>(`/products/${encodeURIComponent(id)}`),
    safeServerFetch<ProductReviewsResponse>(
      `/products/${encodeURIComponent(id)}/reviews`
    )
  ]);

  return { product, reviews };
}
