import { apiRequest } from "@/lib/api/client";
import type {
  AddToCartRequest,
  AddProductImageRequest,
  AdminOptionType,
  AdminOrderSummary,
  AdminUserDetail,
  AdminUserSummary,
  ApplyCouponRequest,
  ApplyCouponResponse,
  Cart,
  Category,
  Coupon,
  CreateAddressRequest,
  CreateOrderRequest,
  GenerateVariantsRequest,
  LoginRequest,
  LoginResponse,
  Order,
  OrderStats,
  OrderSummary,
  PaginatedResponse,
  ProductDetail,
  ProductFilters,
  ProductListItem,
  RegisterRequest,
  RegisterResponse,
  UpdateVariantRequest,
  User,
  UserAddress,
  UserRole,
  UserStatus
} from "@/lib/api/types";

export const authApi = {
  register(body: RegisterRequest) {
    return apiRequest<RegisterResponse>("/auth/register", { method: "POST", body });
  },
  login(body: LoginRequest) {
    return apiRequest<LoginResponse>("/auth/login", { method: "POST", body });
  },
  refresh(refreshToken: string) {
    return apiRequest<{ accessToken: string }>("/auth/refresh", {
      method: "POST",
      body: { refreshToken }
    });
  },
  logout(token: string) {
    return apiRequest<{ message: string }>("/auth/logout", {
      method: "POST",
      token
    });
  }
};

export const userApi = {
  getMe(token: string) {
    return apiRequest<User>("/users/me", { token });
  },
  updateMe(token: string, body: Partial<Pick<User, "fullName" | "phone" | "avatar">>) {
    return apiRequest<User>("/users/me", { method: "PUT", token, body });
  },
  changePassword(
    token: string,
    body: { oldPassword: string; newPassword: string; confirmPassword: string }
  ) {
    return apiRequest<{ message: string }>("/users/me/password", {
      method: "PUT",
      token,
      body
    });
  }
};

export const addressApi = {
  getAll(token: string) {
    return apiRequest<UserAddress[]>("/users/me/addresses", { token });
  },
  create(token: string, body: CreateAddressRequest) {
    return apiRequest<UserAddress>("/users/me/addresses", {
      method: "POST",
      token,
      body
    });
  },
  update(token: string, id: string, body: Partial<CreateAddressRequest>) {
    return apiRequest<UserAddress>(`/users/me/addresses/${id}`, {
      method: "PUT",
      token,
      body
    });
  },
  setDefault(token: string, id: string) {
    return apiRequest<UserAddress>(`/users/me/addresses/${id}/default`, {
      method: "PATCH",
      token
    });
  },
  remove(token: string, id: string) {
    return apiRequest<{ message: string }>(`/users/me/addresses/${id}`, {
      method: "DELETE",
      token
    });
  }
};

export const productApi = {
  getProducts(filters: ProductFilters = {}) {
    return apiRequest<PaginatedResponse<ProductListItem>>("/products", {
      query: filters
    });
  },
  getProductById(id: string) {
    return apiRequest<ProductDetail>(`/products/${id}`);
  }
};

export const categoryApi = {
  getCategories() {
    return apiRequest<Category[]>("/categories");
  }
};

export const cartApi = {
  getCart(token: string) {
    return apiRequest<Cart>("/cart", { token });
  },
  addItem(token: string, body: AddToCartRequest) {
    return apiRequest<Cart>("/cart/items", { method: "POST", token, body });
  },
  updateItem(token: string, itemId: string, quantity: number) {
    return apiRequest<Cart>(`/cart/items/${itemId}`, {
      method: "PUT",
      token,
      body: { quantity }
    });
  },
  removeItem(token: string, itemId: string) {
    return apiRequest<Cart>(`/cart/items/${itemId}`, {
      method: "DELETE",
      token
    });
  },
  clear(token: string) {
    return apiRequest<{ message: string }>("/cart", {
      method: "DELETE",
      token
    });
  }
};

