import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString } from 'class-validator';

export class SepayWebhookDto {
  @ApiProperty({ example: 92704, description: 'ID giao dịch duy nhất từ SePay' })
  @Type(() => Number)
  @IsNumber()
  id: number;

  @ApiPropertyOptional({ example: 'MBBank', description: 'Ngân hàng nhận giao dịch' })
  @IsOptional()
  @IsString()
  gateway?: string;

  @ApiPropertyOptional({ example: '2026-12-27 15:00:00' })
  @IsOptional()
  @IsString()
  transactionDate?: string;

  @ApiPropertyOptional({ example: '090123456789' })
  @IsOptional()
  @IsString()
  accountNumber?: string;

  @ApiPropertyOptional({ example: '' })
  @IsOptional()
  @IsString()
  subAccount?: string | null;

  @ApiPropertyOptional({ example: 'ORD2026122775D465' })
  @IsOptional()
  @IsString()
  code?: string | null;

  @ApiPropertyOptional({ example: 'ORD2026122775D465 thanh toan don hang' })
  @IsOptional()
  @IsString()
  content?: string | null;

  @ApiProperty({ example: 'in', description: 'in (tiền vào) hoặc out (tiền ra)' })
  @IsString()
  transferType: string;

  @ApiPropertyOptional({ example: 'NGUYEN VAN A chuyen tien' })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ example: 22770000 })
  @Type(() => Number)
  @IsNumber()
  transferAmount: number;

  @ApiPropertyOptional({ example: 105000000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  accumulated?: number;

  @ApiPropertyOptional({ example: 'FT263610012345' })
  @IsOptional()
  @IsString()
  referenceCode?: string | null;
}
