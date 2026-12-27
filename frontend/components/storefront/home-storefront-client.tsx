"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ProductCard } from "@/components/product/product-card";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { categoryApi, productApi } from "@/lib/api/services";
import type {
  Category,
  PaginationMeta,
  ProductFilterFacets,
  ProductFilters,
  ProductListItem
} from "@/lib/api/types";

const PAGE_LIMIT = 8;
const PRICE_PRESETS = [
  { id: "all", label: "Mọi mức giá", min: undefined, max: undefined },
  { id: "under10", label: "Dưới 10 triệu", min: undefined, max: 10_000_000 },
  { id: "10to25", label: "10 – 25 triệu", min: 10_000_000, max: 25_000_000 },
  { id: "25to40", label: "25 – 40 triệu", min: 25_000_000, max: 40_000_000 },
  { id: "over40", label: "Trên 40 triệu", min: 40_000_000, max: undefined }
] as const;

const categoryIcons: Record<string, IconName> = {
  "điện thoại": "phone",
  iphone: "phone",
  laptop: "laptop",
  macbook: "laptop",
  "máy tính bảng": "tablet",
  ipad: "tablet",
  "đồng hồ": "watch",
  "apple watch": "watch",
  "tai nghe": "headphones",
  airpods: "headphones"
};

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
  const canUseInitialProducts = useRef(initialProducts !== null);
  const [products, setProducts] = useState(initialProducts ?? []);
  const [meta, setMeta] = useState(initialMeta);
  const [categories, setCategories] = useState(initialCategories ?? []);
  const [facets, setFacets] = useState(initialFacets);
  const [page, setPage] = useState(1);
  const [categoryId, setCategoryId] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<NonNullable<ProductFilters["sortBy"]>>("newest");
  const [pricePresetId, setPricePresetId] = useState("all");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(initialProducts === null);
  const [hasError, setHasError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const query = searchInput.trim();
    if (query === search) return;
    const timer = window.setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  useEffect(() => {
    let current = true;
    if (!initialCategories) {
      void categoryApi.getCategories().then((data) => {
        if (current) setCategories(data);
      }).catch(() => {});
    }
    if (!initialFacets) {
      void productApi.getFilters().then((data) => {
        if (current) setFacets(data);
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [initialCategories, initialFacets, retry]);

  useEffect(() => {
    if (canUseInitialProducts.current && page === 1 && sortBy === "newest" && !categoryId &&
      !search && pricePresetId === "all" && !selectedColor && !selectedOptions.length && !inStockOnly && !retry) {
      return;
    }

    canUseInitialProducts.current = false;
    let current = true;
    setIsLoading(true);
    setHasError(false);
    const price = PRICE_PRESETS.find((preset) => preset.id === pricePresetId);

    void productApi.getProducts({
      page,
      limit: PAGE_LIMIT,
      sortBy,
      categoryId: categoryId || undefined,
      search: search || undefined,
      minPrice: price?.min,
      maxPrice: price?.max,
      color: selectedColor || undefined,
      optionValue: selectedOptions.join(",") || undefined,
      inStockOnly: inStockOnly || undefined
    }).then((response) => {
      if (!current) return;
      setProducts(response.data ?? []);
      setMeta(response.meta);
    }).catch(() => {
      if (current) setHasError(true);
    }).finally(() => {
      if (current) setIsLoading(false);
    });

    return () => { current = false; };
  }, [page, sortBy, categoryId, search, pricePresetId, selectedColor, selectedOptions, inStockOnly, retry]);

  const filterCount = Number(pricePresetId !== "all") + Number(Boolean(selectedColor)) +
    selectedOptions.length + Number(inStockOnly);
  const specOptions = Array.from(new Set([
    ...(facets?.capacities ?? []),
    ...(facets?.rams ?? []),
    ...(facets?.ssds ?? [])
  ])).slice(0, 10);

  const selectCategory = (id: string) => {
    setCategoryId(id);
    setPage(1);
  };

  const clearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  const clearFilters = () => {
    setPricePresetId("all");
    setSelectedColor("");
    setSelectedOptions([]);
    setInStockOnly(false);
    setPage(1);
  };

  return (
    <>
      <section className="storefront-cover" aria-labelledby="storefront-title">
        <div className="cover-copy">
          <h1 id="storefront-title" className="cover-title">
            Thiết bị Apple, <span>theo cách bạn chọn.</span>
          </h1>
          <p>Khám phá iPhone, MacBook, iPad và phụ kiện. Chọn màu sắc và cấu hình phù hợp với bạn.</p>
          <div className="cover-actions">
            <a className="cover-cta" href="#catalog">
              Khám phá sản phẩm <Icon name="arrow" width="18" height="18" />
            </a>
          </div>
        </div>
        <div className="cover-art">
          <Image src="/images/storefront-cover.jpg" alt="" fill priority
            sizes="(min-width: 768px) 55vw, 100vw" />
        </div>
      </section>

      <section id="catalog" className="catalog" tabIndex={-1} aria-labelledby="catalog-title">
        <h2 id="catalog-title" className="catalog-title">Danh mục sản phẩm</h2>
        <div className="category-rail" role="group" aria-label="Danh mục">
          <button type="button" className="category-control" aria-pressed={!categoryId} onClick={() => selectCategory("")}>
            <Icon name="grid" /> Tất cả
          </button>
          {categories.map((category) => (
            <button key={category.id} type="button" className="category-control"
              aria-pressed={categoryId === category.id} onClick={() => selectCategory(category.id)}>
              <Icon name={categoryIcons[category.name.toLowerCase()] ?? "package"} /> {category.name}
            </button>
          ))}
        </div>
        <div className="catalog-tools">
          <div className="catalog-search">
            <Icon name="search" />
            <Input aria-label="Tìm kiếm sản phẩm" value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm kiếm sản phẩm…" />
            {searchInput && (
              <Button type="button" variant="ghost" size="sm" className="catalog-clear !px-2"
                aria-label="Xóa từ khóa" onClick={clearSearch}>
                <Icon name="close" width="16" height="16" />
              </Button>
            )}
          </div>
          <Select className="w-auto" aria-label="Sắp xếp sản phẩm" value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as typeof sortBy);
              setPage(1);
            }}>
            <option value="newest">Mới nhất</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
            <option value="name_asc">Tên A–Z</option>
          </Select>
          <Button type="button" variant={showFilters ? "primary" : "secondary"}
            className="min-h-11 whitespace-nowrap" aria-expanded={showFilters}
            aria-controls="catalog-filters" onClick={() => setShowFilters(!showFilters)}>
            <Icon name="filters" width="18" height="18" /> Bộ lọc
            {filterCount > 0 && <span className="rounded-full bg-lime px-1.5 text-xs text-ink">{filterCount}</span>}
          </Button>
        </div>

        <div id="catalog-filters" className="catalog-filter-panel space-y-4" hidden={!showFilters}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={inStockOnly} onChange={(event) => {
                setInStockOnly(event.target.checked);
                setPage(1);
              }} className="h-4 w-4" />
              Chỉ hiện sản phẩm còn hàng
            </label>
            {filterCount > 0 && <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>Xóa bộ lọc</Button>}
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Khoảng giá</legend>
            <div className="flex flex-wrap gap-2">
              {PRICE_PRESETS.map((preset) => (
                <button key={preset.id} type="button" className="filter-option"
                  aria-pressed={pricePresetId === preset.id} onClick={() => {
                    setPricePresetId(preset.id);
                    setPage(1);
                  }}>{preset.label}</button>
              ))}
            </div>
          </fieldset>
          {!!facets?.colors.length && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Màu sắc</legend>
              <div className="flex flex-wrap gap-2">
                {facets.colors.map(({ value, colorCode }) => (
                  <button key={value} type="button" className="filter-option inline-flex items-center gap-2"
                    aria-pressed={selectedColor === value} onClick={() => {
                      setSelectedColor(selectedColor === value ? "" : value);
                      setPage(1);
                    }}>
                    <span aria-hidden="true" className="h-3 w-3 rounded-full border border-black/20"
                      style={{ backgroundColor: colorCode }} />
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {specOptions.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Dung lượng, RAM và SSD</legend>
              <div className="flex flex-wrap gap-2">
                {specOptions.map((spec) => (
                  <button key={spec} type="button" className="filter-option" aria-pressed={selectedOptions.includes(spec)}
                    onClick={() => {
                      setSelectedOptions((options) => options.includes(spec)
                        ? options.filter((option) => option !== spec)
                        : [...options, spec]);
                      setPage(1);
                    }}>{spec}</button>
                ))}
              </div>
            </fieldset>
          )}
        </div>

        <div className="catalog-count flex items-center justify-between gap-2 text-sm text-slate" role="status">
          <span>{isLoading ? "Đang tải sản phẩm…" : hasError ? "" : `${meta?.total ?? products.length} sản phẩm`}</span>
          {!hasError && meta && meta.totalPages > 1 && <span>Trang {meta.page} / {meta.totalPages}</span>}
        </div>
        <div className="h-0.5 overflow-hidden" aria-hidden="true">
          {isLoading && <div className="catalog-progress" />}
        </div>

        <div className="mt-2" aria-busy={isLoading}>
          {hasError ? (
            <div className="empty-state" role="alert">
              <span className="empty-icon"><Icon name="wifi" width="24" height="24" /></span>
              <h3 className="font-heading text-xl">Chưa tải được sản phẩm</h3>
              <p>Không kết nối được với danh mục. Bạn có thể thử tải lại.</p>
              <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>Thử lại</Button>
            </div>
          ) : products.length ? (
            <div className="grid grid-cols-1 gap-4 min-[430px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
              {products.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 gap-4 min-[430px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="product-tile">
                  <div className="aspect-[4/3] bg-wash" />
                  <div className="space-y-3 p-4"><div className="h-4 w-4/5 rounded bg-mist/60" /><div className="h-4 w-2/5 rounded bg-mist/60" /></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon"><Icon name={search || filterCount || categoryId ? "search" : "package"} width="24" height="24" /></span>
              <h3 className="font-heading text-xl">{search || filterCount || categoryId ? "Không tìm thấy sản phẩm phù hợp" : "Danh mục chưa có sản phẩm"}</h3>
              {(search || filterCount > 0 || categoryId) && (
                <>
                  <p>Thử từ khóa khác hoặc mở rộng bộ lọc để xem thêm sản phẩm.</p>
                  <Button variant="secondary" onClick={() => {
                    clearFilters();
                    clearSearch();
                    selectCategory("");
                  }}>Xóa tìm kiếm và bộ lọc</Button>
                </>
              )}
            </div>
          )}
        </div>

        {!hasError && meta && meta.totalPages > 1 && (
          <nav aria-label="Phân trang sản phẩm" className="mt-6 flex items-center justify-center gap-2">
            <Button variant="secondary" size="sm" disabled={isLoading || meta.page <= 1}
              onClick={() => setPage(meta.page - 1)}><Icon name="back" width="16" height="16" /> Trang trước</Button>
            <span className="px-2 text-sm tabular-nums text-slate">{meta.page} / {meta.totalPages}</span>
            <Button variant="secondary" size="sm" disabled={isLoading || meta.page >= meta.totalPages}
              onClick={() => setPage(meta.page + 1)}>Trang sau <Icon name="arrow" width="16" height="16" /></Button>
          </nav>
        )}
      </section>
    </>
  );
}