export const orderApi = {
  create(token: string, body: CreateOrderRequest, idempotencyKey?: string) {
    return apiRequest<Order>("/orders", {
      method: "POST",
      token,
      body,
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined
    });
  },
  getMine(token: string, query?: { page?: number; limit?: number; orderStatus?: string }) {
    return apiRequest<PaginatedResponse<OrderSummary>>("/orders", {
      token,
      query
    });
  },
  getById(token: string, id: string) {
    return apiRequest<Order>(`/orders/${id}`, { token });
  },
  cancel(token: string, id: string) {
    return apiRequest<Order>(`/orders/${id}/cancel`, {
      method: "PUT",
      token
    });
  }
};

export const adminApi = {
  getOrderStats(token: string) {
    return apiRequest<OrderStats>("/admin/orders/stats", { token });
  },
  getOrders(
    token: string,
    query?: { page?: number; limit?: number; orderStatus?: string; search?: string }
  ) {
    return apiRequest<PaginatedResponse<AdminOrderSummary>>("/admin/orders", {
      token,
      query
    });
  },
  getOrderById(token: string, id: string) {
    return apiRequest<Order>(`/admin/orders/${id}`, { token });
  },
  updateOrderStatus(
    token: string,
    id: string,
    status: string,
    options?:
      | string
      | { note?: string; shippingCarrier?: string; trackingCode?: string }
  ) {
    const body =
      typeof options === "string"
        ? { status, note: options }
        : {
            status,
            ...(options?.note ? { note: options.note } : {}),
            ...(options?.shippingCarrier
              ? { shippingCarrier: options.shippingCarrier }
              : {}),
            ...(options?.trackingCode ? { trackingCode: options.trackingCode } : {})
          };
    return apiRequest<Order>(`/admin/orders/${id}/status`, {
      method: "PUT",
      token,
      body
    });
  },
  getProducts(token: string, filters: ProductFilters = {}) {
    return apiRequest<PaginatedResponse<ProductListItem>>("/admin/products", {
      token,
      query: filters
    });
  },
  getProductById(token: string, id: string) {
    return apiRequest<ProductDetail>(`/admin/products/${id}`, { token });
  },
  createProduct(
    token: string,
    body: {
      name: string;
      description: string;
      categoryId: string;
      status: "active" | "inactive";
    }
  ) {
    return apiRequest<ProductDetail>("/admin/products", { method: "POST", token, body });
  },
  updateProduct(
    token: string,
    id: string,
    body: Partial<{
      name: string;
      description: string;
      categoryId: string;
      status: "active" | "inactive";
    }>
  ) {
    return apiRequest<ProductDetail>(`/admin/products/${id}`, {
      method: "PUT",
      token,
      body
    });
  },
  deleteProduct(token: string, id: string) {
    return apiRequest<{ message: string }>(`/admin/products/${id}`, {
      method: "DELETE",
      token
    });
  },
  generateVariants(token: string, productId: string, body: GenerateVariantsRequest) {
    return apiRequest<ProductDetail>(`/admin/products/${productId}/variants/generate`, {
      method: "POST",
      token,
      body
    });
  },
  updateVariant(
    token: string,
    productId: string,
    variantId: string,
    body: UpdateVariantRequest
  ) {
    return apiRequest<ProductDetail>(`/admin/products/${productId}/variants/${variantId}`, {
      method: "PUT",
      token,
      body
    });
  },
  deleteVariant(token: string, productId: string, variantId: string) {
    return apiRequest<ProductDetail>(`/admin/products/${productId}/variants/${variantId}`, {
      method: "DELETE",
      token
    });
  },
  addProductImage(token: string, productId: string, body: AddProductImageRequest) {
    return apiRequest<ProductDetail>(`/admin/products/${productId}/images`, {
      method: "POST",
      token,
      body
    });
  },
  deleteProductImage(token: string, productId: string, imageId: string) {
    return apiRequest<ProductDetail>(`/admin/products/${productId}/images/${imageId}`, {
      method: "DELETE",
      token
    });
  },
  createCategory(
    token: string,
    body: { name: string; description?: string; image?: string }
  ) {
    return apiRequest<Category>("/admin/categories", { method: "POST", token, body });
  },
  updateCategory(
    token: string,
    id: string,
    body: { name?: string; description?: string; image?: string }
  ) {
    return apiRequest<Category>(`/admin/categories/${id}`, {
      method: "PUT",
      token,
      body
    });
  },
  deleteCategory(token: string, id: string) {
    return apiRequest<{ message: string }>(`/admin/categories/${id}`, {
      method: "DELETE",
      token
    });
  },
  getUsers(
    token: string,
    query?: { page?: number; limit?: number; search?: string; role?: UserRole }
  ) {
    return apiRequest<PaginatedResponse<AdminUserSummary>>("/admin/users", {
      token,
      query
    });
  },
  getUserById(token: string, id: string) {
    return apiRequest<AdminUserDetail>(`/admin/users/${id}`, { token });
  },
  updateUserStatus(token: string, id: string, status: UserStatus) {
    return apiRequest<User>(`/admin/users/${id}/status`, {
      method: "PUT",
      token,
      body: { status }
    });
  },
  updateUserRole(token: string, id: string, role: UserRole) {
    return apiRequest<User>(`/admin/users/${id}/role`, {
      method: "PUT",
      token,
      body: { role }
    });
  }
};

