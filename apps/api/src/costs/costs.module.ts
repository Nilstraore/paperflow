import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CostGuard } from './cost-guard.js';

/** Suivi et plafond de la dépense. */
@Module({ imports: [DatabaseModule], providers: [CostGuard], exports: [CostGuard] })
export class CostsModule {}
