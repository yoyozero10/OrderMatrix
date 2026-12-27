import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PaymentsService } from './payments.service';
import { Order } from '../orders/entities';
import { PaymentTransaction } from './entities/payment-transaction.entity';
import { WinstonLoggerService } from '../common/logger';

describe('PaymentsService (SePay)', () => {
  let service: PaymentsService;

  const orderRepositoryMock = {
    findOne: jest.fn(),
  };

  const transactionRepositoryMock = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn((data) => Promise.resolve(data)),
  };

  const dataSourceMock = {
    transaction: jest.fn(),
  };

  const loggerMock = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  const envMap: Record<string, string> = {
    SEPAY_BANK_CODE: 'MBBank',
    SEPAY_ACCOUNT_NUMBER: '0123456789',
    SEPAY_ACCOUNT_NAME: 'ORDERMATRIX STORE',
    SEPAY_API_KEY: 'super_secret_sepay_key',
    SEPAY_QR_TEMPLATE: 'compact',
    SEPAY_ALLOW_SIMULATE: 'false',
    NODE_ENV: 'development',
    ORDER_PAYMENT_TIMEOUT_MINUTES: '30',
  };

  const configServiceMock = {
    get: jest.fn((key: string) => envMap[key]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getRepositoryToken(Order), useValue: orderRepositoryMock },
        {
          provide: getRepositoryToken(PaymentTransaction),
          useValue: transactionRepositoryMock,
        },
        { provide: DataSource, useValue: dataSourceMock },
        { provide: WinstonLoggerService, useValue: loggerMock },
        { provide: ConfigService, useValue: configServiceMock },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    jest.clearAllMocks();
    envMap.NODE_ENV = 'development';
    envMap.SEPAY_ALLOW_SIMULATE = 'false';
  });

  it('extracts order codes with or without hyphens from SePay payload', () => {
    expect(service.extractOrderCode('ORD2026122775D465', null)).toBe(
      'ORD-20261227-75D465',
    );
    expect(
      service.extractOrderCode(
        null,
        'MBVCB.123456.ORD-20261227-75D465.chuyen khoan',
      ),
    ).toBe('ORD-20261227-75D465');
    expect(
      service.extractOrderCode(null, 'Chuyen tien cafe khong co ma'),
    ).toBeNull();
  });

  it('builds a valid SePay VietQR info response for a SEPAY order', async () => {
    orderRepositoryMock.findOne.mockResolvedValue({
      id: 'ord-1',
      orderCode: 'ORD-20261227-ABC123',
      totalAmount: 22770000,
      paymentMethod: 'SEPAY',
      paymentStatus: 'pending',
      orderStatus: 'pending',
      user: { id: 'user-1' },
      createdAt: new Date('2026-12-27T08:00:00.000Z'),
    });

    const info = await service.getSepayPaymentInfo('user-1', 'customer', 'ord-1');

    expect(info.transferContent).toBe('ORD20261227ABC123');
    expect(info.qrUrl).toContain('https://qr.sepay.vn/img?');
    expect(info.qrUrl).toContain('acc=0123456789');
    expect(info.qrUrl).toContain('bank=MBBank');
    expect(info.qrUrl).toContain('amount=22770000');
    expect(info.qrUrl).toContain('des=ORD20261227ABC123');
    expect(info.isConfigured).toBe(true);
    expect(info.canSimulateWebhook).toBe(false);
  });

  it('rejects getSepayPaymentInfo for non-SEPAY orders', async () => {
    orderRepositoryMock.findOne.mockResolvedValue({
      id: 'ord-cod',
      orderCode: 'ORD-20261227-COD001',
      totalAmount: 1000000,
      paymentMethod: 'COD',
      user: { id: 'user-1' },
    });

    await expect(
      service.getSepayPaymentInfo('user-1', 'customer', 'ord-cod'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects webhook calls with invalid or missing Authorization: Apikey header', async () => {
    await expect(
      service.handleSepayWebhook(undefined, {
        id: 100,
        transferType: 'in',
        transferAmount: 500000,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      service.handleSepayWebhook('Apikey wrong_key', {
        id: 101,
        transferType: 'in',
        transferAmount: 500000,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('deduplicates repeated SePay webhook deliveries by transaction id', async () => {
    transactionRepositoryMock.findOne.mockResolvedValue({
      id: 'tx-1',
      status: 'matched',
      orderCodeMatched: 'ORD-20261227-ABC123',
    });

    const res = await service.handleSepayWebhook(
      'Apikey super_secret_sepay_key',
      {
        id: 92704,
        transferType: 'in',
        transferAmount: 22770000,
        code: 'ORD20261227ABC123',
      },
    );

    expect(res).toEqual({
      success: true,
      duplicated: true,
      status: 'matched',
      orderCode: 'ORD-20261227-ABC123',
    });
    expect(dataSourceMock.transaction).not.toHaveBeenCalled();
  });

  it('marks order paid and processing when webhook amount covers order total', async () => {
    transactionRepositoryMock.findOne.mockResolvedValue(null);

    const order: any = {
      id: 'ord-1',
      orderCode: 'ORD-20261227-ABC123',
      totalAmount: 1390000,
      paymentMethod: 'SEPAY',
      paymentStatus: 'pending',
      orderStatus: 'pending',
    };

    const manager = {
      findOne: jest.fn().mockResolvedValue(order),
      create: jest.fn((_entity, payload) => payload),
      save: jest.fn((payload) => Promise.resolve(payload)),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.handleSepayWebhook(
      'Apikey super_secret_sepay_key',
      {
        id: 555001,
        gateway: 'MBBank',
        accountNumber: '0123456789',
        transferType: 'in',
        transferAmount: 1390000,
        content: 'ORD20261227ABC123 chuyen tien',
        referenceCode: 'FT26361001',
      },
    );

    expect(result).toEqual({
      success: true,
      status: 'matched',
      orderCode: 'ORD-20261227-ABC123',
    });
    expect(order.paymentStatus).toBe('paid');
    expect(order.orderStatus).toBe('processing');
    expect(order.paymentReference).toBe('FT26361001');
    expect(order.paidAt).toBeInstanceOf(Date);
  });

  it('records underpaid transaction without marking order paid when transferAmount is short', async () => {
    transactionRepositoryMock.findOne.mockResolvedValue(null);

    const order: any = {
      id: 'ord-2',
      orderCode: 'ORD-20261227-SHORT1',
      totalAmount: 1390000,
      paymentMethod: 'SEPAY',
      paymentStatus: 'pending',
      orderStatus: 'pending',
    };

    const manager = {
      findOne: jest.fn().mockResolvedValue(order),
      create: jest.fn((_entity, payload) => payload),
      save: jest.fn((payload) => Promise.resolve(payload)),
    };
    dataSourceMock.transaction.mockImplementation((cb) => cb(manager));

    const result = await service.handleSepayWebhook(
      'Apikey super_secret_sepay_key',
      {
        id: 555002,
        gateway: 'MBBank',
        accountNumber: '0123456789',
        transferType: 'in',
        transferAmount: 500000,
        content: 'ORD20261227SHORT1',
        referenceCode: 'FT26361002',
      },
    );

    expect(result.status).toBe('underpaid');
    expect(order.paymentStatus).toBe('pending');
    expect(order.orderStatus).toBe('pending');
  });

  it('blocks simulateSepayWebhook by default and in production environment', async () => {
    await expect(
      service.simulateSepayWebhook('user-1', 'customer', 'ord-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    envMap.NODE_ENV = 'production';
    envMap.SEPAY_ALLOW_SIMULATE = 'true';

    await expect(
      service.simulateSepayWebhook('user-1', 'customer', 'ord-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
