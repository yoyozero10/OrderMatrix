import { IsOptional, IsIn, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export const FILTERABLE_ORDER_STATUSES = [
  'pending', 'processing', 'shipping', 'completed', 'return_requested', 'refunded', 'cancelled',
];

export class GetOrdersDto {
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
    example: 'pending',
    enum: FILTERABLE_ORDER_STATUSES,
    description: 'Lọc theo trạng thái đơn hàng',
  })
  @IsOptional()
  @IsIn(FILTERABLE_ORDER_STATUSES)
  orderStatus?: string;
}
