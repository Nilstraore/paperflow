import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Extraction, type Reason, reviewReasons } from '@paperflow/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { CLOCK, type Clock, localDate } from '../config/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { changeStatus } from '../documents/document-status.js';
import { overviewColumns } from '../documents/document-view.js';
import type { AcceptedMimeType } from '../documents/file-type.js';
import { LlmClient } from '../llm/llm-client.js';
import { costOf, type Price, PricingService } from '../pricing/pricing.service.js';
import { FileStorage } from '../storage/file-storage.js';
import { PROMPTS } from './prompts/index.js';
import { type ExtractionAttempt, runExtraction } from './run-extraction.js';

/** Lecture, ou `null`, et verdict : sans raison, le document est validé automatiquement. */
export interface ExtractionOutcome {
  readonly extraction: Extraction | null;
  readonly reasons: readonly Reason[];
}

/** Extrait les champs d'un document et enregistre chaque essai. */
@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);

  /**
   * @param prisma accès à la base
   * @param storage fichiers téléversés
   * @param client modèle réel ou simulé
   * @param pricing prix des modèles
   * @param config réglages
   * @param clock horloge, pour repérer une date future
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly client: LlmClient,
    private readonly pricing: PricingService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Interroge le modèle et enregistre chaque essai, sans changer l'état du document.
   *
   * @param documentId document à lire
   * @returns le verdict
   * @throws LlmError si le modèle n'a pas pu répondre
   */
  async extract(documentId: string): Promise<ExtractionOutcome> {
    const document = await this.prisma.document.findUniqueOrThrow({ where: { id: documentId } });
    // Le prix d'abord : s'il manque, on s'arrête avant de payer un appel.
    const price = await this.pricing.getPrice(this.client.model);

    const { extraction } = await runExtraction({
      client: this.client,
      content: await this.storage.read(document.storagePath),
      mimeType: document.mimeType as AcceptedMimeType,
      filename: document.filename,
      prompt: PROMPTS[this.config.promptVersion],
      maxAttempts: this.config.maxExtractionAttempts,
      onAttempt: (attempt) => this.record(documentId, attempt, price),
    });
    if (!extraction) {
      return { extraction, reasons: [{ champ: '*', code: 'INVALID' }] };
    }
    const { timeZone, ...settings } = this.config.review;
    const today = localDate(this.clock(), timeZone);
    return { extraction, reasons: reviewReasons(extraction, { ...settings, today }) };
  }

  /**
   * Enregistre le verdict et le résumé de la lecture.
   *
   * @param tx transaction en cours
   * @param documentId document traité
   * @param outcome verdict renvoyé par `extract`
   */
  async conclude(
    tx: Prisma.TransactionClient,
    documentId: string,
    { extraction, reasons }: ExtractionOutcome,
  ): Promise<void> {
    await tx.document.update({ where: { id: documentId }, data: overviewColumns(extraction) });
    if (reasons.length === 0) {
      await changeStatus(tx, documentId, 'VALIDATED', {
        action: 'AUTO_VALIDATED',
        actor: 'system',
      });
    } else {
      await changeStatus(tx, documentId, 'NEEDS_REVIEW', {
        action: 'REVIEW_REQUESTED',
        actor: 'system',
        meta: { reasons: reasons.map((reason) => ({ ...reason })) },
      });
    }
  }

  private async record(
    documentId: string,
    attempt: ExtractionAttempt,
    price: Price,
  ): Promise<void> {
    const { rawOutput, parsed, errors, ...columns } = attempt;
    const costUsd = costOf(price, attempt.inputTokens, attempt.outputTokens);

    await this.prisma.$transaction([
      this.prisma.extraction.create({
        data: {
          ...columns,
          documentId,
          costUsd,
          rawOutput: rawOutput as Prisma.InputJsonObject,
          parsed: parsed ?? Prisma.DbNull,
          errors: errors.length > 0 ? [...errors] : Prisma.DbNull,
        },
      }),
      this.prisma.auditEvent.create({
        data: {
          documentId,
          action: 'EXTRACTION_ATTEMPTED',
          actor: 'system',
          meta: { attempt: attempt.attempt, valid: attempt.valid, model: attempt.model },
        },
      }),
    ]);
    this.logger.log(
      `Document ${documentId}, essai ${String(attempt.attempt)} : ${attempt.valid ? 'valide' : 'invalide'}`,
    );
  }
}
