import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { writeFile } from 'node:fs/promises';
import { DatabaseProbe } from '../database/database-probe.js';

/** Jeton d'injection du chemin du fichier de signal de vie. */
export const HEARTBEAT_FILE = Symbol('HEARTBEAT_FILE');
/** Jeton d'injection de l'horloge, remplacée par une heure fixe en test. */
export const CLOCK = Symbol('CLOCK');

const INTERVAL_MS = 5000;

/**
 * Signal de vie du worker.
 *
 * Le worker n'a pas de port HTTP. Il met donc régulièrement un fichier à jour, et le `healthcheck`
 * de Docker vérifie que ce fichier est récent.
 */
@Injectable()
export class Heartbeat implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Heartbeat.name);
  private timer: NodeJS.Timeout | undefined;

  /**
   * @param database sonde de la base de données
   * @param file chemin du fichier à mettre à jour
   * @param clock fonction qui donne l'heure
   */
  constructor(
    private readonly database: DatabaseProbe,
    @Inject(HEARTBEAT_FILE) private readonly file: string,
    @Inject(CLOCK) private readonly clock: () => Date,
  ) {}

  /** Émet un premier signal, puis un toutes les cinq secondes. */
  async onModuleInit(): Promise<void> {
    await this.beat();
    this.timer = setInterval(() => {
      this.beat().catch(() => this.logger.error("Le signal de vie n'a pas pu être écrit."));
    }, INTERVAL_MS);
  }

  /** Arrête les signaux à la fermeture du worker. */
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /**
   * Met le fichier à jour si la base répond.
   *
   * @throws Error si le fichier ne peut pas être écrit
   */
  async beat(): Promise<void> {
    if (await this.database.isUp()) {
      await writeFile(this.file, this.clock().toISOString());
    } else {
      this.logger.warn('Base de données injoignable.');
    }
  }
}
