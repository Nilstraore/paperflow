import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ApiErrorBody } from '@paperflow/shared';
import type { Response } from 'express';
import { ApiError } from './api-error.js';

const DEFAULT_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: 'BAD_REQUEST', message: 'La requête est mal formée.' },
  404: { code: 'NOT_FOUND', message: 'Cette adresse n’existe pas.' },
  429: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Trop de demandes en peu de temps. Réessaie dans une minute.',
  },
  413: { code: 'FILE_TOO_LARGE', message: 'Le fichier dépasse la taille maximale autorisée.' },
};

/** Donne la même forme à toutes les erreurs, qu'elles viennent de notre code ou du cadre. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);

  /**
   * @param exception erreur interceptée, de n'importe quel type
   * @param host contexte de la requête
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const body = this.toBody(exception);
    host.switchToHttp().getResponse<Response>().status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ApiErrorBody {
    if (exception instanceof ApiError) {
      const { code, message, details } = exception;
      return { statusCode: exception.getStatus(), code, message, ...(details && { details }) };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const known = DEFAULT_ERRORS[statusCode];
      return { statusCode, ...(known ?? { code: 'HTTP_ERROR', message: 'Requête refusée.' }) };
    }

    // Le message d'une erreur imprévue peut citer des données : seul son type est journalisé.
    const name = exception instanceof Error ? exception.name : typeof exception;
    const code =
      exception instanceof Error && 'code' in exception ? ` (${String(exception.code)})` : '';
    this.logger.error(`Erreur imprévue : ${name}${code}`);
    return { statusCode: 500, code: 'INTERNAL_ERROR', message: 'Une erreur interne est survenue.' };
  }
}
