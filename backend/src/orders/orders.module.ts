import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order, OrderItem, OrderStatusHistory } from './entities';
import { Cart } from '../cart/entities';
import { CartItem } from '../cart/entities/cart-item.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { User } from '../users/entities/user.entity';
import { Coupon, CouponUsage } from '../coupons/entities';
import { InventoryModule } from '../inventory/inventory.module';
import { OrdersService } from './orders.service';
import { OrderExpirationService } from './order-expiration.service';
import { OrdersController } from './orders.controller';
import { AdminOrdersController } from './admin-orders.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      OrderStatusHistory,
      Cart,
      CartItem,
      Product,
      ProductVariant,
      User,
      Coupon,
      CouponUsage,
    ]),
    InventoryModule,
  ],
  providers: [OrdersService, OrderExpirationService],
  controllers: [OrdersController, AdminOrdersController],
  exports: [TypeOrmModule, OrderExpirationService],
})
export class OrdersModule {}
