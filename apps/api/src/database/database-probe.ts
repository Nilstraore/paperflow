import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

const DEFAULT_TIMEOUT_MS = 2000;

/** Vérifie que PostgreSQL répond. */
@Injectable()
export class DatabaseProbe {
  /** @param prisma client utilisé pour la requête de contrôle */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Envoie une requête minimale à la base.
   *
   * @param timeoutMs délai au-delà duquel la base est considérée comme arrêtée
   * @returns vrai si la base a répondu à temps ; ne lève jamais d'erreur
   */
  async isUp(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    const query = this.prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    );

    try {
      return await Promise.race([query, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
