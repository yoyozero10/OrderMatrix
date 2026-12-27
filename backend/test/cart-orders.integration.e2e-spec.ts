import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { createConnection } from 'mysql2/promise';
import { App } from 'supertest/types';
import { randomUUID } from 'node:crypto';
import { ProductVariant } from '../src/products/entities/product-variant.entity';
import { AppModule } from '../src/app.module';
import { User } from '../src/users/entities/user.entity';
import { Category } from '../src/categories/entities/category.entity';
import { Product } from '../src/products/entities/product.entity';
import { Cart } from '../src/cart/entities/cart.entity';
import { Order } from '../src/orders/entities/order.entity';

describe('Cart + Orders Integration (MySQL)', () => {
  let app: INestApplication<App>;
  let userRepository: Repository<User>;
  let categoryRepository: Repository<Category>;
  let productRepository: Repository<Product>;
  let cartRepository: Repository<Cart>;
  let orderRepository: Repository<Order>;
  let variantRepository: Repository<ProductVariant>;
  let variantId: string;
  let databaseCreated = false;

  const TEST_DB = 'ecommerce_test_' + randomUUID().replace(/-/g, '');
  const DB_HOST = process.env.DB_HOST || 'localhost';
  const DB_PORT = Number(process.env.DB_PORT || 3307);
  const DB_USERNAME = process.env.DB_USERNAME || 'root';
  const DB_PASSWORD = process.env.DB_PASSWORD || 'daithang';

  const connect = () => createConnection({
    host: DB_HOST, port: DB_PORT, user: DB_USERNAME, password: DB_PASSWORD,
  });

  const ensureTestDatabase = async (): Promise<void> => {
    const connection = await connect();
    try {
      await connection.query("CREATE DATABASE ??", [TEST_DB]);
      databaseCreated = true;
    } finally {
      await connection.end();
    }
  };

  const truncateAllTables = async (): Promise<void> => {
    const connection = await connect();
    try {
      await connection.changeUser({ database: TEST_DB });
      const [tables] = await connection.query<import("mysql2").RowDataPacket[]>(
        "SELECT table_name AS tableName FROM information_schema.tables WHERE table_schema = ?", [TEST_DB]
      );
      await connection.query("SET FOREIGN_KEY_CHECKS = 0");
      for (const table of tables) await connection.query("TRUNCATE TABLE ??", [table.tableName]);
    } finally {
      await connection.end();
    }
  };

  const seedCatalog = async (): Promise<void> => {
    const category = await categoryRepository.save(
      categoryRepository.create({
        name: 'Integration Category',
        description: 'category for integration tests',
      }),
    );

    const product = await productRepository.save(
      productRepository.create({
        name: 'Integration Product',
        description: 'product for integration tests',
        basePrice: 100,
        status: 'active',
        category,
      }),
    );
    const variant = await variantRepository.save(variantRepository.create({
      product, sku: "INTEGRATION-BASE", price: 100, stock: 5, status: "active"
    }));
    variantId = variant.id;
  };

  const seedAdmin = async (): Promise<void> => {
    const password = await bcrypt.hash('Admin123', 10);
    await userRepository.save(
      userRepository.create({
        email: 'admin.integration@test.com',
        password,
        fullName: 'Integration Admin',
        role: 'admin',
        status: 'active',
      }),
    );
  };

  const registerCustomer = async (
    email: string,
    password = 'Secret123',
  ): Promise<void> => {
    await request(app.getHttpServer()).post('/api/auth/register').send({
      email,
      password,
      fullName: 'Integration Customer',
      phone: '0900000000',
    });
  };

  const loginAndGetToken = async (
    email: string,
    password: string,
  ): Promise<string> => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  };

  beforeAll(async () => {
    await ensureTestDatabase();

    process.env.DB_HOST = DB_HOST;
    process.env.DB_PORT = String(DB_PORT);
    process.env.DB_USERNAME = DB_USERNAME;
    process.env.DB_PASSWORD = DB_PASSWORD;
    process.env.DB_DATABASE = TEST_DB;
    process.env.DB_SYNCHRONIZE = "true";
    process.env.DB_RUN_MIGRATIONS = "false";
    process.env.JWT_SECRET =
      process.env.JWT_SECRET || 'integration-secret-change-me';
    process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30m';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    userRepository = app.get(getRepositoryToken(User));
    categoryRepository = app.get(getRepositoryToken(Category));
    productRepository = app.get(getRepositoryToken(Product));
    variantRepository = app.get(getRepositoryToken(ProductVariant));
    cartRepository = app.get(getRepositoryToken(Cart));
    orderRepository = app.get(getRepositoryToken(Order));
  });

  beforeEach(async () => {
    await truncateAllTables();
    await seedAdmin();
    await seedCatalog();
  });

  afterAll(async () => {
    try {
      await app?.close();
    } finally {
      if (databaseCreated) {
        const connection = await connect();
        try { await connection.query("DROP DATABASE ??", [TEST_DB]); }
        finally { await connection.end(); }
      }
    }
  });

  it('register -> login -> add to cart -> checkout decrements stock and clears cart', async () => {
    await registerCustomer('customer.flow@test.com');
    const token = await loginAndGetToken('customer.flow@test.com', 'Secret123');

    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        variantId,
        quantity: 2,
      })
      .expect(201);

    const checkout = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: {
          fullName: 'Integration Customer',
          phone: '0900000000',
          address: '123 Integration Street',
          city: 'HCM',
        },
        paymentMethod: 'COD',
      })
      .expect(201);

    expect(checkout.body.orderStatus).toBe('pending');
    expect(checkout.body.items).toHaveLength(1);

    const product = await variantRepository.findOne({ where: { id: variantId } });
    expect(product?.stock).toBe(3);

    const user = await userRepository.findOne({
      where: { email: 'customer.flow@test.com' },
    });
    const cart = await cartRepository.findOne({
      where: { user: { id: user!.id } },
      relations: ['items'],
    });
    expect(cart?.items?.length || 0).toBe(0);
  });

  it('cancel order restores stock', async () => {
    await registerCustomer('customer.cancel@test.com');
    const token = await loginAndGetToken(
      'customer.cancel@test.com',
      'Secret123',
    );

    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        variantId,
        quantity: 2,
      })
      .expect(201);

    const checkout = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: {
          fullName: 'Integration Customer',
          phone: '0900000000',
          address: '123 Integration Street',
          city: 'HCM',
        },
        paymentMethod: 'COD',
      })
      .expect(201);

    let product = await variantRepository.findOne({ where: { id: variantId } });
    expect(product?.stock).toBe(3);

    await request(app.getHttpServer())
      .put(`/api/orders/${checkout.body.id}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    product = await variantRepository.findOne({ where: { id: variantId } });
    expect(product?.stock).toBe(5);
  });

  it('rejects add to cart when quantity exceeds stock', async () => {
    await registerCustomer('customer.stock@test.com');
    const token = await loginAndGetToken(
      'customer.stock@test.com',
      'Secret123',
    );

    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        variantId,
        quantity: 999,
      })
      .expect(400);
  });

  it('blocks non-admin users from admin order status update', async () => {
    await registerCustomer('customer.role@test.com');
    const customerToken = await loginAndGetToken(
      'customer.role@test.com',
      'Secret123',
    );

    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        variantId,
        quantity: 1,
      })
      .expect(201);

    const checkout = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: {
          fullName: 'Integration Customer',
          phone: '0900000000',
          address: '123 Integration Street',
          city: 'HCM',
        },
        paymentMethod: 'COD',
      })
      .expect(201);

    await request(app.getHttpServer())
      .put(`/api/admin/orders/${checkout.body.id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'completed', note: 'forbidden test' })
      .expect(403);
  });

  it('allows admin to update order status to completed and marks payment paid', async () => {
    await registerCustomer('customer.adminflow@test.com');
    const customerToken = await loginAndGetToken(
      'customer.adminflow@test.com',
      'Secret123',
    );

    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        variantId,
        quantity: 1,
      })
      .expect(201);

    const checkout = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: {
          fullName: 'Integration Customer',
          phone: '0900000000',
          address: '123 Integration Street',
          city: 'HCM',
        },
        paymentMethod: 'COD',
      })
      .expect(201);

    const adminToken = await loginAndGetToken(
      'admin.integration@test.com',
      'Admin123',
    );

    await request(app.getHttpServer())
      .put(`/api/admin/orders/${checkout.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'processing', note: 'moved to processing' })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/admin/orders/${checkout.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'shipping', note: 'moved to shipping' })
      .expect(200);

    const update = await request(app.getHttpServer())
      .put(`/api/admin/orders/${checkout.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'completed', note: 'completed by integration test' })
      .expect(200);

    expect(update.body.orderStatus).toBe('completed');
    expect(update.body.paymentStatus).toBe('paid');

    const order = await orderRepository.findOne({
      where: { id: checkout.body.id },
    });
    expect(order?.orderStatus).toBe('completed');
    expect(order?.paymentStatus).toBe('paid');
  });

  it('validates a voucher, pays a MOCK order and exposes it in the admin date range', async () => {
    await registerCustomer('customer.payment@test.com');
    const customerToken = await loginAndGetToken('customer.payment@test.com', 'Secret123');
    const adminToken = await loginAndGetToken('admin.integration@test.com', 'Admin123');

    await request(app.getHttpServer())
      .post('/api/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'INTEGRATION20',
        discountType: 'fixed',
        discountValue: 20,
        usageLimit: 10,
        startDate: new Date(Date.now() - 86_400_000).toISOString(),
        endDate: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(201);

    const voucher = await request(app.getHttpServer())
      .post('/api/coupons/apply')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'INTEGRATION20', orderTotal: 100 })
      .expect(201);
    expect(voucher.body.discountAmount).toBe(20);

    const checkout = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        shippingAddress: {
          fullName: 'Integration Customer',
          phone: '0900000000',
          address: '123 Integration Street',
          city: 'HCM',
        },
        buyNowItem: { variantId, quantity: 1 },
        paymentMethod: 'MOCK',
        couponCode: 'INTEGRATION20',
      })
      .expect(201);
    expect(checkout.body.discountAmount).toBe(20);
    expect(checkout.body.paymentStatus).toBe('pending');

    const paid = await request(app.getHttpServer())
      .post(`/api/orders/${checkout.body.id}/pay`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    expect(paid.body.paymentStatus).toBe('paid');
    expect(paid.body.orderStatus).toBe('processing');

    const detail = await request(app.getHttpServer())
      .get(`/api/admin/orders/${checkout.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(detail.body.items[0].skuSnapshot).toBe('INTEGRATION-BASE');

    const listed = await request(app.getHttpServer())
      .get('/api/admin/orders')
      .query({ page: 1, limit: 50, startDate: '2000-01-01', endDate: '2099-12-31' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(listed.body.data.map((order: { id: string }) => order.id)).toEqual([checkout.body.id]);

    const excluded = await request(app.getHttpServer())
      .get('/api/admin/orders')
      .query({ startDate: '2000-01-01', endDate: '2000-01-02' })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(excluded.body.data).toEqual([]);
  });
});
