import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DocumentStatus, LastEvaluation, Stats } from '@paperflow/shared';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { CLOCK, type Clock, localDate } from '../config/clock.js';
import { CostGuard } from '../costs/cost-guard.js';
import { PrismaService } from '../database/prisma.service.js';

const DAYS_SHOWN = 30;

/** Partie utile d'un rapport d'évaluation. */
const ReportSchema = z
  .object({
    config: z.object({
      date: z.string(),
      model: z.string(),
      promptVersion: z.string(),
      threshold: z.string(),
      simulated: z.literal(false),
      skipped: z.literal(0),
    }),
    summary: z.object({ documents: z.number(), perfect: z.number() }),
    routing: z.array(z.object({ threshold: z.string(), dangerous: z.array(z.string()) })),
  })
  .transform(({ config, summary, routing }, context): LastEvaluation => {
    const chosen = routing.find((line) => line.threshold === config.threshold);
    if (!chosen) {
      context.addIssue({ code: 'custom', message: 'seuil absent du rapport' });
      return z.NEVER;
    }
    const { date, model, promptVersion } = config;
    return { date, model, promptVersion, ...summary, dangerous: chosen.dangerous.length };
  });

/** Chiffres du tableau de bord. */
@Injectable()
export class StatsService {
  private readonly logger = new Logger(StatsService.name);

  /**
   * @param prisma accès à la base
   * @param costs dépense du jour
   * @param config fuseau et dossier des rapports d'évaluation
   * @param clock horloge
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly costs: CostGuard,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** @returns les chiffres, calculés à la demande */
  async read(): Promise<Stats> {
    const [statuses, usage, readDocuments, today, daily, review, lastEvaluation] =
      await Promise.all([
        this.prisma.document.groupBy({ by: ['status'], _count: true }),
        this.prisma.extraction.aggregate({ _sum: { costUsd: true }, _avg: { latencyMs: true } }),
        this.prisma.document.count({ where: { extractions: { some: {} } } }),
        this.costs.today(),
        this.dailyCosts(),
        this.reviewCounts(),
        this.lastEvaluation(),
      ]);
    const byStatus: Partial<Record<DocumentStatus, number>> = {};
    for (const { status, _count } of statuses) {
      byStatus[status] = _count;
    }
    const totalUsd = usage._sum.costUsd?.toNumber() ?? 0;

    return {
      documents: { total: statuses.reduce((sum, { _count }) => sum + _count, 0), byStatus },
      review,
      costs: {
        todayUsd: today.spentUsd,
        dailyLimitUsd: today.limitUsd,
        suspended: today.suspended,
        totalUsd,
        averagePerDocumentUsd: readDocuments === 0 ? 0 : totalUsd / readDocuments,
        daily,
      },
      averageLatencyMs: usage._avg.latencyMs ?? 0,
      lastEvaluation,
    };
  }

  /** Dépense de chaque jour, jours vides compris, dans le fuseau choisi. */
  private async dailyCosts(): Promise<Stats['costs']['daily']> {
    const { timeZone } = this.config.review;
    const today = localDate(this.clock(), timeZone);
    // Les dates sont enregistrées en temps universel, sans fuseau : la conversion se fait en deux temps.
    return this.prisma.$queryRaw<{ day: string; costUsd: number }[]>`
      SELECT to_char(days.day, 'YYYY-MM-DD') AS "day",
             COALESCE(SUM(extraction."costUsd"), 0)::float8 AS "costUsd"
      FROM generate_series(${today}::date - ${DAYS_SHOWN - 1}::int, ${today}::date, '1 day') AS days(day)
      LEFT JOIN "Extraction" AS extraction
        ON extraction."createdAt" >= ((days.day::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
       AND extraction."createdAt" < (((days.day + interval '1 day')::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC')
      GROUP BY days.day
      ORDER BY days.day`;
  }

  /** Compte chaque document une seule fois, même s'il a été traité plusieurs fois. */
  private async reviewCounts(): Promise<Stats['review']> {
    const [row] = await this.prisma.$queryRaw<{ decided: number; sentToReview: number }[]>`
      SELECT COUNT(DISTINCT "documentId")::int AS "decided",
             COUNT(DISTINCT "documentId") FILTER (WHERE "action" = 'REVIEW_REQUESTED')::int
               AS "sentToReview"
      FROM "AuditEvent"
      WHERE "documentId" IS NOT NULL AND "action" IN ('AUTO_VALIDATED', 'REVIEW_REQUESTED')`;
    return row ?? { decided: 0, sentToReview: 0 };
  }

  /** Dernier rapport réel et complet, ou `null`. Un fichier illisible ne bloque pas le tableau de bord. */
  private async lastEvaluation(): Promise<LastEvaluation | null> {
    const directory = this.config.reportsDir;
    const names = await readdir(directory).catch((): string[] => []);
    // Le nom commence par la date : l'ordre alphabétique inverse donne le plus récent d'abord.
    for (const name of names
      .filter((file) => file.endsWith('.json'))
      .sort()
      .reverse()) {
      try {
        const report = ReportSchema.safeParse(
          JSON.parse(await readFile(join(directory, name), 'utf8')) as unknown,
        );
        if (report.success) {
          return report.data;
        }
      } catch {
        this.logger.warn(`Rapport d'évaluation illisible : ${name}`);
      }
    }
    return null;
  }
}
