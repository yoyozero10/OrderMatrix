import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { InventoryService } from './inventory.service';
import { AdjustStockDto } from './dto/adjust-stock.dto';

@ApiTags('Admin - Inventory')
@ApiBearerAuth('access-token')
@Controller('admin/inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminInventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('logs')
  @ApiOperation({ summary: 'Lấy nhật ký biến động tồn kho (Inventory Audit Log)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sku', required: false, type: String })
  @ApiQuery({ name: 'changeType', required: false, type: String })
  async getLogs(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('sku') sku?: string,
    @Query('changeType') changeType?: string,
  ) {
    return this.inventoryService.getLogs({ page, limit, sku, changeType });
  }

  @Get('low-stock')
  @ApiOperation({ summary: 'Danh sách SKU sắp hết hàng (stock <= threshold)' })
  @ApiQuery({ name: 'threshold', required: false, type: Number })
  async getLowStock(@Query('threshold') threshold?: number) {
    return this.inventoryService.getLowStockVariants(
      threshold !== undefined ? Number(threshold) : 5,
    );
  }

  @Post(':variantId/adjust')
  @ApiOperation({ summary: 'Nhập kho hoặc điều chỉnh tồn kho SKU có ghi nhật ký' })
  @ApiResponse({ status: 201, description: 'Cập nhật tồn kho và ghi log thành công' })
  async adjustStock(
    @Param('variantId') variantId: string,
    @Body() dto: AdjustStockDto,
    @Request() req,
  ) {
    return this.inventoryService.adjustStock(variantId, req.user.id, dto);
  }
}
