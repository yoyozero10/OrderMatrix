import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService', () => {
  let service: LocalStorageService;

  beforeEach(() => {
    const configService = {
      get: jest.fn((key: string) => (key === 'PORT' ? '3001' : undefined)),
    } as unknown as ConfigService;
    service = new LocalStorageService(configService);
  });

  it('rejects empty files', async () => {
    await expect(
      service.upload({
        originalname: 'empty.png',
        mimetype: 'image/png',
        size: 0,
        buffer: Buffer.alloc(0),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unsupported MIME types (e.g. executable or PDF)', async () => {
    await expect(
      service.upload({
        originalname: 'malicious.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('fake-pdf'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects files larger than 5MB', async () => {
    await expect(
      service.upload({
        originalname: 'huge.jpg',
        mimetype: 'image/jpeg',
        size: 6 * 1024 * 1024,
        buffer: Buffer.from('abc'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('uploads a valid image and cleans it up cleanly', async () => {
    const result = await service.upload(
      {
        originalname: 'iphone.png',
        mimetype: 'image/png',
        size: 16,
        buffer: Buffer.from('fake-png-content'),
      },
      'test-uploads',
    );

    expect(result.provider).toBe('local');
    expect(result.key).toMatch(/^test-uploads\/\d+-[a-f0-9]+\.png$/);
    expect(result.url).toBe(`http://localhost:3001/uploads/${result.key}`);

    await service.remove(result.key);
  });
});
