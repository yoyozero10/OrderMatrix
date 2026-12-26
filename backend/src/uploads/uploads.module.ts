import { Module } from '@nestjs/common';
import { LocalStorageService } from './local-storage.service';
import { UploadsController } from './uploads.controller';
import { STORAGE_DRIVER } from './storage.interface';

@Module({
  controllers: [UploadsController],
  providers: [
    LocalStorageService,
    {
      provide: STORAGE_DRIVER,
      useExisting: LocalStorageService,
    },
  ],
  exports: [STORAGE_DRIVER, LocalStorageService],
})
export class UploadsModule {}
