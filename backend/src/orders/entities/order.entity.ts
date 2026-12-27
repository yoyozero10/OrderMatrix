import { Entity, Column, ManyToOne, OneToMany, Index } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { OrderItem } from './order-item.entity';

@Entity('orders')
@Index(['orderStatus'])
@Index(['createdAt'])
@Index(['user', 'idempotencyKey'], { unique: true })
export class Order extends BaseEntity {
  @Column({ unique: true })
  orderCode: string;

  @ManyToOne(() => User)
  user: User;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: OrderItem[];

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  subtotalAmount: number;

  @Column('decimal', { precision: 14, scale: 2 })
  totalAmount: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  couponCodeSnapshot?: string | null;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  discountAmount: number;

  @Column({
    type: 'enum',
    enum: ['standard', 'express'],
    default: 'standard',
  })
  shippingMethod: string;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  shippingFee: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  shippingCarrier?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  trackingCode?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note?: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  idempotencyKey?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  returnReason?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  returnRequestedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  refundedAt?: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  returnRejectionNote?: string | null;

  @Column('json')
  shippingAddress: object;

  @Column({ type: 'enum', enum: ['COD', 'MOCK', 'SEPAY'] })
  paymentMethod: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  paymentReference?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  paidAt?: Date | null;

  @Column({
    type: 'enum',
    enum: ['pending', 'paid', 'refunded', 'failed'],
    default: 'pending',
  })
  paymentStatus: string;

  @Column({
    type: 'enum',
    enum: [
      'pending',
      'processing',
      'shipping',
      'completed',
      'return_requested',
      'refunded',
      'cancelled',
    ],
    default: 'pending',
  })
  orderStatus: string;
}
