import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Production baseline schema migration for OrderMatrix.
 * Idempotent (CREATE TABLE IF NOT EXISTS) so it can safely adopt existing databases
 * or bootstrap fresh production MySQL 8 instances with synchronize=false.
 */
export class InitialOrderMatrixSchema1766700000000
  implements MigrationInterface
{
  name = 'InitialOrderMatrixSchema1766700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS users (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        email varchar(255) NOT NULL,
        password varchar(255) NOT NULL,
        fullName varchar(255) NOT NULL,
        phone varchar(255) NULL,
        avatar varchar(255) NULL,
        role enum('customer','admin') NOT NULL DEFAULT 'customer',
        status enum('active','inactive') NOT NULL DEFAULT 'active',
        refreshToken varchar(255) NULL,
        passwordResetToken varchar(255) NULL,
        passwordResetExpires datetime NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_users_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_addresses (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        label varchar(60) NOT NULL DEFAULT 'Nhà riêng',
        fullName varchar(120) NOT NULL,
        phone varchar(30) NOT NULL,
        address varchar(255) NOT NULL,
        ward varchar(100) NULL,
        district varchar(100) NULL,
        city varchar(100) NOT NULL,
        isDefault tinyint NOT NULL DEFAULT 0,
        userId varchar(36) NULL,
        PRIMARY KEY (id),
        KEY IDX_user_addresses_user_default (userId, isDefault),
        CONSTRAINT FK_user_addresses_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        name varchar(255) NOT NULL,
        description text NULL,
        image varchar(255) NULL,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS products (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        name varchar(255) NOT NULL,
        description text NOT NULL,
        basePrice decimal(14,2) NOT NULL DEFAULT 0.00,
        status enum('active','inactive') NOT NULL DEFAULT 'active',
        categoryId varchar(36) NULL,
        PRIMARY KEY (id),
        KEY IDX_products_status (status),
        KEY IDX_products_name (name),
        CONSTRAINT FK_products_category FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS product_images (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        imageUrl varchar(255) NOT NULL,
        isPrimary tinyint NOT NULL DEFAULT 0,
        displayOrder int NOT NULL DEFAULT 0,
        productId varchar(36) NULL,
        PRIMARY KEY (id),
        KEY IDX_product_images_primary (isPrimary),
        CONSTRAINT FK_product_images_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS option_types (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        name varchar(255) NOT NULL,
        displayOrder int NOT NULL DEFAULT 0,
        PRIMARY KEY (id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS option_values (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        value varchar(255) NOT NULL,
        colorCode varchar(255) NULL,
        imageUrl varchar(255) NULL,
        displayOrder int NOT NULL DEFAULT 0,
        optionTypeId varchar(36) NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_option_values_type_value (optionTypeId, value),
        CONSTRAINT FK_option_values_type FOREIGN KEY (optionTypeId) REFERENCES option_types(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS product_variants (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        sku varchar(255) NOT NULL,
        price decimal(14,2) NOT NULL,
        stock int NOT NULL DEFAULT 0,
        status enum('active','inactive') NOT NULL DEFAULT 'active',
        imageUrl varchar(500) NULL,
        productId varchar(36) NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_product_variants_sku (sku),
        KEY IDX_product_variants_price (price),
        KEY IDX_product_variants_status (status),
        CONSTRAINT FK_product_variants_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS variant_option_values (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        variantId varchar(36) NULL,
        optionValueId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_vov_variant FOREIGN KEY (variantId) REFERENCES product_variants(id) ON DELETE CASCADE,
        CONSTRAINT FK_vov_option_value FOREIGN KEY (optionValueId) REFERENCES option_values(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS carts (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        userId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_carts_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS cart_items (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        quantity int NOT NULL,
        cartId varchar(36) NULL,
        variantId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_cart_items_cart FOREIGN KEY (cartId) REFERENCES carts(id) ON DELETE CASCADE,
        CONSTRAINT FK_cart_items_variant FOREIGN KEY (variantId) REFERENCES product_variants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        code varchar(50) NOT NULL,
        discountType enum('percentage','fixed') NOT NULL DEFAULT 'percentage',
        discountValue decimal(14,2) NOT NULL,
        maxDiscountAmount decimal(14,2) NULL,
        minOrderValue decimal(14,2) NOT NULL DEFAULT 0.00,
        usageLimit int NULL,
        usedCount int NOT NULL DEFAULT 0,
        userUsageLimit int NOT NULL DEFAULT 1,
        startDate datetime NOT NULL,
        endDate datetime NOT NULL,
        isActive tinyint NOT NULL DEFAULT 1,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_coupons_code (code)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        orderCode varchar(255) NOT NULL,
        subtotalAmount decimal(14,2) NOT NULL DEFAULT 0.00,
        totalAmount decimal(14,2) NOT NULL,
        couponCodeSnapshot varchar(50) NULL,
        discountAmount decimal(14,2) NOT NULL DEFAULT 0.00,
        shippingMethod enum('standard','express') NOT NULL DEFAULT 'standard',
        shippingFee decimal(14,2) NOT NULL DEFAULT 0.00,
        shippingCarrier varchar(100) NULL,
        trackingCode varchar(100) NULL,
        note varchar(500) NULL,
        idempotencyKey varchar(128) NULL,
        returnReason varchar(500) NULL,
        returnRequestedAt timestamp NULL,
        refundedAt timestamp NULL,
        returnRejectionNote varchar(500) NULL,
        shippingAddress json NOT NULL,
        paymentMethod enum('COD','MOCK') NOT NULL,
        paymentStatus enum('pending','paid','refunded','failed') NOT NULL DEFAULT 'pending',
        orderStatus enum('pending','processing','shipping','completed','return_requested','refunded','cancelled') NOT NULL DEFAULT 'pending',
        userId varchar(36) NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_orders_orderCode (orderCode),
        UNIQUE KEY UQ_orders_user_idempotency (userId, idempotencyKey),
        KEY IDX_orders_status (orderStatus),
        KEY IDX_orders_createdAt (createdAt),
        CONSTRAINT FK_orders_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        productNameSnapshot varchar(255) NOT NULL,
        skuSnapshot varchar(255) NULL,
        variantSnapshot json NULL,
        unitPriceSnapshot decimal(14,2) NOT NULL,
        quantity int NOT NULL,
        subtotal decimal(14,2) NOT NULL,
        orderId varchar(36) NULL,
        variantId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_order_items_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE,
        CONSTRAINT FK_order_items_variant FOREIGN KEY (variantId) REFERENCES product_variants(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS order_status_history (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        fromStatus varchar(255) NOT NULL,
        toStatus varchar(255) NOT NULL,
        note varchar(255) NULL,
        changedBy varchar(255) NOT NULL,
        orderId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_order_status_history_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS coupon_usages (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        usedAt datetime NOT NULL,
        couponId varchar(36) NULL,
        userId varchar(36) NULL,
        orderId varchar(36) NULL,
        PRIMARY KEY (id),
        CONSTRAINT FK_coupon_usages_coupon FOREIGN KEY (couponId) REFERENCES coupons(id) ON DELETE CASCADE,
        CONSTRAINT FK_coupon_usages_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT FK_coupon_usages_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS product_reviews (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        rating int NOT NULL,
        comment text NOT NULL,
        isVerifiedPurchase tinyint NOT NULL DEFAULT 1,
        variantLabel varchar(200) NULL,
        productId varchar(36) NULL,
        userId varchar(36) NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_product_reviews_product_user (productId, userId),
        KEY IDX_product_reviews_product_created (productId, createdAt),
        CONSTRAINT FK_product_reviews_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE,
        CONSTRAINT FK_product_reviews_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS wishlist_items (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        userId varchar(36) NULL,
        productId varchar(36) NULL,
        PRIMARY KEY (id),
        UNIQUE KEY UQ_wishlist_user_product (userId, productId),
        CONSTRAINT FK_wishlist_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT FK_wishlist_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS inventory_logs (
        id varchar(36) NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        productNameSnapshot varchar(255) NOT NULL,
        skuSnapshot varchar(100) NOT NULL,
        changeType enum('order_deduct','order_cancel_restore','order_refund_restore','admin_adjust','restock') NOT NULL,
        quantityDelta int NOT NULL,
        previousStock int NOT NULL,
        newStock int NOT NULL,
        referenceCode varchar(100) NULL,
        note varchar(500) NULL,
        variantId varchar(36) NULL,
        actorId varchar(36) NULL,
        PRIMARY KEY (id),
        KEY IDX_inventory_logs_createdAt (createdAt),
        KEY IDX_inventory_logs_sku (skuSnapshot),
        KEY IDX_inventory_logs_changeType (changeType),
        CONSTRAINT FK_inventory_logs_variant FOREIGN KEY (variantId) REFERENCES product_variants(id) ON DELETE SET NULL,
        CONSTRAINT FK_inventory_logs_actor FOREIGN KEY (actorId) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
    const tables = [
      'inventory_logs',
      'wishlist_items',
      'product_reviews',
      'coupon_usages',
      'order_status_history',
      'order_items',
      'orders',
      'coupons',
      'cart_items',
      'carts',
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
      await queryRunner.query(`DROP TABLE IF EXISTS ${table}`);
    }
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}
