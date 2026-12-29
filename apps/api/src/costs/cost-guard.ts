import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { CLOCK, type Clock } from '../config/clock.js';
import { PrismaService } from '../database/prisma.service.js';

/** Dépense du jour. */
export interface DailyCost {
  readonly spentUsd: number;
  readonly limitUsd: number;
  /** Vrai si le plafond est atteint : aucun nouveau document n'est traité avant demain. */
  readonly suspended: boolean;
}

/** Suspend les traitements quand la dépense du jour atteint le plafond. */
@Injectable()
export class CostGuard {
  private readonly logger = new Logger(CostGuard.name);

  /**
   * @param prisma accès à la base
   * @param config plafond et fuseau horaire
   * @param clock horloge, pour savoir quel jour on est
   */
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** @returns la dépense depuis minuit, heure locale */
  async today(): Promise<DailyCost> {
    const { _sum } = await this.prisma.extraction.aggregate({
      where: { createdAt: { gte: await this.startOfDay() } },
      _sum: { costUsd: true },
    });
    const spentUsd = _sum.costUsd?.toNumber() ?? 0;
    const limitUsd = this.config.dailyCostLimitUsd;
    return { spentUsd, limitUsd, suspended: spentUsd >= limitUsd };
  }

  /**
   * À appeler avant de prendre un document. Le premier refus du jour est noté dans l'audit.
   *
   * Le contrôle a lieu avant l'appel, dont le coût n'est pas encore connu : le plafond peut donc être
   * dépassé du prix des documents en cours.
   *
   * @returns vrai si un nouveau document peut être traité
   */
  async allows(): Promise<boolean> {
    const { spentUsd, limitUsd, suspended } = await this.today();
    if (suspended) {
      await this.reportOnce(spentUsd, limitUsd);
    }
    return !suspended;
  }

  private async reportOnce(spentUsd: number, limitUsd: number): Promise<void> {
    const since = await this.startOfDay();
    const isFirst = await this.prisma.$transaction(async (tx) => {
      // Un verrou à nom fixe : deux workers n'écrivent pas l'événement en même temps.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('paperflow:plafond'))`;
      const where = { action: 'DAILY_LIMIT_REACHED', createdAt: { gte: since } };
      if ((await tx.auditEvent.count({ where })) > 0) {
        return false;
      }
      await tx.auditEvent.create({
        data: { action: where.action, actor: 'system', meta: { spentUsd, limitUsd } },
      });
      return true;
    });
    if (isFirst) {
      this.logger.warn(
        `Plafond de ${String(limitUsd)} $ US atteint : traitements suspendus jusqu'à demain.`,
      );
    }
  }

  /** Minuit dans le fuseau choisi. PostgreSQL connaît les changements d'heure. */
  private async startOfDay(): Promise<Date> {
    const { timeZone } = this.config.review;
    const [row] = await this.prisma.$queryRaw<{ start: Date }[]>`
      SELECT date_trunc('day', ${this.clock()}::timestamptz, ${timeZone}) AS start`;
    if (!row) {
      throw new Error('PostgreSQL n’a pas rendu la date du jour.');
    }
    return row.start;
  }
}
