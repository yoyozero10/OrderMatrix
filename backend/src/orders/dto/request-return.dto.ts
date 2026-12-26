import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RequestReturnDto {
  @ApiProperty({
    example: 'Sản phẩm không đúng màu đã đặt / có lỗi phần cứng khi mở hộp',
    description: 'Lý do yêu cầu đổi trả / hoàn tiền',
  })
  @IsNotEmpty({ message: 'Vui lòng nhập lý do đổi trả / hoàn tiền' })
  @IsString()
  @MaxLength(500, { message: 'Lý do tối đa 500 ký tự' })
  reason: string;
}
