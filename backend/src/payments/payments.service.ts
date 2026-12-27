import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Order, OrderStatusHistory } from '../orders/entities';
import { PaymentTransaction } from './entities/payment-transaction.entity';
import { SepayWebhookDto } from './dto/sepay-webhook.dto';
import { WinstonLoggerService } from '../common/logger';

export interface SepayPaymentInfoResponse {
  orderId: string;
  orderCode: string;
  amount: number;
  currency: 'VND';
  paymentStatus: string;
  orderStatus: string;
  paymentReference: string | null;
  paidAt: Date | null;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  transferContent: string;
  qrUrl: string;
  expiresAt: string;
  timeoutMinutes: number;
  isConfigured: boolean;
  canSimulateWebhook: boolean;
}

@Injectable()
export class PaymentsService {
  private readonly context = 'PaymentsService';

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(PaymentTransaction)
    private readonly transactionRepository: Repository<PaymentTransaction>,
    private readonly dataSource: DataSource,
    private readonly logger: WinstonLoggerService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  private getSepayConfig() {
    const rawBank = this.configService?.get<string>('SEPAY_BANK_CODE')?.trim();
    const rawAcc = this.configService
      ?.get<string>('SEPAY_ACCOUNT_NUMBER')
      ?.trim();
    const rawName = this.configService
      ?.get<string>('SEPAY_ACCOUNT_NAME')
      ?.trim();
    const rawApiKey = this.configService?.get<string>('SEPAY_API_KEY')?.trim();
    const template =
      this.configService?.get<string>('SEPAY_QR_TEMPLATE')?.trim() || 'compact';
    const nodeEnv =
      this.configService?.get<string>('NODE_ENV') ||
      process.env.NODE_ENV ||
      'development';
    const allowSimulate =
      nodeEnv !== 'production' &&
      this.configService?.get<string>('SEPAY_ALLOW_SIMULATE') === 'true';
    const timeoutMinutes = Math.max(
      1,
      Number(
        this.configService?.get<string>('ORDER_PAYMENT_TIMEOUT_MINUTES') || 30,
      ),
    );

    const isConfigured = Boolean(rawBank && rawAcc && rawApiKey);
    return {
      bankCode: rawBank || 'MBBank',
      accountNumber: rawAcc || '090123456789',
      accountName: rawName || 'ORDERMATRIX STORE',
      apiKey: rawApiKey || (nodeEnv !== 'production' ? 'sepay_dev_apikey' : ''),
      template,
      timeoutMinutes,
      isConfigured,
      isProduction: nodeEnv === 'production',
      allowSimulate,
    };
  }

  /**
   * Chuẩn hóa mã đơn hàng thành nội dung chuyển khoản không dấu gạch ngang
   * để mọi app ngân hàng Việt Nam giữ nguyên vẹn khi quét VietQR.
   * VD: ORD-20261227-75D465 -> ORD2026122775D465
   */
  formatTransferContent(orderCode: string): string {
    return orderCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }

  /**
   * Trích xuất mã đơn hàng OrderMatrix (ORD-YYYYMMDD-XXXXXX) từ `code` hoặc `content`
   * mà SePay gửi về (hỗ trợ cả dạng có dấu gạch ngang lẫn không có dấu gạch ngang).
   */
  extractOrderCode(
    code?: string | null,
    content?: string | null,
  ): string | null {
    const sources = [code, content].filter(
      (value): value is string => typeof value === 'string' && value.trim().length > 0,
    );

    for (const raw of sources) {
      const upper = raw.toUpperCase();
      // Khớp dạng ORD-20261227-75D465 hoặc ORD2026122775D465 hoặc ORD 20261227 75D465
      const match = upper.match(
        /\bORD[\s\-_]?(\d{8})[\s\-_]?([A-Z0-9]{6})\b/,
      );
      if (match) {
        return `ORD-${match[1]}-${match[2]}`;
      }
    }

    return null;
  }

  buildSepayQrUrl(params: {
    bankCode: string;
    accountNumber: string;
    amount: number;
    transferContent: string;
    template?: string;
  }): string {
    const search = new URLSearchParams({
      acc: params.accountNumber,
      bank: params.bankCode,
      amount: String(Math.max(0, Math.round(params.amount))),
      des: params.transferContent,
      template: params.template || 'compact',
    });
    return `https://qr.sepay.vn/img?${search.toString()}`;
  }

