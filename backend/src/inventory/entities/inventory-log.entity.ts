import { Entity, Column, ManyToOne, Index } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';
import { User } from '../../users/entities/user.entity';

export type InventoryChangeType =
  | 'order_deduct'
  | 'order_cancel_restore'
  | 'order_refund_restore'
  | 'admin_adjust'
  | 'restock';

@Entity('inventory_logs')
@Index(['createdAt'])
@Index(['skuSnapshot'])
@Index(['changeType'])
export class InventoryLog extends BaseEntity {
  @ManyToOne(() => ProductVariant, { onDelete: 'SET NULL', nullable: true })
  variant?: ProductVariant | null;

  @Column({ type: 'varchar', length: 255 })
  productNameSnapshot: string;

  @Column({ type: 'varchar', length: 100 })
  skuSnapshot: string;

  @Column({
    type: 'enum',
    enum: [
      'order_deduct',
      'order_cancel_restore',
      'order_refund_restore',
      'admin_adjust',
      'restock',
    ],
  })
  changeType: InventoryChangeType;

  @Column({ type: 'int' })
  quantityDelta: number;

  @Column({ type: 'int' })
  previousStock: number;

  @Column({ type: 'int' })
  newStock: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  referenceCode?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note?: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  actor?: User | null;
}
