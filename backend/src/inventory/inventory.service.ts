import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  InventoryChangeType,
  InventoryLog,
} from './entities/inventory-log.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { User } from '../users/entities/user.entity';
import { AdjustStockDto } from './dto/adjust-stock.dto';

export interface RecordInventoryLogParams {
  variantId?: string | null;
  productNameSnapshot: string;
  skuSnapshot: string;
  changeType: InventoryChangeType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  referenceCode?: string | null;
  note?: string | null;
  actorId?: string | null;
}

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(InventoryLog)
    private inventoryLogRepository: Repository<InventoryLog>,
    @InjectRepository(ProductVariant)
    private variantRepository: Repository<ProductVariant>,
    private dataSource: DataSource,
  ) {}

  async recordLog(
    manager: EntityManager,
    params: RecordInventoryLogParams,
  ): Promise<InventoryLog> {
    const log = manager.create(InventoryLog, {
      variant: params.variantId
        ? ({ id: params.variantId } as ProductVariant)
        : null,
      productNameSnapshot: params.productNameSnapshot,
      skuSnapshot: params.skuSnapshot,
      changeType: params.changeType,
      quantityDelta: params.quantityDelta,
      previousStock: params.previousStock,
      newStock: params.newStock,
      referenceCode: params.referenceCode ?? null,
      note: params.note ?? null,
      actor: params.actorId ? ({ id: params.actorId } as User) : null,
    });
    return manager.save(InventoryLog, log);
  }

  async getLogs(query: {
    page?: number;
    limit?: number;
    sku?: string;
    changeType?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const qb = this.inventoryLogRepository
      .createQueryBuilder('log')
      .leftJoin('log.actor', 'actor')
      .addSelect(['actor.id', 'actor.fullName', 'actor.email'])
      .orderBy('log.createdAt', 'DESC');

    if (query.sku?.trim()) {
      qb.andWhere(
        '(log.skuSnapshot LIKE :sku OR log.productNameSnapshot LIKE :sku OR log.referenceCode LIKE :sku)',
        { sku: `%${query.sku.trim()}%` },
      );
    }

    if (query.changeType?.trim()) {
      qb.andWhere('log.changeType = :changeType', {
        changeType: query.changeType.trim(),
      });
    }

    const total = await qb.getCount();
    const rows = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      data: rows.map((row) => ({
        id: row.id,
        productNameSnapshot: row.productNameSnapshot,
        skuSnapshot: row.skuSnapshot,
        changeType: row.changeType,
        quantityDelta: row.quantityDelta,
        previousStock: row.previousStock,
        newStock: row.newStock,
        referenceCode: row.referenceCode ?? null,
        note: row.note ?? null,
        actor: row.actor
          ? {
              id: row.actor.id,
              fullName: row.actor.fullName,
              email: row.actor.email,
            }
          : null,
        createdAt: row.createdAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getLowStockVariants(threshold = 5) {
    const maxThreshold = Math.max(0, Number(threshold) || 5);
    const variants = await this.variantRepository
      .createQueryBuilder('variant')
      .innerJoinAndSelect('variant.product', 'product')
      .leftJoinAndSelect('variant.optionValues', 'vov')
      .leftJoinAndSelect('vov.optionValue', 'ov')
      .leftJoinAndSelect('ov.optionType', 'ot')
      .where('variant.status = :vStatus', { vStatus: 'active' })
      .andWhere('product.status = :pStatus', { pStatus: 'active' })
      .andWhere('variant.stock <= :threshold', { threshold: maxThreshold })
      .orderBy('variant.stock', 'ASC')
      .addOrderBy('product.name', 'ASC')
      .getMany();

    return variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      price: Number(v.price),
      stock: v.stock,
      status: v.status,
      imageUrl: v.imageUrl ?? null,
      product: v.product
        ? { id: v.product.id, name: v.product.name }
        : null,
      optionValues: (v.optionValues ?? []).map((vov) => ({
        optionType: vov.optionValue?.optionType?.name ?? '',
        value: vov.optionValue?.value ?? '',
      })),
    }));
  }

  async adjustStock(
    variantId: string,
    adminId: string,
    dto: AdjustStockDto,
  ) {
    if (dto.quantityDelta === 0) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'INVENTORY_ZERO_DELTA',
        message: 'Số lượng điều chỉnh phải khác 0',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const variant = await manager.findOne(ProductVariant, {
        where: { id: variantId },
        relations: ['product'],
        lock: { mode: 'pessimistic_write' },
      });

      if (!variant) {
        throw new NotFoundException({
          statusCode: 404,
          errorCode: 'VARIANT_NOT_FOUND',
          message: 'Không tìm thấy biến thể SKU',
        });
      }

      const previousStock = Number(variant.stock ?? 0);
      const newStock = previousStock + dto.quantityDelta;

      if (newStock < 0) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'INVENTORY_NEGATIVE_STOCK',
          message: `Tồn kho hiện tại là ${previousStock}, không thể giảm ${Math.abs(dto.quantityDelta)}`,
        });
      }

      variant.stock = newStock;
      await manager.save(ProductVariant, variant);

      const changeType: InventoryChangeType =
        dto.quantityDelta > 0 ? 'restock' : 'admin_adjust';

      const log = await this.recordLog(manager, {
        variantId: variant.id,
        productNameSnapshot: variant.product?.name ?? 'Sản phẩm',
        skuSnapshot: variant.sku,
        changeType,
        quantityDelta: dto.quantityDelta,
        previousStock,
        newStock,
        note:
          dto.note?.trim() ||
          (dto.quantityDelta > 0
            ? `Admin nhập kho +${dto.quantityDelta}`
            : `Admin điều chỉnh giảm ${dto.quantityDelta}`),
        actorId: adminId,
      });

      return {
        variant: {
          id: variant.id,
          sku: variant.sku,
          stock: variant.stock,
        },
        log,
      };
    });
  }
}
