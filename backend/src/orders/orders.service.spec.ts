import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OrdersService } from './orders.service';
import { Order, OrderItem, OrderStatusHistory } from './entities';
import { Cart } from '../cart/entities';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { User } from '../users/entities/user.entity';
import { Coupon, CouponUsage } from '../coupons/entities';
import { WinstonLoggerService } from '../common/logger';

describe('OrdersService', () => {
  let service: OrdersService;

  const orderRepositoryMock = {
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
  };

  const orderItemRepositoryMock = {};
  const orderStatusHistoryRepositoryMock = {
    find: jest.fn(),
  };
  const cartRepositoryMock = {};
  const productRepositoryMock = {};
  const variantRepositoryMock = {};
  const userRepositoryMock = {};

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  const loggerMock = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getRepositoryToken(Order), useValue: orderRepositoryMock },
        { provide: getRepositoryToken(OrderItem), useValue: orderItemRepositoryMock },
        {
          provide: getRepositoryToken(OrderStatusHistory),
          useValue: orderStatusHistoryRepositoryMock,
        },
        { provide: getRepositoryToken(Cart), useValue: cartRepositoryMock },
        { provide: getRepositoryToken(Product), useValue: productRepositoryMock },
        { provide: getRepositoryToken(ProductVariant), useValue: variantRepositoryMock },
        { provide: getRepositoryToken(User), useValue: userRepositoryMock },
        { provide: DataSource, useValue: dataSourceMock },
        { provide: WinstonLoggerService, useValue: loggerMock },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
    jest.clearAllMocks();
  });

  const makeOrderRepo = () => ({
    findOne: jest.fn().mockResolvedValue(null),
  });

  it('calculates standard and express shipping fees correctly', () => {
    expect(OrdersService.calculateShippingFee('standard', 1_000_000)).toBe(30_000);
    expect(OrdersService.calculateShippingFee('standard', 5_000_000)).toBe(0);
    expect(OrdersService.calculateShippingFee('express', 5_000_000)).toBe(80_000);
    expect(OrdersService.calculateShippingFee('express', 25_000_000)).toBe(40_000);
  });

  it('creates an order from the cart with collision-safe code and shipping fee', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const createdOrder = {
      id: 'order-1',
      orderCode: 'ORD-20261226-A1B2C3',
      subtotalAmount: 6_000_000,
      shippingMethod: 'standard',
      shippingFee: 0,
      totalAmount: 6_000_000,
      discountAmount: 0,
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [
        {
          id: 'order-item-1',
          productNameSnapshot: 'AirPods Pro 2',
          skuSnapshot: 'APP2-USBC-WHT',
          unitPriceSnapshot: 6_000_000,
          quantity: 1,
          subtotal: 6_000_000,
          variant: { id: 'var-1', product: { id: 'product-1', name: 'AirPods Pro 2' } },
        },
      ],
      createdAt: new Date('2026-12-26T00:00:00.000Z'),
      updatedAt: new Date('2026-12-26T00:00:00.000Z'),
    };

    const manager = {
      getRepository: jest.fn(() => makeOrderRepo()),
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'cart-1',
          items: [{ id: 'cart-item-1', quantity: 1, variant: { id: 'var-1' } }],
        })
        .mockResolvedValueOnce({
          id: 'var-1',
          sku: 'APP2-USBC-WHT',
          price: 6_000_000,
          stock: 5,
          status: 'active',
          product: { name: 'AirPods Pro 2' },
          optionValues: [],
        })
        .mockResolvedValueOnce(createdOrder),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest
        .fn()
        .mockResolvedValueOnce({ id: 'order-1' })
        .mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.createOrder('user-1', {
      shippingAddress: {
        fullName: 'Test User',
        phone: '0901234567',
        address: '123 Lê Lợi',
        city: 'TP. HCM',
      },
      paymentMethod: 'COD',
    });

    expect(result).toMatchObject({
      id: 'order-1',
      orderCode: expect.stringMatching(/^ORD-\d{8}-[A-F0-9]{6}$/),
      subtotalAmount: 6_000_000,
      shippingFee: 0,
      totalAmount: 6_000_000,
      orderStatus: 'pending',
    });
    expect(manager.remove).toHaveBeenCalled();
  });

  it('returns existing order immediately on duplicate Idempotency-Key without deducting stock twice', async () => {
    const existingOrder = {
      id: 'order-existing',
      orderCode: 'ORD-20261226-DEAD01',
      subtotalAmount: 1_000_000,
      shippingMethod: 'standard',
      shippingFee: 30_000,
      totalAmount: 1_030_000,
      discountAmount: 0,
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const manager = {
      findOne: jest.fn().mockResolvedValueOnce(existingOrder),
      createQueryBuilder: jest.fn(),
      save: jest.fn(),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.createOrder(
      'user-1',
      {
        shippingAddress: {
          fullName: 'Test User',
          phone: '0901234567',
          address: '123 Lê Lợi',
          city: 'TP. HCM',
        },
        paymentMethod: 'COD',
      },
      'idem-key-123',
    );

    expect(result.id).toBe('order-existing');
    expect(result.orderCode).toBe('ORD-20261226-DEAD01');
    expect(manager.createQueryBuilder).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('supports partial cart checkout (cartItemIds) and only removes selected items', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const item1 = { id: 'ci-1', quantity: 1, variant: { id: 'var-1' } };
    const item2 = { id: 'ci-2', quantity: 2, variant: { id: 'var-2' } };

    const createdOrder = {
      id: 'order-partial',
      orderCode: 'ORD-20261226-112233',
      subtotalAmount: 1_000_000,
      shippingMethod: 'standard',
      shippingFee: 30_000,
      totalAmount: 1_030_000,
      discountAmount: 0,
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const manager = {
      getRepository: jest.fn(() => makeOrderRepo()),
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ id: 'cart-1', items: [item1, item2] })
        .mockResolvedValueOnce({
          id: 'var-1',
          sku: 'SKU-1',
          price: 1_000_000,
          stock: 10,
          status: 'active',
          product: { name: 'Item 1' },
          optionValues: [],
        })
        .mockResolvedValueOnce(createdOrder),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValueOnce({ id: 'order-partial' }).mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.createOrder('user-1', {
      shippingAddress: {
        fullName: 'Test User',
        phone: '0901234567',
        address: '123 Lê Lợi',
        city: 'TP. HCM',
      },
      cartItemIds: ['ci-1'],
    });

    expect(result.id).toBe('order-partial');
    expect(manager.remove).toHaveBeenCalledWith([item1]);
  });

  it('supports direct Buy Now checkout without touching the cart', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const createdOrder = {
      id: 'order-buynow',
      orderCode: 'ORD-20261226-CAFE01',
      subtotalAmount: 34_990_000,
      shippingMethod: 'express',
      shippingFee: 40_000,
      totalAmount: 35_030_000,
      discountAmount: 0,
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const manager = {
      getRepository: jest.fn(() => makeOrderRepo()),
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'var-ip16',
          sku: 'IP16PM-DES-256',
          price: 34_990_000,
          stock: 10,
          status: 'active',
          product: { name: 'iPhone 16 Pro Max' },
          optionValues: [],
        })
        .mockResolvedValueOnce(createdOrder),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValueOnce({ id: 'order-buynow' }).mockResolvedValue(undefined),
      remove: jest.fn(),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.createOrder('user-1', {
      shippingAddress: {
        fullName: 'Test User',
        phone: '0901234567',
        address: '123 Lê Lợi',
        city: 'TP. HCM',
      },
      shippingMethod: 'express',
      buyNowItem: { variantId: 'var-ip16', quantity: 1 },
    });

    expect(result.id).toBe('order-buynow');
    expect(result.shippingFee).toBe(40_000);
    expect(manager.remove).not.toHaveBeenCalled();
  });

  it('auto-generates trackingCode when admin moves order to shipping', async () => {
    const processingOrder: any = {
      id: 'order-ship',
      orderCode: 'ORD-20261226-123456',
      user: { id: 'user-1' },
      orderStatus: 'processing',
      shippingMethod: 'express',
      shippingCarrier: null,
      trackingCode: null,
      paymentMethod: 'COD',
      items: [],
    };

    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(processingOrder)
        .mockImplementationOnce(async () => ({ ...processingOrder })),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.updateOrderStatus('order-ship', 'admin-1', {
      status: 'shipping',
    });

    expect(result.orderStatus).toBe('shipping');
    expect(result.shippingCarrier).toBe('OrderMatrix Express 2H');
    expect(result.trackingCode).toMatch(/^OMX-\d{8}-[A-F0-9]{6}$/);
  });

  it('cancels a pending order and restores stock', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const pendingOrder = {
      id: 'order-1',
      orderCode: 'ORD-20260310-0001',
      user: { id: 'user-1' },
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [{ quantity: 2, variant: { id: 'var-1' } }],
      createdAt: new Date('2026-03-10T00:00:00.000Z'),
      updatedAt: new Date('2026-03-10T00:00:00.000Z'),
    };

    const cancelledOrder = { ...pendingOrder, orderStatus: 'cancelled' };

    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(pendingOrder)
        .mockResolvedValueOnce(cancelledOrder),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    await expect(service.cancelOrder('user-1', 'order-1')).resolves.toMatchObject({
      id: 'order-1',
      orderStatus: 'cancelled',
    });

    expect(updateQueryBuilder.execute).toHaveBeenCalled();
  });

  it('rejects invalid admin status transitions', async () => {
    const manager = {
      findOne: jest.fn().mockResolvedValue({
        id: 'order-1',
        orderCode: 'ORD-20260310-0001',
        user: { id: 'user-1' },
        orderStatus: 'completed',
        paymentMethod: 'COD',
        items: [],
      }),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    await expect(
      service.updateOrderStatus('order-1', 'admin-1', { status: 'processing' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows customer to request return on completed order and admin to approve refund with stock restore', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const completedOrder: any = {
      id: 'order-ret',
      orderCode: 'ORD-20261226-RET001',
      user: { id: 'user-1' },
      orderStatus: 'completed',
      paymentMethod: 'COD',
      paymentStatus: 'paid',
      totalAmount: 34_990_000,
      items: [{ quantity: 1, variant: { id: 'var-1' } }],
    };

    const returnManager = {
      findOne: jest.fn().mockResolvedValueOnce(completedOrder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };
    dataSourceMock.transaction.mockImplementationOnce((cb) => cb(returnManager));

    const requested = await service.requestReturn('user-1', 'order-ret', {
      reason: 'Sản phẩm bị lỗi màn hình khi mở hộp',
    });
    expect(requested.orderStatus).toBe('return_requested');
    expect(requested.returnReason).toBe('Sản phẩm bị lỗi màn hình khi mở hộp');

    const refundManager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(completedOrder)
        .mockImplementationOnce(async () => ({ ...completedOrder })),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };
    dataSourceMock.transaction.mockImplementationOnce((cb) => cb(refundManager));

    const refunded = await service.updateOrderStatus('order-ret', 'admin-1', {
      status: 'refunded',
      note: 'Đã kiểm tra và duyệt hoàn tiền',
    });
    expect(refunded.orderStatus).toBe('refunded');
    expect(refunded.paymentStatus).toBe('refunded');
    expect(updateQueryBuilder.execute).toHaveBeenCalled();
  });

  it('applies coupon with pessimistic lock and calculates discount correctly', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const mockCoupon: Partial<Coupon> = {
      id: 'coupon-1',
      code: 'DISCOUNT20',
      discountType: 'percentage',
      discountValue: 20,
      minOrderValue: 100,
      usageLimit: 10,
      usedCount: 0,
      userUsageLimit: 1,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      isActive: true,
    };

    const createdOrder = {
      id: 'order-1',
      orderCode: 'ORD-20261226-ABCD12',
      subtotalAmount: 10_000_000,
      shippingMethod: 'standard',
      shippingFee: 0,
      totalAmount: 8_000_000,
      discountAmount: 2_000_000,
      couponCodeSnapshot: 'DISCOUNT20',
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      items: [],
      createdAt: new Date('2026-03-10T00:00:00.000Z'),
      updatedAt: new Date('2026-03-10T00:00:00.000Z'),
    };

    const manager = {
      getRepository: jest.fn(() => makeOrderRepo()),
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'cart-1',
          items: [{ id: 'cart-item-1', quantity: 1, variant: { id: 'var-1' } }],
        })
        .mockResolvedValueOnce({
          id: 'var-1',
          sku: 'IP16-ULT-128',
          price: 10_000_000,
          stock: 5,
          status: 'active',
          product: { name: 'iPhone 16' },
          optionValues: [],
        })
        .mockResolvedValueOnce(mockCoupon)
        .mockResolvedValueOnce(createdOrder),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValueOnce({ id: 'order-1' }).mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.createOrder('user-1', {
      shippingAddress: {
        fullName: 'Test User',
        phone: '0901234567',
        address: '123 Lê Lợi',
        city: 'TP. HCM',
      },
      paymentMethod: 'COD',
      couponCode: 'DISCOUNT20',
    });

    expect(manager.findOne).toHaveBeenCalledWith(Coupon, {
      where: { code: 'DISCOUNT20' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(mockCoupon.usedCount).toBe(1);
    expect(result.totalAmount).toBe(8_000_000);
    expect(result.discountAmount).toBe(2_000_000);
    expect(result.couponCodeSnapshot).toBe('DISCOUNT20');
  });

  it('restores coupon usedCount and removes CouponUsage on order cancellation', async () => {
    const updateQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const pendingOrderWithCoupon = {
      id: 'order-1',
      orderCode: 'ORD-20260310-0001',
      user: { id: 'user-1' },
      shippingAddress: { fullName: 'Test User' },
      paymentMethod: 'COD',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      couponCodeSnapshot: 'DISCOUNT20',
      items: [{ quantity: 1, variant: { id: 'var-1' } }],
      createdAt: new Date('2026-03-10T00:00:00.000Z'),
      updatedAt: new Date('2026-03-10T00:00:00.000Z'),
    };

    const mockCoupon = { id: 'coupon-1', code: 'DISCOUNT20', usedCount: 2 };
    const mockCouponUsage = {
      id: 'usage-1',
      coupon: mockCoupon,
      order: { id: 'order-1' },
    };

    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(pendingOrderWithCoupon)
        .mockResolvedValueOnce(mockCouponUsage)
        .mockResolvedValueOnce(mockCoupon)
        .mockResolvedValueOnce({ ...pendingOrderWithCoupon, orderStatus: 'cancelled' }),
      createQueryBuilder: jest.fn(() => updateQueryBuilder),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    const result = await service.cancelOrder('user-1', 'order-1');

    expect(result.orderStatus).toBe('cancelled');
    expect(mockCoupon.usedCount).toBe(1);
    expect(manager.remove).toHaveBeenCalledWith(mockCouponUsage);
  });

  it('throws NotFoundException if applied coupon does not exist', async () => {
    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'cart-1',
          items: [{ id: 'cart-item-1', quantity: 1, variant: { id: 'var-1' } }],
        })
        .mockResolvedValueOnce({
          id: 'var-1',
          sku: 'MOUSE-01',
          price: 200,
          stock: 5,
          status: 'active',
          product: { name: 'Mouse' },
          optionValues: [],
        })
        .mockResolvedValueOnce(null),
      createQueryBuilder: jest.fn(() => ({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue(undefined),
      })),
    };

    dataSourceMock.transaction.mockImplementation(async (callback) =>
      callback(manager),
    );

    await expect(
      service.createOrder('user-1', {
        shippingAddress: {
          fullName: 'Test User',
          phone: '0901234567',
          address: '123 Lê Lợi',
          city: 'TP. HCM',
        },
        couponCode: 'NONEXISTENT',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
