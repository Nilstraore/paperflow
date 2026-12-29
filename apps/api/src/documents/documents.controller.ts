import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type AuditEventView,
  type DocumentPage,
  type DocumentQuery,
  DocumentQuerySchema,
  type FullDocument,
  type UploadResponse,
} from '@paperflow/shared';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiError } from '../errors/api-error.js';
import { idPipe } from '../errors/id.pipe.js';
import { ZodValidationPipe } from '../errors/zod-validation.pipe.js';
import { DocumentsService } from './documents.service.js';

/** Routes de téléversement et de consultation des documents. */
@Controller('documents')
export class DocumentsController {
  /** @param documents service des documents */
  constructor(private readonly documents: DocumentsService) {}

  /**
   * `POST /documents` : reçoit un fichier dans le champ `file`.
   *
   * @param file fichier reçu, gardé en mémoire et limité en taille par `MulterModule`
   * @param response réponse HTTP, pour choisir entre 202 (nouveau) et 200 (déjà connu)
   * @returns l'identifiant et le statut du document
   * @throws ApiError 400 sans fichier, 413 s'il est trop gros, 415 si son type est refusé,
   *   429 après trop d'envois
   */
  @Post()
  @UseGuards(ThrottlerGuard)
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UploadResponse> {
    if (!file) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        'FILE_MISSING',
        'Joins un fichier dans le champ « file ».',
      );
    }
    const result = await this.documents.upload(file.originalname, file.buffer);
    response.status(result.duplicate ? HttpStatus.OK : HttpStatus.ACCEPTED);
    return result;
  }

  /**
   * `GET /documents`.
   *
   * @param query filtre par statut et pagination
   * @returns une page de documents
   */
  @Get()
  list(
    @Query(new ZodValidationPipe(DocumentQuerySchema)) query: DocumentQuery,
  ): Promise<DocumentPage> {
    return this.documents.list(query);
  }

  /**
   * `GET /documents/:id`.
   *
   * @param id identifiant du document
   * @returns le document et l'historique de ses extractions
   */
  @Get(':id')
  get(@Param('id', idPipe) id: string): Promise<FullDocument> {
    return this.documents.get(id);
  }

  /**
   * `GET /documents/:id/audit`.
   *
   * @param id identifiant du document
   * @returns ses événements d'audit
   */
  @Get(':id/audit')
  audit(@Param('id', idPipe) id: string): Promise<AuditEventView[]> {
    return this.documents.audit(id);
  }

  /**
   * `POST /documents/:id/reprocess` : relance l'extraction.
   *
   * @param id identifiant du document
   * @throws ApiError 409 si le document est déjà en file ou en cours de traitement, 429 après
   *   trop de demandes
   */
  @Post(':id/reprocess')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  reprocess(@Param('id', idPipe) id: string): Promise<void> {
    return this.documents.reprocess(id);
  }

  /**
   * `GET /documents/:id/file` : fichier d'origine, pour l'aperçu.
   *
   * @param id identifiant du document
   * @param response réponse HTTP, pour interdire la mise en cache
   * @returns le contenu, avec le type détecté au téléversement
   */
  @Get(':id/file')
  async getFile(
    @Param('id', idPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { mimeType, content } = await this.documents.getFile(id);
    response.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return new StreamableFile(content, { type: mimeType, disposition: 'inline' });
  }
}
