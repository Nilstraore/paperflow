import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { ApiError } from '../errors/api-error.js';

const PUBLIC = 'route-publique';

/** Laisse une route accessible sans jeton. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Demande le jeton `API_TOKEN` sur toutes les routes, s'il est configuré. */
@Injectable()
export class ApiTokenGuard implements CanActivate {
  /**
   * @param config jeton attendu, vide pour un essai local sans protection
   * @param reflector lit la marque `Public` d'une route
   */
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly reflector: Reflector,
  ) {}

  /**
   * @param context requête en cours
   * @returns vrai si la requête peut continuer
   * @throws ApiError 401 si le jeton est absent ou faux
   */
  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (this.config.apiToken === '' || isPublic) {
      return true;
    }
    const header = context.switchToHttp().getRequest<Request>().headers.authorization ?? '';
    if (!sameSecret(header, `Bearer ${this.config.apiToken}`)) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Jeton d’accès absent ou faux.');
    }
    return true;
  }
}

/**
 * Compare en temps constant : une comparaison ordinaire s'arrête à la première différence, et sa durée
 * révélerait le jeton caractère par caractère. Le hachage donne deux textes de même longueur.
 */
function sameSecret(given: string, expected: string): boolean {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
