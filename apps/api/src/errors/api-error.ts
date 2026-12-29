import { HttpException, type HttpStatus } from '@nestjs/common';

/**
 * Erreur prévue, renvoyée telle quelle à l'appelant.
 *
 * Le message ne doit contenir ni contenu de document ni détail interne.
 */
export class ApiError extends HttpException {
  /**
   * @param status code HTTP
   * @param code identifiant stable, utilisable par un programme
   * @param message explication lisible
   * @param details précisions facultatives, par exemple les champs refusés
   */
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details?: string[],
  ) {
    super(message, status);
  }
}
