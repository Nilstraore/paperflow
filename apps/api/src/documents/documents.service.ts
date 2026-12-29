import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type {
  DocumentPage,
  DocumentQuery,
  DocumentSummary,
  UploadResponse,
} from '@paperflow/shared';
import { createHash } from 'node:crypto';
import { type Document, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import { ApiError } from '../errors/api-error.js';
import { FileStorage } from '../storage/file-storage.js';
import { detectMimeType } from './file-type.js';

const UNIQUE_VIOLATION = 'P2002';

/** Enregistre et consulte les documents. */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  /**
   * @param prisma accès à la base
   * @param storage stockage des fichiers
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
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
      const document = await this.prisma.document.create({
        data: {
          filename,
          mimeType,
          sizeBytes: content.length,
          sha256,
          storagePath,
          // Écriture imbriquée : le document et sa trace d'audit sont créés ensemble ou pas du tout.
          events: { create: { action: 'DOCUMENT_UPLOADED', actor: 'system' } },
        },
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
   * @param query filtre et pagination, déjà validés
   * @returns une page de documents, du plus récent au plus ancien
   */
  async list({ status, page, pageSize }: DocumentQuery): Promise<DocumentPage> {
    const where = status ? { status } : {};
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
   * @returns le document
   * @throws ApiError 404 s'il n'existe pas
   */
  async get(id: string): Promise<DocumentSummary> {
    return toSummary(await this.find(id));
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

/** Ne garde que les champs publics : ni empreinte, ni chemin de stockage. */
function toSummary(document: Document): DocumentSummary {
  const { id, filename, mimeType, sizeBytes, status, createdAt } = document;
  return { id, filename, mimeType, sizeBytes, status, createdAt: createdAt.toISOString() };
}
