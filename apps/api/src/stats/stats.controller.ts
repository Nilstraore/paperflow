import { Controller, Get } from '@nestjs/common';
import type { Stats } from '@paperflow/shared';
import { StatsService } from './stats.service.js';

/** Chiffres du tableau de bord. */
@Controller('stats')
export class StatsController {
  /** @param stats service des chiffres */
  constructor(private readonly stats: StatsService) {}

  /**
   * `GET /stats`.
   *
   * @returns volumes, taux de revue, coûts et dernière évaluation
   */
  @Get()
  read(): Promise<Stats> {
    return this.stats.read();
  }
}
