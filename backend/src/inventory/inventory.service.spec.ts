import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryService } from './inventory.service';
import { InventoryLog } from './entities/inventory-log.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';

describe('InventoryService', () => {
  let service: InventoryService;

  const logRepositoryMock = {
    createQueryBuilder: jest.fn(),
  };

  const variantRepositoryMock = {
    createQueryBuilder: jest.fn(),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryService,
        { provide: getRepositoryToken(InventoryLog), useValue: logRepositoryMock },
        { provide: getRepositoryToken(ProductVariant), useValue: variantRepositoryMock },
        { provide: DataSource, useValue: dataSourceMock },
      ],
    }).compile();

    service = module.get<InventoryService>(InventoryService);
    jest.clearAllMocks();
  });

  it('restocks a variant atomically and writes an inventory audit log', async () => {
    const variant: any = {
      id: 'var-1',
      sku: 'IP16PM-DES-1TB',
      stock: 0,
      product: { id: 'p-1', name: 'iPhone 16 Pro Max' },
    };

    const manager = {
      findOne: jest.fn().mockResolvedValueOnce(variant),
      create: jest.fn((entity, data) => data),
      save: jest.fn(async (entity, data) => data),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const res = await service.adjustStock('var-1', 'admin-1', {
      quantityDelta: 15,
      note: 'Nhập lô tháng 12',
    });

    expect(res.variant.stock).toBe(15);
    expect(res.log.changeType).toBe('restock');
    expect(res.log.previousStock).toBe(0);
    expect(res.log.newStock).toBe(15);
  });

  it('rejects adjustment that would make stock negative', async () => {
    const manager = {
      findOne: jest.fn().mockResolvedValueOnce({
        id: 'var-1',
        sku: 'SKU-1',
        stock: 3,
        product: { name: 'Item' },
      }),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    await expect(
      service.adjustStock('var-1', 'admin-1', { quantityDelta: -5 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects zero delta adjustment', async () => {
    await expect(
      service.adjustStock('var-1', 'admin-1', { quantityDelta: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws NotFoundException when variant does not exist', async () => {
    const manager = {
      findOne: jest.fn().mockResolvedValueOnce(null),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    await expect(
      service.adjustStock('missing-var', 'admin-1', { quantityDelta: 10 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
