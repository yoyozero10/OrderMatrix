import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Category } from '../../categories/entities/category.entity';
import { Product } from '../../products/entities/product.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';
import { ProductImage } from '../../products/entities/product-image.entity';
import { OptionType } from '../../products/entities/option-type.entity';
import { OptionValue } from '../../products/entities/option-value.entity';
import { VariantOptionValue } from '../../products/entities/variant-option-value.entity';
import { User } from '../../users/entities/user.entity';
import { Address } from '../../users/entities/address.entity';
import { Coupon } from '../../coupons/entities/coupon.entity';
import { Order, OrderItem, OrderStatusHistory } from '../../orders/entities';
import { Review } from '../../reviews/entities/review.entity';
import { WishlistItem } from '../../wishlist/entities/wishlist-item.entity';

@Injectable()
export class SeedService {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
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
    private dataSource: DataSource,
  ) {}

  async seed() {
    this.logger.log('🌱 Bắt đầu seed cơ sở dữ liệu Apple Store chuẩn hóa...');

    await this.clearData();

    const { customer } = await this.seedUsers();
    this.logger.log('✅ Đã tạo mock users (admin và customer) và sổ địa chỉ mẫu');

    const categories = await this.seedCategories();
    this.logger.log(`✅ Đã tạo ${Object.keys(categories).length} danh mục sản phẩm`);

    const optionTypes = await this.seedOptionTypes();
    this.logger.log(`✅ Đã tạo ${Object.keys(optionTypes).length} loại tùy chọn chuẩn hóa`);

    await this.seedCoupons();
    this.logger.log('✅ Đã tạo các mã giảm giá (Coupons) mẫu');

    const { products, variantCount, optionValueCount } = await this.seedProducts(
      categories,
      optionTypes,
    );
    this.logger.log(
      `✅ Đã tạo ${products.length} sản phẩm, ${variantCount} SKU variants và ${optionValueCount} option values (không trùng lặp)!`,
    );

    await this.seedSampleOrderReviewsAndWishlist(customer, products);
    this.logger.log('✅ Đã tạo đơn hàng hoàn tất mẫu, đánh giá Verified Purchase và danh sách yêu thích!');

    this.logger.log('🎉 Quá trình seed dữ liệu hoàn tất 100%!');
  }

  private async clearData() {
    this.logger.log('🗑️ Xóa sạch dữ liệu cũ...');
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
      const tables = [
        'inventory_logs',
        'product_reviews',
        'wishlist_items',
        'coupon_usages',
        'coupons',
        'cart_items',
        'carts',
        'order_status_history',
        'order_items',
        'orders',
        'variant_option_values',
        'product_variants',
        'option_values',
        'option_types',
        'product_images',
        'products',
        'categories',
        'user_addresses',
        'users',
      ];
      for (const table of tables) {
        try {
          await queryRunner.query(`TRUNCATE TABLE ${table}`);
        } catch {
          // Bỏ qua nếu bảng chưa tồn tại
        }
      }
      await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
    } finally {
      await queryRunner.release();
    }
  }

  private async seedUsers() {
    const userRepository = this.dataSource.getRepository(User);
    const hashedPassword = await bcrypt.hash('Password123', 10);

    const admin = userRepository.create({
      email: 'admin@example.com',
      password: hashedPassword,
      fullName: 'Quản trị viên Hệ thống',
      phone: '0901234567',
      role: 'admin',
      status: 'active',
    });

    const customer = userRepository.create({
      email: 'user@example.com',
      password: hashedPassword,
      fullName: 'Nguyễn Văn Khách',
      phone: '0987654321',
      role: 'customer',
      status: 'active',
    });

    const [savedAdmin, savedCustomer] = await userRepository.save([admin, customer]);

    const addressRepository = this.dataSource.getRepository(Address);
    await addressRepository.save([
      addressRepository.create({
        user: savedCustomer,
        label: 'Nhà riêng',
        fullName: savedCustomer.fullName,
        phone: savedCustomer.phone || '0987654321',
        address: '68 Nguyễn Huệ',
        ward: 'Phường Bến Nghé',
        district: 'Quận 1',
        city: 'TP. Hồ Chí Minh',
        isDefault: true,
      }),
      addressRepository.create({
        user: savedCustomer,
        label: 'Công ty',
        fullName: savedCustomer.fullName,
        phone: savedCustomer.phone || '0987654321',
        address: 'Tầng 12, Tòa nhà Bitexco, 2 Hải Triều',
        ward: 'Phường Bến Nghé',
        district: 'Quận 1',
        city: 'TP. Hồ Chí Minh',
        isDefault: false,
      }),
      addressRepository.create({
        user: savedAdmin,
        label: 'Văn phòng',
        fullName: savedAdmin.fullName,
        phone: savedAdmin.phone || '0901234567',
        address: '100 Lê Lợi',
        ward: 'Phường Bến Thành',
        district: 'Quận 1',
        city: 'TP. Hồ Chí Minh',
        isDefault: true,
      }),
    ]);

    return { admin: savedAdmin, customer: savedCustomer };
  }

  private async seedCategories(): Promise<Record<string, Category>> {
    const categoriesData = [
      {
        name: 'Điện thoại',
        description: 'iPhone chính hãng Apple với chip A-series và khung vỏ cao cấp',
        image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600',
      },
      {
        name: 'Laptop',
        description: 'MacBook Pro, MacBook Air hiệu năng vượt trội với chip Apple Silicon',
        image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600',
      },
      {
        name: 'Máy tính bảng',
        description: 'iPad Pro, iPad Air màn hình Liquid Retina & Tandem OLED cho sáng tạo',
        image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=600',
      },
      {
        name: 'Đồng hồ thông minh',
        description: 'Apple Watch Ultra 2, Series 9 theo dõi sức khỏe và thể thao chuyên sâu',
        image: 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=600',
      },
      {
        name: 'Âm thanh',
        description: 'AirPods Pro, AirPods Max âm thanh không gian và chống ồn chủ động',
        image: 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=600',
      },
      {
        name: 'Phụ kiện',
        description: 'Củ sạc nhanh USB-C, cáp sạc MagSafe 3 và ốp lưng chính hãng Apple',
        image: 'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=600',
      },
    ];

    const categoryMap: Record<string, Category> = {};
    for (const data of categoriesData) {
      const category = this.categoryRepository.create(data);
      categoryMap[data.name] = await this.categoryRepository.save(category);
    }

    return categoryMap;
  }

  private async seedOptionTypes(): Promise<Record<string, OptionType>> {
    const typesData = [
      { name: 'Màu sắc', displayOrder: 1 },
      { name: 'Dung lượng', displayOrder: 2 },
      { name: 'RAM', displayOrder: 3 },
      { name: 'Ổ cứng SSD', displayOrder: 4 },
      { name: 'Kết nối', displayOrder: 5 },
      { name: 'Kích thước', displayOrder: 6 },
      { name: 'Loại dây', displayOrder: 7 },
      { name: 'Công suất', displayOrder: 8 },
    ];

    const typeMap: Record<string, OptionType> = {};
    for (const t of typesData) {
      const optionType = this.optionTypeRepository.create(t);
      typeMap[t.name] = await this.optionTypeRepository.save(optionType);
    }

    return typeMap;
  }

  private async seedCoupons() {
    const couponRepo = this.dataSource.getRepository(Coupon);
    const now = new Date();
    const nextYear = new Date(now.getFullYear() + 2, 11, 31);

    const coupons = [
      couponRepo.create({
        code: 'APPLE10',
        discountType: 'percentage',
        discountValue: 10,
        maxDiscountAmount: 2000000,
        minOrderValue: 1000000,
        usageLimit: 500,
        userUsageLimit: 1,
        startDate: new Date('2026-01-01'),
        endDate: nextYear,
        isActive: true,
      }),
      couponRepo.create({
        code: 'WELCOME10',
        discountType: 'percentage',
        discountValue: 10,
        maxDiscountAmount: 500000,
        minOrderValue: 200000,
        usageLimit: 1000,
        userUsageLimit: 1,
        startDate: new Date('2026-01-01'),
        endDate: nextYear,
        isActive: true,
      }),
      couponRepo.create({
        code: 'APPLE500K',
        discountType: 'fixed',
        discountValue: 500000,
        minOrderValue: 10000000,
        usageLimit: 200,
        userUsageLimit: 1,
        startDate: new Date('2026-01-01'),
        endDate: nextYear,
        isActive: true,
      }),
      couponRepo.create({
        code: 'TECH5',
        discountType: 'percentage',
        discountValue: 5,
        maxDiscountAmount: 1000000,
        minOrderValue: 5000000,
        usageLimit: 500,
        userUsageLimit: 2,
        startDate: new Date('2026-01-01'),
        endDate: nextYear,
        isActive: true,
      }),
    ];

    await couponRepo.save(coupons);
  }

  private async seedProducts(
    categories: Record<string, Category>,
    types: Record<string, OptionType>,
  ): Promise<{ products: Product[]; variantCount: number; optionValueCount: number }> {
    const products: Product[] = [];
    let variantCount = 0;

    // Cache toàn cục đảm bảo mỗi (optionType, value) chỉ tồn tại DUY NHẤT 1 bản ghi trong DB
    const optionValueCache = new Map<string, OptionValue>();
    const optionOrderCounter = new Map<string, number>();

    const getOrCreateOptionVal = async (
      type: OptionType,
      value: string,
      colorCode: string | null = null,
    ): Promise<OptionValue> => {
      const key = `${type.id}::${value.trim().toLowerCase()}`;
      const cached = optionValueCache.get(key);
      if (cached) return cached;

      const nextOrder = (optionOrderCounter.get(type.id) ?? 0) + 1;
      optionOrderCounter.set(type.id, nextOrder);

      const ov = this.optionValueRepository.create({
        optionType: type,
        value: value.trim(),
        colorCode: colorCode ?? null,
        imageUrl: null, // Ảnh riêng nằm ở ProductVariant.imageUrl, không gắn lên OptionValue dùng chung
        displayOrder: nextOrder,
      });
      const saved = await this.optionValueRepository.save(ov);
      optionValueCache.set(key, saved);
      return saved;
    };

    const createVariantWithValues = async (
      product: Product,
      sku: string,
      price: number,
      stock: number,
      optionValues: OptionValue[],
      imageUrl?: string | null,
    ): Promise<ProductVariant> => {
      const variant = this.variantRepository.create({
        sku,
        price,
        stock,
        status: 'active',
        imageUrl: imageUrl ?? null,
        product,
      });
      const savedVariant = await this.variantRepository.save(variant);
      variantCount += 1;

      for (const ov of optionValues) {
        const vov = this.variantOptionValueRepository.create({
          variant: savedVariant,
          optionValue: ov,
        });
        await this.variantOptionValueRepository.save(vov);
      }
      return savedVariant;
    };

    const attachImages = async (product: Product, imageUrls: string[]) => {
      for (let i = 0; i < imageUrls.length; i++) {
        const img = this.productImageRepository.create({
          imageUrl: imageUrls[i],
          isPrimary: i === 0,
          displayOrder: i,
          product,
        });
        await this.productImageRepository.save(img);
      }
    };

    // =========================================================================
    // 1. iPhone 16 Pro Max (4 màu Titanium × 3 dung lượng = 12 SKU)
    // =========================================================================
    const ip16pm = await this.productRepository.save(
      this.productRepository.create({
        name: 'iPhone 16 Pro Max',
        description:
          'iPhone 16 Pro Max trang bị chip A18 Pro tiến trình 3nm thế hệ thứ hai hỗ trợ Apple Intelligence. Màn hình Super Retina XDR OLED 6.9 inch viền bezel siêu mỏng ProMotion 120Hz, khung Titanium Cấp 5, nút Điều Khiển Camera xúc giác và hệ thống camera 48MP Fusion quay 4K 120fps Dolby Vision.',
        basePrice: 34990000,
        status: 'active',
        category: categories['Điện thoại'],
      }),
    );
    await attachImages(ip16pm, [
      'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=1000',
      'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=1000',
      'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=1000',
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000',
    ]);

    const ip16pmColors = [
      {
        val: 'Desert Titanium',
        code: '#C3A68F',
        img: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=900',
        tag: 'DES',
        stocks: [32, 14, 0], // Bản 1TB Desert Titanium tạm hết hàng
      },
      {
        val: 'Natural Titanium',
        code: '#9E978E',
        img: 'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=900',
        tag: 'NAT',
        stocks: [28, 16, 6],
      },
      {
        val: 'White Titanium',
        code: '#F2F1ED',
        img: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=900',
        tag: 'WHT',
        stocks: [22, 9, 4],
      },
      {
        val: 'Black Titanium',
        code: '#1D1D1F',
        img: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=900',
        tag: 'BLK',
        stocks: [38, 3, 5], // Bản 512GB Black Titanium sắp hết hàng
      },
    ];
    const ip16pmCaps = [
      { val: '256GB', price: 34990000, tag: '256' },
      { val: '512GB', price: 40990000, tag: '512' },
      { val: '1TB', price: 46990000, tag: '1TB' },
    ];

    for (const c of ip16pmColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (let j = 0; j < ip16pmCaps.length; j++) {
        const capOv = await getOrCreateOptionVal(types['Dung lượng'], ip16pmCaps[j].val);
        await createVariantWithValues(
          ip16pm,
          `IP16PM-${c.tag}-${ip16pmCaps[j].tag}`,
          ip16pmCaps[j].price,
          c.stocks[j],
          [colorOv, capOv],
          c.img,
        );
      }
    }
    products.push(ip16pm);

    // =========================================================================
    // 2. iPhone 16 (5 màu trẻ trung × 3 dung lượng = 15 SKU)
    // =========================================================================
    const ip16 = await this.productRepository.save(
      this.productRepository.create({
        name: 'iPhone 16',
        description:
          'iPhone 16 sử dụng chip Apple A18 mới nhất, cụm camera dọc 48MP Fusion hỗ trợ quay video không gian, nút Tác Vụ Action Button và Điều Khiển Camera. Màn hình Super Retina XDR 6.1 inch sắc nét với kính Ceramic Shield thế hệ mới bền bỉ.',
        basePrice: 22990000,
        status: 'active',
        category: categories['Điện thoại'],
      }),
    );
    await attachImages(ip16, [
      'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=1000',
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000',
      'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=1000',
    ]);

    const ip16Colors = [
      {
        val: 'Ultramarine',
        code: '#5E74D8',
        img: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=900',
        tag: 'ULT',
        stocks: [25, 3, 7],
      },
      {
        val: 'Teal',
        code: '#6FA5A3',
        img: 'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=900',
        tag: 'TEA',
        stocks: [18, 12, 5],
      },
      {
        val: 'Pink',
        code: '#F2A7C3',
        img: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=900',
        tag: 'PNK',
        stocks: [21, 10, 0], // Bản 512GB Pink tạm hết hàng
      },
      {
        val: 'White',
        code: '#F5F5F7',
        img: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=900',
        tag: 'WHT',
        stocks: [30, 15, 6],
      },
      {
        val: 'Black',
        code: '#2B2B2E',
        img: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=900',
        tag: 'BLK',
        stocks: [35, 19, 8],
      },
    ];
    const ip16Caps = [
      { val: '128GB', price: 22990000, tag: '128' },
      { val: '256GB', price: 25990000, tag: '256' },
      { val: '512GB', price: 31990000, tag: '512' },
    ];

    for (const c of ip16Colors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (let j = 0; j < ip16Caps.length; j++) {
        const capOv = await getOrCreateOptionVal(types['Dung lượng'], ip16Caps[j].val);
        await createVariantWithValues(
          ip16,
          `IP16-${c.tag}-${ip16Caps[j].tag}`,
          ip16Caps[j].price,
          c.stocks[j],
          [colorOv, capOv],
          c.img,
        );
      }
    }
    products.push(ip16);

    // =========================================================================
    // 3. iPhone 15 Pro Max (4 màu Titanium × 3 dung lượng = 12 SKU)
    // =========================================================================
    const ip15pm = await this.productRepository.save(
      this.productRepository.create({
        name: 'iPhone 15 Pro Max',
        description:
          'iPhone 15 Pro Max với khung Titanium Grade 5 siêu nhẹ, vi xử lý Apple A17 Pro hỗ trợ Ray Tracing phần cứng, nút Action Button tùy biến, cổng USB-C chuẩn USB 3 tốc độ 10Gbps và ống kính tele tiềm vọng zoom quang học 5x.',
        basePrice: 28990000,
        status: 'active',
        category: categories['Điện thoại'],
      }),
    );
    await attachImages(ip15pm, [
      'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=1000',
      'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=1000',
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000',
    ]);

    const ip15Colors = [
      {
        val: 'Natural Titanium',
        code: '#9E978E',
        img: 'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=900',
        tag: 'NAT',
        stocks: [18, 8, 3],
      },
      {
        val: 'Blue Titanium',
        code: '#4B6CB7',
        img: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=900',
        tag: 'BLU',
        stocks: [14, 6, 0], // Bản 1TB tạm hết
      },
      {
        val: 'White Titanium',
        code: '#F2F1ED',
        img: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?w=900',
        tag: 'WHT',
        stocks: [11, 4, 0], // Bản 1TB tạm hết
      },
      {
        val: 'Black Titanium',
        code: '#1D1D1F',
        img: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=900',
        tag: 'BLK',
        stocks: [22, 9, 2],
      },
    ];
    const ip15Caps = [
      { val: '256GB', price: 28990000, tag: '256' },
      { val: '512GB', price: 34490000, tag: '512' },
      { val: '1TB', price: 39990000, tag: '1TB' },
    ];

    for (const c of ip15Colors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (let j = 0; j < ip15Caps.length; j++) {
        const capOv = await getOrCreateOptionVal(types['Dung lượng'], ip15Caps[j].val);
        await createVariantWithValues(
          ip15pm,
          `IP15PM-${c.tag}-${ip15Caps[j].tag}`,
          ip15Caps[j].price,
          c.stocks[j],
          [colorOv, capOv],
          c.img,
        );
      }
    }
    products.push(ip15pm);

    // =========================================================================
    // 4. MacBook Pro 16 M3 Max (Sparse Matrix chuẩn Apple: 2 màu × 5 cấu hình thật = 10 SKU)
    // =========================================================================
    const mbp16 = await this.productRepository.save(
      this.productRepository.create({
        name: 'MacBook Pro 16 M3 Max',
        description:
          'MacBook Pro 16 inch hiệu năng chuyên nghiệp với chip Apple M3 Max (16-core CPU, 40-core GPU). Màn hình Liquid Retina XDR 16.2 inch ProMotion 120Hz sáng đỉnh 1600 nits, 3 cổng Thunderbolt 4, HDMI 8K, khe thẻ SDXC, sạc nhanh MagSafe 3 và thời lượng pin lên đến 22 giờ.',
        basePrice: 89990000,
        status: 'active',
        category: categories['Laptop'],
      }),
    );
    await attachImages(mbp16, [
      'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1000',
      'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=1000',
      'https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=1000',
    ]);

    const mbpColors = [
      {
        val: 'Space Black',
        code: '#2E2F32',
        img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=900',
        tag: 'SB',
      },
      {
        val: 'Silver',
        code: '#E3E4E5',
        img: 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=900',
        tag: 'SIL',
      },
    ];
    // Chỉ bán cấu hình Apple thực tế phát hành (không có 128GB RAM + 1TB SSD hay 512GB SSD trên M3 Max)
    const mbpConfigs = [
      { ram: '36GB', ssd: '1TB', price: 89990000, stocks: [12, 10] },
      { ram: '36GB', ssd: '2TB', price: 101990000, stocks: [6, 5] },
      { ram: '48GB', ssd: '1TB', price: 99990000, stocks: [8, 7] },
      { ram: '48GB', ssd: '2TB', price: 111990000, stocks: [4, 3] },
      { ram: '128GB', ssd: '2TB', price: 134990000, stocks: [2, 0] }, // Bản Silver 128GB/2TB tạm hết
    ];

    for (let cIdx = 0; cIdx < mbpColors.length; cIdx++) {
      const c = mbpColors[cIdx];
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (const cfg of mbpConfigs) {
        const ramOv = await getOrCreateOptionVal(types['RAM'], cfg.ram);
        const ssdOv = await getOrCreateOptionVal(types['Ổ cứng SSD'], cfg.ssd);
        await createVariantWithValues(
          mbp16,
          `MBP16M3M-${c.tag}-${cfg.ram.replace('GB', '')}-${cfg.ssd}`,
          cfg.price,
          cfg.stocks[cIdx],
          [colorOv, ramOv, ssdOv],
          c.img,
        );
      }
    }
    products.push(mbp16);

    // =========================================================================
    // 5. MacBook Air 15 M3 (Đồng nhất RAM + Ổ cứng SSD, Sparse Matrix: 4 màu × 3 cấu hình = 12 SKU)
    // =========================================================================
    const mba15 = await this.productRepository.save(
      this.productRepository.create({
        name: 'MacBook Air 15 M3',
        description:
          'MacBook Air 15.3 inch siêu mỏng chỉ 11.5mm với chip Apple M3 tiết kiệm điện năng, thiết kế không quạt tĩnh lặng tuyệt đối. Màn hình Liquid Retina 500 nits hỗ trợ 1 tỷ màu, hệ thống 6 loa Spatial Audio, hỗ trợ xuất 2 màn hình ngoài và pin bền bỉ 18 giờ.',
        basePrice: 32990000,
        status: 'active',
        category: categories['Laptop'],
      }),
    );
    await attachImages(mba15, [
      'https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=1000',
      'https://images.unsplash.com/photo-1516387938699-a93567ec168e?w=1000',
      'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?w=1000',
      'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=1000',
    ]);

    const mbaColors = [
      {
        val: 'Midnight',
        code: '#191F26',
        img: 'https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=900',
        tag: 'MID',
      },
      {
        val: 'Starlight',
        code: '#F0E5D8',
        img: 'https://images.unsplash.com/photo-1516387938699-a93567ec168e?w=900',
        tag: 'STA',
      },
      {
        val: 'Space Gray',
        code: '#535150',
        img: 'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?w=900',
        tag: 'SGY',
      },
      {
        val: 'Silver',
        code: '#E3E4E5',
        img: 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?w=900',
        tag: 'SIL',
      },
    ];
    // Sparse: 24GB RAM chỉ đi kèm 512GB SSD (không bán 24GB + 256GB)
    const mbaConfigs = [
      { ram: '16GB', ssd: '256GB', price: 32990000, stocks: [24, 18, 20, 16] },
      { ram: '16GB', ssd: '512GB', price: 37990000, stocks: [15, 11, 14, 10] },
      { ram: '24GB', ssd: '512GB', price: 42990000, stocks: [6, 4, 0, 5] }, // Space Gray 24GB/512GB tạm hết
    ];

    for (let cIdx = 0; cIdx < mbaColors.length; cIdx++) {
      const c = mbaColors[cIdx];
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (const cfg of mbaConfigs) {
        const ramOv = await getOrCreateOptionVal(types['RAM'], cfg.ram);
        const ssdOv = await getOrCreateOptionVal(types['Ổ cứng SSD'], cfg.ssd);
        await createVariantWithValues(
          mba15,
          `MBA15M3-${c.tag}-${cfg.ram.replace('GB', '')}-${cfg.ssd.replace('GB', '')}`,
          cfg.price,
          cfg.stocks[cIdx],
          [colorOv, ramOv, ssdOv],
          c.img,
        );
      }
    }
    products.push(mba15);

    // =========================================================================
    // 6. iPad Pro M4 13 inch (2 màu × 3 dung lượng × 2 kết nối = 12 SKU)
    // =========================================================================
    const ipadPro = await this.productRepository.save(
      this.productRepository.create({
        name: 'iPad Pro M4 13 inch',
        description:
          'iPad Pro 13 inch siêu mỏng chỉ 5.1mm với chip Apple M4 trên tiến trình 3nm thế hệ mới. Màn hình Ultra Retina XDR công nghệ Tandem OLED hai lớp sáng đỉnh 1600 nits, hỗ trợ Apple Pencil Pro và Magic Keyboard khung nhôm.',
        basePrice: 36990000,
        status: 'active',
        category: categories['Máy tính bảng'],
      }),
    );
    await attachImages(ipadPro, [
      'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=1000',
      'https://images.unsplash.com/photo-1561154464-82e9adf32764?w=1000',
      'https://images.unsplash.com/photo-1585790050230-5dd28404ccb9?w=1000',
    ]);

    const ipadProColors = [
      {
        val: 'Space Black',
        code: '#2E2F32',
        img: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=900',
        tag: 'SB',
      },
      {
        val: 'Silver',
        code: '#E3E4E5',
        img: 'https://images.unsplash.com/photo-1561154464-82e9adf32764?w=900',
        tag: 'SIL',
      },
    ];
    const ipadProCaps = [
      { val: '256GB', base: 36990000, tag: '256' },
      { val: '512GB', base: 42490000, tag: '512' },
      { val: '1TB', base: 53990000, tag: '1TB' },
    ];
    const ipadConns = [
      { val: 'Wi-Fi', extra: 0, tag: 'WF' },
      { val: 'Wi-Fi + 5G', extra: 5500000, tag: '5G' },
    ];

    for (const c of ipadProColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (const cap of ipadProCaps) {
        const capOv = await getOrCreateOptionVal(types['Dung lượng'], cap.val);
        for (const conn of ipadConns) {
          const connOv = await getOrCreateOptionVal(types['Kết nối'], conn.val);
          const stock =
            c.tag === 'SIL' && cap.tag === '1TB' && conn.tag === '5G'
              ? 0
              : conn.tag === '5G'
                ? 8
                : 18;
          await createVariantWithValues(
            ipadPro,
            `IPADPM4-${c.tag}-${cap.tag}-${conn.tag}`,
            cap.base + conn.extra,
            stock,
            [colorOv, capOv, connOv],
            c.img,
          );
        }
      }
    }
    products.push(ipadPro);

    // =========================================================================
    // 7. iPad Air M2 11 inch (4 màu × Sparse dung lượng/kết nối = 12 SKU)
    // =========================================================================
    const ipadAir = await this.productRepository.save(
      this.productRepository.create({
        name: 'iPad Air M2 11 inch',
        description:
          'iPad Air 11 inch mạnh mẽ với chip Apple M2, màn hình Liquid Retina sắc nét chống phản chiếu, camera trước 12MP đặt cạnh ngang hỗ trợ Trung Tâm Màn Hình (Center Stage) và tương thích Apple Pencil Pro.',
        basePrice: 16990000,
        status: 'active',
        category: categories['Máy tính bảng'],
      }),
    );
    await attachImages(ipadAir, [
      'https://images.unsplash.com/photo-1585790050230-5dd28404ccb9?w=1000',
      'https://images.unsplash.com/photo-1561154464-82e9adf32764?w=1000',
      'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=1000',
    ]);

    const ipadAirColors = [
      {
        val: 'Space Gray',
        code: '#535150',
        img: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=900',
        tag: 'SGY',
      },
      {
        val: 'Starlight',
        code: '#F0E5D8',
        img: 'https://images.unsplash.com/photo-1561154464-82e9adf32764?w=900',
        tag: 'STA',
      },
      {
        val: 'Blue',
        code: '#6E9BC5',
        img: 'https://images.unsplash.com/photo-1585790050230-5dd28404ccb9?w=900',
        tag: 'BLU',
      },
      {
        val: 'Purple',
        code: '#A799C7',
        img: 'https://images.unsplash.com/photo-1585790050230-5dd28404ccb9?w=900',
        tag: 'PUR',
      },
    ];
    // Sparse: bản 128GB chỉ bán Wi-Fi; bản 256GB có đủ Wi-Fi và Wi-Fi + 5G
    const ipadAirConfigs = [
      { cap: '128GB', conn: 'Wi-Fi', price: 16990000, tag: '128-WF', stock: 26 },
      { cap: '256GB', conn: 'Wi-Fi', price: 19490000, tag: '256-WF', stock: 16 },
      { cap: '256GB', conn: 'Wi-Fi + 5G', price: 23490000, tag: '256-5G', stock: 9 },
    ];

    for (const c of ipadAirColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (const cfg of ipadAirConfigs) {
        const capOv = await getOrCreateOptionVal(types['Dung lượng'], cfg.cap);
        const connOv = await getOrCreateOptionVal(types['Kết nối'], cfg.conn);
        await createVariantWithValues(
          ipadAir,
          `IPADAIRM2-${c.tag}-${cfg.tag}`,
          cfg.price,
          cfg.stock,
          [colorOv, capOv, connOv],
          c.img,
        );
      }
    }
    products.push(ipadAir);

    // =========================================================================
    // 8. Apple Watch Ultra 2 (49mm) — Bỏ option 49mm đơn lẻ thừa, giữ 2 màu × 3 loại dây = 6 SKU
    // =========================================================================
    const awu2 = await this.productRepository.save(
      this.productRepository.create({
        name: 'Apple Watch Ultra 2 (49mm)',
        description:
          'Apple Watch Ultra 2 vỏ Titanium 49mm chuẩn quân đội MIL-STD 810H tích hợp sẵn GPS + Cellular. Màn hình Retina Always-On sáng kỷ lục 3000 nits, chip S9 SiP hỗ trợ Double Tap, GPS tần số kép siêu chính xác, còi báo động 86dB và chuẩn lặn sâu 40 mét.',
        basePrice: 21990000,
        status: 'active',
        category: categories['Đồng hồ thông minh'],
      }),
    );
    await attachImages(awu2, [
      'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=1000',
      'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=1000',
      'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=1000',
    ]);

    const awuColors = [
      {
        val: 'Natural Titanium',
        code: '#9E978E',
        img: 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=900',
        tag: 'NAT',
        stocks: [18, 12, 9],
      },
      {
        val: 'Black Titanium',
        code: '#1D1D1F',
        img: 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=900',
        tag: 'BLK',
        stocks: [14, 0, 11], // Black Titanium + Trail Loop tạm hết
      },
    ];
    const awuStraps = [
      { val: 'Dây Alpine Loop', tag: 'ALP' },
      { val: 'Dây Trail Loop', tag: 'TRA' },
      { val: 'Dây Ocean Band', tag: 'OCE' },
    ];

    for (const c of awuColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (let sIdx = 0; sIdx < awuStraps.length; sIdx++) {
        const strapOv = await getOrCreateOptionVal(types['Loại dây'], awuStraps[sIdx].val);
        await createVariantWithValues(
          awu2,
          `AWU2-${c.tag}-${awuStraps[sIdx].tag}`,
          21990000,
          c.stocks[sIdx],
          [colorOv, strapOv],
          c.img,
        );
      }
    }
    products.push(awu2);

    // =========================================================================
    // 9. Apple Watch Series 9 (3 màu × 2 kích thước × 2 kết nối = 12 SKU)
    // =========================================================================
    const aws9 = await this.productRepository.save(
      this.productRepository.create({
        name: 'Apple Watch Series 9',
        description:
          'Apple Watch Series 9 trang bị chip S9 SiP với thao tác chạm hai lần Double Tap, màn hình Retina sáng tới 2000 nits. Cảm biến đo SpO2, điện tâm đồ ECG và nhiệt độ cổ tay theo dõi sức khỏe toàn diện 24/7.',
        basePrice: 10490000,
        status: 'active',
        category: categories['Đồng hồ thông minh'],
      }),
    );
    await attachImages(aws9, [
      'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=1000',
      'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=1000',
      'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=1000',
    ]);

    const awsColors = [
      {
        val: 'Midnight',
        code: '#191F26',
        img: 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=900',
        tag: 'MID',
      },
      {
        val: 'Starlight',
        code: '#F0E5D8',
        img: 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=900',
        tag: 'STA',
      },
      {
        val: 'Silver',
        code: '#E3E4E5',
        img: 'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=900',
        tag: 'SIL',
      },
    ];
    const awsSizes = [
      { val: '41mm', base: 10490000, tag: '41' },
      { val: '45mm', base: 11490000, tag: '45' },
    ];
    const awsConns = [
      { val: 'GPS', extra: 0, tag: 'GPS' },
      { val: 'GPS + Cellular', extra: 2500000, tag: 'LTE' },
    ];

    for (const c of awsColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      for (const sz of awsSizes) {
        const szOv = await getOrCreateOptionVal(types['Kích thước'], sz.val);
        for (const conn of awsConns) {
          const connOv = await getOrCreateOptionVal(types['Kết nối'], conn.val);
          await createVariantWithValues(
            aws9,
            `AWS9-${c.tag}-${sz.tag}-${conn.tag}`,
            sz.base + conn.extra,
            conn.tag === 'LTE' ? 10 : 24,
            [colorOv, szOv, connOv],
            c.img,
          );
        }
      }
    }
    products.push(aws9);

    // =========================================================================
    // 10. AirPods Pro 2 (USB-C) — Sản phẩm đơn biến thể chuẩn (1 SKU)
    // =========================================================================
    const app2 = await this.productRepository.save(
      this.productRepository.create({
        name: 'AirPods Pro 2 (USB-C)',
        description:
          'AirPods Pro 2 trang bị chip Apple H2 mang đến khả năng Chủ Động Khử Tiếng Ồn (ANC) gấp 2 lần thế hệ trước, Âm Thanh Thích Ứng và Nhận Biết Cuộc Hội Thoại. Hộp sạc MagSafe cổng USB-C chống bụi nước IP54 tích hợp chip U1 tìm kiếm chính xác.',
        basePrice: 6190000,
        status: 'active',
        category: categories['Âm thanh'],
      }),
    );
    await attachImages(app2, [
      'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=1000',
      'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=1000',
      'https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?w=1000',
    ]);

    const whiteOv = await getOrCreateOptionVal(types['Màu sắc'], 'White', '#F5F5F7');
    await createVariantWithValues(
      app2,
      'APP2-USBC-WHT',
      6190000,
      65,
      [whiteOv],
      'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=900',
    );
    products.push(app2);

    // =========================================================================
    // 11. AirPods Max (USB-C) — 5 màu = 5 SKU
    // =========================================================================
    const apm = await this.productRepository.save(
      this.productRepository.create({
        name: 'AirPods Max (USB-C)',
        description:
          'Tai nghe over-ear cao cấp AirPods Max phiên bản USB-C kết hợp âm thanh Hi-Fi màng loa dynamic 40mm do Apple thiết kế cùng chống ồn chủ động hàng đầu. Khung vòm lưới thép không gỉ thoáng khí, đệm tai memory foam và núm xoay Digital Crown tinh tế.',
        basePrice: 13990000,
        status: 'active',
        category: categories['Âm thanh'],
      }),
    );
    await attachImages(apm, [
      'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=1000',
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=1000',
      'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=1000',
    ]);

    const apmColors = [
      {
        val: 'Midnight',
        code: '#191F26',
        img: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=900',
        tag: 'MID',
        stock: 22,
      },
      {
        val: 'Starlight',
        code: '#F0E5D8',
        img: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900',
        tag: 'STA',
        stock: 16,
      },
      {
        val: 'Blue',
        code: '#6E9BC5',
        img: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=900',
        tag: 'BLU',
        stock: 14,
      },
      {
        val: 'Orange',
        code: '#E05338',
        img: 'https://images.unsplash.com/photo-1545127398-14699f92334b?w=900',
        tag: 'ORA',
        stock: 3, // Sắp hết hàng
      },
      {
        val: 'Purple',
        code: '#A799C7',
        img: 'https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?w=900',
        tag: 'PUR',
        stock: 11,
      },
    ];

    for (const c of apmColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      await createVariantWithValues(
        apm,
        `APM-USBC-${c.tag}`,
        13990000,
        c.stock,
        [colorOv],
        c.img,
      );
    }
    products.push(apm);

    // =========================================================================
    // 12. Củ sạc nhanh Apple USB-C (3 mức công suất thực tế = 3 SKU)
    // =========================================================================
    const charger = await this.productRepository.save(
      this.productRepository.create({
        name: 'Củ sạc nhanh Apple USB-C',
        description:
          'Củ sạc nhanh chính hãng Apple tương thích hoàn hảo với iPhone, iPad và MacBook. Tùy chọn linh hoạt từ 20W nhỏ gọn cho iPhone, 35W 2 cổng USB-C sạc đồng thời hai thiết bị đến 70W sạc nhanh cho MacBook Air/Pro.',
        basePrice: 590000,
        status: 'active',
        category: categories['Phụ kiện'],
      }),
    );
    await attachImages(charger, [
      'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=1000',
      'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=1000',
    ]);

    const chargerPowers = [
      {
        val: '20W',
        price: 590000,
        stock: 120,
        tag: '20W',
        img: 'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=900',
      },
      {
        val: '35W (2 cổng)',
        price: 1490000,
        stock: 55,
        tag: '35W',
        img: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=900',
      },
      {
        val: '70W',
        price: 1690000,
        stock: 34,
        tag: '70W',
        img: 'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=900',
      },
    ];

    for (const p of chargerPowers) {
      const powerOv = await getOrCreateOptionVal(types['Công suất'], p.val);
      await createVariantWithValues(
        charger,
        `ADAPTER-USBC-${p.tag}`,
        p.price,
        p.stock,
        [powerOv],
        p.img,
      );
    }
    products.push(charger);

    // =========================================================================
    // 13. Cáp sạc MagSafe 3 Apple (2m) — 4 màu, dùng đúng ảnh phụ kiện (không dùng ảnh MacBook)
    // =========================================================================
    const magsafeCable = await this.productRepository.save(
      this.productRepository.create({
        name: 'Cáp sạc MagSafe 3 Apple (2m)',
        description:
          'Cáp sạc USB-C sang MagSafe 3 chính hãng Apple dài 2 mét với vỏ bọc dù đan chéo siêu bền, đầu nối nam châm tự định vị chính xác và đèn LED báo trạng thái sạc pin thông minh dành cho MacBook Air/Pro.',
        basePrice: 1190000,
        status: 'active',
        category: categories['Phụ kiện'],
      }),
    );
    await attachImages(magsafeCable, [
      'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=1000',
      'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=1000',
    ]);

    const msColors = [
      {
        val: 'Space Black',
        code: '#2E2F32',
        img: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=900',
        tag: 'SB',
        stock: 45,
      },
      {
        val: 'Silver',
        code: '#E3E4E5',
        img: 'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=900',
        tag: 'SIL',
        stock: 60,
      },
      {
        val: 'Midnight',
        code: '#191F26',
        img: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=900',
        tag: 'MID',
        stock: 38,
      },
      {
        val: 'Starlight',
        code: '#F0E5D8',
        img: 'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=900',
        tag: 'STA',
        stock: 27,
      },
    ];

    for (const c of msColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      await createVariantWithValues(
        magsafeCable,
        `MAGSAFE3-2M-${c.tag}`,
        1190000,
        c.stock,
        [colorOv],
        c.img,
      );
    }
    products.push(magsafeCable);

    // =========================================================================
    // 14. Ốp lưng Silicone MagSafe iPhone 16 Pro Max (4 màu = 4 SKU)
    // =========================================================================
    const case16pm = await this.productRepository.save(
      this.productRepository.create({
        name: 'Ốp lưng Silicone MagSafe iPhone 16 Pro Max',
        description:
          'Ốp lưng Silicone chính hãng Apple tích hợp vòng nam châm MagSafe chuẩn xác và lớp dẫn truyền cảm ứng cho nút Điều Khiển Camera. Mặt ngoài mềm mịn chống bám vân tay, mặt trong lót microfiber êm ái bảo vệ toàn diện.',
        basePrice: 1390000,
        status: 'active',
        category: categories['Phụ kiện'],
      }),
    );
    await attachImages(case16pm, [
      'https://images.unsplash.com/photo-1601593346740-925612772716?w=1000',
      'https://images.unsplash.com/photo-1609081219090-a6d81d3085bf?w=1000',
    ]);

    const caseColors = [
      {
        val: 'Black',
        code: '#2B2B2E',
        img: 'https://images.unsplash.com/photo-1601593346740-925612772716?w=900',
        tag: 'BLK',
        stock: 50,
      },
      {
        val: 'Denim',
        code: '#4A5D78',
        img: 'https://images.unsplash.com/photo-1601593346740-925612772716?w=900',
        tag: 'DNM',
        stock: 32,
      },
      {
        val: 'Star Fruit',
        code: '#E1D97E',
        img: 'https://images.unsplash.com/photo-1601593346740-925612772716?w=900',
        tag: 'STF',
        stock: 18,
      },
      {
        val: 'Stone Gray',
        code: '#8A8B8E',
        img: 'https://images.unsplash.com/photo-1601593346740-925612772716?w=900',
        tag: 'STG',
        stock: 25,
      },
    ];

    for (const c of caseColors) {
      const colorOv = await getOrCreateOptionVal(types['Màu sắc'], c.val, c.code);
      await createVariantWithValues(
        case16pm,
        `CASE16PM-SIL-${c.tag}`,
        1390000,
        c.stock,
        [colorOv],
        c.img,
      );
    }
    products.push(case16pm);

    return {
      products,
      variantCount,
      optionValueCount: optionValueCache.size,
    };
  }

  private async seedSampleOrderReviewsAndWishlist(
    customer: User,
    products: Product[],
  ) {
    const ip16pm = products.find((p) => p.name === 'iPhone 16 Pro Max');
    const mbp16 = products.find((p) => p.name === 'MacBook Pro 16 M3 Max');
    const app2 = products.find((p) => p.name === 'AirPods Pro 2 (USB-C)');

    const orderRepo = this.dataSource.getRepository(Order);
    const orderItemRepo = this.dataSource.getRepository(OrderItem);
    const historyRepo = this.dataSource.getRepository(OrderStatusHistory);
    const reviewRepo = this.dataSource.getRepository(Review);
    const wishlistRepo = this.dataSource.getRepository(WishlistItem);

    // Seed 1 đơn hàng đã hoàn tất để demo Verified Purchase Reviews + luồng Đổi trả/Hoàn tiền
    if (ip16pm && app2) {
      const ipVariant = await this.variantRepository.findOne({
        where: { product: { id: ip16pm.id } },
        order: { price: 'ASC' },
      });
      const apVariant = await this.variantRepository.findOne({
        where: { product: { id: app2.id } },
      });

      if (ipVariant && apVariant) {
        const subtotal = Number(ipVariant.price) + Number(apVariant.price);
        const order = await orderRepo.save(
          orderRepo.create({
            orderCode: 'ORD-20261115-DEMO01',
            user: customer,
            subtotalAmount: subtotal,
            discountAmount: 0,
            shippingMethod: 'standard',
            shippingFee: 0,
            shippingCarrier: 'OrderMatrix Standard',
            trackingCode: 'OMX-20261115-DEMO01',
            totalAmount: subtotal,
            shippingAddress: {
              fullName: customer.fullName,
              phone: customer.phone || '0987654321',
              address: '68 Nguyễn Huệ',
              ward: 'Phường Bến Nghé',
              district: 'Quận 1',
              city: 'TP. Hồ Chí Minh',
            },
            paymentMethod: 'COD',
            paymentStatus: 'paid',
            orderStatus: 'completed',
          }),
        );

        await orderItemRepo.save([
          orderItemRepo.create({
            order,
            variant: ipVariant,
            productNameSnapshot: ip16pm.name,
            skuSnapshot: ipVariant.sku,
            variantSnapshot: { 'Màu sắc': 'Desert Titanium', 'Dung lượng': '256GB' },
            unitPriceSnapshot: Number(ipVariant.price),
            quantity: 1,
            subtotal: Number(ipVariant.price),
          }),
          orderItemRepo.create({
            order,
            variant: apVariant,
            productNameSnapshot: app2.name,
            skuSnapshot: apVariant.sku,
            variantSnapshot: { 'Màu sắc': 'White' },
            unitPriceSnapshot: Number(apVariant.price),
            quantity: 1,
            subtotal: Number(apVariant.price),
          }),
        ]);

        await historyRepo.save(
          historyRepo.create({
            order,
            fromStatus: 'shipping',
            toStatus: 'completed',
            note: 'Giao hàng thành công (dữ liệu mẫu)',
            changedBy: customer.id,
          }),
        );

        await reviewRepo.save([
          reviewRepo.create({
            product: ip16pm,
            user: customer,
            rating: 5,
            comment:
              'Màu Desert Titanium ngoài đời cực kỳ sang, viền màn hình siêu mỏng và pin dùng thoải mái cả ngày dài. Đóng gói cẩn thận, giao rất nhanh!',
            isVerifiedPurchase: true,
            variantLabel: 'Desert Titanium · 256GB',
          }),
          reviewRepo.create({
            product: app2,
            user: customer,
            rating: 5,
            comment:
              'Chống ồn chủ động ANC rất êm khi đi máy bay, kết nối mượt giữa iPhone và MacBook. Cổng USB-C tiện lợi hơn hẳn.',
            isVerifiedPurchase: true,
            variantLabel: 'White',
          }),
        ]);
      }
    }

    // Seed vài sản phẩm yêu thích cho tài khoản customer
    const wishTargets = [mbp16, ip16pm].filter(Boolean) as Product[];
    for (const prod of wishTargets) {
      await wishlistRepo.save(
        wishlistRepo.create({
          user: customer,
          product: prod,
        }),
      );
    }
  }
}
