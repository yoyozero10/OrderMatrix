import {
  BadRequestException,
  Controller,
  Inject,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { STORAGE_DRIVER } from './storage.interface';
import type { StorageDriver, UploadedImageFile } from './storage.interface';

@ApiTags('Admin - Uploads')
@ApiBearerAuth('access-token')
@Controller('admin/uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class UploadsController {
  constructor(
    @Inject(STORAGE_DRIVER)
    private readonly storage: StorageDriver,
  ) {}

  @Post('image')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Tải lên hình ảnh sản phẩm/biến thể (JPG, PNG, WEBP, GIF ≤ 5MB)',
  })
  @ApiResponse({ status: 201, description: 'Tải ảnh thành công, trả về URL công khai' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadImage(
    @UploadedFile() file?: UploadedImageFile,
    @Query('folder') folder?: string,
  ) {
    if (!file) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'UPLOAD_FILE_REQUIRED',
        message: 'Thiếu tệp tải lên (field: file)',
      });
    }
    return this.storage.upload(file, folder || 'products');
  }
}
