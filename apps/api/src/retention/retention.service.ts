import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../config/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { FileStorage } from '../storage/file-storage.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Résultat d'une suppression. */
export interface PurgeResult {
  readonly documents: number;
  /** Fichiers sans document, laissés par une interruption. */
  readonly orphans: number;
}

/** Supprime les documents dont la durée de conservation est dépassée. */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  /**
   * @param prisma accès à la base
   * @param storage fichiers téléversés
   * @param clock horloge
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * @param days durée de conservation
   * @returns le nombre de documents à supprimer, sans rien supprimer
   */
  count(days: number): Promise<number> {
    return this.prisma.document.count({ where: this.expired(days) });
  }

  /**
   * Supprime les documents, leurs extractions, leurs revues et leurs fichiers. Définitif.
   *
   * L'historique d'audit est gardé, sans lien avec le document.
   *
   * @param days durée de conservation
   */
  async purge(days: number): Promise<PurgeResult> {
    const documents = await this.prisma.document.findMany({
      where: this.expired(days),
      select: { id: true, storagePath: true },
    });
    let deleted = 0;
    for (const { id, storagePath } of documents) {
      // L'état est vérifié de nouveau : un traitement a pu commencer entre-temps.
      const { count } = await this.prisma.document.deleteMany({
        where: { id, ...this.expired(days) },
      });
      if (count === 1) {
        // La base d'abord. Un fichier oublié sera repris ci-dessous, un document sans fichier non.
        await this.storage.delete(storagePath);
        deleted += 1;
      }
    }
    const orphans = await this.deleteOrphans();
    if (deleted > 0) {
      await this.prisma.auditEvent.create({
        data: { action: 'DOCUMENTS_PURGED', actor: 'system', meta: { documents: deleted, days } },
      });
    }
    this.logger.log(`${String(deleted)} documents et ${String(orphans)} fichiers seuls supprimés`);
    return { documents: deleted, orphans };
  }

  private expired(days: number) {
    return {
      createdAt: { lt: new Date(this.clock().getTime() - days * DAY_MS) },
      status: { notIn: ['UPLOADED' as const, 'PROCESSING' as const] },
    };
  }

  private async deleteOrphans(): Promise<number> {
    // Un fichier récent peut appartenir à un téléversement en cours, pas encore en base.
    const names = await this.storage.listOlderThan(new Date(this.clock().getTime() - HOUR_MS));
    const known = await this.prisma.document.findMany({ select: { storagePath: true } });
    const used = new Set(known.map((document) => document.storagePath));
    const orphans = names.filter((name) => !used.has(name));
    for (const name of orphans) {
      await this.storage.delete(name);
    }
    return orphans.length;
  }
}
