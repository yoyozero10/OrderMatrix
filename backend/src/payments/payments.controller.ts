import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiHeader,
} from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { SepayWebhookDto } from './dto/sepay-webhook.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Payments - SePay')
@Controller('payments/sepay')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('orders/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Lấy thông tin mã VietQR SePay cho đơn hàng' })
  @ApiResponse({ status: 200, description: 'Thông tin chuyển khoản & URL mã VietQR' })
  async getSepayOrderInfo(@Request() req, @Param('id') orderId: string) {
    return this.paymentsService.getSepayPaymentInfo(
      req.user.id,
      req.user.role,
      orderId,
    );
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook nhận thông báo biến động số dư tự động từ SePay',
  })
  @ApiHeader({
    name: 'Authorization',
    description: 'Apikey <SEPAY_API_KEY>',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'Đã tiếp nhận và xử lý webhook' })
  @ApiResponse({ status: 401, description: 'Sai hoặc thiếu SePay API Key' })
  async handleSepayWebhook(
    @Headers('authorization') authHeader: string | undefined,
    @Body() payload: SepayWebhookDto,
  ) {
    return this.paymentsService.handleSepayWebhook(authHeader, payload);
  }

  @Post('simulate/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Giả lập webhook SePay xác nhận thanh toán (chỉ dùng ở môi trường dev)',
  })
  @ApiResponse({ status: 200, description: 'Giả lập nhận chuyển khoản SePay thành công' })
  @ApiResponse({ status: 403, description: 'Bị vô hiệu hóa ở production' })
  async simulateWebhook(@Request() req, @Param('id') orderId: string) {
    return this.paymentsService.simulateSepayWebhook(
      req.user.id,
      req.user.role,
      orderId,
    );
  }
}
