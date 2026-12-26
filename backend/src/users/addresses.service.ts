import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Address } from './entities/address.entity';
import { User } from './entities/user.entity';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

@Injectable()
export class AddressesService {
  constructor(
    @InjectRepository(Address)
    private addressRepository: Repository<Address>,
    private dataSource: DataSource,
  ) {}

  async findAllForUser(userId: string): Promise<Address[]> {
    return this.addressRepository.find({
      where: { user: { id: userId } },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async createForUser(userId: string, dto: CreateAddressDto): Promise<Address> {
    return this.dataSource.transaction(async (manager) => {
      const existingCount = await manager.count(Address, {
        where: { user: { id: userId } },
      });

      const shouldBeDefault = existingCount === 0 || dto.isDefault === true;

      if (shouldBeDefault && existingCount > 0) {
        await manager.update(
          Address,
          { user: { id: userId }, isDefault: true },
          { isDefault: false },
        );
      }

      const address = manager.create(Address, {
        user: { id: userId } as User,
        label: dto.label?.trim() || 'Nhà riêng',
        fullName: dto.fullName.trim(),
        phone: dto.phone.trim(),
        address: dto.address.trim(),
        ward: dto.ward?.trim() || null,
        district: dto.district?.trim() || null,
        city: dto.city.trim(),
        isDefault: shouldBeDefault,
      });

      return manager.save(Address, address);
    });
  }

  async updateForUser(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ): Promise<Address> {
    return this.dataSource.transaction(async (manager) => {
      const address = await manager.findOne(Address, {
        where: { id: addressId, user: { id: userId } },
      });

      if (!address) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ADDRESS_NOT_FOUND',
          message: 'Không tìm thấy địa chỉ giao hàng',
        });
      }

      if (dto.isDefault === true && !address.isDefault) {
        await manager.update(
          Address,
          { user: { id: userId }, isDefault: true },
          { isDefault: false },
        );
        address.isDefault = true;
      }

      if (dto.label !== undefined) address.label = dto.label.trim() || 'Nhà riêng';
      if (dto.fullName !== undefined) address.fullName = dto.fullName.trim();
      if (dto.phone !== undefined) address.phone = dto.phone.trim();
      if (dto.address !== undefined) address.address = dto.address.trim();
      if (dto.ward !== undefined) address.ward = dto.ward.trim() || null;
      if (dto.district !== undefined) address.district = dto.district.trim() || null;
      if (dto.city !== undefined) address.city = dto.city.trim();

      return manager.save(Address, address);
    });
  }

  async setDefaultForUser(userId: string, addressId: string): Promise<Address> {
    return this.updateForUser(userId, addressId, { isDefault: true });
  }

  async removeForUser(
    userId: string,
    addressId: string,
  ): Promise<{ message: string }> {
    return this.dataSource.transaction(async (manager) => {
      const address = await manager.findOne(Address, {
        where: { id: addressId, user: { id: userId } },
      });

      if (!address) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'ADDRESS_NOT_FOUND',
          message: 'Không tìm thấy địa chỉ giao hàng',
        });
      }

      const wasDefault = address.isDefault;
      await manager.remove(Address, address);

      if (wasDefault) {
        const nextAddress = await manager.findOne(Address, {
          where: { user: { id: userId } },
          order: { createdAt: 'DESC' },
        });
        if (nextAddress) {
          nextAddress.isDefault = true;
          await manager.save(Address, nextAddress);
        }
      }

      return { message: 'Đã xóa địa chỉ giao hàng' };
    });
  }
}
