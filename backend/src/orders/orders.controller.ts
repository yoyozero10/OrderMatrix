import {
  Controller,
  Post,
  Get,
  Put,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  Request,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateOrderDto, GetOrdersDto } from './dto';
import { RequestReturnDto } from './dto/request-return.dto';

@ApiTags('Orders')
@ApiBearerAuth('access-token')
@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo đơn hàng từ giỏ hàng, một phần giỏ hàng, hoặc Mua ngay (hỗ trợ Idempotency-Key)' })
  @ApiResponse({ status: 201, description: 'Đơn hàng được tạo thành công' })
  @ApiResponse({
    status: 400,
    description: 'Giỏ hàng trống hoặc sản phẩm hết hàng',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async createOrder(
    @Request() req,
    @Body() dto: CreateOrderDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.ordersService.createOrder(req.user.id, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách đơn hàng của user' })
  @ApiResponse({
    status: 200,
    description: 'Danh sách đơn hàng với pagination',
  })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async getMyOrders(@Request() req, @Query() query: GetOrdersDto) {
    return this.ordersService.getMyOrders(req.user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết đơn hàng' })
  @ApiResponse({ status: 200, description: 'Chi tiết đơn hàng' })
  @ApiResponse({ status: 404, description: 'Đơn hàng không tồn tại' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async getOrderById(@Request() req, @Param('id') orderId: string) {
    return this.ordersService.getOrderById(req.user.id, orderId);
  }

  @Put(':id/cancel')
  @ApiOperation({
    summary: 'Hủy đơn hàng (chỉ hủy được khi ở trạng thái pending)',
  })
  @ApiResponse({ status: 200, description: 'Hủy đơn hàng thành công' })
  @ApiResponse({
    status: 400,
    description: 'Không thể hủy đơn hàng ở trạng thái hiện tại',
  })
  @ApiResponse({ status: 404, description: 'Đơn hàng không tồn tại' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async cancelOrder(@Request() req, @Param('id') orderId: string) {
    return this.ordersService.cancelOrder(req.user.id, orderId);
  }

  @Post(':id/pay')
  @ApiOperation({
    summary: 'Mô phỏng thanh toán trực tuyến cho đơn hàng',
  })
  @ApiResponse({ status: 200, description: 'Thanh toán thành công' })
  @ApiResponse({ status: 400, description: 'Đơn hàng không thể thanh toán hoặc đã hủy' })
  @ApiResponse({ status: 404, description: 'Đơn hàng không tồn tại' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async payOrder(@Request() req, @Param('id') orderId: string) {
    return this.ordersService.payOrder(req.user.id, orderId);
  }

  @Post(':id/return')
  @ApiOperation({
    summary: 'Gửi yêu cầu đổi trả / hoàn tiền (chỉ áp dụng cho đơn completed)',
  })
  @ApiResponse({ status: 201, description: 'Đã ghi nhận yêu cầu đổi trả / hoàn tiền' })
  @ApiResponse({ status: 400, description: 'Đơn hàng không ở trạng thái completed' })
  async requestReturn(
    @Request() req,
    @Param('id') orderId: string,
    @Body() dto: RequestReturnDto,
  ) {
    return this.ordersService.requestReturn(req.user.id, orderId, dto);
  }
}
