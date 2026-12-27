import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import * as crypto from 'crypto';
import { Order, OrderItem, OrderStatusHistory } from './entities';
import { Cart } from '../cart/entities';
import { CartItem } from '../cart/entities/cart-item.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { User } from '../users/entities/user.entity';
import { Coupon, CouponUsage } from '../coupons/entities';
import {
  CreateOrderDto,
  GetOrdersDto,
  GetAdminOrdersDto,
  UpdateOrderStatusDto,
} from './dto';
import { RequestReturnDto } from './dto/request-return.dto';
import { WinstonLoggerService } from '../common/logger';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class OrdersService {
  // Allowed state transitions
  private static readonly ALLOWED_TRANSITIONS: Record<string, string[]> = {
    pending: ['processing', 'cancelled'],
    processing: ['shipping', 'cancelled'],
    shipping: ['completed'],
    completed: ['return_requested'],
    return_requested: ['refunded', 'completed'],
    refunded: [],
    cancelled: [],
  };

  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
    @InjectRepository(OrderStatusHistory)
    private orderStatusHistoryRepository: Repository<OrderStatusHistory>,
    @InjectRepository(Cart)
    private cartRepository: Repository<Cart>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(ProductVariant)
    private variantRepository: Repository<ProductVariant>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private dataSource: DataSource,
    private logger: WinstonLoggerService,
    @Optional()
    private inventoryService?: InventoryService,
  ) {}

  private readonly context = 'OrdersService';

  // Shipping fee rules (VNĐ)
  private static readonly FREE_STANDARD_SHIPPING_THRESHOLD = 5_000_000;
  private static readonly STANDARD_SHIPPING_FEE = 30_000;
  private static readonly EXPRESS_DISCOUNT_THRESHOLD = 20_000_000;
  private static readonly EXPRESS_SHIPPING_FEE = 80_000;
  private static readonly EXPRESS_DISCOUNTED_FEE = 40_000;

  /**
   * Tính phí vận chuyển dựa trên phương thức giao và tạm tính hàng hóa
   */
  static calculateShippingFee(
    method: 'standard' | 'express',
    subtotalAmount: number,
  ): number {
    if (method === 'express') {
      return subtotalAmount >= OrdersService.EXPRESS_DISCOUNT_THRESHOLD
        ? OrdersService.EXPRESS_DISCOUNTED_FEE
        : OrdersService.EXPRESS_SHIPPING_FEE;
    }

    return subtotalAmount >= OrdersService.FREE_STANDARD_SHIPPING_THRESHOLD
      ? 0
      : OrdersService.STANDARD_SHIPPING_FEE;
  }

  /**
   * Sinh mã đơn hàng an toàn đồng thời (không dùng COUNT(*) tránh race condition):
   * ORD-YYYYMMDD-XXXXXX (6 ký tự hex ngẫu nhiên = 16.7 triệu tổ hợp/ngày)
   */
  private async generateOrderCode(manager?: EntityManager): Promise<string> {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const repo = manager
      ? manager.getRepository(Order)
      : this.orderRepository;

    for (let attempt = 0; attempt < 5; attempt++) {
      const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const candidate = `ORD-${dateStr}-${randomSuffix}`;
      if (!repo || typeof repo.findOne !== 'function') {
        return candidate;
      }
      const existing = await repo.findOne({
        where: { orderCode: candidate },
        select: ['id'],
      });
      if (!existing) {
        return candidate;
      }
    }

    // Fallback siêu hiếm nếu cả 5 lần đều trùng
    const fallback = crypto.randomBytes(4).toString('hex').toUpperCase();
    return `ORD-${dateStr}-${fallback}`;
  }

  /**
   * Sinh mã vận đơn tự động khi chuyển sang trạng thái shipping
   */
  private generateTrackingCode(): string {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `OMX-${dateStr}-${suffix}`;
  }

  /**
   * API 18/37: POST /orders [MVP] ⭐
   * Tạo đơn hàng từ giỏ hàng, một phần giỏ hàng (cartItemIds), hoặc Mua ngay (buyNowItem).
   * Hỗ trợ Idempotency-Key chống tạo trùng đơn hàng khi bấm đúp / retry.
   */
  async createOrder(
    userId: string,
    dto: CreateOrderDto,
    idempotencyKeyHeader?: string,
  ): Promise<any> {
    const effectiveIdempotencyKey =
      (idempotencyKeyHeader || dto.idempotencyKey)?.trim() || null;

    try {
      return await this.dataSource.transaction(async (manager) => {
        // 0. Kiểm tra Idempotency-Key nếu có
        if (effectiveIdempotencyKey) {
          const existingIdempotentOrder = await manager.findOne(Order, {
            where: {
              user: { id: userId },
              idempotencyKey: effectiveIdempotencyKey,
            },
            relations: ['items', 'items.variant', 'items.variant.product'],
          });

          if (existingIdempotentOrder) {
            this.logger.log(
              `Idempotency hit (${effectiveIdempotencyKey}): trả về đơn đã tạo ${existingIdempotentOrder.orderCode}`,
              this.context,
            );
            return this.formatOrderResponse(existingIdempotentOrder);
          }
        }

        // 1. Xác định nguồn item cần đặt (Buy Now vs Toàn bộ/Một phần Giỏ hàng)
        let checkoutRequests: { variantId: string; quantity: number }[] = [];
        let cartItemsToRemove: CartItem[] = [];

        if (dto.buyNowItem) {
          checkoutRequests = [
            {
              variantId: dto.buyNowItem.variantId,
              quantity: dto.buyNowItem.quantity,
            },
          ];
        } else {
          const cart = await manager.findOne(Cart, {
            where: { user: { id: userId } },
            relations: [
              'items',
              'items.variant',
              'items.variant.product',
              'items.variant.optionValues',
              'items.variant.optionValues.optionValue',
              'items.variant.optionValues.optionValue.optionType',
            ],
          });

          if (!cart || !cart.items || cart.items.length === 0) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'ORDER_CART_EMPTY',
              message: 'Giỏ hàng trống, không thể đặt hàng',
            });
          }

          if (dto.cartItemIds && dto.cartItemIds.length > 0) {
            const selectedSet = new Set(dto.cartItemIds);
            cartItemsToRemove = cart.items.filter((item) =>
              selectedSet.has(item.id),
            );
            if (cartItemsToRemove.length === 0) {
              throw new BadRequestException({
                statusCode: 400,
                errorCode: 'ORDER_SELECTED_ITEMS_NOT_FOUND',
                message: 'Không tìm thấy sản phẩm đã chọn trong giỏ hàng',
              });
            }
          } else {
            cartItemsToRemove = cart.items;
          }

          for (const cartItem of cartItemsToRemove) {
            if (!cartItem.variant) {
              throw new BadRequestException({
                statusCode: 400,
                errorCode: 'ORDER_VARIANT_NOT_FOUND',
                message: 'Một sản phẩm trong giỏ hàng không còn tồn tại',
              });
            }
            checkoutRequests.push({
              variantId: cartItem.variant.id,
              quantity: cartItem.quantity,
            });
          }
        }

        // 2. Validate stock variant với FOR UPDATE lock + tính tạm tính hàng hóa
        let subtotalAmount = 0;
        const orderItemsData: {
          variant: ProductVariant;
          productNameSnapshot: string;
          skuSnapshot: string;
          variantSnapshot: Record<string, string>;
          unitPriceSnapshot: number;
          quantity: number;
          subtotal: number;
        }[] = [];

        for (const reqItem of checkoutRequests) {
          const variant = await manager.findOne(ProductVariant, {
            where: { id: reqItem.variantId },
            relations: [
              'product',
              'optionValues',
              'optionValues.optionValue',
              'optionValues.optionValue.optionType',
            ],
            lock: { mode: 'pessimistic_write' },
          });

          if (!variant || !variant.product) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'ORDER_VARIANT_NOT_FOUND',
              message: `Sản phẩm (variant: ${reqItem.variantId}) không còn tồn tại`,
            });
          }

          if (variant.status !== 'active') {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'ORDER_VARIANT_INACTIVE',
              message: `Sản phẩm "${variant.product.name}" hiện không còn bán`,
            });
          }

          if (variant.stock < reqItem.quantity) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'CART_OUT_OF_STOCK',
              message: `Sản phẩm "${variant.product.name}" (${variant.sku}) chỉ còn ${variant.stock} trong kho (yêu cầu ${reqItem.quantity})`,
            });
          }

          const variantSnapshot: Record<string, string> = {};
          for (const vov of variant.optionValues ?? []) {
            if (vov.optionValue?.optionType?.name) {
              variantSnapshot[vov.optionValue.optionType.name] =
                vov.optionValue.value;
            }
          }

          const unitPriceSnapshot = Number(variant.price);
          const subtotal = unitPriceSnapshot * reqItem.quantity;
          subtotalAmount += subtotal;

          orderItemsData.push({
            variant,
            productNameSnapshot: variant.product.name,
            skuSnapshot: variant.sku,
            variantSnapshot,
            unitPriceSnapshot,
            quantity: reqItem.quantity,
            subtotal,
          });

          await manager
            .createQueryBuilder()
            .update(ProductVariant)
            .set({ stock: () => `stock - ${reqItem.quantity}` })
            .where('id = :id', { id: variant.id })
            .execute();
        }

        // 2.1 Xử lý coupon nếu có (tính trên subtotalAmount)
        let discountAmount = 0;
        let appliedCoupon: Coupon | null = null;

        if (dto.couponCode) {
          const code = dto.couponCode.trim().toUpperCase();
          appliedCoupon = await manager.findOne(Coupon, {
            where: { code },
            lock: { mode: 'pessimistic_write' },
          });

          if (!appliedCoupon) {
            throw new NotFoundException({
              statusCode: 404,
              errorCode: 'COUPON_NOT_FOUND',
              message: 'Mã giảm giá không tồn tại',
            });
          }

          if (!appliedCoupon.isActive) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_INACTIVE',
              message: 'Mã giảm giá hiện không hoạt động',
            });
          }

          const now = new Date();
          if (now < new Date(appliedCoupon.startDate)) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_NOT_STARTED',
              message: 'Mã giảm giá chưa đến thời gian áp dụng',
            });
          }

          if (now > new Date(appliedCoupon.endDate)) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_EXPIRED',
              message: 'Mã giảm giá đã hết hạn',
            });
          }

          if (
            appliedCoupon.usageLimit !== null &&
            appliedCoupon.usageLimit !== undefined &&
            appliedCoupon.usedCount >= appliedCoupon.usageLimit
          ) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_USAGE_LIMIT_EXCEEDED',
              message: 'Mã giảm giá đã hết lượt sử dụng',
            });
          }

          const minOrderValue = Number(appliedCoupon.minOrderValue || 0);
          if (subtotalAmount < minOrderValue) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_MIN_ORDER_VALUE',
              message: `Đơn hàng tối thiểu phải từ ${minOrderValue.toLocaleString()}đ để áp dụng mã giảm giá`,
            });
          }

          const userUsageLimit = appliedCoupon.userUsageLimit ?? 1;
          const userUsageCount = await manager.count(CouponUsage, {
            where: {
              coupon: { id: appliedCoupon.id },
              user: { id: userId },
            },
          });

          if (userUsageCount >= userUsageLimit) {
            throw new BadRequestException({
              statusCode: 400,
              errorCode: 'COUPON_USER_LIMIT_EXCEEDED',
              message: 'Bạn đã hết lượt sử dụng mã giảm giá này',
            });
          }

          if (appliedCoupon.discountType === 'percentage') {
            discountAmount =
              (subtotalAmount * Number(appliedCoupon.discountValue)) / 100;
            if (
              appliedCoupon.maxDiscountAmount !== null &&
              appliedCoupon.maxDiscountAmount !== undefined
            ) {
              discountAmount = Math.min(
                discountAmount,
                Number(appliedCoupon.maxDiscountAmount),
              );
            }
          } else {
            discountAmount = Number(appliedCoupon.discountValue);
          }

          discountAmount = Math.min(discountAmount, subtotalAmount);
          discountAmount = Math.max(0, Math.round(discountAmount * 100) / 100);
        }

        // 2.2 Tính phí vận chuyển
        const shippingMethod: 'standard' | 'express' =
          dto.shippingMethod === 'express' ? 'express' : 'standard';
        const shippingFee = OrdersService.calculateShippingFee(
          shippingMethod,
          subtotalAmount,
        );

        const finalAmount =
          Math.max(0, subtotalAmount - discountAmount) + shippingFee;

        // 3. Sinh mã đơn hàng an toàn đồng thời
        const orderCode = await this.generateOrderCode(manager);

        // 4. Tạo đơn hàng
        const order = manager.create(Order, {
          orderCode,
          user: { id: userId },
          subtotalAmount,
          totalAmount: finalAmount,
          discountAmount,
          couponCodeSnapshot: appliedCoupon ? appliedCoupon.code : null,
          shippingMethod,
          shippingFee,
          note: dto.note?.trim() || null,
          idempotencyKey: effectiveIdempotencyKey,
          shippingAddress: dto.shippingAddress,
          paymentMethod: dto.paymentMethod || 'COD',
          paymentStatus: 'pending',
          orderStatus: 'pending',
        });

        const savedOrder = await manager.save(order);

        if (appliedCoupon) {
          appliedCoupon.usedCount += 1;
          await manager.save(appliedCoupon);

          const couponUsage = manager.create(CouponUsage, {
            coupon: appliedCoupon,
            user: { id: userId } as User,
            order: savedOrder,
            usedAt: new Date(),
          });
          await manager.save(couponUsage);
        }

        // 5. Tạo OrderItems kèm snapshots & ghi nhật ký xuất kho
        for (const itemData of orderItemsData) {
          const orderItem = manager.create(OrderItem, {
            order: { id: savedOrder.id } as Order,
            variant: { id: itemData.variant.id } as ProductVariant,
            productNameSnapshot: itemData.productNameSnapshot,
            skuSnapshot: itemData.skuSnapshot,
            variantSnapshot: itemData.variantSnapshot,
            unitPriceSnapshot: itemData.unitPriceSnapshot,
            quantity: itemData.quantity,
            subtotal: itemData.subtotal,
          });
          await manager.save(orderItem);

          if (this.inventoryService) {
            const prevStock = Number(itemData.variant.stock ?? 0);
            await this.inventoryService.recordLog(manager, {
              variantId: itemData.variant.id,
              productNameSnapshot: itemData.productNameSnapshot,
              skuSnapshot: itemData.skuSnapshot,
              changeType: 'order_deduct',
              quantityDelta: -itemData.quantity,
              previousStock: prevStock,
              newStock: Math.max(0, prevStock - itemData.quantity),
              referenceCode: orderCode,
              note: `Trừ kho khi tạo đơn hàng ${orderCode}`,
              actorId: userId,
            });
          }
        }

        // 6. Lưu lịch sử trạng thái
        const statusHistory = manager.create(OrderStatusHistory, {
          order: { id: savedOrder.id } as Order,
          fromStatus: 'pending',
          toStatus: 'pending',
          note: dto.buyNowItem
            ? 'Đơn hàng được tạo (Mua ngay)'
            : 'Đơn hàng được tạo',
          changedBy: userId,
        });
        await manager.save(statusHistory);

        // 7. Chỉ xóa các item đã thanh toán khỏi giỏ (giữ nguyên item không chọn hoặc khi Buy Now)
        if (cartItemsToRemove.length > 0) {
          await manager.remove(cartItemsToRemove);
        }

        // 8. Trả về đơn hàng vừa tạo
        const createdOrder = await manager.findOne(Order, {
          where: { id: savedOrder.id },
          relations: ['items', 'items.variant', 'items.variant.product'],
        });

        this.logger.log(
          `Đơn hàng được tạo: ${createdOrder!.orderCode} - userId=${userId} - ${orderItemsData.length} SKU - Ship: ${shippingMethod} (${shippingFee.toLocaleString()}đ) - Tổng: ${finalAmount.toLocaleString()}đ`,
          this.context,
        );

        return this.formatOrderResponse(createdOrder!);
      });
    } catch (error: any) {
      // Xử lý race condition trùng Idempotency-Key ở mức DB unique index
      if (
        effectiveIdempotencyKey &&
        (error?.code === 'ER_DUP_ENTRY' || error?.errno === 1062)
      ) {
        const existing = await this.orderRepository.findOne({
          where: {
            user: { id: userId },
            idempotencyKey: effectiveIdempotencyKey,
          },
          relations: ['items', 'items.variant', 'items.variant.product'],
        });
        if (existing) {
          return this.formatOrderResponse(existing);
        }
      }
      throw error;
    }
  }

  /**
   * API 19/37: GET /orders [MVP]
   * Lấy danh sách đơn hàng của user hiện tại
   * - Filter by user (current user only)
   * - Pagination
   * - Filter by status (optional)
   * - Order by createdAt DESC
   * - Return summary (no items)
   */
  async getMyOrders(userId: string, query: GetOrdersDto): Promise<any> {
    const { page = 1, limit = 10, orderStatus } = query;

    const qb = this.orderRepository
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'item')
      .leftJoinAndSelect('item.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .where('order.userId = :userId', { userId })
      .orderBy('order.createdAt', 'DESC');

    // Filter by status (optional)
    if (orderStatus) {
      qb.andWhere('order.orderStatus = :orderStatus', { orderStatus });
    }

    // Pagination
    const total = await qb.getCount();
    const orders = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      data: orders.map((order) => ({
        id: order.id,
        orderCode: order.orderCode,
        subtotalAmount: Number(order.subtotalAmount ?? order.totalAmount),
        totalAmount: Number(order.totalAmount),
        discountAmount: Number(order.discountAmount ?? 0),
        couponCodeSnapshot: order.couponCodeSnapshot ?? null,
        shippingMethod: order.shippingMethod || 'standard',
        shippingFee: Number(order.shippingFee ?? 0),
        shippingCarrier: order.shippingCarrier ?? null,
        trackingCode: order.trackingCode ?? null,
        returnReason: order.returnReason ?? null,
        returnRequestedAt: order.returnRequestedAt ?? null,
        refundedAt: order.refundedAt ?? null,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        items: (order.items ?? []).map((item) => ({
          id: item.id,
          productId: item.variant?.product?.id ?? null,
          productNameSnapshot: item.productNameSnapshot,
          skuSnapshot: item.skuSnapshot ?? null,
          variantSnapshot: item.variantSnapshot ?? null,
          quantity: item.quantity,
        })),
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * API 20/37: GET /orders/:id [MVP]
   * Lấy chi tiết đơn hàng
   * - Validate order belongs to user
   * - Return full order with items
   * - Include status history [Optional]
   */
  async getOrderById(userId: string, orderId: string): Promise<any> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items', 'items.variant', 'items.variant.product', 'user'],
    });

    if (!order) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    // Validate order belongs to user
    if (order.user.id !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        errorCode: 'FORBIDDEN_RESOURCE',
        message: 'Bạn không có quyền xem đơn hàng này',
      });
    }

    // Include status history [Optional]
    const statusHistory = await this.orderStatusHistoryRepository.find({
      where: { order: { id: orderId } },
      order: { createdAt: 'ASC' },
    });

    const response = this.formatOrderResponse(order);
    response.statusHistory = statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      changedBy: h.changedBy,
      createdAt: h.createdAt,
    }));

    return response;
  }

  /**
   * API 21/37: PUT /orders/:id/cancel [Optional]
   * Hủy đơn hàng
   * - Validate order belongs to user
   * - Check status = 'pending'
   * - Transaction: update status + restore stock + status history
   */
  async cancelOrder(userId: string, orderId: string): Promise<any> {
    return await this.dataSource.transaction(async (manager) => {
      // Lấy order với items.variant
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items', 'items.variant', 'user'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ORDER_NOT_FOUND',
          message: 'Không tìm thấy đơn hàng',
        });
      }

      // Validate order belongs to user
      if (order.user.id !== userId) {
        throw new ForbiddenException({
          statusCode: 403,
          errorCode: 'FORBIDDEN_RESOURCE',
          message: 'Bạn không có quyền hủy đơn hàng này',
        });
      }

      // Check status = 'pending' only
      if (order.orderStatus !== 'pending') {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'ORDER_INVALID_TRANSITION',
          message: `Không thể hủy đơn hàng ở trạng thái "${order.orderStatus}". Chỉ được hủy khi đang "pending"`,
        });
      }

      // Update status to 'cancelled'
      const oldStatus = order.orderStatus;
      order.orderStatus = 'cancelled';
      await manager.save(order);

      // Restore stock vào variant (atomic update) & ghi nhật ký hoàn kho
      for (const item of order.items) {
        if (item.variant?.id) {
          const prevStock = Number(item.variant.stock ?? 0);
          await manager
            .createQueryBuilder()
            .update(ProductVariant)
            .set({ stock: () => `stock + ${item.quantity}` })
            .where('id = :id', { id: item.variant.id })
            .execute();

          if (this.inventoryService) {
            await this.inventoryService.recordLog(manager, {
              variantId: item.variant.id,
              productNameSnapshot: item.productNameSnapshot || 'Sản phẩm',
              skuSnapshot: item.skuSnapshot || item.variant.sku || 'SKU',
              changeType: 'order_cancel_restore',
              quantityDelta: item.quantity,
              previousStock: prevStock,
              newStock: prevStock + item.quantity,
              referenceCode: order.orderCode,
              note: `Hoàn kho do khách hủy đơn ${order.orderCode}`,
              actorId: userId,
            });
          }
        }
      }

      // Hoàn trả lượt dùng coupon (giảm usedCount, xóa CouponUsage)
      if (order.couponCodeSnapshot) {
        const couponUsage = await manager.findOne(CouponUsage, {
          where: { order: { id: orderId } },
          relations: ['coupon'],
        });

        if (couponUsage) {
          const couponToRefund = couponUsage.coupon
            ? await manager.findOne(Coupon, {
                where: { id: couponUsage.coupon.id },
                lock: { mode: 'pessimistic_write' },
              })
            : await manager.findOne(Coupon, {
                where: { code: order.couponCodeSnapshot },
                lock: { mode: 'pessimistic_write' },
              });

          if (couponToRefund && couponToRefund.usedCount > 0) {
            couponToRefund.usedCount -= 1;
            await manager.save(couponToRefund);
          }

          await manager.remove(couponUsage);
        }
      }

      // Create status history
      const statusHistory = manager.create(OrderStatusHistory, {
        order: { id: orderId } as Order,
        fromStatus: oldStatus,
        toStatus: 'cancelled',
        note: 'Người dùng hủy đơn hàng',
        changedBy: userId,
      });
      await manager.save(statusHistory);

      // Return updated order
      const updatedOrder = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items', 'items.variant', 'items.variant.product'],
      });

      return this.formatOrderResponse(updatedOrder!);
    });
  }

  /**
   * API: POST /orders/:id/pay
   * Mô phỏng thanh toán trực tuyến
   */
  async payOrder(userId: string, orderId: string): Promise<any> {
    return await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['user', 'items', 'items.variant', 'items.variant.product'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ORDER_NOT_FOUND',
          message: 'Không tìm thấy đơn hàng',
        });
      }

      if (order.user.id !== userId) {
        throw new ForbiddenException({
          statusCode: 403,
          errorCode: 'FORBIDDEN_RESOURCE',
          message: 'Bạn không có quyền thanh toán đơn hàng này',
        });
      }

      if (order.orderStatus === 'cancelled') {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'ORDER_ALREADY_CANCELLED',
          message: 'Đơn hàng đã hủy, không thể thanh toán',
        });
      }

      if (order.paymentMethod === 'SEPAY') {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'SEPAY_WEBHOOK_REQUIRED',
          message:
            'Đơn hàng thanh toán qua SePay VietQR sẽ tự động xác nhận khi hệ thống nhận chuyển khoản',
        });
      }

      if (order.paymentStatus === 'paid') {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'ORDER_ALREADY_PAID',
          message: 'Đơn hàng đã được thanh toán trước đó',
        });
      }

      order.paymentStatus = 'paid';
      if (order.orderStatus === 'pending') {
        order.orderStatus = 'processing';
      }

      await manager.save(order);

      const statusHistory = manager.create(OrderStatusHistory, {
        order: { id: orderId } as Order,
        fromStatus: 'pending',
        toStatus: order.orderStatus,
        note: 'Thanh toán trực tuyến thành công',
        changedBy: userId,
      });
      await manager.save(statusHistory);

      return this.formatOrderResponse(order);
    });
  }

  /**
   * POST /orders/:id/return
   * Khách hàng gửi yêu cầu đổi trả / hoàn tiền cho đơn đã hoàn tất (completed)
   */
  async requestReturn(
    userId: string,
    orderId: string,
    dto: RequestReturnDto,
  ): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['user', 'items', 'items.variant', 'items.variant.product'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ORDER_NOT_FOUND',
          message: 'Không tìm thấy đơn hàng',
        });
      }

      if (order.user?.id !== userId) {
        throw new ForbiddenException({
          statusCode: 403,
          errorCode: 'ORDER_FORBIDDEN',
          message: 'Bạn không có quyền thao tác trên đơn hàng này',
        });
      }

      if (order.orderStatus !== 'completed') {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'ORDER_RETURN_NOT_ALLOWED',
          message: 'Chỉ có thể yêu cầu đổi trả / hoàn tiền đối với đơn hàng đã hoàn tất',
        });
      }

      const reason = dto.reason.trim();
      order.orderStatus = 'return_requested';
      order.returnReason = reason;
      order.returnRequestedAt = new Date();
      order.returnRejectionNote = null;

      await manager.save(order);

      const history = manager.create(OrderStatusHistory, {
        order: { id: orderId } as Order,
        fromStatus: 'completed',
        toStatus: 'return_requested',
        note: `Khách yêu cầu đổi trả / hoàn tiền: ${reason}`,
        changedBy: userId,
      });
      await manager.save(history);

      this.logger.log(
        `Yêu cầu hoàn trả đơn hàng: ${order.orderCode} - userId=${userId}`,
        this.context,
      );

      return this.formatOrderResponse(order);
    });
  }

  // =============================================
  // ADMIN METHODS
  // =============================================

  /**
   * API 30/37: GET /admin/orders [MVP]
   * Lấy tất cả đơn hàng (admin)
   * - Không filter theo user
   * - Pagination, filter by status, search
   */
  async getAllOrders(query: GetAdminOrdersDto): Promise<any> {
    const { page = 1, limit = 10, orderStatus, search, startDate, endDate } = query;

    const qb = this.orderRepository
      .createQueryBuilder('order')
      .leftJoin('order.user', 'user')
      .addSelect(['user.id', 'user.fullName', 'user.email'])
      .orderBy('order.createdAt', 'DESC')
      .addOrderBy('order.id', 'DESC');

    if (startDate) {
      qb.andWhere('order.createdAt >= :startBound', { startBound: `${startDate} 00:00:00` });
    }
    if (endDate) {
      qb.andWhere('order.createdAt <= :endBound', { endBound: `${endDate} 23:59:59` });
    }

    // Filter by status
    if (orderStatus) {
      qb.andWhere('order.orderStatus = :orderStatus', { orderStatus });
    }

    // Search by order code or customer name
    if (search) {
      qb.andWhere(
        '(order.orderCode LIKE :search OR user.fullName LIKE :search)',
        { search: `%${search}%` },
      );
    }

    const total = await qb.getCount();
    const orders = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      data: orders.map((order) => ({
        id: order.id,
        orderCode: order.orderCode,
        subtotalAmount: Number(order.subtotalAmount ?? order.totalAmount),
        totalAmount: Number(order.totalAmount),
        discountAmount: Number(order.discountAmount ?? 0),
        couponCodeSnapshot: order.couponCodeSnapshot ?? null,
        shippingMethod: order.shippingMethod || 'standard',
        shippingFee: Number(order.shippingFee ?? 0),
        shippingCarrier: order.shippingCarrier ?? null,
        trackingCode: order.trackingCode ?? null,
        returnReason: order.returnReason ?? null,
        returnRequestedAt: order.returnRequestedAt ?? null,
        refundedAt: order.refundedAt ?? null,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        customer: order.user
          ? {
              id: order.user.id,
              fullName: order.user.fullName,
              email: order.user.email,
            }
          : null,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * API 31/37: GET /admin/orders/:id [MVP]
   * Lấy chi tiết đơn hàng (admin) - không cần validate ownership
   * - Include customer info
   * - Include status history
   */
  async getAdminOrderById(orderId: string): Promise<any> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['items', 'items.variant', 'items.variant.product', 'user'],
    });

    if (!order) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    // Include status history
    const statusHistory = await this.orderStatusHistoryRepository.find({
      where: { order: { id: orderId } },
      order: { createdAt: 'ASC' },
    });

    const response = this.formatOrderResponse(order);

    // Add customer info
    response.customer = order.user
      ? {
          id: order.user.id,
          fullName: order.user.fullName,
          email: order.user.email,
          phone: order.user.phone,
        }
      : null;

    response.statusHistory = statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      changedBy: h.changedBy,
      createdAt: h.createdAt,
    }));

    return response;
  }

  /**
   * Format order response
   */
  private formatOrderResponse(order: Order): any {
    const itemsSubtotal = (order.items ?? []).reduce(
      (sum, item) => sum + Number(item.subtotal ?? 0),
      0,
    );
    const subtotalAmount =
      Number(order.subtotalAmount ?? 0) > 0
        ? Number(order.subtotalAmount)
        : itemsSubtotal || Number(order.totalAmount);

    return {
      id: order.id,
      orderCode: order.orderCode,
      subtotalAmount,
      totalAmount: Number(order.totalAmount),
      discountAmount: Number(order.discountAmount ?? 0),
      couponCodeSnapshot: order.couponCodeSnapshot ?? null,
      shippingMethod: order.shippingMethod || 'standard',
      shippingFee: Number(order.shippingFee ?? 0),
      shippingCarrier: order.shippingCarrier ?? null,
      trackingCode: order.trackingCode ?? null,
      returnReason: order.returnReason ?? null,
      returnRequestedAt: order.returnRequestedAt ?? null,
      refundedAt: order.refundedAt ?? null,
      returnRejectionNote: order.returnRejectionNote ?? null,
      note: order.note ?? null,
      shippingAddress: order.shippingAddress,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentReference: order.paymentReference ?? null,
      paidAt: order.paidAt ?? null,
      orderStatus: order.orderStatus,
      items:
        order.items?.map((item) => ({
          id: item.id,
          productId: item.variant?.product?.id ?? null,
          productNameSnapshot: item.productNameSnapshot,
          skuSnapshot: item.skuSnapshot ?? null,
          variantSnapshot: item.variantSnapshot ?? null,
          unitPriceSnapshot: Number(item.unitPriceSnapshot),
          quantity: item.quantity,
          subtotal: Number(item.subtotal),
          variant: item.variant
            ? {
                id: item.variant.id,
                sku: item.variant.sku,
                product: item.variant.product
                  ? {
                      id: item.variant.product.id,
                      name: item.variant.product.name,
                    }
                  : null,
              }
            : null,
        })) || [],
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  /**
   * API 32/37: PUT /admin/orders/:id/status [MVP]
   * Cập nhật trạng thái đơn hàng (admin)
   */
  async updateOrderStatus(
    orderId: string,
    adminId: string,
    dto: UpdateOrderStatusDto,
  ): Promise<any> {
    return await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items', 'items.variant', 'user'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ORDER_NOT_FOUND',
          message: 'Không tìm thấy đơn hàng',
        });
      }

      // Validate state transition
      const allowedNextStatuses =
        OrdersService.ALLOWED_TRANSITIONS[order.orderStatus] || [];
      if (!allowedNextStatuses.includes(dto.status)) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'ORDER_INVALID_TRANSITION',
          message: `Không thể chuyển trạng thái từ "${order.orderStatus}" sang "${dto.status}". Cho phép: ${allowedNextStatuses.join(', ') || 'không có'}`,
        });
      }

      const oldStatus = order.orderStatus;
      order.orderStatus = dto.status;

      // Lưu đơn vị vận chuyển & mã vận đơn (tự sinh nếu chuyển sang shipping mà chưa nhập)
      if (dto.shippingCarrier !== undefined) {
        order.shippingCarrier = dto.shippingCarrier.trim() || null;
      }
      if (dto.trackingCode !== undefined) {
        order.trackingCode = dto.trackingCode.trim() || null;
      }
      if (dto.status === 'shipping') {
        if (!order.shippingCarrier) {
          order.shippingCarrier =
            order.shippingMethod === 'express'
              ? 'OrderMatrix Express 2H'
              : 'OrderMatrix Standard';
        }
        if (!order.trackingCode) {
          order.trackingCode = this.generateTrackingCode();
        }
      }

      // Nếu chuyển sang completed
      if (dto.status === 'completed') {
        if (oldStatus === 'return_requested') {
          order.returnRejectionNote =
            dto.note?.trim() || 'Yêu cầu đổi trả không đủ điều kiện phê duyệt';
        } else if (order.paymentMethod === 'COD') {
          order.paymentStatus = 'paid';
        }
      }

      // Nếu cancelled hoặc duyệt hoàn tiền (refunded) → hoàn kho vào variant và hoàn trả coupon
      if (dto.status === 'cancelled' || dto.status === 'refunded') {
        if (dto.status === 'refunded') {
          order.paymentStatus = 'refunded';
          order.refundedAt = new Date();
        }

        for (const item of order.items) {
          if (item.variant?.id) {
            const prevStock = Number(item.variant.stock ?? 0);
            await manager
              .createQueryBuilder()
              .update(ProductVariant)
              .set({ stock: () => `stock + ${item.quantity}` })
              .where('id = :id', { id: item.variant.id })
              .execute();

            if (this.inventoryService) {
              await this.inventoryService.recordLog(manager, {
                variantId: item.variant.id,
                productNameSnapshot: item.productNameSnapshot || 'Sản phẩm',
                skuSnapshot: item.skuSnapshot || item.variant.sku || 'SKU',
                changeType:
                  dto.status === 'refunded'
                    ? 'order_refund_restore'
                    : 'order_cancel_restore',
                quantityDelta: item.quantity,
                previousStock: prevStock,
                newStock: prevStock + item.quantity,
                referenceCode: order.orderCode,
                note:
                  dto.status === 'refunded'
                    ? `Hoàn kho do duyệt hoàn tiền đơn ${order.orderCode}`
                    : `Hoàn kho do admin hủy đơn ${order.orderCode}`,
                actorId: adminId,
              });
            }
          }
        }

        if (order.couponCodeSnapshot) {
          const couponUsage = await manager.findOne(CouponUsage, {
            where: { order: { id: orderId } },
            relations: ['coupon'],
          });

          if (couponUsage) {
            const couponToRefund = couponUsage.coupon
              ? await manager.findOne(Coupon, {
                  where: { id: couponUsage.coupon.id },
                  lock: { mode: 'pessimistic_write' },
                })
              : await manager.findOne(Coupon, {
                  where: { code: order.couponCodeSnapshot },
                  lock: { mode: 'pessimistic_write' },
                });

            if (couponToRefund && couponToRefund.usedCount > 0) {
              couponToRefund.usedCount -= 1;
              await manager.save(couponToRefund);
            }

            await manager.remove(couponUsage);
          }
        }
      }

      await manager.save(order);

      // Create status history
      const history = manager.create(OrderStatusHistory, {
        order: { id: orderId } as Order,
        fromStatus: oldStatus,
        toStatus: dto.status,
        note:
          dto.note ||
          `Admin chuyển trạng thái từ ${oldStatus} sang ${dto.status}`,
        changedBy: adminId,
      });
      await manager.save(history);

      // Return updated order
      const updatedOrder = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items', 'items.variant', 'items.variant.product'],
      });
      this.logger.log(
        `Chuyển trạng thái đơn hàng: ${order.orderCode} (${oldStatus} → ${dto.status}) - adminId=${adminId}${dto.status === 'cancelled' ? ' [CANCELLED - variant stock restored]' : ''}`,
        this.context,
      );

      return this.formatOrderResponse(updatedOrder!);
    });
  }

  /**
   * API 33/37: GET /admin/orders/stats [MVP]
   * Thống kê đơn hàng (hỗ trợ lọc khoảng ngày, top sản phẩm bán chạy, tỷ lệ hủy & cảnh báo kho)
   */
  async getOrderStats(range?: {
    startDate?: string;
    endDate?: string;
  }): Promise<any> {
    const startBound = range?.startDate?.trim()
      ? `${range.startDate.trim()} 00:00:00`
      : null;
    const endBound = range?.endDate?.trim()
      ? `${range.endDate.trim()} 23:59:59`
      : null;

    const applyRange = (qb: any, alias = 'order') => {
      if (startBound) {
        qb.andWhere(`${alias}.createdAt >= :startBound`, { startBound });
      }
      if (endBound) {
        qb.andWhere(`${alias}.createdAt <= :endBound`, { endBound });
      }
      return qb;
    };

    // Total orders in range
    const totalQb = applyRange(this.orderRepository.createQueryBuilder('order'));
    const totalOrders = await totalQb.getCount();

    // Total revenue (completed orders only)
    const revenueQb = applyRange(
      this.orderRepository
        .createQueryBuilder('order')
        .select('SUM(order.totalAmount)', 'totalRevenue')
        .where('order.orderStatus = :status', { status: 'completed' }),
    );
    const revenueResult = await revenueQb.getRawOne();
    const totalRevenue = Number(revenueResult?.totalRevenue) || 0;

    // Orders by status
    const statusQb = applyRange(
      this.orderRepository
        .createQueryBuilder('order')
        .select('order.orderStatus', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('1 = 1'),
    );
    const statusCounts = await statusQb.groupBy('order.orderStatus').getRawMany();

    const ordersByStatus: Record<string, number> = {};
    statusCounts.forEach((row) => {
      ordersByStatus[row.status] = parseInt(row.count, 10);
    });

    const completedOrders = ordersByStatus['completed'] ?? 0;
    const cancelledOrders = ordersByStatus['cancelled'] ?? 0;
    const refundedOrders = ordersByStatus['refunded'] ?? 0;
    const cancellationRate =
      totalOrders > 0
        ? Math.round((cancelledOrders / totalOrders) * 1000) / 10
        : 0;
    const averageOrderValue =
      completedOrders > 0 ? Math.round(totalRevenue / completedOrders) : 0;

    // Revenue by month
    const monthQb = this.orderRepository
      .createQueryBuilder('order')
      .select("DATE_FORMAT(order.createdAt, '%Y-%m')", 'month')
      .addSelect('SUM(order.totalAmount)', 'revenue')
      .addSelect('COUNT(*)', 'orders')
      .where('order.orderStatus = :status', { status: 'completed' });

    if (startBound || endBound) {
      applyRange(monthQb);
    } else {
      monthQb.andWhere('order.createdAt >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)');
    }

    const revenueByMonth = await monthQb
      .groupBy('month')
      .orderBy('month', 'ASC')
      .getRawMany();

    // Top selling products / SKUs from completed orders
    const topQb = applyRange(
      this.orderItemRepository
        .createQueryBuilder('item')
        .innerJoin('item.order', 'order')
        .select('item.productNameSnapshot', 'productName')
        .addSelect('item.skuSnapshot', 'sku')
        .addSelect('SUM(item.quantity)', 'unitsSold')
        .addSelect('SUM(item.subtotal)', 'revenue')
        .where('order.orderStatus = :status', { status: 'completed' }),
      'order',
    );
    const topRows = await topQb
      .groupBy('item.productNameSnapshot')
      .addGroupBy('item.skuSnapshot')
      .orderBy('unitsSold', 'DESC')
      .addOrderBy('revenue', 'DESC')
      .limit(6)
      .getRawMany();

    // Low stock & out of stock summary
    const lowStockCount = await this.variantRepository
      .createQueryBuilder('variant')
      .where('variant.status = :vStatus', { vStatus: 'active' })
      .andWhere('variant.stock <= :threshold', { threshold: 5 })
      .getCount();

    const outOfStockCount = await this.variantRepository
      .createQueryBuilder('variant')
      .where('variant.status = :vStatus', { vStatus: 'active' })
      .andWhere('variant.stock = 0')
      .getCount();

    return {
      totalOrders,
      totalRevenue,
      completedOrders,
      cancelledOrders,
      refundedOrders,
      cancellationRate,
      averageOrderValue,
      lowStockCount,
      outOfStockCount,
      ordersByStatus,
      revenueByMonth: revenueByMonth.map((row) => ({
        month: row.month,
        revenue: Number(row.revenue) || 0,
        orders: parseInt(row.orders, 10) || 0,
      })),
      topProducts: topRows.map((row) => ({
        productName: row.productName,
        sku: row.sku ?? 'SKU',
        unitsSold: parseInt(row.unitsSold, 10) || 0,
        revenue: Number(row.revenue) || 0,
      })),
    };
  }
}
