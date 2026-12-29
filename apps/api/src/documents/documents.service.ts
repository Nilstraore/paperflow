import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  type AuditEventView,
  type DocumentData,
  DocumentDataSchema,
  type DocumentPage,
  type DocumentQuery,
  type Extraction,
  type FullDocument,
  type UploadResponse,
} from '@paperflow/shared';
import { createHash } from 'node:crypto';
import { type Document, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import { ApiError } from '../errors/api-error.js';
import { JobQueue } from '../jobs/job-queue.js';
import { FileStorage } from '../storage/file-storage.js';
import { changeStatus } from './document-status.js';
import { reasonsOf, toAttempt, toAuditEvent, toSummary } from './document-view.js';
import { detectMimeType } from './file-type.js';

const UNIQUE_VIOLATION = 'P2002';

/** Enregistre et consulte les documents. */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  /**
   * @param prisma accès à la base
   * @param storage stockage des fichiers
   * @param queue file de traitement
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly queue: JobQueue,
  ) {}

  /**
   * Vérifie et enregistre un fichier. Un fichier déjà connu n'est ni enregistré ni retraité.
   *
   * @param filename nom d'origine, conservé pour l'affichage seulement
   * @param content contenu du fichier
   * @returns l'identifiant du document, nouveau ou existant
   * @throws ApiError 415 si le type réel n'est pas accepté
   */
  async upload(filename: string, content: Buffer): Promise<UploadResponse> {
    const mimeType = detectMimeType(content);
    if (!mimeType) {
      throw new ApiError(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'UNSUPPORTED_FILE_TYPE',
        'Seuls les fichiers PDF, PNG et JPG sont acceptés.',
      );
    }

    const sha256 = createHash('sha256').update(content).digest('hex');
    const known = await this.prisma.document.findUnique({ where: { sha256 } });
    if (known) {
      return { id: known.id, status: known.status, duplicate: true };
    }

    const storagePath = await this.storage.save(content);
    try {
      // Le document, sa trace d'audit et sa place dans la file sont créés ensemble ou pas du tout.
      const document = await this.prisma.$transaction(async (tx) => {
        const created = await tx.document.create({
          data: {
            filename,
            mimeType,
            sizeBytes: content.length,
            sha256,
            storagePath,
            events: { create: { action: 'DOCUMENT_UPLOADED', actor: 'operateur' } },
          },
        });
        await this.queue.enqueue(tx, created.id);
        return created;
      });
      this.logger.log(`Document ${document.id} reçu`);
      return { id: document.id, status: document.status, duplicate: false };
    } catch (error) {
      await this.storage.delete(storagePath);
      // Deux envois simultanés du même fichier : l'index unique laisse passer le premier seulement.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_VIOLATION
      ) {
        const winner = await this.prisma.document.findUniqueOrThrow({ where: { sha256 } });
        return { id: winner.id, status: winner.status, duplicate: true };
      }
      throw error;
    }
  }

  /**
   * @param query filtre, recherche et pagination, déjà validés
   * @returns une page de documents, du plus récent au plus ancien
   */
  async list({ status, q, page, pageSize }: DocumentQuery): Promise<DocumentPage> {
    const where = { ...(status && { status }), ...(q && { OR: matching(q) }) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.document.findMany({
        where,
        // L'identifiant départage deux documents créés au même instant.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.document.count({ where }),
    ]);
    return { items: items.map(toSummary), total, page, pageSize };
  }

  /**
   * @param id identifiant du document
   * @returns le document et l'historique de ses extractions
   * @throws ApiError 404 s'il n'existe pas
   */
  async get(id: string): Promise<FullDocument> {
    const document = await this.find(id);
    const newestFirst = { where: { documentId: id }, orderBy: { createdAt: 'desc' as const } };
    const [extractions, review, request] = await Promise.all([
      this.prisma.extraction.findMany(newestFirst),
      this.prisma.review.findFirst(newestFirst),
      this.prisma.auditEvent.findFirst({
        ...newestFirst,
        where: { documentId: id, action: 'REVIEW_REQUESTED' },
      }),
    ]);
    const attempts = extractions.map(toAttempt);
    // Une revue antérieure à la dernière extraction concerne un traitement précédent.
    const lastExtraction = extractions[0];
    const isCurrent = review && (!lastExtraction || review.createdAt > lastExtraction.createdAt);
    const currentReview = isCurrent ? review : null;

    return {
      ...toSummary(document),
      attempts,
      reasons: document.status === 'NEEDS_REVIEW' ? reasonsOf(request ?? undefined) : [],
      data:
        document.status === 'VALIDATED'
          ? currentReview
            ? (currentReview.correctedJson as FullDocument['data'])
            : withoutConfidence(attempts[0]?.parsed ?? null)
          : null,
      review: currentReview && {
        reviewer: currentReview.reviewer,
        decision: currentReview.decision,
        comment: currentReview.comment,
        createdAt: currentReview.createdAt.toISOString(),
      },
    };
  }

  /**
   * @param id identifiant du document
   * @returns ses événements d'audit, du plus ancien au plus récent
   * @throws ApiError 404 s'il n'existe pas
   */
  async audit(id: string): Promise<AuditEventView[]> {
    await this.find(id);
    const events = await this.prisma.auditEvent.findMany({
      where: { documentId: id },
      orderBy: { createdAt: 'asc' },
    });
    return events.map(toAuditEvent);
  }

  /**
   * Remet un document en file, à la demande explicite d'une personne.
   *
   * @param id identifiant du document
   * @throws ApiError 404 s'il n'existe pas, 409 s'il est déjà en file ou en cours de traitement
   */
  async reprocess(id: string): Promise<void> {
    await this.find(id);
    await this.prisma.$transaction(async (tx) => {
      await changeStatus(tx, id, 'UPLOADED', { action: 'REPROCESS_REQUESTED', actor: 'operateur' });
      await this.queue.enqueue(tx, id);
    });
  }

  /**
   * @param id identifiant du document
   * @returns le type et le contenu du fichier d'origine
   * @throws ApiError 404 si le document n'existe pas
   */
  async getFile(id: string): Promise<{ mimeType: string; content: Buffer }> {
    const { mimeType, storagePath } = await this.find(id);
    return { mimeType, content: await this.storage.read(storagePath) };
  }

  private async find(id: string): Promise<Document> {
    const document = await this.prisma.document.findUnique({ where: { id } });
    if (!document) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'DOCUMENT_NOT_FOUND', "Ce document n'existe pas.");
    }
    return document;
  }
}

/** Cherche un texte, sans tenir compte des majuscules, dans le fichier, le fournisseur ou le client. */
function matching(text: string): Prisma.DocumentWhereInput[] {
  // `%` et `_` ont un sens spécial dans LIKE : ici, ce sont des caractères ordinaires.
  const literal = text.replace(/[\\%_]/g, '\\$&');
  const contains = { contains: literal, mode: 'insensitive' as const };
  return [
    { filename: contains },
    { supplier: contains },
    { infos: { path: ['clientNom'], string_contains: literal, mode: 'insensitive' } },
  ];
}

/** Un document validé automatiquement a tous ses champs : seule la confiance est à retirer. */
function withoutConfidence(extraction: Extraction | null): DocumentData | null {
  return (
    extraction &&
    DocumentDataSchema.parse({
      type: extraction.type,
      champs: extraction.champs,
      infos: extraction.infos,
    })
  );
}
