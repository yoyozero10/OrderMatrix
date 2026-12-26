import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AddressesService } from './addresses.service';
import { Address } from './entities/address.entity';

describe('AddressesService', () => {
  let service: AddressesService;

  const addressRepositoryMock = {
    find: jest.fn(),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AddressesService,
        { provide: getRepositoryToken(Address), useValue: addressRepositoryMock },
        { provide: DataSource, useValue: dataSourceMock },
      ],
    }).compile();

    service = module.get<AddressesService>(AddressesService);
    jest.clearAllMocks();
  });

  it('sets first created address as default automatically', async () => {
    const manager = {
      count: jest.fn().mockResolvedValue(0),
      update: jest.fn(),
      create: jest.fn((entity, data) => data),
      save: jest.fn(async (entity, data) => ({ id: 'addr-1', ...data })),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.createForUser('user-1', {
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
      address: '68 Nguyễn Huệ',
      city: 'TP. Hồ Chí Minh',
    });

    expect(result.isDefault).toBe(true);
    expect(result.label).toBe('Nhà riêng');
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('unsets previous default when adding a new default address', async () => {
    const manager = {
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((entity, data) => data),
      save: jest.fn(async (entity, data) => ({ id: 'addr-2', ...data })),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.createForUser('user-1', {
      label: 'Công ty',
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
      address: '2 Hải Triều',
      city: 'TP. Hồ Chí Minh',
      isDefault: true,
    });

    expect(manager.update).toHaveBeenCalledWith(
      Address,
      { user: { id: 'user-1' }, isDefault: true },
      { isDefault: false },
    );
    expect(result.isDefault).toBe(true);
  });

  it('promotes the latest remaining address when deleting the default address', async () => {
    const defaultAddr = { id: 'addr-1', isDefault: true };
    const remainingAddr = { id: 'addr-2', isDefault: false };

    const manager = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(defaultAddr)
        .mockResolvedValueOnce(remainingAddr),
      remove: jest.fn().mockResolvedValue(undefined),
      save: jest.fn().mockResolvedValue(undefined),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.removeForUser('user-1', 'addr-1');

    expect(result.message).toContain('Đã xóa');
    expect(remainingAddr.isDefault).toBe(true);
    expect(manager.save).toHaveBeenCalledWith(Address, remainingAddr);
  });

  it('throws NotFoundException when updating a nonexistent address', async () => {
    const manager = {
      findOne: jest.fn().mockResolvedValue(null),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    await expect(
      service.updateForUser('user-1', 'missing-id', { label: 'Khác' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
