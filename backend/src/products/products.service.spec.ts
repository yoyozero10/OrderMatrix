import { NotFoundException, BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ProductsService } from './products.service';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { OptionType } from './entities/option-type.entity';
import { OptionValue } from './entities/option-value.entity';
import { VariantOptionValue } from './entities/variant-option-value.entity';
import { Category } from '../categories/entities/category.entity';

describe('ProductsService', () => {
  let service: ProductsService;

  const mockProduct = {
    id: 'prod-1',
    name: 'iPhone 16 Pro Max',
    description: 'Điện thoại Apple',
    basePrice: 34990000,
    status: 'active',
    category: { id: 'cat-1', name: 'Điện thoại', description: 'iPhone chính hãng' },
    images: [
      {
        id: 'img-1',
        imageUrl: 'https://example.com/img.jpg',
        isPrimary: true,
        displayOrder: 0,
      },
    ],
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  const mockCategory = { id: 'cat-1', name: 'Điện thoại' };

  const productRepositoryMock = {
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
    update: jest.fn(),
  };

  const productImageRepositoryMock = {
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };

  const variantRepositoryMock = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const optionTypeRepositoryMock = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const optionValueRepositoryMock = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const variantOptionValueRepositoryMock = {
    create: jest.fn(),
    save: jest.fn(),
  };

  const categoryRepositoryMock = {
    findOne: jest.fn(),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: getRepositoryToken(Product), useValue: productRepositoryMock },
        { provide: getRepositoryToken(ProductImage), useValue: productImageRepositoryMock },
        { provide: getRepositoryToken(ProductVariant), useValue: variantRepositoryMock },
        { provide: getRepositoryToken(OptionType), useValue: optionTypeRepositoryMock },
        { provide: getRepositoryToken(OptionValue), useValue: optionValueRepositoryMock },
        {
          provide: getRepositoryToken(VariantOptionValue),
          useValue: variantOptionValueRepositoryMock,
        },
        { provide: getRepositoryToken(Category), useValue: categoryRepositoryMock },
        { provide: DataSource, useValue: dataSourceMock },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
    variantRepositoryMock.find.mockResolvedValue([]);
  });

  // ============================================================
  // findAll
  // ============================================================
  describe('findAll', () => {
    it('trả về danh sách sản phẩm cùng colors, totalStock, variantCount và meta phân trang', async () => {
      const mockQb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(1),
        getMany: jest.fn().mockResolvedValue([mockProduct]),
      };
      productRepositoryMock.createQueryBuilder.mockReturnValue(mockQb);
      variantRepositoryMock.find.mockResolvedValue([
        {
          id: 'v-1',
          sku: 'IP16PM-DES-256',
          price: 34990000,
          stock: 15,
          status: 'active',
          product: { id: 'prod-1' },
          optionValues: [
            {
              optionValue: {
                id: 'ov-des',
                value: 'Desert Titanium',
                colorCode: '#C3A68F',
                displayOrder: 1,
                optionType: { id: 'ot-color', name: 'Màu sắc', displayOrder: 1 },
              },
            },
          ],
        },
        {
          id: 'v-2',
          sku: 'IP16PM-BLK-512',
          price: 40990000,
          stock: 5,
          status: 'active',
          product: { id: 'prod-1' },
          optionValues: [
            {
              optionValue: {
                id: 'ov-blk',
                value: 'Black Titanium',
                colorCode: '#1D1D1F',
                displayOrder: 2,
                optionType: { id: 'ot-color', name: 'Màu sắc', displayOrder: 1 },
              },
            },
          ],
        },
      ]);

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toMatchObject({
        id: 'prod-1',
        name: 'iPhone 16 Pro Max',
        basePrice: 34990000,
        maxPrice: 40990000,
        stock: 20,
        variantCount: 2,
        colors: ['#C3A68F', '#1D1D1F'],
      });
      expect(result.meta).toEqual({ total: 1, page: 1, limit: 10, totalPages: 1 });
    });
  });

  // ============================================================
  // findOne
  // ============================================================
  describe('findOne', () => {
    it('trả về sản phẩm kèm variant.imageUrl và suy ra ảnh màu riêng theo sản phẩm', async () => {
      productRepositoryMock.findOne.mockResolvedValue(mockProduct);
      variantRepositoryMock.find.mockResolvedValue([
        {
          id: 'v-1',
          sku: 'IP16PM-DES-256',
          price: 34990000,
          stock: 10,
          status: 'active',
          imageUrl: 'https://example.com/desert.jpg',
          optionValues: [
            {
              optionValue: {
                id: 'ov-des',
                value: 'Desert Titanium',
                colorCode: '#C3A68F',
                imageUrl: null,
                displayOrder: 1,
                optionType: { id: 'ot-color', name: 'Màu sắc', displayOrder: 1 },
              },
            },
          ],
        },
      ]);

      const result = await service.findOne('prod-1');

      expect(result.id).toBe('prod-1');
      expect(result.stock).toBe(10);
      expect(result.variants[0].imageUrl).toBe('https://example.com/desert.jpg');
      expect(result.options[0].values[0].imageUrl).toBe('https://example.com/desert.jpg');
      expect(variantRepositoryMock.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { product: { id: 'prod-1' }, status: 'active' },
        }),
      );
    });

    it('ném NotFoundException khi sản phẩm không tồn tại', async () => {
      productRepositoryMock.findOne.mockResolvedValue(null);

      await expect(service.findOne('invalid-id')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ============================================================
  // createProduct
  // ============================================================
  describe('createProduct', () => {
    it('tạo sản phẩm thành công khi category tồn tại', async () => {
      categoryRepositoryMock.findOne.mockResolvedValue(mockCategory);
      productRepositoryMock.create.mockReturnValue({ ...mockProduct });
      productRepositoryMock.save.mockResolvedValue({ id: 'prod-1' });
      productRepositoryMock.findOne.mockResolvedValue(mockProduct);

      const result = await service.createProduct({
        name: 'iPhone 16 Pro Max',
        description: 'Điện thoại Apple',
        categoryId: 'cat-1',
      });

      expect(result.id).toBe('prod-1');
      expect(categoryRepositoryMock.findOne).toHaveBeenCalledWith({ where: { id: 'cat-1' } });
    });

    it('ném BadRequestException khi category không tồn tại', async () => {
      categoryRepositoryMock.findOne.mockResolvedValue(null);

      await expect(
        service.createProduct({
          name: 'Test',
          description: 'Desc',
          categoryId: 'nonexistent-cat',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ============================================================
  // updateProduct
  // ============================================================
  describe('updateProduct', () => {
    it('cập nhật sản phẩm thành công', async () => {
      const updatedProduct = { ...mockProduct, name: 'iPhone 16 Pro' };
      productRepositoryMock.findOne
        .mockResolvedValueOnce(mockProduct)
        .mockResolvedValueOnce(updatedProduct);
      productRepositoryMock.save.mockResolvedValue(updatedProduct);

      const result = await service.updateProduct('prod-1', { name: 'iPhone 16 Pro' });

      expect(result.name).toBe('iPhone 16 Pro');
      expect(productRepositoryMock.save).toHaveBeenCalled();
    });

    it('ném NotFoundException khi sản phẩm không tồn tại', async () => {
      productRepositoryMock.findOne.mockResolvedValue(null);

      await expect(
        service.updateProduct('invalid-id', { name: 'New Name' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ============================================================
  // updateVariant
  // ============================================================
  describe('updateVariant', () => {
    it('cập nhật imageUrl, giá và tính lại basePrice', async () => {
      const existingVariant = {
        id: 'v-1',
        sku: 'IP16PM-DES-256',
        price: 34990000,
        stock: 10,
        status: 'active',
        imageUrl: null,
      };
      variantRepositoryMock.findOne.mockResolvedValueOnce(existingVariant);
      variantRepositoryMock.save.mockResolvedValue({
        ...existingVariant,
        price: 33990000,
        imageUrl: 'https://example.com/new.jpg',
      });
      variantRepositoryMock.createQueryBuilder.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ minPrice: '33990000' }),
      });
      productRepositoryMock.findOne.mockResolvedValue(mockProduct);

      await service.updateVariant('prod-1', 'v-1', {
        price: 33990000,
        imageUrl: 'https://example.com/new.jpg',
      });

      expect(variantRepositoryMock.save).toHaveBeenCalledWith(
        expect.objectContaining({
          price: 33990000,
          imageUrl: 'https://example.com/new.jpg',
        }),
      );
      expect(productRepositoryMock.update).toHaveBeenCalledWith(
        { id: 'prod-1' },
        { basePrice: 33990000 },
      );
    });

    it('ném BadRequestException nếu đổi sang mã SKU đã tồn tại', async () => {
      variantRepositoryMock.findOne
        .mockResolvedValueOnce({ id: 'v-1', sku: 'OLD-SKU' })
        .mockResolvedValueOnce({ id: 'v-2', sku: 'DUP-SKU' });

      await expect(
        service.updateVariant('prod-1', 'v-1', { sku: 'DUP-SKU' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  // ============================================================
  // removeProduct
  // ============================================================
  describe('removeProduct', () => {
    it('xóa sản phẩm thành công', async () => {
      productRepositoryMock.findOne.mockResolvedValue(mockProduct);
      productRepositoryMock.remove.mockResolvedValue(undefined);

      const result = await service.removeProduct('prod-1');

      expect(result).toEqual({ message: 'Xóa sản phẩm thành công' });
      expect(productRepositoryMock.remove).toHaveBeenCalledWith(mockProduct);
    });

    it('ném NotFoundException khi sản phẩm không tồn tại', async () => {
      productRepositoryMock.findOne.mockResolvedValue(null);

      await expect(service.removeProduct('invalid-id')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
