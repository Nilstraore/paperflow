import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { ExtractionModule } from '../extraction/extraction.module.js';
import { JobProcessor } from './job-processor.js';
import { JobsModule } from './jobs.module.js';

/** Traitement des documents en file, réservé au worker. */
@Module({
  imports: [DatabaseModule, ExtractionModule, JobsModule],
  providers: [JobProcessor],
  exports: [JobProcessor],
})
export class ProcessingModule {}
