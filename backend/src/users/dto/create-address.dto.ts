import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAddressDto {
  @ApiPropertyOptional({ example: 'Nhà riêng', description: 'Nhãn địa chỉ (Nhà riêng, Công ty...)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  label?: string;

  @ApiProperty({ example: 'Nguyễn Văn Khách' })
  @IsNotEmpty({ message: 'Họ tên người nhận không được để trống' })
  @IsString()
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ example: '0987654321' })
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  @IsString()
  @MaxLength(30)
  phone: string;

  @ApiProperty({ example: '123 Đường Nguyễn Huệ' })
  @IsNotEmpty({ message: 'Địa chỉ không được để trống' })
  @IsString()
  @MaxLength(255)
  address: string;

  @ApiPropertyOptional({ example: 'Phường Bến Nghé' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ward?: string;

  @ApiPropertyOptional({ example: 'Quận 1' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;

  @ApiProperty({ example: 'TP. Hồ Chí Minh' })
  @IsNotEmpty({ message: 'Tỉnh / Thành phố không được để trống' })
  @IsString()
  @MaxLength(100)
  city: string;

  @ApiPropertyOptional({ example: true, description: 'Đặt làm địa chỉ mặc định' })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
