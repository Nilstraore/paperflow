import { Inject, Injectable } from '@nestjs/common';
import { HealthResponseSchema, type HealthResponse } from '@paperflow/shared';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { DatabaseProbe } from '../database/database-probe.js';

/** Calcule l'état de santé de l'application. */
@Injectable()
export class HealthService {
  /**
   * @param config configuration, qui donne le mode (démo ou réel)
   * @param database sonde de la base de données
   */
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly database: DatabaseProbe,
  ) {}

  /**
   * Interroge la base et assemble la réponse. L'API Claude n'est jamais appelée ici.
   *
   * @returns l'état, conforme au schéma partagé avec l'interface
   */
  async check(): Promise<HealthResponse> {
    const isUp = await this.database.isUp();

    return HealthResponseSchema.parse({
      status: isUp ? 'ok' : 'error',
      mode: this.config.mode,
      database: isUp ? 'up' : 'down',
    });
  }
}
