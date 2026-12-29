import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { PricingService } from '../pricing/pricing.service.js';
import { StorageModule } from '../storage/storage.module.js';
import { ExtractionService } from './extraction.service.js';

/** Extraction des champs avec Claude, ou avec le faux client en mode démo. */
@Module({
  imports: [DatabaseModule, StorageModule, LlmModule],
  providers: [ExtractionService, PricingService],
  exports: [ExtractionService],
})
export class ExtractionModule {}
