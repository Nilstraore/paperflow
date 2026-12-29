import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { JobQueue } from './job-queue.js';

/** File d'attente, utilisée par l'API pour ajouter et par le worker pour traiter. */
@Module({ imports: [DatabaseModule], providers: [JobQueue], exports: [JobQueue] })
export class JobsModule {}
