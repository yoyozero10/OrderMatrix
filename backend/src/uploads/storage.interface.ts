export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface StoredFileResult {
  key: string;
  url: string;
  filename: string;
  mimetype: string;
  size: number;
  provider: 'local' | 's3' | 'cloudinary';
}

export const STORAGE_DRIVER = Symbol('STORAGE_DRIVER');

export interface StorageDriver {
  upload(file: UploadedImageFile, folder?: string): Promise<StoredFileResult>;
  remove(key: string): Promise<void>;
}
