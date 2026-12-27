import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, DataSource, In } from 'typeorm';
import { Product } from './entities/product.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { OptionType } from './entities/option-type.entity';
import { OptionValue } from './entities/option-value.entity';
import { VariantOptionValue } from './entities/variant-option-value.entity';
import { Category } from '../categories/entities/category.entity';
import { Review } from '../reviews/entities/review.entity';
import { InventoryService } from '../inventory/inventory.service';
import { CatalogCacheService } from '../common/cache/catalog-cache.service';
import {
  GetProductsDto,
  ProductSortBy,
  CreateProductDto,
  UpdateProductDto,
  AddProductImageDto,
} from './dto';
import { GenerateVariantsDto } from './dto/generate-variants.dto';
import { UpdateVariantDto } from './dto/update-variant.dto';

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(ProductImage)
    private productImageRepository: Repository<ProductImage>,
    @InjectRepository(ProductVariant)
    private variantRepository: Repository<ProductVariant>,
    @InjectRepository(OptionType)
    private optionTypeRepository: Repository<OptionType>,
    @InjectRepository(OptionValue)
    private optionValueRepository: Repository<OptionValue>,
    @InjectRepository(VariantOptionValue)
    private variantOptionValueRepository: Repository<VariantOptionValue>,
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
    private dataSource: DataSource,
    @Optional()
    @InjectRepository(Review)
    private reviewRepository?: Repository<Review>,
    @Optional()
    private inventoryService?: InventoryService,
    @Optional()
    private cacheService?: CatalogCacheService,
  ) {}

  /**
   * GET /products/filters
   * Trả về các giá trị bộ lọc khả dụng từ các SKU đang hoạt động
   */
  async getFilterFacets(): Promise<{
    colors: { value: string; colorCode: string }[];
    capacities: string[];
    rams: string[];
    ssds: string[];
    priceRange: { min: number; max: number };
  }> {
    const loader = async () => {
      const activeVariants = await this.variantRepository.find({
        where: { status: 'active' },
        relations: [
          'optionValues',
          'optionValues.optionValue',
          'optionValues.optionValue.optionType',
        ],
      });

      const colorMap = new Map<string, { value: string; colorCode: string; order: number }>();
      const capacitySet = new Set<string>();
      const ramSet = new Set<string>();
      const ssdSet = new Set<string>();
      let minPrice = Number.POSITIVE_INFINITY;
      let maxPrice = 0;

      for (const v of activeVariants ?? []) {
        const price = Number(v.price ?? 0);
        if (price > 0) {
          if (price < minPrice) minPrice = price;
          if (price > maxPrice) maxPrice = price;
        }

        for (const vov of v.optionValues ?? []) {
          const ov = vov.optionValue;
          const typeName = ov?.optionType?.name?.toLowerCase() ?? '';
          if (!ov) continue;

          if (ov.colorCode) {
            if (!colorMap.has(ov.value)) {
              colorMap.set(ov.value, {
                value: ov.value,
                colorCode: ov.colorCode,
                order: ov.displayOrder ?? 0,
              });
            }
          } else if (typeName.includes('dung lượng')) {
            capacitySet.add(ov.value);
          } else if (typeName === 'ram') {
            ramSet.add(ov.value);
          } else if (typeName.includes('ssd') || typeName.includes('ổ cứng')) {
            ssdSet.add(ov.value);
          }
        }
      }

      const sortStorage = (a: string, b: string) => {
        const toGb = (s: string) => {
          const num = parseFloat(s) || 0;
          return s.toUpperCase().includes('TB') ? num * 1024 : num;
        };
        return toGb(a) - toGb(b);
      };

      return {
        colors: Array.from(colorMap.values())
          .sort((a, b) => a.order - b.order)
          .map(({ value, colorCode }) => ({ value, colorCode })),
        capacities: Array.from(capacitySet).sort(sortStorage),
        rams: Array.from(ramSet).sort(sortStorage),
        ssds: Array.from(ssdSet).sort(sortStorage),
        priceRange: {
          min: Number.isFinite(minPrice) ? minPrice : 0,
          max: maxPrice,
        },
      };
    };

    if (this.cacheService) {
      return this.cacheService.getOrSet('catalog:facets', 60, loader);
    }
    return loader();
  }

  /**
   * API 11/37: GET /products [MVP]
   * Lấy danh sách sản phẩm với pagination, search, filter, sort
   */
  async findAll(
    query: GetProductsDto,
    includeInactive = false,
  ): Promise<PaginatedResult<any>> {
    const {
      page = 1,
      limit = 10,
      search,
      categoryId,
      minPrice,
      maxPrice,
      color,
      optionValue,
      inStockOnly,
      sortBy,
    } = query;

    const queryBuilder = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoin('product.images', 'image', 'image.isPrimary = :isPrimary', {
        isPrimary: true,
      })
      .addSelect(['image.id', 'image.imageUrl', 'image.isPrimary']);

    if (!includeInactive) {
      queryBuilder.where('product.status = :status', { status: 'active' });
    } else {
      queryBuilder.where('1 = 1');
    }

    // Search by name or description
    if (search) {
      queryBuilder.andWhere(
        '(product.name LIKE :search OR product.description LIKE :search)',
        { search: `%${search}%` },
      );
    }

    // Filter by category
    if (categoryId) {
      queryBuilder.andWhere('category.id = :categoryId', { categoryId });
    }

    // Filter by price range (using basePrice)
    if (minPrice !== undefined) {
      queryBuilder.andWhere('product.basePrice >= :minPrice', { minPrice });
    }
    if (maxPrice !== undefined) {
      queryBuilder.andWhere('product.basePrice <= :maxPrice', { maxPrice });
    }

    // Faceted Filter: color (matches option_values.value or option_values.colorCode on active variants)
    if (color && color.trim()) {
      queryBuilder.andWhere(
        `EXISTS (
          SELECT 1 FROM product_variants pv_c
          INNER JOIN variant_option_values vov_c ON vov_c.variantId = pv_c.id
          INNER JOIN option_values ov_c ON ov_c.id = vov_c.optionValueId
          WHERE pv_c.productId = product.id
            AND pv_c.status = 'active'
            AND (LOWER(ov_c.value) = LOWER(:filterColor) OR LOWER(ov_c.colorCode) = LOWER(:filterColor))
        )`,
        { filterColor: color.trim() },
      );
    }

    // Faceted Filter: optionValue (comma-separated values like "256GB,16GB")
    if (optionValue && optionValue.trim()) {
      const requestedValues = optionValue
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean);

      if (requestedValues.length > 0) {
        queryBuilder.andWhere(
          `EXISTS (
            SELECT 1 FROM product_variants pv_o
            INNER JOIN variant_option_values vov_o ON vov_o.variantId = pv_o.id
            INNER JOIN option_values ov_o ON ov_o.id = vov_o.optionValueId
            WHERE pv_o.productId = product.id
              AND pv_o.status = 'active'
              AND LOWER(ov_o.value) IN (:...requestedOptionValues)
          )`,
          { requestedOptionValues: requestedValues },
        );
      }
    }

    // Faceted Filter: inStockOnly (at least one active variant with stock > 0)
    if (inStockOnly) {
      queryBuilder.andWhere(
        `EXISTS (
          SELECT 1 FROM product_variants pv_s
          WHERE pv_s.productId = product.id
            AND pv_s.status = 'active'
            AND pv_s.stock > 0
        )`,
      );
    }

    // Sorting
    this.applySorting(queryBuilder, sortBy);

    // Get total count
    const total = await queryBuilder.getCount();

    // Apply pagination
    const skip = (page - 1) * limit;
    queryBuilder.skip(skip).take(limit);

    // Execute query
    const products = await queryBuilder.getMany();

    // Batch-load variants & review rating stats for current page
    const productIds = products.map((p) => p.id);
    const variantsByProduct = new Map<string, ProductVariant[]>();
    const ratingsByProduct = new Map<
      string,
      { averageRating: number; reviewCount: number }
    >();

    if (productIds.length > 0) {
      const variants = await this.variantRepository.find({
        where: includeInactive
          ? { product: { id: In(productIds) } }
          : { product: { id: In(productIds) }, status: 'active' },
        relations: [
          'product',
          'optionValues',
          'optionValues.optionValue',
          'optionValues.optionValue.optionType',
        ],
        order: { createdAt: 'ASC' },
      });

      for (const variant of variants ?? []) {
        const pid = variant.product?.id;
        if (!pid) continue;
        if (!variantsByProduct.has(pid)) {
          variantsByProduct.set(pid, []);
        }
        variantsByProduct.get(pid)!.push(variant);
      }

      if (this.reviewRepository) {
        const ratingRows = await this.reviewRepository
          .createQueryBuilder('review')
          .select('review.productId', 'productId')
          .addSelect('AVG(review.rating)', 'avgRating')
          .addSelect('COUNT(review.id)', 'reviewCount')
          .where('review.productId IN (:...productIds)', { productIds })
          .groupBy('review.productId')
          .getRawMany();

        for (const row of ratingRows ?? []) {
          ratingsByProduct.set(row.productId, {
            averageRating: Math.round(Number(row.avgRating || 0) * 10) / 10,
            reviewCount: Number(row.reviewCount || 0),
          });
        }
      }
    }

    // Format response
    const data = products.map((product) => {
      const productVariants = variantsByProduct.get(product.id) ?? [];
      const activeVariants = productVariants.filter((v) => v.status === 'active');
      const pricePool = activeVariants
        .map((v) => Number(v.price))
        .filter((p) => p > 0);
      const minPriceVal =
        pricePool.length > 0 ? Math.min(...pricePool) : Number(product.basePrice);
      const maxPriceVal =
        pricePool.length > 0 ? Math.max(...pricePool) : minPriceVal;
      const totalStock = activeVariants.reduce(
        (sum, v) => sum + Number(v.stock ?? 0),
        0,
      );

      // Deduplicate color swatches in displayOrder with representative variant imageUrl
      const swatchMap = new Map<
        string,
        { name: string; colorCode: string; imageUrl: string | null; displayOrder: number }
      >();
      for (const variant of activeVariants) {
        const variantImg = variant.imageUrl || null;
        for (const vov of variant.optionValues ?? []) {
          const ov = vov.optionValue;
          if (ov?.colorCode) {
            const existing = swatchMap.get(ov.id);
            if (!existing) {
              swatchMap.set(ov.id, {
                name: ov.value,
                colorCode: ov.colorCode,
                imageUrl: variantImg,
                displayOrder: ov.displayOrder ?? 0,
              });
            } else if (!existing.imageUrl && variantImg) {
              existing.imageUrl = variantImg;
            }
          }
        }
      }

      const colorSwatches = Array.from(swatchMap.values())
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map(({ name, colorCode, imageUrl }) => ({ name, colorCode, imageUrl }));

      const colors = Array.from(new Set(colorSwatches.map((s) => s.colorCode)));
      const ratingStats = ratingsByProduct.get(product.id);

      return {
        id: product.id,
        name: product.name,
        description: product.description,
        basePrice: minPriceVal,
        maxPrice: maxPriceVal,
        stock: totalStock,
        variantCount: productVariants.length,
        status: product.status,
        category: product.category
          ? {
              id: product.category.id,
              name: product.category.name,
            }
          : null,
        primaryImage: product.images?.[0]?.imageUrl || null,
        colors,
        colorSwatches,
        averageRating: ratingStats?.averageRating ?? 0,
        reviewCount: ratingStats?.reviewCount ?? 0,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
      };
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * API 12/37: GET /products/:id [MVP]
   * Lấy chi tiết sản phẩm với options và variants (Shopee-style)
   */
  async findOne(id: string, includeInactive = false): Promise<any> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: ['category', 'images'],
    });

    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    // Load variants với optionValues (storefront chỉ hiển thị variant active)
    const variants = await this.variantRepository.find({
      where: includeInactive
        ? { product: { id } }
        : { product: { id }, status: 'active' },
      relations: [
        'optionValues',
        'optionValues.optionValue',
        'optionValues.optionValue.optionType',
      ],
      order: { createdAt: 'ASC' },
    });

    // Sort images by displayOrder
    const sortedImages =
      product.images?.sort((a, b) => a.displayOrder - b.displayOrder) || [];

    // Build options[] grouped by optionType (per-product imageUrl derived from product's own variants)
    const optionsMap = new Map<
      string,
      {
        id: string;
        name: string;
        displayOrder: number;
        values: Map<string, any>;
      }
    >();

    for (const variant of variants) {
      for (const vov of variant.optionValues ?? []) {
        const ov = vov.optionValue;
        if (!ov || !ov.optionType) continue;

        const typeId = ov.optionType.id;
        if (!optionsMap.has(typeId)) {
          optionsMap.set(typeId, {
            id: typeId,
            name: ov.optionType.name,
            displayOrder: ov.optionType.displayOrder,
            values: new Map(),
          });
        }

        const typeEntry = optionsMap.get(typeId)!;
        const isColorOption = Boolean(ov.colorCode);
        const variantColorImg = isColorOption ? variant.imageUrl ?? null : null;

        if (!typeEntry.values.has(ov.id)) {
          typeEntry.values.set(ov.id, {
            id: ov.id,
            value: ov.value,
            colorCode: ov.colorCode ?? null,
            imageUrl: variantColorImg ?? ov.imageUrl ?? null,
            displayOrder: ov.displayOrder,
          });
        } else if (variantColorImg && !typeEntry.values.get(ov.id).imageUrl) {
          typeEntry.values.get(ov.id).imageUrl = variantColorImg;
        }
      }
    }

    const options = Array.from(optionsMap.values())
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((type) => ({
        id: type.id,
        name: type.name,
        displayOrder: type.displayOrder,
        values: Array.from(type.values.values()).sort(
          (a, b) => a.displayOrder - b.displayOrder,
        ),
      }));

    // Format variants
    const formattedVariants = variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      price: Number(variant.price),
      stock: variant.stock,
      status: variant.status,
      imageUrl: variant.imageUrl ?? null,
      optionValues: [...(variant.optionValues ?? [])]
        .sort(
          (a, b) =>
            (a.optionValue?.optionType?.displayOrder ?? 0) -
            (b.optionValue?.optionType?.displayOrder ?? 0),
        )
        .map((vov) => ({
          optionType: vov.optionValue?.optionType?.name ?? '',
          optionTypeId: vov.optionValue?.optionType?.id ?? '',
          value: vov.optionValue?.value ?? '',
          valueId: vov.optionValue?.id ?? '',
        })),
    }));

    const activeVariants = formattedVariants.filter((v) => v.status === 'active');
    const activePrices = activeVariants.map((v) => v.price).filter((p) => p > 0);
    const minPrice =
      activePrices.length > 0 ? Math.min(...activePrices) : Number(product.basePrice);
    const maxPrice =
      activePrices.length > 0 ? Math.max(...activePrices) : minPrice;
    const totalStock = activeVariants.reduce((sum, v) => sum + v.stock, 0);

    let averageRating = 0;
    let reviewCount = 0;
    if (this.reviewRepository) {
      const ratingRow = await this.reviewRepository
        .createQueryBuilder('review')
        .select('AVG(review.rating)', 'avgRating')
        .addSelect('COUNT(review.id)', 'reviewCount')
        .where('review.productId = :productId', { productId: id })
        .getRawOne();
      averageRating = Math.round(Number(ratingRow?.avgRating || 0) * 10) / 10;
      reviewCount = Number(ratingRow?.reviewCount || 0);
    }

    return {
      id: product.id,
      name: product.name,
      description: product.description,
      basePrice: minPrice,
      maxPrice,
      stock: totalStock,
      averageRating,
      reviewCount,
      status: product.status,
      category: product.category
        ? {
            id: product.category.id,
            name: product.category.name,
            description: product.category.description,
          }
        : null,
      images: sortedImages.map((img) => ({
        id: img.id,
        imageUrl: img.imageUrl,
        isPrimary: img.isPrimary,
        displayOrder: img.displayOrder,
      })),
      options,
      variants: formattedVariants,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }

  private applySorting(
    queryBuilder: SelectQueryBuilder<Product>,
    sortBy?: ProductSortBy,
  ): void {
    switch (sortBy) {
      case ProductSortBy.PRICE_ASC:
        queryBuilder.orderBy('product.basePrice', 'ASC');
        break;
      case ProductSortBy.PRICE_DESC:
        queryBuilder.orderBy('product.basePrice', 'DESC');
        break;
      case ProductSortBy.NAME_ASC:
        queryBuilder.orderBy('product.name', 'ASC');
        break;
      case ProductSortBy.NEWEST:
      default:
        queryBuilder.orderBy('product.createdAt', 'DESC');
        break;
    }
  }

  // =============================================
  // ADMIN METHODS
  // =============================================

  /**
   * API 22/37: POST /admin/products [MVP]
   * Tạo sản phẩm mới (không cần price/stock, chỉ tạo shell)
   */
  async createProduct(dto: CreateProductDto): Promise<any> {
    // Validate category exists
    const category = await this.categoryRepository.findOne({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'CATEGORY_NOT_FOUND',
        message: 'Danh mục không tồn tại',
      });
    }

    const product = this.productRepository.create({
      name: dto.name,
      description: dto.description,
      basePrice: 0,
      status: dto.status || 'active',
      category: { id: dto.categoryId } as Category,
    });

    const savedProduct = await this.productRepository.save(product);
    await this.cacheService?.invalidatePrefix('catalog:');
    return this.findOne(savedProduct.id, true);
  }

  /**
   * API 23/37: PUT /admin/products/:id [MVP]
   * Cập nhật sản phẩm (tên, mô tả, danh mục, status — không cập nhật giá)
   */
  async updateProduct(id: string, dto: UpdateProductDto): Promise<any> {
    const product = await this.productRepository.findOne({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    // Validate category if provided
    if (dto.categoryId) {
      const category = await this.categoryRepository.findOne({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'CATEGORY_NOT_FOUND',
          message: 'Danh mục không tồn tại',
        });
      }
      product.category = { id: dto.categoryId } as Category;
    }

    if (dto.name !== undefined) product.name = dto.name;
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.status !== undefined) product.status = dto.status;

    await this.productRepository.save(product);
    await this.cacheService?.invalidatePrefix('catalog:');
    return this.findOne(id, true);
  }

  /**
   * API 24/37: DELETE /admin/products/:id [MVP]
   * Xóa sản phẩm (hard delete, variants + images cascade)
   */
  async removeProduct(id: string): Promise<any> {
    const product = await this.productRepository.findOne({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    await this.productRepository.remove(product);
    await this.cacheService?.invalidatePrefix('catalog:');
    return { message: 'Xóa sản phẩm thành công' };
  }

  /**
   * API 25/37: POST /admin/products/:id/images [Optional]
   * Thêm ảnh cho sản phẩm
   */
  async addProductImage(
    productId: string,
    dto: AddProductImageDto,
  ): Promise<any> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
      relations: ['images'],
    });

    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    // Nếu là ảnh đầu tiên hoặc isPrimary = true → set isPrimary
    const isFirstImage = !product.images || product.images.length === 0;
    const shouldBePrimary = isFirstImage || dto.isPrimary === true;

    // Nếu set primary mới, reset primary cũ
    if (shouldBePrimary && !isFirstImage) {
      await this.productImageRepository.update(
        { product: { id: productId } },
        { isPrimary: false },
      );
    }

    const image = this.productImageRepository.create({
      imageUrl: dto.imageUrl,
      isPrimary: shouldBePrimary,
      displayOrder: dto.displayOrder ?? product.images.length,
      product: { id: productId } as Product,
    });

    await this.productImageRepository.save(image);
    return this.findOne(productId, true);
  }

  /**
   * API 26/37: DELETE /admin/products/:id/images/:imageId [Optional]
   * Xóa ảnh sản phẩm
   */
  async removeProductImage(productId: string, imageId: string): Promise<any> {
    const image = await this.productImageRepository.findOne({
      where: { id: imageId, product: { id: productId } },
    });

    if (!image) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'IMAGE_NOT_FOUND',
        message: 'Không tìm thấy ảnh',
      });
    }

    const wasPrimary = image.isPrimary;
    await this.productImageRepository.remove(image);

    // Nếu ảnh vừa xóa là primary → set ảnh khác làm primary
    if (wasPrimary) {
      const firstImage = await this.productImageRepository.findOne({
        where: { product: { id: productId } },
        order: { displayOrder: 'ASC' },
      });
      if (firstImage) {
        firstImage.isPrimary = true;
        await this.productImageRepository.save(firstImage);
      }
    }

    return this.findOne(productId, true);
  }

  // =============================================
  // VARIANT MANAGEMENT
  // =============================================

  /**
   * POST /admin/products/:id/variants/generate
   * Generate variant matrix theo Cartesian product của các option values
   */
  async generateVariants(
    productId: string,
    dto: GenerateVariantsDto,
  ): Promise<any> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'PRODUCT_NOT_FOUND',
        message: 'Không tìm thấy sản phẩm',
      });
    }

    // Validate all option types and values exist and belong together
    const optionData: Array<{
      typeOrder: number;
      typeId: string;
      values: OptionValue[];
    }> = [];
    for (const option of dto.options) {
      const optionType = await this.optionTypeRepository.findOne({
        where: { id: option.optionTypeId },
      });
      if (!optionType) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'OPTION_TYPE_NOT_FOUND',
          message: `Option type ${option.optionTypeId} không tồn tại`,
        });
      }

      const values = await this.optionValueRepository.find({
        where: {
          id: In(option.optionValueIds),
          optionType: { id: option.optionTypeId },
        },
        relations: ['optionType'],
      });
      if (values.length !== option.optionValueIds.length) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'OPTION_VALUE_NOT_FOUND',
          message: `Một số option value không tồn tại hoặc không thuộc "${optionType.name}"`,
        });
      }

      optionData.push({
        typeOrder: optionType.displayOrder ?? 0,
        typeId: option.optionTypeId,
        values,
      });
    }

    optionData.sort((a, b) => a.typeOrder - b.typeOrder);

    // Compute Cartesian product of option values
    const combinations = this.cartesianProduct(
      optionData.map((o) => o.values),
    );

    // Check for existing variants to avoid duplicates
    const existingVariants = await this.variantRepository.find({
      where: { product: { id: productId } },
      relations: ['optionValues', 'optionValues.optionValue'],
    });

    // Track all used SKUs globally to prevent UNIQUE collisions
    const allExistingSkus = await this.variantRepository.find({
      select: ['sku'],
    });
    const usedSkus = new Set<string>(
      (allExistingSkus ?? []).map((v) => v.sku.toUpperCase()),
    );

    const createdVariants: ProductVariant[] = [];

    await this.dataSource.transaction(async (manager) => {
      for (const combo of combinations) {
        const sortedCombo = [...combo].sort(
          (a, b) =>
            (a.optionType?.displayOrder ?? a.displayOrder) -
            (b.optionType?.displayOrder ?? b.displayOrder),
        );

        // Check if this exact combination already exists
        const isDuplicate = existingVariants.some((v) => {
          const existingValueIds = (v.optionValues ?? [])
            .map((vov) => vov.optionValue?.id)
            .sort();
          const newValueIds = sortedCombo.map((ov) => ov.id).sort();
          return (
            JSON.stringify(existingValueIds) === JSON.stringify(newValueIds)
          );
        });

        if (isDuplicate) continue;

        // Generate guaranteed-unique SKU from product name + option values
        const sku = this.generateUniqueSku(product.name, sortedCombo, usedSkus);
        usedSkus.add(sku.toUpperCase());

        // Create variant
        const variant = manager.create(ProductVariant, {
          sku,
          price: Number(product.basePrice) || 0,
          stock: 0,
          status: 'active',
          product: { id: productId } as Product,
        });
        const savedVariant = await manager.save(ProductVariant, variant);

        // Create VariantOptionValue junction rows
        for (const optionValue of sortedCombo) {
          const vov = manager.create(VariantOptionValue, {
            variant: { id: savedVariant.id } as ProductVariant,
            optionValue: { id: optionValue.id } as OptionValue,
          });
          await manager.save(VariantOptionValue, vov);
        }

        createdVariants.push(savedVariant);
      }
    });

    return this.findOne(productId, true);
  }

  /**
   * PUT /admin/products/:id/variants/:variantId
   * Cập nhật giá / stock / SKU / status / imageUrl của một variant
   */
  async updateVariant(
    productId: string,
    variantId: string,
    dto: UpdateVariantDto,
    actorId?: string,
  ): Promise<any> {
    const variant = await this.variantRepository.findOne({
      where: { id: variantId, product: { id: productId } },
      relations: ['product'],
    });

    if (!variant) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'VARIANT_NOT_FOUND',
        message: 'Không tìm thấy variant',
      });
    }

    const previousStock = Number(variant.stock ?? 0);

    if (dto.sku !== undefined && dto.sku !== variant.sku) {
      const skuTaken = await this.variantRepository.findOne({
        where: { sku: dto.sku },
      });
      if (skuTaken && skuTaken.id !== variant.id) {
        throw new BadRequestException({
          statusCode: 400,
          errorCode: 'SKU_ALREADY_EXISTS',
          message: `Mã SKU "${dto.sku}" đã tồn tại`,
        });
      }
      variant.sku = dto.sku;
    }

    if (dto.price !== undefined) variant.price = dto.price;
    if (dto.stock !== undefined) variant.stock = dto.stock;
    if (dto.status !== undefined) variant.status = dto.status;
    if (dto.imageUrl !== undefined) {
      variant.imageUrl = dto.imageUrl?.trim() ? dto.imageUrl.trim() : null;
    }

    await this.variantRepository.save(variant);

    if (
      this.inventoryService &&
      dto.stock !== undefined &&
      dto.stock !== previousStock
    ) {
      const delta = dto.stock - previousStock;
      await this.inventoryService.recordLog(this.dataSource.manager, {
        variantId: variant.id,
        productNameSnapshot: variant.product?.name ?? 'Sản phẩm',
        skuSnapshot: variant.sku,
        changeType: delta > 0 ? 'restock' : 'admin_adjust',
        quantityDelta: delta,
        previousStock,
        newStock: dto.stock,
        note: `Admin cập nhật tồn kho SKU trực tiếp (${previousStock} → ${dto.stock})`,
        actorId: actorId ?? null,
      });
    }

    // Recalculate basePrice if price or active status changed
    if (dto.price !== undefined || dto.status !== undefined) {
      await this.updateBasePrice(productId);
    }
    await this.cacheService?.invalidatePrefix('catalog:');

    return this.findOne(productId, true);
  }

  /**
   * DELETE /admin/products/:id/variants/:variantId
   * Xóa một variant
   */
  async deleteVariant(productId: string, variantId: string): Promise<any> {
    const variant = await this.variantRepository.findOne({
      where: { id: variantId, product: { id: productId } },
    });

    if (!variant) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'VARIANT_NOT_FOUND',
        message: 'Không tìm thấy variant',
      });
    }

    await this.variantRepository.remove(variant);
    await this.updateBasePrice(productId);

    return this.findOne(productId, true);
  }

  // =============================================
  // PRIVATE HELPERS
  // =============================================

  /**
   * Cập nhật basePrice của product = MIN(variant.price) với price > 0
   */
  private async updateBasePrice(productId: string): Promise<void> {
    const result = await this.variantRepository
      .createQueryBuilder('variant')
      .select('MIN(variant.price)', 'minPrice')
      .where('variant.productId = :productId', { productId })
      .andWhere('variant.status = :status', { status: 'active' })
      .andWhere('variant.price > 0')
      .getRawOne();

    const basePrice = result?.minPrice ? Number(result.minPrice) : 0;

    await this.productRepository.update({ id: productId }, { basePrice });
  }

  /**
   * Cartesian product của mảng mảng
   * [[A, B], [X, Y]] → [[A,X], [A,Y], [B,X], [B,Y]]
   */
  private cartesianProduct<T>(arrays: T[][]): T[][] {
    return arrays.reduce<T[][]>(
      (acc, curr) => {
        const result: T[][] = [];
        for (const a of acc) {
          for (const c of curr) {
            result.push([...a, c]);
          }
        }
        return result;
      },
      [[]],
    );
  }

  /**
   * Chuẩn hóa chuỗi tiếng Việt thành ASCII viết hoa không dấu
   */
  private normalizeSkuToken(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'D')
      .toUpperCase();
  }

  /**
   * Generate SKU từ tên sản phẩm + option values, chống đụng độ tiếng Việt và trùng lặp
   */
  private generateSku(productName: string, optionValues: OptionValue[]): string {
    const normalizedName = this.normalizeSkuToken(productName)
      .replace(/[^A-Z0-9\s]/g, ' ')
      .trim();

    const prefix =
      normalizedName
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => (/^\d+$/.test(word) ? word : word.substring(0, 2)))
        .join('')
        .substring(0, 8) || 'SKU';

    const suffix = optionValues
      .map((ov) => {
        const cleaned = this.normalizeSkuToken(ov.value)
          .replace(/[^A-Z0-9\s]/g, ' ')
          .trim();
        const words = cleaned.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
          return words
            .map((w) => (/^\d+/.test(w) ? w.substring(0, 4) : w.substring(0, 2)))
            .join('')
            .substring(0, 5);
        }
        return cleaned.replace(/\s+/g, '').substring(0, 5) || 'OPT';
      })
      .join('-');

    return `${prefix}-${suffix}`.substring(0, 45);
  }

  private generateUniqueSku(
    productName: string,
    optionValues: OptionValue[],
    usedSkus: Set<string>,
  ): string {
    const base = this.generateSku(productName, optionValues);
    if (!usedSkus.has(base.toUpperCase())) {
      return base;
    }

    let counter = 2;
    while (usedSkus.has(`${base}-${counter}`.toUpperCase())) {
      counter += 1;
    }
    return `${base}-${counter}`.substring(0, 50);
  }
}
