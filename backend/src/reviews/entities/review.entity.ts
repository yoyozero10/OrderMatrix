import { Entity, Column, ManyToOne, Index } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity';
import { Product } from '../../products/entities/product.entity';
import { User } from '../../users/entities/user.entity';

@Entity('product_reviews')
@Index(['product', 'user'], { unique: true })
@Index(['product', 'createdAt'])
export class Review extends BaseEntity {
  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  product: Product;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user: User;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text' })
  comment: string;

  @Column({ default: true })
  isVerifiedPurchase: boolean;

  @Column({ type: 'varchar', length: 200, nullable: true })
  variantLabel?: string | null;
}
