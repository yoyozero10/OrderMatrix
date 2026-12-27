import { Entity, Column, Index, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';
import { Order } from '../../orders/entities/order.entity';

export type PaymentTransactionStatus =
  | 'matched'
  | 'ignored'
  | 'underpaid'
  | 'already_paid'
  | 'order_not_found'
  | 'order_cancelled';

@Entity('payment_transactions')
@Index(['provider', 'externalTransactionId'], { unique: true })
@Index(['orderCodeMatched'])
export class PaymentTransaction extends BaseEntity {
  @Column({ type: 'varchar', length: 30, default: 'sepay' })
  provider: string;

  @Column({ type: 'varchar', length: 100 })
  externalTransactionId: string;

  @ManyToOne(() => Order, { nullable: true, onDelete: 'SET NULL' })
  order?: Order | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  orderCodeMatched?: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  gateway?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  accountNumber?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  referenceCode?: string | null;

  @Column({ type: 'varchar', length: 10, default: 'in' })
  transferType: string;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  transferAmount: number;

  @Column({ type: 'text', nullable: true })
  content?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  transactionDate?: string | null;

  @Column({
    type: 'enum',
    enum: [
      'matched',
      'ignored',
      'underpaid',
      'already_paid',
      'order_not_found',
      'order_cancelled',
    ],
    default: 'ignored',
  })
  status: PaymentTransactionStatus;

  @Column({ type: 'json', nullable: true })
  rawPayload?: Record<string, any> | null;
}
