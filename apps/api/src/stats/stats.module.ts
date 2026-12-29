import { Module } from '@nestjs/common';
import { CostsModule } from '../costs/costs.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { StatsController } from './stats.controller.js';
import { StatsService } from './stats.service.js';

/** Tableau de bord. */
@Module({
  imports: [DatabaseModule, CostsModule],
  controllers: [StatsController],
  providers: [StatsService],
})
export class StatsModule {}
