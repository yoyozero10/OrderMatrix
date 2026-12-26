import { IsOptional, IsString, IsNumber, IsEnum, IsBoolean, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export enum ProductSortBy {
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  NEWEST = 'newest',
  NAME_ASC = 'name_asc',
}

export class GetProductsDto {
  @ApiPropertyOptional({ example: 1, description: 'Trang hiện tại', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 10, description: 'Số lượng mỗi trang', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 10;

  @ApiPropertyOptional({ example: 'iphone', description: 'Từ khóa tìm kiếm (tên hoặc mô tả)' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 'uuid-category-id', description: 'Lọc theo ID danh mục' })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ example: 1000000, description: 'Giá tối thiểu (VNĐ)', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ example: 50000000, description: 'Giá tối đa (VNĐ)', minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({
    example: 'Natural Titanium',
    description: 'Lọc theo tên màu hoặc mã màu hex của biến thể',
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({
    example: '256GB,16GB',
    description: 'Lọc theo giá trị tùy chọn (Dung lượng, RAM, SSD, Kết nối...) phân tách bởi dấu phẩy',
  })
  @IsOptional()
  @IsString()
  optionValue?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Chỉ hiển thị sản phẩm đang còn hàng (ít nhất 1 SKU stock > 0)',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  inStockOnly?: boolean;

  @ApiPropertyOptional({ example: 'newest', enum: ProductSortBy, description: 'Sắp xếp theo' })
  @IsOptional()
  @IsEnum(ProductSortBy)
  sortBy?: ProductSortBy = ProductSortBy.NEWEST;
}
