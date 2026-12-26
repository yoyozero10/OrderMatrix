import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  StorageDriver,
  StoredFileResult,
  UploadedImageFile,
} from './storage.interface';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

@Injectable()
export class LocalStorageService implements StorageDriver {
  private readonly uploadsRoot: string;

  constructor(private readonly configService: ConfigService) {
    this.uploadsRoot = path.join(process.cwd(), 'uploads');
  }

  async upload(
    file: UploadedImageFile,
    folder = 'products',
  ): Promise<StoredFileResult> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'UPLOAD_FILE_EMPTY',
        message: 'Vui lòng chọn tệp hình ảnh hợp lệ',
      });
    }

    const ext = ALLOWED_MIME_TYPES[file.mimetype?.toLowerCase()];
    if (!ext) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'UPLOAD_INVALID_MIME',
        message: 'Chỉ hỗ trợ tải lên ảnh định dạng JPG, PNG, WEBP hoặc GIF',
      });
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        errorCode: 'UPLOAD_FILE_TOO_LARGE',
        message: 'Dung lượng ảnh tối đa là 5MB',
      });
    }

    const safeFolder =
      folder.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'products';
    const targetDir = path.join(this.uploadsRoot, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const fullPath = path.join(targetDir, filename);
    await fs.writeFile(fullPath, file.buffer);

    const key = `${safeFolder}/${filename}`;
    const port = this.configService.get<string>('PORT') || '3001';
    const publicBaseUrl = (
      this.configService.get<string>('PUBLIC_BASE_URL') ||
      `http://localhost:${port}`
    ).replace(/\/$/, '');

    return {
      key,
      url: `${publicBaseUrl}/uploads/${key}`,
      filename,
      mimetype: file.mimetype,
      size: file.size,
      provider: 'local',
    };
  }

  async remove(key: string): Promise<void> {
    if (!key) return;
    const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.join(this.uploadsRoot, normalized);
    if (!fullPath.startsWith(this.uploadsRoot)) return;
    try {
      await fs.unlink(fullPath);
    } catch {
      // Ignore if file already removed
    }
  }
}
