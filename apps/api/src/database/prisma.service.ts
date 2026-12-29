import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';

/**
 * Client Prisma géré par NestJS.
 *
 * La connexion s'ouvre à la première requête : l'API peut donc démarrer et répondre 503 sur
 * `/health` quand la base n'est pas disponible.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  /** @param config configuration qui contient l'adresse de la base */
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  }

  /** Ferme les connexions à l'arrêt de l'application. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
