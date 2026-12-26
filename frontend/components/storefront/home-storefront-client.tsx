"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProductCard } from "@/components/product/product-card";
import { Button } from "@/components/ui/button";
import { categoryApi, productApi } from "@/lib/api/services";
import type {
  Category,
  PaginationMeta,
  ProductFilterFacets,
  ProductFilters,
  ProductListItem
} from "@/lib/api/types";
import { cn } from "@/lib/utils";

const PAGE_LIMIT = 8;

const PRICE_PRESETS = [
  { id: "all", label: "Mọi mức giá", min: undefined, max: undefined },
  { id: "under10", label: "Dưới 10 triệu", min: undefined, max: 10_000_000 },
  { id: "10to25", label: "10 – 25 triệu", min: 10_000_000, max: 25_000_000 },
  { id: "25to40", label: "25 – 40 triệu", min: 25_000_000, max: 40_000_000 },
  { id: "over40", label: "Trên 40 triệu", min: 40_000_000, max: undefined }
] as const;

type HomeStorefrontClientProps = {
  initialProducts?: ProductListItem[] | null;
  initialMeta?: PaginationMeta | null;
  initialCategories?: Category[] | null;
  initialFacets?: ProductFilterFacets | null;
};

export function HomeStorefrontClient({
  initialProducts = null,
  initialMeta = null,
  initialCategories = null,
  initialFacets = null
}: HomeStorefrontClientProps) {
  const router = useRouter();
  const hasHydratedInitialProducts = useRef(Boolean(initialProducts));

  const [products, setProducts] = useState<ProductListItem[]>(initialProducts ?? []);
  const [meta, setMeta] = useState<PaginationMeta>(
    initialMeta ?? {
      page: 1,
      limit: PAGE_LIMIT,
      total: initialProducts?.length ?? 0,
      totalPages: 1
    }
  );
  const [categories, setCategories] = useState<Category[]>(initialCategories ?? []);
  const [facets, setFacets] = useState<ProductFilterFacets | null>(initialFacets);

  // Filter states
  const [page, setPage] = useState(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<ProductFilters["sortBy"]>("newest");
  const [pricePresetId, setPricePresetId] = useState<string>("all");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load categories & available filter facets if not pre-hydrated via SSR
  useEffect(() => {
    if (initialCategories && initialFacets) return;
    const loadStaticCatalogMeta = async () => {
      try {
        const [cats, filterFacets] = await Promise.all([
          initialCategories ? Promise.resolve(initialCategories) : categoryApi.getCategories(),
          initialFacets
            ? Promise.resolve(initialFacets)
            : productApi.getFilters().catch(() => null)
        ]);
        setCategories(cats);
        if (filterFacets) setFacets(filterFacets);
      } catch {
        if (!initialCategories) setCategories([]);
      }
    };
    void loadStaticCatalogMeta();
  }, [initialCategories, initialFacets]);

  const activePricePreset = useMemo(
    () => PRICE_PRESETS.find((p) => p.id === pricePresetId) ?? PRICE_PRESETS[0],
    [pricePresetId]
  );

  // Load products from server with faceted filters & pagination
  useEffect(() => {
    // Skip duplicate first fetch when SSR already hydrated default page 1
    if (
      hasHydratedInitialProducts.current &&
      page === 1 &&
      sortBy === "newest" &&
      !selectedCategoryId &&
      !debouncedSearch &&
      pricePresetId === "all" &&
      !selectedColor &&
      selectedOptions.length === 0 &&
      !inStockOnly
    ) {
      hasHydratedInitialProducts.current = false;
      return;
    }

    const loadProducts = async () => {
      setIsLoading(true);
      try {
        const response = await productApi.getProducts({
          page,
          limit: PAGE_LIMIT,
          sortBy,
          categoryId: selectedCategoryId || undefined,
          search: debouncedSearch || undefined,
          minPrice: activePricePreset.min,
          maxPrice: activePricePreset.max,
          color: selectedColor || undefined,
          optionValue:
            selectedOptions.length > 0 ? selectedOptions.join(",") : undefined,
          inStockOnly: inStockOnly || undefined
        });

        setProducts(
          (response.data || []).map((p) => ({
            ...p,
            basePrice: p.basePrice ?? p.price,
            price: p.basePrice ?? p.price
          }))
        );
        setMeta(response.meta);
      } catch {
        setProducts([]);
      } finally {
        setIsLoading(false);
      }
    };

    void loadProducts();
  }, [
    page,
    sortBy,
    selectedCategoryId,
    debouncedSearch,
    pricePresetId,
    activePricePreset.min,
    activePricePreset.max,
    selectedColor,
    selectedOptions,
    inStockOnly
  ]);

  const featuredProduct = useMemo(() => {
    return (
      products.find((p) => p.name.toLowerCase().includes("iphone 16 pro max")) ||
      products.find((p) => p.name.toLowerCase().includes("macbook pro")) ||
      products[0] ||
      null
    );
  }, [products]);

  const activeFilterCount =
    (pricePresetId !== "all" ? 1 : 0) +
    (selectedColor ? 1 : 0) +
    selectedOptions.length +
    (inStockOnly ? 1 : 0);

  const clearAdvancedFilters = () => {
    setPricePresetId("all");
    setSelectedColor("");
    setSelectedOptions([]);
    setInStockOnly(false);
    setPage(1);
  };

  const toggleOptionFilter = (val: string) => {
    setSelectedOptions((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
    );
    setPage(1);
  };

  const quickSpecChips = useMemo(() => {
    if (!facets) return [];
    return Array.from(
      new Set([
        ...(facets.capacities ?? []),
        ...(facets.rams ?? []),
        ...(facets.ssds ?? [])
      ])
    ).slice(0, 10);
  }, [facets]);

  return (
    <div className="space-y-10">
      {/* 1. STATUS BAR */}
      <div className="-mt-6 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2 border-b border-black/[0.06] bg-[#fbfbfd] text-[11.5px] text-[#86868b]">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#30d158] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#30d158]"></span>
            </span>
            <span>Hệ thống trực tuyến</span>
          </div>
          <div className="hidden sm:block">
            Kiến trúc đa biến thể SKU · TypeORM MySQL · REST API 1.0
          </div>
        </div>
      </div>

      {/* 2. EDITORIAL HERO */}
      <section className="text-center pt-8 pb-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#1d1d1f] shadow-sm mb-6">
          <span className="h-1.5 w-1.5 rounded-full bg-[#30d158]"></span>
          ORDERMATRIX · APPLE LIQUID GLASS
        </div>

        <h1 className="mx-auto max-w-4xl text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#1d1d1f] leading-[1.15]">
          Hệ thống thương mại điện tử &amp; Quản lý biến thể SKU
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-[#6e6e73]">
          Trải nghiệm mua sắm mượt mà, đồng bộ giỏ hàng theo phiên và kiểm soát hàng tồn kho đa chiều với độ trễ tối thiểu.
        </p>

        {/* Active Promotional Vouchers Pill */}
        <div className="mx-auto mt-6 flex max-w-fit items-center flex-wrap justify-center gap-2 rounded-full border border-black/[0.08] bg-[#fbfbfd] p-1.5 px-3.5 text-xs shadow-sm">
          <span className="flex items-center gap-1.5 font-semibold text-[#0071e3]">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
            Ưu đãi đang chạy:
          </span>
          <span className="rounded-full bg-white border border-black/[0.08] px-2.5 py-0.5 font-mono font-bold text-[#1d1d1f]">
            APPLE10 (-10%)
          </span>
          <span className="text-[#86868b]">·</span>
          <span className="rounded-full bg-white border border-black/[0.08] px-2.5 py-0.5 font-mono font-bold text-[#30d158]">
            APPLE500K (-500k)
          </span>
          <span className="text-[#86868b]">·</span>
          <span className="rounded-full bg-white border border-black/[0.08] px-2.5 py-0.5 font-mono font-bold text-[#0071e3]">
            TECH5 (-5%)
          </span>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button
            size="lg"
            className="h-11 px-6 text-[14px]"
            onClick={() => {
              document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            Khám phá danh mục ↓
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="h-11 px-6 text-[14px]"
            onClick={() => router.push("/admin")}
          >
            Bảng điều khiển quản trị
          </Button>
        </div>

        {/* 3. FEATURE SHOWCASE PANEL */}
        <div className="mx-auto mt-10 max-w-4xl rounded-[22px] border border-black/[0.08] bg-white p-6 sm:p-8 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05),0_14px_40px_rgba(0,0,0,0.05)]">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1d1d1f]">
            Kiến trúc ma trận biến thể trực quan
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#6e6e73]">
            Tự động kết hợp tùy chọn màu sắc, dung lượng và chuẩn thông số thành mã SKU chính xác với transaction locking trên cơ sở dữ liệu MySQL.
          </p>
          {featuredProduct && (
            <Button
              size="sm"
              className="mt-4"
              onClick={() => router.push(`/products/${featuredProduct.id}`)}
            >
              Xem thử cấu hình {featuredProduct.name} →
            </Button>
          )}
        </div>
      </section>

      {/* 4. STOREFRONT CATALOG SECTION */}
      <section id="catalog" className="pt-4 space-y-5">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Segmented Category Pill Control */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-black/[0.06] bg-black/[0.03] p-1">
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId("");
                setPage(1);
              }}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition active:scale-95",
                selectedCategoryId === ""
                  ? "bg-white text-[#1d1d1f] shadow-sm"
                  : "text-[#6e6e73] hover:text-[#1d1d1f]"
              )}
            >
              Tất cả
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-semibold transition active:scale-95",
                  selectedCategoryId === cat.id
                    ? "bg-white text-[#1d1d1f] shadow-sm"
                    : "text-[#6e6e73] hover:text-[#1d1d1f]"
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Search, Sort & Filter Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition",
                showAdvancedFilters || activeFilterCount > 0
                  ? "border-[#0071e3] bg-[#0071e3]/10 text-[#0071e3]"
                  : "border-black/[0.08] bg-white text-[#1d1d1f] hover:border-black/20"
              )}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              <span>Bộ lọc</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0071e3] px-1 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <select
              aria-label="Sắp xếp sản phẩm"
              value={sortBy ?? "newest"}
              onChange={(e) => {
                setSortBy(e.target.value as ProductFilters["sortBy"]);
                setPage(1);
              }}
              className="h-9 rounded-full border border-black/[0.08] bg-white px-3.5 text-xs font-medium text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none shadow-sm"
            >
              <option value="newest">Mới nhất</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
              <option value="name_asc">Tên A–Z</option>
            </select>

            <div className="relative flex-1 min-w-[200px] sm:w-60">
              <svg
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868b]"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm kiếm sản phẩm..."
                className="h-9 w-full rounded-full border border-black/[0.08] bg-white pl-9 pr-4 text-xs text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:outline-none shadow-sm"
              />
            </div>
          </div>
        </div>

        {/* Advanced Faceted Filter Drawer */}
        {showAdvancedFilters && (
          <div className="rounded-[20px] border border-black/[0.08] bg-white p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86868b]">
                Bộ lọc nâng cao (Faceted Filter)
              </p>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-[#1d1d1f] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => {
                      setInStockOnly(e.target.checked);
                      setPage(1);
                    }}
                    className="h-3.5 w-3.5 rounded accent-[#0071e3]"
                  />
                  Chỉ hiện hàng còn kho
                </label>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAdvancedFilters}
                    className="text-xs font-semibold text-[#ff3b30] hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            </div>

            {/* Price Presets */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[#6e6e73]">Khoảng giá</p>
              <div className="flex flex-wrap gap-2">
                {PRICE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setPricePresetId(preset.id);
                      setPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-medium transition",
                      pricePresetId === preset.id
                        ? "bg-[#0071e3] text-white"
                        : "border border-black/[0.08] bg-[#fbfbfd] text-[#1d1d1f] hover:border-black/20"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Swatch Filter */}
            {facets && facets.colors.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#6e6e73]">Màu sắc</p>
                <div className="flex flex-wrap gap-2">
                  {facets.colors.map((c) => {
                    const active = selectedColor === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          setSelectedColor(active ? "" : c.value);
                          setPage(1);
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition",
                          active
                            ? "border border-[#0071e3] bg-[#0071e3]/10 text-[#0071e3]"
                            : "border border-black/[0.08] bg-[#fbfbfd] text-[#1d1d1f] hover:border-black/20"
                        )}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/20"
                          style={{ backgroundColor: c.colorCode }}
                        />
                        <span>{c.value}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Capacity / RAM / SSD Filter */}
            {quickSpecChips.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#6e6e73]">
                  Dung lượng / RAM / SSD
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickSpecChips.map((spec) => {
                    const active = selectedOptions.includes(spec);
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => toggleOptionFilter(spec)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition",
                          active
                            ? "bg-[#1d1d1f] text-white"
                            : "border border-black/[0.08] bg-[#fbfbfd] text-[#1d1d1f] hover:border-black/20"
                        )}
                      >
                        {spec}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Result Count Bar */}
        <div className="flex items-center justify-between text-xs text-[#86868b]">
          <span>
            Hiển thị <strong className="text-[#1d1d1f]">{products.length}</strong> /{" "}
            <strong className="text-[#1d1d1f]">{meta.total}</strong> sản phẩm
          </span>
          {meta.totalPages > 1 && (
            <span>
              Trang {meta.page} / {meta.totalPages}
            </span>
          )}
        </div>

        {/* Product Grid */}
        {isLoading ? (
          <div className="py-16 text-center text-sm text-[#86868b]">
            Đang tải dữ liệu sản phẩm...
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-[18px] border border-black/[0.08] bg-white py-16 text-center space-y-3">
            <p className="text-sm text-[#86868b]">
              Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại.
            </p>
            {activeFilterCount > 0 && (
              <Button size="sm" variant="secondary" onClick={clearAdvancedFilters}>
                Đặt lại bộ lọc
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {/* Server Pagination Bar */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <Button
              size="sm"
              variant="secondary"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-full px-4 text-xs"
            >
              ← Trang trước
            </Button>

            <div className="flex items-center gap-1">
              {Array.from({ length: meta.totalPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setPage(pageNum)}
                  className={cn(
                    "h-8 w-8 rounded-full text-xs font-semibold transition",
                    pageNum === meta.page
                      ? "bg-[#1d1d1f] text-white"
                      : "border border-black/[0.08] bg-white text-[#6e6e73] hover:text-[#1d1d1f]"
                  )}
                >
                  {pageNum}
                </button>
              ))}
            </div>

            <Button
              size="sm"
              variant="secondary"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded-full px-4 text-xs"
            >
              Trang sau →
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
