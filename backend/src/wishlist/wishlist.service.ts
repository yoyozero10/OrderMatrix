import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { WishlistItem } from './entities/wishlist-item.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Review } from '../reviews/entities/review.entity';
import { User } from '../users/entities/user.entity';

@Injectable()
export class WishlistService {
  constructor(
    @InjectRepository(WishlistItem)
    private wishlistRepository: Repository<WishlistItem>,
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(ProductVariant)
    private variantRepository: Repository<ProductVariant>,
    @InjectRepository(Review)
    private reviewRepository: Repository<Review>,
  ) {}

  async getMyWishlistIds(userId: string): Promise<{ productIds: string[] }> {
    const rows = await this.wishlistRepository.find({
      where: { user: { id: userId } },
      relations: ['product'],
      order: { createdAt: 'DESC' },
    });
    return {
      productIds: rows.map((r) => r.product?.id).filter(Boolean) as string[],
    };
  }

  async getMyWishlist(userId: string) {
    const items = await this.wishlistRepository.find({
      where: { user: { id: userId } },
      relations: ['product', 'product.category', 'product.images'],
      order: { createdAt: 'DESC' },
    });

    const products = items
      .map((item) => ({ item, product: item.product }))
      .filter((entry) => Boolean(entry.product));

    const productIds = products.map((e) => e.product.id);
    const variantsByProduct = new Map<string, ProductVariant[]>();
    const ratingsByProduct = new Map<string, { averageRating: number; reviewCount: number }>();

    if (productIds.length > 0) {
      const [variants, ratingRows] = await Promise.all([
        this.variantRepository.find({
          where: { product: { id: In(productIds) }, status: 'active' },
          relations: [
            'product',
            'optionValues',
            'optionValues.optionValue',
          ],
          order: { createdAt: 'ASC' },
        }),
        this.reviewRepository
          .createQueryBuilder('review')
          .select('review.productId', 'productId')
          .addSelect('AVG(review.rating)', 'avgRating')
          .addSelect('COUNT(review.id)', 'reviewCount')
          .where('review.productId IN (:...productIds)', { productIds })
          .groupBy('review.productId')
          .getRawMany(),
      ]);

      for (const variant of variants ?? []) {
        const pid = variant.product?.id;
        if (!pid) continue;
        if (!variantsByProduct.has(pid)) variantsByProduct.set(pid, []);
        variantsByProduct.get(pid)!.push(variant);
      }

      for (const row of ratingRows ?? []) {
        ratingsByProduct.set(row.productId, {
          averageRating: Math.round(Number(row.avgRating || 0) * 10) / 10,
          reviewCount: Number(row.reviewCount || 0),
        });
      }
    }

    return products.map(({ item, product }) => {
      const activeVariants = variantsByProduct.get(product.id) ?? [];
      const prices = activeVariants.map((v) => Number(v.price)).filter((p) => p > 0);
      const minPrice = prices.length > 0 ? Math.min(...prices) : Number(product.basePrice);
      const maxPrice = prices.length > 0 ? Math.max(...prices) : minPrice;
      const totalStock = activeVariants.reduce((sum, v) => sum + Number(v.stock ?? 0), 0);

      const swatchMap = new Map<
        string,
        { name: string; colorCode: string; imageUrl: string | null }
      >();
      for (const v of activeVariants) {
        const variantImg = v.imageUrl || null;
        for (const vov of v.optionValues ?? []) {
          const ov = vov.optionValue;
          if (ov?.colorCode) {
            const existing = swatchMap.get(ov.id);
            if (!existing) {
              swatchMap.set(ov.id, {
                name: ov.value,
                colorCode: ov.colorCode,
                imageUrl: variantImg,
              });
            } else if (!existing.imageUrl && variantImg) {
              existing.imageUrl = variantImg;
            }
          }
        }
      }

      const colorSwatches = Array.from(swatchMap.values());
      const primaryImage =
        product.images?.find((img) => img.isPrimary)?.imageUrl ||
        product.images?.[0]?.imageUrl ||
        null;
      const ratingStats = ratingsByProduct.get(product.id);

      return {
        id: product.id,
        name: product.name,
        description: product.description,
        basePrice: minPrice,
        maxPrice,
        stock: totalStock,
        variantCount: activeVariants.length,
        status: product.status,
        category: product.category
          ? { id: product.category.id, name: product.category.name }
          : null,
        primaryImage,
        colors: colorSwatches.map((s) => s.colorCode),
        colorSwatches,
        averageRating: ratingStats?.averageRating ?? 0,
        reviewCount: ratingStats?.reviewCount ?? 0,
        addedAt: item.createdAt,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
      };
    });
  }

  async toggleWishlist(
    userId: string,
    productId: string,
  ): Promise<{ wishlisted: boolean; productId: string }> {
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

    const existing = await this.wishlistRepository.findOne({
      where: { user: { id: userId }, product: { id: productId } },
    });

    if (existing) {
      await this.wishlistRepository.remove(existing);
      return { wishlisted: false, productId };
    }

    const created = this.wishlistRepository.create({
      user: { id: userId } as User,
      product: { id: productId } as Product,
    });
    await this.wishlistRepository.save(created);
    return { wishlisted: true, productId };
  }

  async removeFromWishlist(
    userId: string,
    productId: string,
  ): Promise<{ message: string }> {
    const existing = await this.wishlistRepository.findOne({
      where: { user: { id: userId }, product: { id: productId } },
    });
    if (existing) {
      await this.wishlistRepository.remove(existing);
    }
    return { message: 'Đã xóa khỏi danh sách yêu thích' };
  }
}
