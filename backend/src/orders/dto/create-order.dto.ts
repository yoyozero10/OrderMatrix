import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsObject,
  ValidateNested,
  IsIn,
  IsArray,
  IsUUID,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class ShippingAddressDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsNotEmpty({ message: 'Họ tên không được để trống' })
  @IsString()
  fullName: string;

  @ApiProperty({ example: '0901234567' })
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  @IsString()
  phone: string;

  @ApiProperty({ example: '123 Nguyễn Huệ' })
  @IsNotEmpty({ message: 'Địa chỉ không được để trống' })
  @IsString()
  address: string;

  @ApiPropertyOptional({ example: 'Phường Bến Nghé' })
  @IsOptional()
  @IsString()
  ward?: string;

  @ApiPropertyOptional({ example: 'Quận 1' })
  @IsOptional()
  @IsString()
  district?: string;

  @ApiProperty({ example: 'TP. Hồ Chí Minh' })
  @IsNotEmpty({ message: 'Thành phố không được để trống' })
  @IsString()
  city: string;
}

export class BuyNowItemDto {
  @ApiProperty({ example: 'uuid-variant-id', description: 'ID biến thể SKU mua ngay' })
  @IsUUID('4', { message: 'variantId phải là UUID hợp lệ' })
  variantId: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 99 })
  @Type(() => Number)
  @IsInt({ message: 'Số lượng phải là số nguyên' })
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  @Max(99, { message: 'Số lượng tối đa là 99' })
  quantity: number;
}

export class CreateOrderDto {
  @ApiProperty({ description: 'Địa chỉ giao hàng', type: ShippingAddressDto })
  @IsNotEmpty({ message: 'Địa chỉ giao hàng không được để trống' })
  @IsObject()
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;

  @ApiPropertyOptional({
    example: 'SEPAY',
    enum: ['COD', 'MOCK', 'SEPAY'],
    description: 'Phương thức thanh toán',
  })
  @IsOptional()
  @IsIn(['COD', 'MOCK', 'SEPAY'], {
    message: 'Phương thức thanh toán phải là COD, MOCK hoặc SEPAY',
  })
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: 'standard',
    enum: ['standard', 'express'],
    description: 'Phương thức vận chuyển (standard hoặc express)',
  })
  @IsOptional()
  @IsIn(['standard', 'express'], {
    message: 'Phương thức vận chuyển phải là standard hoặc express',
  })
  shippingMethod?: 'standard' | 'express';

  @ApiPropertyOptional({
    example: 'Giao hàng trong giờ hành chính',
    description: 'Ghi chú đơn hàng',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    example: 'APPLE10',
    description: 'Mã giảm giá (coupon code)',
  })
  @IsOptional()
  @IsString({ message: 'Mã giảm giá phải là chuỗi ký tự' })
  couponCode?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách ID các dòng giỏ hàng được chọn thanh toán (bỏ trống = thanh toán toàn bộ giỏ)',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true, message: 'Mỗi cartItemId phải là UUID hợp lệ' })
  cartItemIds?: string[];

  @ApiPropertyOptional({
    type: BuyNowItemDto,
    description: 'Mua ngay 1 biến thể SKU mà không ảnh hưởng giỏ hàng hiện tại',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BuyNowItemDto)
  buyNowItem?: BuyNowItemDto;

  @ApiPropertyOptional({
    example: 'chk-550e8400-e29b-41d4-a716-446655440000',
    description: 'Khóa chống tạo trùng đơn hàng (có thể gửi qua header Idempotency-Key)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  idempotencyKey?: string;
}