  verifyWebhookAuthHeader(authHeader?: string): void {
    const { apiKey } = this.getSepayConfig();
    if (!apiKey) {
      throw new UnauthorizedException({
        statusCode: 401,
        errorCode: 'SEPAY_API_KEY_NOT_CONFIGURED',
        message: 'SEPAY_API_KEY chưa được cấu hình trên máy chủ',
      });
    }

    if (!authHeader || !authHeader.startsWith('Apikey ')) {
      throw new UnauthorizedException({
        statusCode: 401,
        errorCode: 'SEPAY_UNAUTHORIZED',
        message: 'Thiếu hoặc sai định dạng header Authorization: Apikey',
      });
    }

    const provided = authHeader.slice('Apikey '.length).trim();
    const expectedBuf = Buffer.from(apiKey, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');

    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new UnauthorizedException({
        statusCode: 401,
        errorCode: 'SEPAY_UNAUTHORIZED',
        message: 'SePay API Key không hợp lệ',
      });
    }
  }

  async getSepayPaymentInfo(
    userId: string,
    userRole: string,
    orderId: string,
  ): Promise<SepayPaymentInfoResponse> {
    const order = await this.orderRepository.findOne({
      where: { id: orderId },
      relations: ['user'],
    });

    if (!order) {
      throw new NotFoundException({
        statusCode: 404,
        errorCode: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    if (userRole !== 'admin' && order.user?.id !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        errorCode: 'FORBIDDEN_RESOURCE',
        message: 'Bạn không có quyền xem thông tin thanh toán của đơn hàng này',
      });
    }

    if (order.paymentMethod !== 'SEPAY') {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'ORDER_NOT_SEPAY',
        message: 'Đơn hàng này không sử dụng phương thức thanh toán SePay VietQR',
      });
    }

    const cfg = this.getSepayConfig();
    const amount = Math.round(Number(order.totalAmount));
    const transferContent = this.formatTransferContent(order.orderCode);
    const qrUrl = this.buildSepayQrUrl({
      bankCode: cfg.bankCode,
      accountNumber: cfg.accountNumber,
      amount,
      transferContent,
      template: cfg.template,
    });
    const createdMs = order.createdAt
      ? new Date(order.createdAt).getTime()
      : Date.now();
    const expiresAt = new Date(
      createdMs + cfg.timeoutMinutes * 60 * 1000,
    ).toISOString();

