import { Logger, type INestApplication } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { runWithContext } from '../request-context.js';

/** Un identifiant reçu de l'extérieur finit dans les journaux : sa forme est contrôlée. */
const REQUEST_ID = /^[\w-]{8,64}$/;

/**
 * Règle ce qui concerne toutes les requêtes : en-têtes de sécurité, identifiant et journal d'accès.
 *
 * Aucun en-tête CORS n'est envoyé : un navigateur interdit donc aux autres sites de lire l'API.
 * L'interface passe par le même domaine et n'en a pas besoin.
 *
 * @param app application avant son démarrage
 */
export function configureHttp(app: INestApplication): void {
  const logger = new Logger('HTTP');
  // L'adresse du client vient du relais (Nginx), seulement s'il est sur le réseau interne.
  (app as NestExpressApplication).set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(helmet());
  app.use((request: Request, response: Response, next: NextFunction) => {
    const received = request.get('x-request-id') ?? '';
    const requestId = REQUEST_ID.test(received) ? received : randomUUID();
    const startedAt = performance.now();
    response.set('X-Request-Id', requestId);

    runWithContext({ requestId }, () => {
      response.on('finish', () => {
        // Le chemin seulement : les paramètres d'adresse ne sont pas journalisés. `/health` est appelé
        // toutes les cinq secondes et noierait le reste.
        if (request.path !== '/health') {
          const duration = Math.round(performance.now() - startedAt);
          logger.log(
            `${request.method} ${request.path} ${String(response.statusCode)} ${String(duration)} ms`,
          );
        }
      });
      // Sans CORS, un autre site ne peut pas lire l'API, mais pourrait encore lui envoyer un fichier.
      if (request.get('sec-fetch-site') === 'cross-site' && request.method !== 'GET') {
        response.status(403).json({
          statusCode: 403,
          code: 'CROSS_SITE_REQUEST',
          message: 'Demande envoyée depuis un autre site.',
        });
        return;
      }
      next();
    });
  });
}
