import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryLog } from './entities/inventory-log.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { InventoryService } from './inventory.service';
import { AdminInventoryController } from './admin-inventory.controller';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryLog, ProductVariant])],
  providers: [InventoryService],
  controllers: [AdminInventoryController],
  exports: [InventoryService, TypeOrmModule],
})
export class InventoryModule {}
