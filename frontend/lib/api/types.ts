export type UserRole = "customer" | "admin";
export type UserStatus = "active" | "inactive";

export type PaymentMethod = "COD" | "MOCK" | "SEPAY";
export type PaymentStatus = "pending" | "paid" | "refunded" | "failed";
export type ShippingMethod = "standard" | "express";
export type OrderStatus =
  | "pending"
  | "processing"
  | "shipping"
  | "completed"
  | "return_requested"
  | "refunded"
  | "cancelled";

export interface UserAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  address: string;
  ward?: string | null;
  district?: string | null;
  city: string;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateAddressRequest {
  label?: string;
  fullName: string;
  phone: string;
  address: string;
  ward?: string;
  district?: string;
  city: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  avatar?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  image?: string;
  productCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductImage {
  id: string;
  imageUrl: string;
  isPrimary: boolean;
  displayOrder: number;
}

export interface ProductColorSwatch {
  name: string;
  colorCode: string;
  imageUrl?: string | null;
}

export interface ProductListItem {
  id: string;
  name: string;
  description: string;
  price?: number;
  basePrice?: number;
  maxPrice?: number;
  stock?: number;
  variantCount?: number;
  status: "active" | "inactive";
  category: {
    id: string;
    name: string;
  } | null;
  primaryImage: string | null;
  colors?: string[];
  colorSwatches?: ProductColorSwatch[];
  averageRating?: number;
  reviewCount?: number;
  addedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductFilterFacets {
  colors: { value: string; colorCode: string }[];
  capacities: string[];
  rams: string[];
  ssds: string[];
  priceRange: { min: number; max: number };
}

export interface ProductReview {
  id: string;
  rating: number;
  comment: string;
  isVerifiedPurchase: boolean;
  variantLabel?: string | null;
  user: {
    id: string;
    fullName: string;
    avatar?: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductReviewsResponse {
  averageRating: number;
  totalReviews: number;
  distribution: Record<number, number>;
  reviews: ProductReview[];
}

export interface ReviewEligibility {
  hasPurchased: boolean;
  hasReviewed: boolean;
  canReview: boolean;
  existingReview: ProductReview | null;
}

export interface ProductOptionValue {
  id: string;
  value: string;
  colorCode?: string | null;
  imageUrl?: string | null;
  displayOrder?: number;
}

export interface ProductOption {
  id: string;
  name: string;
  displayOrder?: number;
  values: ProductOptionValue[];
}

export interface ProductVariantItem {
  id: string;
  sku: string;
  price: number;
  stock: number;
  status: "active" | "inactive";
  imageUrl?: string | null;
  optionValues?: {
    optionType: string;
    optionTypeId?: string;
    value: string;
    valueId?: string;
  }[];
}

export interface ProductDetail {
  id: string;
  name: string;
  description: string;
  price?: number;
  basePrice?: number;
  maxPrice?: number;
  stock?: number;
  averageRating?: number;
  reviewCount?: number;
  status: "active" | "inactive";
  category: {
    id: string;
    name: string;
    description?: string;
  } | null;
  images: ProductImage[];
  variants?: ProductVariantItem[];
  options?: ProductOption[];
  optionTypes?: ProductOption[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminOptionType {
  id: string;
  name: string;
  displayOrder: number;
  values: ProductOptionValue[];
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateVariantsRequest {
  options: {
    optionTypeId: string;
    optionValueIds: string[];
  }[];
}

export interface UpdateVariantRequest {
  sku?: string;
  price?: number;
  stock?: number;
  status?: "active" | "inactive";
  imageUrl?: string | null;
}

export interface CartItem {
  id: string;
  quantity: number;
  subtotal: number;
  variant?: {
    id: string;
    sku: string;
    price: number;
    stock: number;
    status: string;
    imageUrl?: string | null;
    optionValues?: { optionType: string; value: string }[];
    product?: {
      id: string;
      name: string;
      basePrice?: number;
      primaryImage?: string | null;
    };
  };
  product?: {
    id: string;
    name: string;
    price: number;
    stock: number;
    status: "active" | "inactive";
    primaryImage: string | null;
    category: {
      id: string;
      name: string;
    } | null;
  };
}

export interface Cart {
  id: string;
  items: CartItem[];
  totalItems: number;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  address: string;
  ward?: string;
  district?: string;
  city: string;
}

export interface OrderItem {
  id: string;
  productId?: string | null;
  productNameSnapshot: string;
  skuSnapshot?: string | null;
  variantSnapshot?: Record<string, string> | null;
  unitPriceSnapshot: number;
  quantity: number;
  subtotal: number;
  product?: {
    id: string;
    name: string;
  } | null;
  variant?: {
    id: string;
    sku: string;
    product?: {
      id: string;
      name: string;
    } | null;
  } | null;
}

export interface OrderStatusHistory {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note?: string;
  changedBy: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderCode: string;
  subtotalAmount?: number;
  totalAmount: number;
  discountAmount?: number;
  couponCodeSnapshot?: string | null;
  shippingMethod?: ShippingMethod;
  shippingFee?: number;
  shippingCarrier?: string | null;
  trackingCode?: string | null;
  returnReason?: string | null;
  returnRequestedAt?: string | null;
  refundedAt?: string | null;
  returnRejectionNote?: string | null;
  note?: string | null;
  shippingAddress: ShippingAddress;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  orderStatus: OrderStatus;
  items: OrderItem[];
  statusHistory?: OrderStatusHistory[];
  customer?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSummaryItem {
  id: string;
  productId?: string | null;
  productNameSnapshot: string;
  skuSnapshot?: string | null;
  variantSnapshot?: Record<string, string> | null;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  orderCode: string;
  subtotalAmount?: number;
  totalAmount: number;
  discountAmount?: number;
  couponCodeSnapshot?: string | null;
  shippingMethod?: ShippingMethod;
  shippingFee?: number;
  shippingCarrier?: string | null;
  trackingCode?: string | null;
  items?: OrderSummaryItem[];
  returnReason?: string | null;
  returnRequestedAt?: string | null;
  refundedAt?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  orderStatus: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderSummary extends OrderSummary {
  customer: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface SepayPaymentInfo {
  orderId: string;
  orderCode: string;
  amount: number;
  currency: "VND";
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  transferContent: string;
  qrUrl: string;
  expiresAt: string;
  timeoutMinutes: number;
  isConfigured: boolean;
  canSimulateWebhook: boolean;
}

export interface SepaySimulateResponse {
  success: boolean;
  status: string;
  orderCode?: string | null;
  referenceCode?: string;
  simulated?: boolean;
  duplicated?: boolean;
  message?: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  orderCount: number;
  totalSpent: number;
  createdAt: string;
}

export interface AdminUserDetail extends User {
  orderHistory: {
    totalOrders: number;
    totalSpent: number;
    completedRevenue: number;
    ordersByStatus: Partial<Record<OrderStatus, number>>;
  };
  recentOrders: Array<{
    id: string;
    orderCode: string;
    totalAmount: number;
    orderStatus: OrderStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
}

export interface TopSellingProduct {
  productName: string;
  sku: string;
  unitsSold: number;
  revenue: number;
}

export interface OrderStats {
  totalOrders: number;
  totalRevenue: number;
  completedOrders?: number;
  cancelledOrders?: number;
  refundedOrders?: number;
  cancellationRate?: number;
  averageOrderValue?: number;
  lowStockCount?: number;
  outOfStockCount?: number;
  ordersByStatus: Partial<Record<OrderStatus, number>>;
  revenueByMonth: Array<{
    month: string;
    revenue: number;
    orders: number;
  }>;
  topProducts?: TopSellingProduct[];
}

export interface StoredFileResponse {
  key: string;
  url: string;
  filename: string;
  mimetype: string;
  size: number;
  provider: "local" | "s3" | "cloudinary";
}

export type InventoryChangeType =
  | "order_deduct"
  | "order_cancel_restore"
  | "order_refund_restore"
  | "admin_adjust"
  | "restock";

export interface InventoryLogItem {
  id: string;
  productNameSnapshot: string;
  skuSnapshot: string;
  changeType: InventoryChangeType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  referenceCode?: string | null;
  note?: string | null;
  actor?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  createdAt: string;
}

export interface LowStockVariant {
  id: string;
  sku: string;
  price: number;
  stock: number;
  status: string;
  imageUrl?: string | null;
  product: {
    id: string;
    name: string;
  } | null;
  optionValues: {
    optionType: string;
    value: string;
  }[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface ErrorResponse {
  statusCode: number;
  errorCode: string;
  message: string;
  timestamp: string;
  path: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  phone: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RegisterResponse {
  message: string;
  user: User;
}

export interface ProductFilters {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  color?: string;
  optionValue?: string;
  inStockOnly?: boolean;
  sortBy?: "price_asc" | "price_desc" | "newest" | "name_asc";
}

export interface AddProductImageRequest {
  imageUrl: string;
  isPrimary?: boolean;
  displayOrder?: number;
}

export interface AddToCartRequest {
  variantId: string;
  quantity: number;
}

export interface UpdateCartItemRequest {
  quantity: number;
}

export interface CreateOrderRequest {
  shippingAddress: ShippingAddress;
  paymentMethod: PaymentMethod;
  shippingMethod?: ShippingMethod;
  note?: string;
  couponCode?: string;
  cartItemIds?: string[];
  buyNowItem?: {
    variantId: string;
    quantity: number;
  };
  idempotencyKey?: string;
}

export type DiscountType = "percentage" | "fixed";

export interface Coupon {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderValue?: number;
  usageLimit?: number;
  usedCount: number;
  userUsageLimit?: number;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApplyCouponRequest {
  code: string;
  orderTotal: number;
}

export interface ApplyCouponResponse {
  valid: boolean;
  coupon: Coupon;
  discountAmount: number;
  finalTotal: number;
}
