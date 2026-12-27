import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, Repository } from 'typeorm';
import { Order, OrderStatusHistory } from './entities';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Coupon, CouponUsage } from '../coupons/entities';
import { InventoryService } from '../inventory/inventory.service';
import { WinstonLoggerService } from '../common/logger';

@Injectable()
export class OrderExpirationService implements OnModuleInit, OnModuleDestroy {
  private readonly context = 'OrderExpirationService';
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly logger: WinstonLoggerService,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly inventoryService?: InventoryService,
  ) {}

  onModuleInit() {
    const nodeEnv =
      this.configService?.get<string>('NODE_ENV') || process.env.NODE_ENV;
    if (nodeEnv === 'test') {
      return;
    }

    const intervalMs = Number(
      this.configService?.get<string>('ORDER_EXPIRATION_INTERVAL_MS') || 60_000,
    );

    this.timer = setInterval(() => {
      void this.expireUnpaidOrders().catch((err) => {
        this.logger.error(
          `Lỗi khi chạy job tự hủy đơn quá hạn: ${err?.message || err}`,
          this.context,
        );
      });
    }, intervalMs);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Tự động hủy các đơn thanh toán online (MOCK) chưa thanh toán quá hạn,
   * hoàn tồn kho SKU + ghi InventoryLog + hoàn lượt coupon trong transaction.
   */
  async expireUnpaidOrders(
    overrideTimeoutMinutes?: number,
  ): Promise<{ expiredCount: number; expiredOrderCodes: string[] }> {
    const timeoutMinutes = Math.max(
      1,
      overrideTimeoutMinutes ??
        Number(
          this.configService?.get<string>('ORDER_PAYMENT_TIMEOUT_MINUTES') || 30,
        ),
    );
    const cutoff = new Date(Date.now() - timeoutMinutes * 60 * 1000);

    const candidates = await this.orderRepository.find({
      where: {
        paymentMethod: In(['MOCK', 'SEPAY']),
        paymentStatus: 'pending',
        orderStatus: 'pending',
        createdAt: LessThan(cutoff),
      },
      select: ['id', 'orderCode'],
      take: 50,
    });

    const expiredOrderCodes: string[] = [];

    for (const candidate of candidates) {
      const expiredCode = await this.expireSingleOrder(
        candidate.id,
        timeoutMinutes,
      );
      if (expiredCode) {
        expiredOrderCodes.push(expiredCode);
      }
    }

    if (expiredOrderCodes.length > 0) {
      this.logger.log(
        `Đã tự động hủy ${expiredOrderCodes.length} đơn quá hạn thanh toán (${timeoutMinutes} phút): ${expiredOrderCodes.join(', ')}`,
        this.context,
      );
    }

    return {
      expiredCount: expiredOrderCodes.length,
      expiredOrderCodes,
    };
  }

  private async expireSingleOrder(
    orderId: string,
    timeoutMinutes: number,
  ): Promise<string | null> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        relations: ['items', 'items.variant'],
        lock: { mode: 'pessimistic_write' },
      });

      if (
        !order ||
        order.orderStatus !== 'pending' ||
        order.paymentStatus !== 'pending' ||
        order.paymentMethod !== 'MOCK'
      ) {
        return null;
      }

      order.orderStatus = 'cancelled';
      order.paymentStatus = 'failed';
      await manager.save(order);

      // Hoàn tồn kho SKU & ghi Inventory Audit Log
      for (const item of order.items ?? []) {
        if (!item.variant?.id) continue;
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
            note: `Hoàn kho tự động do quá hạn thanh toán ${timeoutMinutes} phút`,
            actorId: null,
          });
        }
      }

      // Hoàn lượt coupon nếu có
      if (order.couponCodeSnapshot) {
        const couponUsage = await manager.findOne(CouponUsage, {
          where: { order: { id: order.id } },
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

      const history = manager.create(OrderStatusHistory, {
        order: { id: order.id } as Order,
        fromStatus: 'pending',
        toStatus: 'cancelled',
        note: `Hệ thống tự động hủy do quá hạn thanh toán (${timeoutMinutes} phút)`,
        changedBy: 'system:order-expiration',
      });
      await manager.save(history);

      return order.orderCode;
    });
  }
}
