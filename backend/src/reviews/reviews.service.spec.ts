import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ReviewsService } from './reviews.service';
import { Review } from './entities/review.entity';
import { Product } from '../products/entities/product.entity';
import { OrderItem } from '../orders/entities/order-item.entity';

describe('ReviewsService', () => {
  let service: ReviewsService;

  const reviewRepositoryMock = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(),
    remove: jest.fn(),
  };

  const productRepositoryMock = {
    findOne: jest.fn(),
  };

  const orderItemRepositoryMock = {
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: getRepositoryToken(Review), useValue: reviewRepositoryMock },
        { provide: getRepositoryToken(Product), useValue: productRepositoryMock },
        { provide: getRepositoryToken(OrderItem), useValue: orderItemRepositoryMock },
      ],
    }).compile();

    service = module.get<ReviewsService>(ReviewsService);
    jest.clearAllMocks();
  });

  const mockPurchaseLookup = (item: any) => {
    orderItemRepositoryMock.createQueryBuilder.mockReturnValue({
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(item),
    });
  };

  it('computes averageRating and star distribution cleanly', async () => {
    productRepositoryMock.findOne.mockResolvedValue({ id: 'prod-1' });
    reviewRepositoryMock.find.mockResolvedValue([
      { id: 'r-1', rating: 5, comment: 'Tuyệt vời', isVerifiedPurchase: true, user: { id: 'u1', fullName: 'A' } },
      { id: 'r-2', rating: 4, comment: 'Rất tốt', isVerifiedPurchase: true, user: { id: 'u2', fullName: 'B' } },
    ]);

    const res = await service.getProductReviews('prod-1');

    expect(res.totalReviews).toBe(2);
    expect(res.averageRating).toBe(4.5);
    expect(res.distribution).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
  });

  it('blocks review submission when user has NOT completed an order for the product', async () => {
    productRepositoryMock.findOne.mockResolvedValue({ id: 'prod-1', name: 'iPhone 16 Pro Max' });
    mockPurchaseLookup(null);

    await expect(
      service.createOrUpdateReview('user-1', 'prod-1', { rating: 5, comment: 'Nice' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a Verified Purchase review with variantLabel snapshot when eligible', async () => {
    productRepositoryMock.findOne.mockResolvedValue({ id: 'prod-1', name: 'iPhone 16 Pro Max' });
    mockPurchaseLookup({
      skuSnapshot: 'IP16PM-DES-256',
      variantSnapshot: { 'Màu sắc': 'Desert Titanium', 'Dung lượng': '256GB' },
    });
    reviewRepositoryMock.findOne
      .mockResolvedValueOnce(null) // no existing review
      .mockResolvedValueOnce({
        id: 'rev-1',
        rating: 5,
        comment: 'Máy quá đẹp',
        isVerifiedPurchase: true,
        variantLabel: 'Desert Titanium · 256GB',
        user: { id: 'user-1', fullName: 'Khách hàng' },
      });
    reviewRepositoryMock.save.mockResolvedValue({ id: 'rev-1' });

    const result = await service.createOrUpdateReview('user-1', 'prod-1', {
      rating: 5,
      comment: 'Máy quá đẹp',
    });

    expect(result.isVerifiedPurchase).toBe(true);
    expect(result.variantLabel).toBe('Desert Titanium · 256GB');
  });

  it('forbids deleting another user review when not admin', async () => {
    reviewRepositoryMock.findOne.mockResolvedValue({
      id: 'rev-1',
      user: { id: 'other-user' },
    });

    await expect(service.deleteReview('user-1', 'rev-1', false)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('throws NotFoundException when product does not exist', async () => {
    productRepositoryMock.findOne.mockResolvedValue(null);

    await expect(service.getProductReviews('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
