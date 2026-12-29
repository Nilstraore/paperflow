import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { RetentionService } from './retention.service.js';

/** Durée de conservation. */
@Module({
  imports: [ConfigModule, DatabaseModule, StorageModule],
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
