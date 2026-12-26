import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class CreateReviewDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 5, description: 'Điểm đánh giá từ 1 đến 5 sao' })
  @Type(() => Number)
  @IsInt({ message: 'Số sao phải là số nguyên' })
  @Min(1, { message: 'Đánh giá tối thiểu là 1 sao' })
  @Max(5, { message: 'Đánh giá tối đa là 5 sao' })
  rating: number;

  @ApiProperty({
    example: 'Máy hoàn thiện Titan cực đẹp, pin trâu và giao hàng rất nhanh.',
    description: 'Nội dung nhận xét sản phẩm',
  })
  @IsNotEmpty({ message: 'Nội dung nhận xét không được để trống' })
  @IsString()
  @MaxLength(1500, { message: 'Nhận xét tối đa 1500 ký tự' })
  comment: string;
}
