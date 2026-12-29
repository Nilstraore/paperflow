import { ConsoleLogger, type LoggerService } from '@nestjs/common';
import type { AppConfig } from './config/app-config.js';
import { currentContext } from './request-context.js';

/** Ajoute à chaque ligne l'identifiant de la requête ou du document en cours. */
class ContextLogger extends ConsoleLogger {
  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    return { ...super.getJsonLogObject(...args), ...currentContext() };
  }
}

/** Crée le journal structuré (une ligne JSON par événement) commun à l'API et au worker. */
export function createLogger(): LoggerService {
  return new ContextLogger({ json: true });
}

/**
 * Annonce le mode au démarrage, et prévient si la clé API manque.
 *
 * @param logger journal de destination
 * @param config configuration validée, dont seul le mode est journalisé
 */
export function logMode(logger: LoggerService, config: AppConfig): void {
  logger.log(`Mode : ${config.mode === 'real' ? 'réel (API Claude)' : 'démo (données simulées)'}`);
  if (config.missingApiKey) {
    logger.warn('LLM_MODE=anthropic mais ANTHROPIC_API_KEY est vide : retour au mode démo.');
  }
}
