"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeading } from "@/components/ui/section-heading";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/api/client";
import { adminApi, adminOptionApi, adminUploadApi, categoryApi } from "@/lib/api/services";
import type {
  AddProductImageRequest,
  AdminOptionType,
  Category,
  ProductDetail,
  ProductImage,
  ProductListItem,
  ProductVariantItem
} from "@/lib/api/types";
import { cn, formatCurrency } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";

type ProductForm = {
  id?: string;
  name: string;
  description: string;
  categoryId: string;
  status: "active" | "inactive";
};

const emptyForm: ProductForm = {
  name: "",
  description: "",
  categoryId: "",
  status: "active"
};

type ImageForm = {
  imageUrl: string;
  isPrimary: boolean;
  displayOrder: string;
};

const emptyImageForm: ImageForm = {
  imageUrl: "",
  isPrimary: false,
  displayOrder: ""
};

type VariantDraft = {
  sku: string;
  price: string;
  stock: string;
  status: "active" | "inactive";
  imageUrl: string;
};

export default function AdminProductsPage() {
  const auth = useRequireAuth({ adminOnly: true });
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [optionTypes, setOptionTypes] = useState<AdminOptionType[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [editingDetail, setEditingDetail] = useState<ProductDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Images state
  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [imageForm, setImageForm] = useState<ImageForm>(emptyImageForm);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isAddingImage, setIsAddingImage] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [deletingImageId, setDeletingImageId] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageNotice, setImageNotice] = useState<string | null>(null);

  // Variants state
  const [variants, setVariants] = useState<ProductVariantItem[]>([]);
  const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>({});
  const [selectedOptionMap, setSelectedOptionMap] = useState<Record<string, string[]>>({});
  const [isGeneratingVariants, setIsGeneratingVariants] = useState(false);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [deletingVariantId, setDeletingVariantId] = useState<string | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [variantNotice, setVariantNotice] = useState<string | null>(null);

  const syncDetailState = (detail: ProductDetail) => {
    setEditingDetail(detail);
    setProductImages(detail.images ?? []);
    const list = detail.variants ?? [];
    setVariants(list);

    const drafts: Record<string, VariantDraft> = {};
    list.forEach((v) => {
      drafts[v.id] = {
        sku: v.sku,
        price: String(v.price ?? 0),
        stock: String(v.stock ?? 0),
        status: v.status,
        imageUrl: v.imageUrl ?? ""
      };
    });
    setVariantDrafts(drafts);
  };

  const resetSubStates = () => {
    setEditingDetail(null);
    setProductImages([]);
    setImageForm(emptyImageForm);
    setVariants([]);
    setVariantDrafts({});
    setSelectedOptionMap({});
    setIsLoadingDetail(false);
    setIsAddingImage(false);
    setDeletingImageId(null);
    setImageError(null);
    setImageNotice(null);
    setVariantError(null);
    setVariantNotice(null);
  };

  const resetEditor = () => {
    setForm(emptyForm);
    resetSubStates();
  };

  const loadData = async () => {
    if (!auth.accessToken) return;
    setIsLoading(true);
    setError(null);
    try {
      const [categoryList, productList, optionsList] = await Promise.all([
        categoryApi.getCategories(),
        adminApi.getProducts(auth.accessToken, {
          page: 1,
          limit: 100,
          sortBy: "newest"
        }),
        adminOptionApi.getAll(auth.accessToken)
      ]);
      setCategories(categoryList);
      setProducts(productList.data);
      setOptionTypes(optionsList);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Không thể tải dữ liệu sản phẩm"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.accessToken]);

  const filteredProducts = useMemo(
    () =>
      products.filter((product) =>
        search.trim()
          ? product.name.toLowerCase().includes(search.toLowerCase()) ||
            product.description.toLowerCase().includes(search.toLowerCase())
          : true
      ),
    [products, search]
  );

  const loadProductDetail = async (productId: string) => {
    if (!auth.accessToken) return;
    setIsLoadingDetail(true);
    setImageError(null);
    setImageNotice(null);
    setVariantError(null);
    setVariantNotice(null);
    try {
      const detail = await adminApi.getProductById(auth.accessToken, productId);
      syncDetailState(detail);
    } catch (loadError) {
      setImageError(getErrorMessage(loadError, "Không thể tải chi tiết sản phẩm"));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken) return;
    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        categoryId: form.categoryId,
        status: form.status
      };

      if (form.id) {
        const updated = await adminApi.updateProduct(auth.accessToken, form.id, payload);
        syncDetailState(updated);
        setNotice("Đã cập nhật thông tin sản phẩm.");
      } else {
        const created = await adminApi.createProduct(auth.accessToken, payload);
        setForm({
          id: created.id,
          name: created.name,
          description: created.description,
          categoryId: created.category?.id ?? form.categoryId,
          status: created.status
        });
        syncDetailState(created);
        setNotice("Đã tạo sản phẩm mới. Bạn có thể thêm ảnh và tạo ma trận biến thể SKU bên dưới.");
      }

      await loadData();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Không thể lưu sản phẩm"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!auth.accessToken) return;
    setError(null);
    setNotice(null);
    try {
      await adminApi.deleteProduct(auth.accessToken, id);
      setNotice("Đã xóa sản phẩm và toàn bộ biến thể liên quan.");
      if (form.id === id) {
        resetEditor();
      }
      await loadData();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Không thể xóa sản phẩm"));
    }
  };

  const handleEditProduct = (product: ProductListItem) => {
    setError(null);
    setNotice(null);
    setForm({
      id: product.id,
      name: product.name,
      description: product.description,
      categoryId: product.category?.id ?? "",
      status: product.status
    });
    setImageForm(emptyImageForm);
    setSelectedOptionMap({});
    void loadProductDetail(product.id);
  };

  const handleAddProductImage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auth.accessToken || !form.id) return;

    setIsAddingImage(true);
    setImageError(null);
    setImageNotice(null);

    const payload: AddProductImageRequest = {
      imageUrl: imageForm.imageUrl.trim(),
      isPrimary: imageForm.isPrimary
    };

    if (imageForm.displayOrder.trim() !== "") {
      payload.displayOrder = Number(imageForm.displayOrder);
    }

    try {
      const updated = await adminApi.addProductImage(auth.accessToken, form.id, payload);
      syncDetailState(updated);
      setImageForm(emptyImageForm);
      setImageNotice("Đã thêm hình ảnh.");
      await loadData();
    } catch (addError) {
      setImageError(getErrorMessage(addError, "Không thể thêm hình ảnh"));
    } finally {
      setIsAddingImage(false);
    }
  };

  const handleUploadProductImageFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !auth.accessToken || !form.id) return;

    setIsUploadingImage(true);
    setImageError(null);
    setImageNotice(null);
    try {
      const uploaded = await adminUploadApi.uploadImage(auth.accessToken, file, "products");
      const updated = await adminApi.addProductImage(auth.accessToken, form.id, {
        imageUrl: uploaded.url,
        isPrimary: productImages.length === 0 || imageForm.isPrimary
      });
      syncDetailState(updated);
      setImageNotice(`Đã tải lên ảnh "${file.name}" (${uploaded.provider}).`);
      await loadData();
    } catch (uploadErr) {
      setImageError(getErrorMessage(uploadErr, "Không thể tải lên tệp hình ảnh"));
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleUploadVariantImageFile = async (
    variantId: string,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !auth.accessToken || !form.id) return;

    setUploadingVariantId(variantId);
    setVariantError(null);
    setVariantNotice(null);
    try {
      const uploaded = await adminUploadApi.uploadImage(auth.accessToken, file, "variants");
      setVariantDrafts((prev) => {
        const cur = prev[variantId];
        if (!cur) return prev;
        return {
          ...prev,
          [variantId]: { ...cur, imageUrl: uploaded.url }
        };
      });
      const updated = await adminApi.updateVariant(auth.accessToken, form.id, variantId, {
        imageUrl: uploaded.url
      });
      syncDetailState(updated);
      setVariantNotice(`Đã tải lên ảnh mới cho SKU.`);
      await loadData();
    } catch (uploadErr) {
      setVariantError(getErrorMessage(uploadErr, "Không thể tải ảnh cho biến thể"));
    } finally {
      setUploadingVariantId(null);
    }
  };

  const handleDeleteProductImage = async (imageId: string) => {
    if (!auth.accessToken || !form.id) return;

    setDeletingImageId(imageId);
    setImageError(null);
    setImageNotice(null);

    try {
      const updated = await adminApi.deleteProductImage(auth.accessToken, form.id, imageId);
      syncDetailState(updated);
      setImageNotice("Đã xóa hình ảnh.");
      await loadData();
    } catch (deleteError) {
      setImageError(getErrorMessage(deleteError, "Không thể xóa hình ảnh"));
    } finally {
      setDeletingImageId(null);
    }
  };

  const toggleOptionValue = (typeId: string, valueId: string) => {
    setSelectedOptionMap((prev) => {
      const current = prev[typeId] ?? [];
      const exists = current.includes(valueId);
      const next = exists ? current.filter((id) => id !== valueId) : [...current, valueId];
      if (next.length === 0) {
        const copy = { ...prev };
        delete copy[typeId];
        return copy;
      }
      return { ...prev, [typeId]: next };
    });
  };

  const estimatedCombinations = useMemo(() => {
    const counts = Object.values(selectedOptionMap)
      .map((ids) => ids.length)
      .filter((len) => len > 0);
    if (counts.length === 0) return 0;
    return counts.reduce((acc, n) => acc * n, 1);
  }, [selectedOptionMap]);

  const handleGenerateVariants = async () => {
    if (!auth.accessToken || !form.id) return;
    const optionsPayload = Object.entries(selectedOptionMap)
      .filter(([, valueIds]) => valueIds.length > 0)
      .map(([optionTypeId, optionValueIds]) => ({
        optionTypeId,
        optionValueIds
      }));

    if (optionsPayload.length === 0) {
      setVariantError("Vui lòng chọn ít nhất 1 giá trị thuộc tính để tạo biến thể.");
      return;
    }

    setIsGeneratingVariants(true);
    setVariantError(null);
    setVariantNotice(null);

    try {
      const updated = await adminApi.generateVariants(auth.accessToken, form.id, {
        options: optionsPayload
      });
      syncDetailState(updated);
      setSelectedOptionMap({});
      setVariantNotice(
        `Đã đồng bộ ma trận biến thể (${updated.variants?.length ?? 0} SKU). Hãy cập nhật giá & tồn kho cho các SKU mới.`
      );
      await loadData();
    } catch (genError) {
      setVariantError(getErrorMessage(genError, "Không thể tạo tổ hợp biến thể"));
    } finally {
      setIsGeneratingVariants(false);
    }
  };

  const handleSaveVariant = async (variantId: string) => {
    if (!auth.accessToken || !form.id) return;
    const draft = variantDrafts[variantId];
    if (!draft) return;

    setSavingVariantId(variantId);
    setVariantError(null);
    setVariantNotice(null);

    try {
      const updated = await adminApi.updateVariant(auth.accessToken, form.id, variantId, {
        sku: draft.sku.trim().toUpperCase(),
        price: Number(draft.price),
        stock: Number(draft.stock),
        status: draft.status,
        imageUrl: draft.imageUrl.trim() ? draft.imageUrl.trim() : null
      });
      syncDetailState(updated);
      setVariantNotice(`Đã lưu SKU ${draft.sku.trim().toUpperCase()}.`);
      await loadData();
    } catch (saveError) {
      setVariantError(getErrorMessage(saveError, "Không thể cập nhật biến thể"));
    } finally {
      setSavingVariantId(null);
    }
  };

  const handleDeleteVariant = async (variantId: string, sku: string) => {
    if (!auth.accessToken || !form.id) return;
    setDeletingVariantId(variantId);
    setVariantError(null);
    setVariantNotice(null);

    try {
      const updated = await adminApi.deleteVariant(auth.accessToken, form.id, variantId);
      syncDetailState(updated);
      setVariantNotice(`Đã xóa SKU ${sku}.`);
      await loadData();
    } catch (delError) {
      setVariantError(getErrorMessage(delError, "Không thể xóa biến thể"));
    } finally {
      setDeletingVariantId(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        title="Quản lý Sản phẩm & Ma trận SKU"
        description="Tạo sản phẩm, quản lý hình ảnh, tạo tổ hợp biến thể và cập nhật giá/tồn kho theo từng SKU."
      />

      {error ? (
        <Card role="alert" className="border-rose-200 bg-rose-50 py-3 text-sm text-rose-700">{error}</Card>
      ) : null}
      {notice ? (
        <Card role="status" className="border-emerald-200 bg-emerald-50 py-3 text-sm text-emerald-700">
          {notice}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* Left Column: Product Form & Image Manager */}
        <Card className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
              {form.id ? "Chỉnh sửa sản phẩm" : "Tạo sản phẩm mới"}
            </p>
            {form.id && editingDetail && (
              <span className="rounded-full bg-black/[0.04] px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                {variants.length} SKU · Tồn {editingDetail.stock ?? 0}
              </span>
            )}
          </div>

          <form className="space-y-3" onSubmit={handleSubmit}>
            <Input
              aria-label="Tên sản phẩm"
              placeholder="Tên sản phẩm (VD: iPhone 16 Pro Max)"
              required
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
            <Textarea
              aria-label="Mô tả sản phẩm"
              rows={4}
              placeholder="Mô tả chi tiết sản phẩm"
              required
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
            />
            <Select
              aria-label="Danh mục sản phẩm"
              required
              value={form.categoryId}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, categoryId: event.target.value }))
              }
            >
              <option value="">Chọn danh mục</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Trạng thái sản phẩm"
              value={form.status}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  status: event.target.value as "active" | "inactive"
                }))
              }
            >
              <option value="active">Đang bán (active)</option>
              <option value="inactive">Tạm ẩn (inactive)</option>
            </Select>

            <p className="text-[11px] text-slate">
              Giá khởi điểm và tổng tồn kho được tính tự động từ các biến thể SKU đang hoạt động.
            </p>

            <div className="flex gap-2">
              <Button type="submit" loading={isSaving} className="flex-1">
                {form.id ? "Lưu thay đổi" : "Tạo sản phẩm"}
              </Button>
              <Button type="button" variant="ghost" className="flex-1" onClick={resetEditor}>
                Làm mới
              </Button>
            </div>
          </form>

          {/* Image Management */}
          <div className="space-y-3 border-t border-slate/20 pt-4">
            <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
              Thư viện hình ảnh
            </p>

            {!form.id ? (
              <p className="text-xs text-slate">
                Tạo hoặc chọn một sản phẩm để quản lý hình ảnh và ma trận biến thể SKU.
              </p>
            ) : (
              <>
                <div className="rounded-xl border border-dashed border-black/15 bg-panel p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate">
                    <span className="font-semibold text-ink">Tải ảnh trực tiếp từ máy</span>{" "}
                    (JPG, PNG, WEBP ≤ 5MB)
                  </div>
                  <label className="inline-flex cursor-pointer items-center rounded-full bg-moss focus-within:ring-2 focus-within:ring-moss focus-within:ring-offset-2 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-moss-strong">
                    <span>{isUploadingImage ? "Đang tải lên..." : "Chọn tệp ảnh"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={isUploadingImage}
                      onChange={(e) => void handleUploadProductImageFile(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                <form className="space-y-2.5" onSubmit={handleAddProductImage}>
                  <Input
                    aria-label="Đường dẫn ảnh sản phẩm"
                    type="url"
                    placeholder="https://images.unsplash.com/..."
                    required
                    value={imageForm.imageUrl}
                    onChange={(event) =>
                      setImageForm((prev) => ({
                        ...prev,
                        imageUrl: event.target.value
                      }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      aria-label="Thứ tự ảnh"
                      type="number"
                      min={0}
                      placeholder="Thứ tự (tuỳ chọn)"
                      value={imageForm.displayOrder}
                      onChange={(event) =>
                        setImageForm((prev) => ({
                          ...prev,
                          displayOrder: event.target.value
                        }))
                      }
                    />
                    <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate/30 bg-cloud px-3 py-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={imageForm.isPrimary}
                        onChange={(event) =>
                          setImageForm((prev) => ({
                            ...prev,
                            isPrimary: event.target.checked
                          }))
                        }
                      />
                      Ảnh đại diện
                    </label>
                  </div>
                  <Button type="submit" loading={isAddingImage} className="w-full" size="sm">
                    Thêm ảnh
                  </Button>
                </form>

                {imageError ? (
                  <Card className="border-rose-200 bg-rose-50 py-2 text-xs text-rose-700">
                    {imageError}
                  </Card>
                ) : null}
                {imageNotice ? (
                  <Card className="border-emerald-200 bg-emerald-50 py-2 text-xs text-emerald-700">
                    {imageNotice}
                  </Card>
                ) : null}

                {isLoadingDetail ? (
                  <p className="text-xs text-slate">Đang tải ảnh...</p>
                ) : productImages.length === 0 ? (
                  <p className="text-xs text-slate">Chưa có hình ảnh nào.</p>
                ) : (
                  <div className="space-y-2">
                    {productImages.map((image) => (
                      <div
                        key={image.id}
                        className="flex items-center gap-2 rounded-xl border border-slate/20 bg-cloud p-2"
                      >
                        <div className="h-12 w-12 overflow-hidden rounded-lg bg-mist shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={image.imageUrl}
                            alt="Product"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] text-slate">{image.imageUrl}</p>
                          <p className="text-[11px] font-semibold text-ink">
                            #{image.displayOrder} {image.isPrimary ? "· Ảnh chính" : ""}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={deletingImageId === image.id}
                          onClick={() => void handleDeleteProductImage(image.id)}
                        >
                          Xóa
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Right Column: Product List + Variant Matrix Manager */}
        <div className="min-w-0 space-y-5">
          {/* Variant Matrix Manager (visible when editing a product) */}
          {form.id && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-xs font-bold uppercase tracking-[0.17em] text-slate">
                    Ma trận Biến thể SKU · {form.name}
                  </p>
                  <p className="text-xs text-slate mt-0.5">
                    Giá thấp nhất: {formatCurrency(editingDetail?.basePrice ?? 0)} · Tổng tồn kho:{" "}
                    {editingDetail?.stock ?? 0}
                  </p>
                </div>
              </div>

              {variantError ? (
                <Card role="alert" className="border-rose-200 bg-rose-50 py-2.5 text-xs text-rose-700 [overflow-wrap:anywhere]">
                  {variantError}
                </Card>
              ) : null}
              {variantNotice ? (
                <Card role="status" className="border-emerald-200 bg-emerald-50 py-2.5 text-xs text-emerald-700 [overflow-wrap:anywhere]">
                  {variantNotice}
                </Card>
              ) : null}

              {/* Generate Variant Matrix Box */}
              <div className="rounded-xl border border-mist bg-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink">
                    Tạo nhanh tổ hợp SKU từ thuộc tính chuẩn hóa
                  </p>
                  <Button
                    size="sm"
                    loading={isGeneratingVariants}
                    disabled={estimatedCombinations === 0}
                    onClick={() => void handleGenerateVariants()}
                  >
                    {estimatedCombinations > 0
                      ? `Tạo ${estimatedCombinations} tổ hợp SKU`
                      : "Chọn thuộc tính bên dưới"}
                  </Button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {optionTypes.map((ot) => {
                    const chosen = selectedOptionMap[ot.id] ?? [];
                    return (
                      <div key={ot.id} className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate">
                          {ot.name} {chosen.length > 0 ? `(${chosen.length})` : ""}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(ot.values ?? []).map((val) => {
                            const active = chosen.includes(val.id);
                            return (
                              <button
                                key={val.id}
                                type="button"
                                onClick={() => toggleOptionValue(ot.id, val.id)}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                                  active
                                    ? "bg-moss text-white"
                                    : "border border-mist bg-white text-ink hover:border-black/25"
                                )}
                              >
                                {val.colorCode && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                                    style={{ backgroundColor: val.colorCode }}
                                  />
                                )}
                                <span>{val.value}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Variants Table */}
              {isLoadingDetail ? (
                <p className="text-xs text-slate">Đang tải danh sách SKU...</p>
              ) : variants.length === 0 ? (
                <p className="text-xs text-slate">
                  Sản phẩm chưa có SKU nào. Chọn thuộc tính ở trên để tạo tổ hợp biến thể.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {variants.map((variant) => {
                    const draft = variantDrafts[variant.id] ?? {
                      sku: variant.sku,
                      price: String(variant.price),
                      stock: String(variant.stock),
                      status: variant.status,
                      imageUrl: variant.imageUrl ?? ""
                    };

                    return (
                      <div
                        key={variant.id}
                        className="rounded-xl border border-mist bg-white p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(variant.optionValues ?? []).map((ov, idx) => (
                              <span
                                key={`${variant.id}-${idx}`}
                                className="rounded-full bg-panel border border-mist px-2.5 py-0.5 text-[11px] font-medium text-ink"
                              >
                                {ov.optionType}: {ov.value}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              loading={savingVariantId === variant.id}
                              onClick={() => void handleSaveVariant(variant.id)}
                            >
                              Lưu SKU
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              loading={deletingVariantId === variant.id}
                              onClick={() => void handleDeleteVariant(variant.id, variant.sku)}
                            >
                              Xóa
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                          <Input
                            aria-label="Mã SKU"
                            value={draft.sku}
                            placeholder="SKU"
                            onChange={(e) =>
                              setVariantDrafts((prev) => ({
                                ...prev,
                                [variant.id]: { ...draft, sku: e.target.value }
                              }))
                            }
                          />
                          <Input
                            aria-label="Giá của SKU"
                            type="number"
                            min={0}
                            value={draft.price}
                            placeholder="Giá (VNĐ)"
                            onChange={(e) =>
                              setVariantDrafts((prev) => ({
                                ...prev,
                                [variant.id]: { ...draft, price: e.target.value }
                              }))
                            }
                          />
                          <Input
                            aria-label="Tồn kho của SKU"
                            type="number"
                            min={0}
                            value={draft.stock}
                            placeholder="Tồn kho"
                            onChange={(e) =>
                              setVariantDrafts((prev) => ({
                                ...prev,
                                [variant.id]: { ...draft, stock: e.target.value }
                              }))
                            }
                          />
                          <Select
                            aria-label={"Trạng thái của " + variant.sku}
                            value={draft.status}
                            onChange={(e) =>
                              setVariantDrafts((prev) => ({
                                ...prev,
                                [variant.id]: {
                                  ...draft,
                                  status: e.target.value as "active" | "inactive"
                                }
                              }))
                            }
                          >
                            <option value="active">Đang bán</option>
                            <option value="inactive">Tạm ẩn</option>
                          </Select>
                          <div className="flex items-center gap-1.5">
                            <Input
                              aria-label="Đường dẫn ảnh biến thể"
                              value={draft.imageUrl}
                              placeholder="URL ảnh màu riêng"
                              onChange={(e) =>
                                setVariantDrafts((prev) => ({
                                  ...prev,
                                  [variant.id]: { ...draft, imageUrl: e.target.value }
                                }))
                              }
                            />
                            <label
                              title="Tải ảnh từ máy cho SKU này"
                              className="shrink-0 inline-flex h-10 cursor-pointer focus-within:ring-2 focus-within:ring-moss items-center justify-center rounded-xl border border-black/15 bg-panel px-2.5 text-[11px] font-semibold text-ink hover:border-black/30"
                            >
                              {uploadingVariantId === variant.id ? "..." : "Tải"}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                disabled={uploadingVariantId === variant.id}
                                onChange={(e) => void handleUploadVariantImageFile(variant.id, e)}
                                className="sr-only"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Product List */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Tìm sản phẩm"
                placeholder="Tìm kiếm sản phẩm..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Button variant="ghost" onClick={() => void loadData()}>
                Làm mới
              </Button>
            </div>

            {isLoading ? (
              <p className="text-sm text-slate">Đang tải danh sách sản phẩm...</p>
            ) : filteredProducts.length === 0 ? (
              <p className="text-sm text-slate">Không tìm thấy sản phẩm nào.</p>
            ) : (
              <div className="space-y-2">
                {filteredProducts.map((product) => (
                  <div
                    key={product.id}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border p-3 md:flex-row md:items-center md:justify-between transition",
                      form.id === product.id
                        ? "border-moss/40 bg-moss/[0.03]"
                        : "border-slate/20 bg-cloud"
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-ink">{product.name}</p>
                        {product.status === "inactive" && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            inactive
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate">
                        {product.category?.name ?? "Chưa phân loại"} ·{" "}
                        {product.variantCount ?? 0} SKU · Tồn {product.stock ?? 0} ·{" "}
                        {formatCurrency(product.basePrice ?? product.price ?? 0)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleEditProduct(product)}
                      >
                        Sửa & SKU
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void handleDelete(product.id)}
                      >
                        Xóa
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
