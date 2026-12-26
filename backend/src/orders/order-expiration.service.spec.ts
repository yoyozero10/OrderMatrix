import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OrderExpirationService } from './order-expiration.service';
import { Order } from './entities';
import { InventoryService } from '../inventory/inventory.service';
import { WinstonLoggerService } from '../common/logger';

describe('OrderExpirationService', () => {
  let service: OrderExpirationService;

  const orderRepositoryMock = {
    find: jest.fn(),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  const inventoryServiceMock = {
    recordLog: jest.fn().mockResolvedValue(undefined),
  };

  const loggerMock = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrderExpirationService,
        { provide: getRepositoryToken(Order), useValue: orderRepositoryMock },
        { provide: DataSource, useValue: dataSourceMock },
        { provide: InventoryService, useValue: inventoryServiceMock },
        { provide: WinstonLoggerService, useValue: loggerMock },
      ],
    }).compile();

    service = module.get<OrderExpirationService>(OrderExpirationService);
    jest.clearAllMocks();
  });

  it('cancels expired unpaid MOCK orders, restores variant stock, and logs inventory restoration', async () => {
    orderRepositoryMock.find.mockResolvedValue([
      { id: 'ord-exp-1', orderCode: 'ORD-20261226-EXP001' },
    ]);

    const updateQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const expiredOrder: any = {
      id: 'ord-exp-1',
      orderCode: 'ORD-20261226-EXP001',
      orderStatus: 'pending',
      paymentStatus: 'pending',
      paymentMethod: 'MOCK',
      couponCodeSnapshot: null,
      items: [
        {
          productNameSnapshot: 'iPhone 16 Pro Max',
          skuSnapshot: 'IP16PM-DES-256',
          quantity: 2,
          variant: { id: 'var-1', sku: 'IP16PM-DES-256', stock: 10 },
        },
      ],
    };

    const manager = {
      findOne: jest.fn().mockResolvedValueOnce(expiredOrder),
      createQueryBuilder: jest.fn(() => updateQb),
      create: jest.fn((entity, data) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.expireUnpaidOrders(30);

    expect(result.expiredCount).toBe(1);
    expect(result.expiredOrderCodes).toEqual(['ORD-20261226-EXP001']);
    expect(expiredOrder.orderStatus).toBe('cancelled');
    expect(expiredOrder.paymentStatus).toBe('failed');
    expect(updateQb.execute).toHaveBeenCalled();
    expect(inventoryServiceMock.recordLog).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        changeType: 'order_cancel_restore',
        quantityDelta: 2,
        referenceCode: 'ORD-20261226-EXP001',
      }),
    );
  });

  it('skips orders that were already paid before lock acquisition', async () => {
    orderRepositoryMock.find.mockResolvedValue([
      { id: 'ord-paid', orderCode: 'ORD-20261226-PAID01' },
    ]);

    const manager = {
      findOne: jest.fn().mockResolvedValueOnce({
        id: 'ord-paid',
        orderCode: 'ORD-20261226-PAID01',
        orderStatus: 'processing',
        paymentStatus: 'paid',
        paymentMethod: 'MOCK',
        items: [],
      }),
      save: jest.fn(),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.expireUnpaidOrders(30);

    expect(result.expiredCount).toBe(0);
    expect(manager.save).not.toHaveBeenCalled();
  });
});
