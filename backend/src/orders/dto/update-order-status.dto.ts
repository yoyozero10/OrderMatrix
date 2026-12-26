import { IsNotEmpty, IsString, IsOptional, IsEnum, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateOrderStatusDto {
  @ApiProperty({
    example: 'shipping',
    enum: [
      'pending',
      'processing',
      'shipping',
      'completed',
      'return_requested',
      'refunded',
      'cancelled',
    ],
    description: 'Trạng thái mới',
  })
  @IsNotEmpty({ message: 'Trạng thái không được để trống' })
  @IsEnum(
    [
      'pending',
      'processing',
      'shipping',
      'completed',
      'return_requested',
      'refunded',
      'cancelled',
    ],
    {
      message:
        'Status phải là: pending, processing, shipping, completed, return_requested, refunded, cancelled',
    },
  )
  status: string;

  @ApiPropertyOptional({
    example: 'Đã bàn giao cho đơn vị vận chuyển',
    description: 'Ghi chú (tùy chọn)',
  })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({
    example: 'OrderMatrix Express',
    description: 'Đơn vị vận chuyển (khi chuyển sang trạng thái shipping)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shippingCarrier?: string;

  @ApiPropertyOptional({
    example: 'OMX-20261226-A1B2C3',
    description: 'Mã vận đơn (tự sinh nếu bỏ trống khi chuyển sang shipping)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  trackingCode?: string;
}
