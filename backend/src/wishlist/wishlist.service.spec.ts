import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WishlistService } from './wishlist.service';
import { WishlistItem } from './entities/wishlist-item.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Review } from '../reviews/entities/review.entity';

describe('WishlistService', () => {
  let service: WishlistService;

  const wishlistRepositoryMock = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(),
    remove: jest.fn(),
  };

  const productRepositoryMock = {
    findOne: jest.fn(),
  };

  const variantRepositoryMock = {
    find: jest.fn(),
  };

  const reviewRepositoryMock = {
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WishlistService,
        { provide: getRepositoryToken(WishlistItem), useValue: wishlistRepositoryMock },
        { provide: getRepositoryToken(Product), useValue: productRepositoryMock },
        { provide: getRepositoryToken(ProductVariant), useValue: variantRepositoryMock },
        { provide: getRepositoryToken(Review), useValue: reviewRepositoryMock },
      ],
    }).compile();

    service = module.get<WishlistService>(WishlistService);
    jest.clearAllMocks();
  });

  it('adds product to wishlist when not yet saved and removes when already saved', async () => {
    productRepositoryMock.findOne.mockResolvedValue({ id: 'prod-1' });
    wishlistRepositoryMock.findOne.mockResolvedValueOnce(null);
    wishlistRepositoryMock.save.mockResolvedValue({ id: 'w-1' });

    const added = await service.toggleWishlist('user-1', 'prod-1');
    expect(added).toEqual({ wishlisted: true, productId: 'prod-1' });

    wishlistRepositoryMock.findOne.mockResolvedValueOnce({ id: 'w-1' });
    wishlistRepositoryMock.remove.mockResolvedValue(undefined);

    const removed = await service.toggleWishlist('user-1', 'prod-1');
    expect(removed).toEqual({ wishlisted: false, productId: 'prod-1' });
  });

  it('throws NotFoundException if toggling a nonexistent product', async () => {
    productRepositoryMock.findOne.mockResolvedValue(null);

    await expect(service.toggleWishlist('user-1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
