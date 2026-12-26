import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AdjustStockDto {
  @ApiProperty({
    example: 10,
    description: 'Số lượng thay đổi (+ để nhập kho, - để xuất/điều chỉnh giảm)',
  })
  @IsNotEmpty({ message: 'Số lượng điều chỉnh không được để trống' })
  @Type(() => Number)
  @IsInt({ message: 'Số lượng điều chỉnh phải là số nguyên' })
  quantityDelta: number;

  @ApiPropertyOptional({
    example: 'Nhập lô hàng mới từ nhà phân phối',
    description: 'Ghi chú lý do điều chỉnh kho',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