    return {
      orderId: order.id,
      orderCode: order.orderCode,
      amount,
      currency: 'VND',
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      paymentReference: order.paymentReference ?? null,
      paidAt: order.paidAt ?? null,
      bankCode: cfg.bankCode,
      accountNumber: cfg.accountNumber,
      accountName: cfg.accountName,
      transferContent,
      qrUrl,
      expiresAt,
      timeoutMinutes: cfg.timeoutMinutes,
      isConfigured: cfg.isConfigured,
      canSimulateWebhook: cfg.allowSimulate,
    };
  }

  /**
   * POST /api/payments/sepay/webhook
   * Nhận webhook biến động số dư từ SePay, kiểm tra API Key, chống trùng lặp theo `id`,
   * khớp mã đơn hàng + số tiền trong transaction pessimistic lock.
   */
  async handleSepayWebhook(
    authHeader: string | undefined,
    payload: SepayWebhookDto,
  ): Promise<{
    success: boolean;
    duplicated?: boolean;
    status: string;
    orderCode?: string | null;
    message?: string;
  }> {
    this.verifyWebhookAuthHeader(authHeader);

    const externalId = String(payload.id);
    const existingTx = await this.transactionRepository.findOne({
      where: { provider: 'sepay', externalTransactionId: externalId },
    });

    if (existingTx) {
      this.logger.log(
        `Bỏ qua webhook SePay trùng lặp: id=${externalId} (status=${existingTx.status})`,
        this.context,
      );
      return {
        success: true,
        duplicated: true,
        status: existingTx.status,
        orderCode: existingTx.orderCodeMatched ?? null,
      };
    }

    const cfg = this.getSepayConfig();

    // Chỉ xử lý giao dịch tiền vào (`in`)
    if (payload.transferType !== 'in') {
      const tx = this.transactionRepository.create({
        provider: 'sepay',
        externalTransactionId: externalId,
        gateway: payload.gateway ?? null,
        accountNumber: payload.accountNumber ?? null,
        referenceCode: payload.referenceCode ?? null,
        transferType: payload.transferType,
        transferAmount: Number(payload.transferAmount || 0),
        content: payload.content ?? null,
        transactionDate: payload.transactionDate ?? null,
        status: 'ignored',
        rawPayload: payload as unknown as Record<string, any>,
      });
      await this.transactionRepository.save(tx);
      return {
        success: true,
        status: 'ignored',
        message: 'Bỏ qua giao dịch tiền ra',
      };
    }

    // Nếu đã cấu hình SEPAY_ACCOUNT_NUMBER thật, xác minh đúng tài khoản nhận
    if (
      cfg.isConfigured &&
      payload.accountNumber &&
      payload.accountNumber.trim() !== cfg.accountNumber
    ) {
      const tx = this.transactionRepository.create({
        provider: 'sepay',
        externalTransactionId: externalId,
        gateway: payload.gateway ?? null,
        accountNumber: payload.accountNumber ?? null,
        referenceCode: payload.referenceCode ?? null,
        transferType: payload.transferType,
        transferAmount: Number(payload.transferAmount || 0),
        content: payload.content ?? null,
        transactionDate: payload.transactionDate ?? null,
        status: 'ignored',
        rawPayload: payload as unknown as Record<string, any>,
      });
      await this.transactionRepository.save(tx);
      return {
        success: true,
        status: 'ignored',
        message: 'Tài khoản nhận không khớp cấu hình cửa hàng',
      };
    }

    const matchedCode = this.extractOrderCode(payload.code, payload.content);

    return this.dataSource.transaction(async (manager) => {
      if (!matchedCode) {
        const tx = manager.create(PaymentTransaction, {
          provider: 'sepay',
          externalTransactionId: externalId,
          order: null,
          orderCodeMatched: null,
          gateway: payload.gateway ?? null,
          accountNumber: payload.accountNumber ?? null,
          referenceCode: payload.referenceCode ?? null,
          transferType: payload.transferType,
          transferAmount: Number(payload.transferAmount || 0),
          content: payload.content ?? null,
          transactionDate: payload.transactionDate ?? null,
          status: 'order_not_found',
          rawPayload: payload as unknown as Record<string, any>,
        });
        await manager.save(tx);
        return {
          success: true,
          status: 'order_not_found',
          orderCode: null,
          message: 'Không tìm thấy mã đơn hàng hợp lệ trong nội dung chuyển khoản',
        };
      }

      const order = await manager.findOne(Order, {
        where: { orderCode: matchedCode },
        lock: { mode: 'pessimistic_write' },
      });

      if (!order) {
        const tx = manager.create(PaymentTransaction, {
          provider: 'sepay',
          externalTransactionId: externalId,
          order: null,
          orderCodeMatched: matchedCode,
          gateway: payload.gateway ?? null,
          accountNumber: payload.accountNumber ?? null,
          referenceCode: payload.referenceCode ?? null,
          transferType: payload.transferType,
          transferAmount: Number(payload.transferAmount || 0),
          content: payload.content ?? null,
          transactionDate: payload.transactionDate ?? null,
          status: 'order_not_found',
          rawPayload: payload as unknown as Record<string, any>,
        });
        await manager.save(tx);
        return {
          success: true,
          status: 'order_not_found',
          orderCode: matchedCode,
        };
      }

      const txBase = {
        provider: 'sepay',
        externalTransactionId: externalId,
        order,
        orderCodeMatched: order.orderCode,
        gateway: payload.gateway ?? null,
        accountNumber: payload.accountNumber ?? null,
        referenceCode: payload.referenceCode ?? null,
        transferType: payload.transferType,
        transferAmount: Number(payload.transferAmount || 0),
        content: payload.content ?? null,
        transactionDate: payload.transactionDate ?? null,
        rawPayload: payload as unknown as Record<string, any>,
      };

      if (order.orderStatus === 'cancelled' || order.orderStatus === 'refunded') {
        await manager.save(
          manager.create(PaymentTransaction, {
            ...txBase,
            status: 'order_cancelled',
          }),
        );
        this.logger.warn(
          `Nhận chuyển khoản SePay cho đơn đã hủy/hoàn tiền: ${order.orderCode} (${payload.transferAmount}đ)`,
          this.context,
        );
        return {
          success: true,
          status: 'order_cancelled',
          orderCode: order.orderCode,
        };
      }

      if (order.paymentStatus === 'paid') {
        await manager.save(
          manager.create(PaymentTransaction, {
            ...txBase,
            status: 'already_paid',
          }),
        );
        return {
          success: true,
          status: 'already_paid',
          orderCode: order.orderCode,
        };
      }

      const expectedAmount = Math.round(Number(order.totalAmount));
      const receivedAmount = Math.round(Number(payload.transferAmount || 0));

      if (receivedAmount < expectedAmount) {
        await manager.save(
          manager.create(PaymentTransaction, {
            ...txBase,
            status: 'underpaid',
          }),
        );
        await manager.save(
          manager.create(OrderStatusHistory, {
            order: { id: order.id } as Order,
            fromStatus: order.orderStatus,
            toStatus: order.orderStatus,
            note: `Nhận chuyển khoản SePay chưa đủ số tiền: ${receivedAmount.toLocaleString()}đ / ${expectedAmount.toLocaleString()}đ (Mã GD: ${payload.referenceCode || externalId})`,
            changedBy: 'sepay-webhook',
          }),
        );
        this.logger.warn(
          `SePay underpaid cho đơn ${order.orderCode}: nhận ${receivedAmount}đ < ${expectedAmount}đ`,
          this.context,
        );
        return {
          success: true,
          status: 'underpaid',
          orderCode: order.orderCode,
          message: 'Số tiền chuyển khoản nhỏ hơn giá trị đơn hàng',
        };
      }

      const previousStatus = order.orderStatus;
      order.paymentStatus = 'paid';
      order.paymentReference = payload.referenceCode || `SEPAY-${externalId}`;
      order.paidAt = new Date();
      if (order.orderStatus === 'pending') {
        order.orderStatus = 'processing';
      }
      await manager.save(order);

      await manager.save(
        manager.create(OrderStatusHistory, {
          order: { id: order.id } as Order,
          fromStatus: previousStatus,
          toStatus: order.orderStatus,
          note: `Đã nhận chuyển khoản SePay VietQR ${receivedAmount.toLocaleString()}đ qua ${payload.gateway || cfg.bankCode} (Mã GD: ${order.paymentReference})`,
          changedBy: 'sepay-webhook',
        }),
      );

      await manager.save(
        manager.create(PaymentTransaction, {
          ...txBase,
          status: 'matched',
        }),
      );

      this.logger.log(
        `Xác nhận thanh toán SePay thành công cho đơn ${order.orderCode} (${receivedAmount.toLocaleString()}đ, ref=${order.paymentReference})`,
        this.context,
      );

      return {
        success: true,
        status: 'matched',
        orderCode: order.orderCode,
      };
    });
  }

  /**
   * POST /api/payments/sepay/simulate/:orderId
   * Chỉ hoạt động ngoài môi trường production để test luồng SePay Webhook trọn vẹn trên localhost.
   */
  async simulateSepayWebhook(
    userId: string,
    userRole: string,
    orderId: string,
  ) {
    const cfg = this.getSepayConfig();
    if (!cfg.allowSimulate) {
      throw new ForbiddenException({
        statusCode: 403,
        errorCode: 'SEPAY_SIMULATION_DISABLED',
        message: 'Tính năng giả lập webhook SePay đã bị tắt',
      });
    }

    const info = await this.getSepayPaymentInfo(userId, userRole, orderId);
    const now = new Date();
    const formattedDate = now.toISOString().replace('T', ' ').slice(0, 19);
    const syntheticId = Number(`${Date.now()}`.slice(-9));
    const referenceCode = `FT${now.getFullYear().toString().slice(-2)}${syntheticId}`;

    const payload: SepayWebhookDto = {
      id: syntheticId,
      gateway: info.bankCode,
      transactionDate: formattedDate,
      accountNumber: info.accountNumber,
      subAccount: '',
      code: info.transferContent,
      content: `${info.transferContent} Thanh toan don hang OrderMatrix`,
      transferType: 'in',
      description: `SIMULATED SEPAY ${info.transferContent}`,
      transferAmount: info.amount,
      accumulated: info.amount,
      referenceCode,
    };

    const result = await this.handleSepayWebhook(
      `Apikey ${cfg.apiKey}`,
      payload,
    );

    return {
      ...result,
      referenceCode,
      simulated: true,
    };
  }
}