export const couponApi = {
  getActiveCoupons() {
    return apiRequest<Coupon[]>("/coupons");
  },
  apply(body: ApplyCouponRequest) {
    return apiRequest<ApplyCouponResponse>("/coupons/apply", {
      method: "POST",
      body
    });
  },
  applyCoupon(_token: string | null | undefined, body: ApplyCouponRequest) {
    return apiRequest<ApplyCouponResponse>("/coupons/apply", {
      method: "POST",
      body
    });
  }
};

export const adminCouponApi = {
  getAll(token: string) {
    return apiRequest<Coupon[]>("/admin/coupons", { token });
  },
  getAllCoupons(token: string) {
    return apiRequest<Coupon[]>("/admin/coupons", { token });
  },
  create(token: string, body: Partial<Coupon>) {
    return apiRequest<Coupon>("/admin/coupons", { method: "POST", token, body });
  },
  createCoupon(token: string, body: Partial<Coupon>) {
    return apiRequest<Coupon>("/admin/coupons", { method: "POST", token, body });
  },
  toggle(token: string, id: string) {
    return apiRequest<Coupon>(`/admin/coupons/${id}/toggle`, { method: "PATCH", token });
  },
  toggleCoupon(token: string, id: string) {
    return apiRequest<Coupon>(`/admin/coupons/${id}/toggle`, { method: "PATCH", token });
  },
  delete(token: string, id: string) {
    return apiRequest<{ message: string }>(`/admin/coupons/${id}`, { method: "DELETE", token });
  },
  deleteCoupon(token: string, id: string) {
    return apiRequest<{ message: string }>(`/admin/coupons/${id}`, { method: "DELETE", token });
  }
};

export const adminOptionApi = {
  getAll(token: string) {
    return apiRequest<AdminOptionType[]>("/admin/options", { token });
  },
  createType(token: string, body: { name: string; displayOrder?: number }) {
    return apiRequest<AdminOptionType>("/admin/options", {
      method: "POST",
      token,
      body
    });
  },
  addValue(
    token: string,
    typeId: string,
    body: { value: string; colorCode?: string; displayOrder?: number }
  ) {
    return apiRequest(`/admin/options/${typeId}/values`, {
      method: "POST",
      token,
      body
    });
  },
  deleteValue(token: string, typeId: string, valueId: string) {
    return apiRequest<{ message: string }>(`/admin/options/${typeId}/values/${valueId}`, {
      method: "DELETE",
      token
    });
  }
};
