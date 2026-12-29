import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  checkRules,
  type DocumentData,
  type DocumentQuery,
  type Extraction,
  INFO_FIELDS,
  type Reason,
  REASON_LABELS,
  type ReviewQueue,
  type ReviewRequest,
} from '@paperflow/shared';
import { isDeepStrictEqual } from 'node:util';
import { Prisma } from '../../generated/prisma/client.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { CLOCK, type Clock, localDate } from '../config/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { changeStatus } from '../documents/document-status.js';
import { overviewColumns, reasonsOf, toSummary } from '../documents/document-view.js';
import { ApiError } from '../errors/api-error.js';

/** File de revue et décisions des réviseurs. */
@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  /**
   * @param prisma accès à la base
   * @param config réglages des règles de cohérence
   * @param clock horloge, pour repérer une date future
   */
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * @param query pagination, déjà validée
   * @returns les documents à vérifier, du plus ancien au plus récent
   */
  async queue({ page, pageSize }: Pick<DocumentQuery, 'page' | 'pageSize'>): Promise<ReviewQueue> {
    const where = { status: 'NEEDS_REVIEW' as const };
    const [documents, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        include: {
          events: {
            where: { action: 'REVIEW_REQUESTED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.document.count({ where }),
    ]);
    const items = documents.map((document) => ({
      ...toSummary(document),
      reasons: reasonsOf(document.events[0]),
    }));
    return { items, total, page, pageSize };
  }

  /**
   * Enregistre la décision d'un réviseur.
   *
   * @param documentId document vérifié
   * @param request décision, déjà validée par le schéma
   * @throws ApiError 404 si le document n'existe pas, 409 s'il n'attend pas de revue, 422 si les
   *   données restent incohérentes et que le réviseur ne l'a pas confirmé
   */
  async decide(documentId: string, request: ReviewRequest): Promise<void> {
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { extractions: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!document) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'DOCUMENT_NOT_FOUND', "Ce document n'existe pas.");
    }

    const data = request.decision === 'VALIDATED' ? request.data : null;
    const warnings = data ? this.check(data) : [];
    if (request.decision === 'VALIDATED' && warnings.length > 0 && !request.acceptWarnings) {
      throw new ApiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'RULES_NOT_MET',
        'Les données restent incohérentes. Corrige-les, ou confirme que le document est ainsi.',
        warnings.map(({ champ, code }) => `${champ} : ${REASON_LABELS[code]}`),
      );
    }

    const parsed = (document.extractions[0]?.parsed ?? null) as Extraction | null;
    const { decision, reviewer, comment } = request;
    await this.prisma.$transaction(async (tx) => {
      await changeStatus(
        tx,
        documentId,
        decision,
        {
          action: decision === 'VALIDATED' ? 'REVIEW_VALIDATED' : 'REVIEW_REJECTED',
          actor: reviewer,
          meta: {
            // Les noms des champs seulement : l'audit ne copie pas le contenu du document.
            ...(data && { correctedFields: changedFields(parsed, data) }),
            ...(warnings.length > 0 && { acceptedWarnings: warnings.map(({ code }) => code) }),
          },
        },
        // Le traitement automatique a aussi le droit de valider, mais pas depuis cette route.
        ['NEEDS_REVIEW'],
      );
      await tx.review.create({
        data: {
          documentId,
          reviewer,
          decision,
          correctedJson: data ?? Prisma.DbNull,
          comment: comment ?? null,
        },
      });
      if (data) {
        await tx.document.update({ where: { id: documentId }, data: overviewColumns(data) });
      }
    });
    this.logger.log(`Document ${documentId} : revue terminée (${decision})`);
  }

  private check(data: DocumentData): Reason[] {
    const { amountTolerance, timeZone } = this.config.review;
    return checkRules(data, { amountTolerance, today: localDate(this.clock(), timeZone) });
  }
}

/** Noms des champs que le réviseur a changés. Tous, si rien n'avait pu être lu. */
function changedFields(before: Extraction | null, after: DocumentData): string[] {
  const read: Record<string, unknown> = before?.type === after.type ? before.champs : {};
  const champs = Object.entries(after.champs)
    .filter(([champ, value]) => !isDeepStrictEqual(read[champ], value))
    .map(([champ]) => champ);
  const { infos } = after;
  // Un texte vide et une information non envoyée veulent dire la même chose : absente du document.
  const changedInfos = infos
    ? INFO_FIELDS.filter((field) => (before?.infos?.[field] || '') !== (infos[field] || ''))
    : [];
  return [...champs, ...changedInfos];
}
