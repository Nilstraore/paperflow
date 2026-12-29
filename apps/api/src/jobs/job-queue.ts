import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { PrismaService } from '../database/prisma.service.js';

/** Traitement pris en charge. `attempts` identifie cette prise en charge précise. */
export interface ClaimedJob {
  readonly id: string;
  readonly documentId: string;
  readonly attempts: number;
}

/** Levée quand un autre worker a repris le traitement entre-temps. */
export class JobLostError extends Error {
  constructor() {
    super('Ce traitement a été repris par un autre worker.');
    this.name = 'JobLostError';
  }
}

/** File d'attente rangée dans PostgreSQL. */
@Injectable()
export class JobQueue {
  /**
   * @param prisma accès à la base
   * @param config délai au-delà duquel un traitement est considéré comme abandonné
   */
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Ajoute un document à la file.
   *
   * @param tx transaction qui enregistre aussi le document : l'un n'existe pas sans l'autre
   * @param documentId document à traiter
   */
  async enqueue(tx: Prisma.TransactionClient, documentId: string): Promise<void> {
    await tx.job.create({ data: { documentId } });
  }

  /**
   * Prend le plus ancien traitement disponible, ou un traitement abandonné par un worker en panne.
   *
   * `FOR UPDATE SKIP LOCKED` verrouille la ligne choisie et ignore celles que d'autres workers
   * viennent de verrouiller : deux workers n'obtiennent jamais le même traitement, sans s'attendre.
   *
   * @returns le traitement, ou `null` si la file est vide
   */
  async claim(): Promise<ClaimedJob | null> {
    const jobs = await this.prisma.$queryRaw<ClaimedJob[]>`
      UPDATE "Job"
      SET "state" = 'RUNNING', "lockedAt" = CURRENT_TIMESTAMP, "attempts" = "attempts" + 1
      WHERE "id" = (
        SELECT "id" FROM "Job"
        WHERE ("state" = 'PENDING' AND "runAfter" <= CURRENT_TIMESTAMP)
           OR ("state" = 'RUNNING'
               AND "lockedAt" < CURRENT_TIMESTAMP - make_interval(secs => ${this.config.jobTimeoutSeconds}))
        ORDER BY "createdAt"
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "id", "documentId", "attempts"`;
    return jobs[0] ?? null;
  }

  /**
   * Signale que le traitement est toujours en cours, pour qu'aucun worker ne le reprenne.
   *
   * @param job traitement en cours
   */
  async renew(job: ClaimedJob): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "Job" SET "lockedAt" = CURRENT_TIMESTAMP
      WHERE "id" = ${job.id} AND "attempts" = ${job.attempts} AND "state" = 'RUNNING'`;
  }

  /**
   * Termine le traitement, avec succès ou non.
   *
   * @param tx transaction qui enregistre aussi le résultat du document
   * @param job traitement en cours
   * @param state état final
   * @throws JobLostError si un autre worker l'a repris : la transaction est alors annulée
   */
  async finish(
    tx: Prisma.TransactionClient,
    job: ClaimedJob,
    state: 'DONE' | 'FAILED',
  ): Promise<void> {
    const { count } = await tx.job.updateMany({
      where: { id: job.id, attempts: job.attempts, state: 'RUNNING' },
      data: { state, lockedAt: null },
    });
    if (count === 0) {
      throw new JobLostError();
    }
  }

  /**
   * Remet le traitement en attente après une erreur passagère.
   *
   * @param tx transaction en cours
   * @param job traitement en cours
   * @param delaySeconds attente avant la prochaine tentative
   * @throws JobLostError si un autre worker l'a repris
   */
  async retryLater(
    tx: Prisma.TransactionClient,
    job: ClaimedJob,
    delaySeconds: number,
  ): Promise<void> {
    const count = await tx.$executeRaw`
      UPDATE "Job"
      SET "state" = 'PENDING', "lockedAt" = NULL,
          "runAfter" = CURRENT_TIMESTAMP + make_interval(secs => ${delaySeconds})
      WHERE "id" = ${job.id} AND "attempts" = ${job.attempts} AND "state" = 'RUNNING'`;
    if (count === 0) {
      throw new JobLostError();
    }
  }
}
