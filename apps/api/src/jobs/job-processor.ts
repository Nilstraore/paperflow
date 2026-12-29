import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { CostGuard } from '../costs/cost-guard.js';
import { PrismaService } from '../database/prisma.service.js';
import { changeStatus } from '../documents/document-status.js';
import { ExtractionService } from '../extraction/extraction.service.js';
import { LlmError } from '../llm/llm-client.js';
import { runWithContext } from '../request-context.js';
import { type ClaimedJob, JobLostError, JobQueue } from './job-queue.js';

const FIRST_DELAY_SECONDS = 5;
const MAX_DELAY_SECONDS = 300;

/** Exécute les traitements de la file, un par un. */
@Injectable()
export class JobProcessor {
  private readonly logger = new Logger(JobProcessor.name);

  /**
   * @param prisma accès à la base
   * @param queue file d'attente
   * @param extraction extraction des champs
   * @param costs plafond de dépense
   * @param config limites de tentatives et de durée
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: JobQueue,
    private readonly extraction: ExtractionService,
    private readonly costs: CostGuard,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Prend un traitement et l'exécute jusqu'au bout. Ne prend rien si le plafond de coût est atteint. Une erreur est enregistrée, jamais propagée.
   *
   * @returns faux si rien n'a été traité
   * @throws Error seulement si la base est injoignable
   */
  async runNext(): Promise<boolean> {
    if (!(await this.costs.allows())) {
      return false;
    }
    const job = await this.queue.claim();
    if (!job) {
      return false;
    }
    await runWithContext({ documentId: job.documentId }, () => this.process(job));
    return true;
  }

  private async process(job: ClaimedJob): Promise<void> {
    const renewal = setInterval(
      () => {
        this.queue.renew(job).catch(() => {
          this.logger.warn(`Traitement ${job.id} : verrou non renouvelé`);
        });
      },
      (this.config.jobTimeoutSeconds * 1000) / 3,
    );
    try {
      await this.execute(job);
    } catch (error) {
      await this.handleFailure(job, error);
    } finally {
      clearInterval(renewal);
    }
  }

  private async execute(job: ClaimedJob): Promise<void> {
    const { documentId } = job;
    if (job.attempts > this.config.maxJobAttempts) {
      // Le worker précédent est mort à la dernière tentative : on ne relance pas indéfiniment.
      throw new LlmError('Trop de tentatives interrompues.', false);
    }

    await this.start(documentId);
    const outcome = await this.extraction.extract(documentId);
    await this.prisma.$transaction(async (tx) => {
      // Le verdict et la fin du traitement sont enregistrés ensemble. Si un autre worker a repris
      // le document, `finish` échoue et le verdict est abandonné.
      await this.queue.finish(tx, job, 'DONE');
      await this.extraction.conclude(tx, documentId, outcome);
    });
  }

  /** Passe le document en PROCESSING, ou note une reprise s'il y était déjà. */
  private async start(documentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { status } = await tx.document.findUniqueOrThrow({ where: { id: documentId } });
      if (status === 'PROCESSING') {
        await tx.auditEvent.create({
          data: { documentId, action: 'PROCESSING_RESUMED', actor: 'system' },
        });
      } else {
        await changeStatus(tx, documentId, 'PROCESSING', {
          action: 'PROCESSING_STARTED',
          actor: 'system',
        });
      }
    });
  }

  private async handleFailure(job: ClaimedJob, error: unknown): Promise<void> {
    const { documentId, attempts } = job;
    if (error instanceof JobLostError) {
      this.logger.warn(`Document ${documentId} : repris par un autre worker, résultat abandonné`);
      return;
    }

    // Seul le type d'une erreur imprévue est gardé : son message pourrait citer le document.
    const reason =
      error instanceof LlmError ? error.message : error instanceof Error ? error.name : 'inconnue';
    const retryable = !(error instanceof LlmError) || error.retryable;
    const willRetry = retryable && attempts < this.config.maxJobAttempts;
    this.logger.warn(
      `Document ${documentId}, tentative ${String(attempts)} : ${reason} ${willRetry ? '(sera relancé)' : '(abandon)'}`,
    );

    try {
      await this.prisma.$transaction(async (tx) => {
        if (willRetry) {
          const delay = Math.min(FIRST_DELAY_SECONDS * 2 ** (attempts - 1), MAX_DELAY_SECONDS);
          await this.queue.retryLater(tx, job, delay);
          await tx.auditEvent.create({
            data: {
              documentId,
              action: 'PROCESSING_RETRY_SCHEDULED',
              actor: 'system',
              meta: { attempts, reason },
            },
          });
        } else {
          await this.queue.finish(tx, job, 'FAILED');
          await changeStatus(tx, documentId, 'FAILED', {
            action: 'PROCESSING_FAILED',
            actor: 'system',
            meta: { attempts, reason },
          });
        }
      });
    } catch (lost) {
      if (!(lost instanceof JobLostError)) {
        throw lost;
      }
    }
  }
}
