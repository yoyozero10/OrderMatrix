import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { Product } from '../products/entities/product.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { User } from '../users/entities/user.entity';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private reviewRepository: Repository<Review>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(OrderItem)
    private orderItemRepository: Repository<OrderItem>,
  ) {}

  async getProductReviews(productId: string) {
    const product = await this.productRepository.findOne({
      where: { id: productId },
      select: ['id'],
    });
    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    const reviews = await this.reviewRepository.find({
      where: { product: { id: productId } },
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let ratingSum = 0;

    for (const r of reviews) {
      const clamped = Math.min(5, Math.max(1, Number(r.rating) || 5));
      distribution[clamped] += 1;
      ratingSum += clamped;
    }

    const totalReviews = reviews.length;
    const averageRating =
      totalReviews > 0 ? Math.round((ratingSum / totalReviews) * 10) / 10 : 0;

    return {
      averageRating,
      totalReviews,
      distribution,
      reviews: reviews.map((r) => this.formatReview(r)),
    };
  }

  async getEligibility(userId: string, productId: string) {
    const [purchasedItem, existingReview] = await Promise.all([
      this.findVerifiedPurchaseItem(userId, productId),
      this.reviewRepository.findOne({
        where: { user: { id: userId }, product: { id: productId } },
        relations: ['user'],
      }),
    ]);

    const hasPurchased = Boolean(purchasedItem);
    return {
      hasPurchased,
      hasReviewed: Boolean(existingReview),
      canReview: hasPurchased,
      existingReview: existingReview ? this.formatReview(existingReview) : null,
    };
  }

  async createOrUpdateReview(
    userId: string,
    productId: string,
    dto: CreateReviewDto,
  ) {
    const product = await this.productRepository.findOne({
      where: { id: productId },
      select: ['id', 'name'],
    });
    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    const purchasedItem = await this.findVerifiedPurchaseItem(userId, productId);
    if (!purchasedItem) {
      throw new ForbiddenException({
        statusCode: 403,
        errorCode: 'REVIEW_PURCHASE_REQUIRED',
        message:
          'Chỉ khách hàng đã mua và hoàn tất đơn hàng chứa sản phẩm này mới có thể đánh giá',
      });
    }

    const variantLabel = purchasedItem.variantSnapshot
      ? Object.values(purchasedItem.variantSnapshot).filter(Boolean).join(' · ')
      : purchasedItem.skuSnapshot || null;

    let review = await this.reviewRepository.findOne({
      where: { user: { id: userId }, product: { id: productId } },
      relations: ['user'],
    });

    if (review) {
      review.rating = dto.rating;
      review.comment = dto.comment.trim();
      review.isVerifiedPurchase = true;
      if (variantLabel) {
        review.variantLabel = variantLabel;
      }
    } else {
      review = this.reviewRepository.create({
        product: { id: productId } as Product,
        user: { id: userId } as User,
        rating: dto.rating,
        comment: dto.comment.trim(),
        isVerifiedPurchase: true,
        variantLabel,
      });
    }

    const saved = await this.reviewRepository.save(review);
    const reloaded = await this.reviewRepository.findOne({
      where: { id: saved.id },
      relations: ['user'],
    });

    return this.formatReview(reloaded ?? saved);
  }

  async deleteReview(
    userId: string,
    reviewId: string,
    isAdmin = false,
  ): Promise<{ message: string }> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
      relations: ['user'],
    });

    if (!review) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'REVIEW_NOT_FOUND',
        message: 'Không tìm thấy đánh giá',
      });
    }

    if (!isAdmin && review.user?.id !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        errorCode: 'REVIEW_FORBIDDEN',
        message: 'Bạn không có quyền xóa đánh giá này',
      });
    }

    await this.reviewRepository.remove(review);
    return { message: 'Đã xóa đánh giá' };
  }

  private async findVerifiedPurchaseItem(
    userId: string,
    productId: string,
  ): Promise<OrderItem | null> {
    return this.orderItemRepository
      .createQueryBuilder('item')
      .innerJoin('item.order', 'order')
      .innerJoin('order.user', 'user')
      .innerJoin('item.variant', 'variant')
      .innerJoin('variant.product', 'product')
      .where('user.id = :userId', { userId })
      .andWhere('product.id = :productId', { productId })
      .andWhere('order.orderStatus = :status', { status: 'completed' })
      .orderBy('order.createdAt', 'DESC')
      .getOne();
  }

  private formatReview(review: Review) {
    return {
      id: review.id,
      rating: Number(review.rating),
      comment: review.comment,
      isVerifiedPurchase: Boolean(review.isVerifiedPurchase),
      variantLabel: review.variantLabel ?? null,
      user: review.user
        ? {
            id: review.user.id,
            fullName: review.user.fullName,
            avatar: review.user.avatar ?? null,
          }
        : null,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }
}
