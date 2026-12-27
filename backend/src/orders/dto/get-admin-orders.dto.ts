import { IsOptional, IsString, IsIn, IsInt, IsDateString, Matches, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { FILTERABLE_ORDER_STATUSES } from './get-orders.dto';

export class GetAdminOrdersDto {
  @ApiPropertyOptional({ example: 1, description: 'Trang hiện tại', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 10, description: 'Số lượng mỗi trang (tối đa 50)', minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 10;

  @ApiPropertyOptional({
    example: 'processing',
    enum: FILTERABLE_ORDER_STATUSES,
    description: 'Lọc theo trạng thái đơn hàng',
  })
  @IsOptional()
  @IsIn(FILTERABLE_ORDER_STATUSES)
  orderStatus?: string;

  @ApiPropertyOptional({ example: 'ORD-20260416', description: 'Tìm kiếm theo mã đơn hoặc tên khách hàng' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-04-30' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  endDate?: string;
}
