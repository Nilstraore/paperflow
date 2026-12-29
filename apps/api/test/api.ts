import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppModule } from '../src/app.module.js';
import { APP_CONFIG, loadConfig } from '../src/config/app-config.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { ProcessingModule } from '../src/jobs/processing.module.js';
import { configureHttp } from '../src/security/configure-http.js';
import { createTestDatabase } from './database.js';

/** API complète, avec sa propre base et son propre dossier de stockage. */
export interface TestApi {
  readonly app: INestApplication<Server>;
  readonly server: Server;
  readonly prisma: PrismaService;
  readonly uploadDir: string;
  stop(): Promise<void>;
}

/**
 * Démarre l'API pour un fichier de tests.
 *
 * @param env variables d'environnement à ajouter ou à remplacer
 * @param customize remplace des dépendances avant le démarrage
 */
export async function startTestApi(
  env: Record<string, string> = {},
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
): Promise<TestApi> {
  const database = await createTestDatabase();
  const uploadDir = await mkdtemp(join(tmpdir(), 'paperflow-uploads-'));
  const builder = Test.createTestingModule({ imports: [AppModule, ProcessingModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(
      loadConfig({
        DATABASE_URL: database.url,
        UPLOAD_DIR: uploadDir,
        // Les tests envoient beaucoup de fichiers en peu de temps.
        UPLOADS_PER_MINUTE: '1000',
        ...env,
      }),
    );
  const module = await customize(builder).compile();
  const app = module.createNestApplication<INestApplication<Server>>({ logger: false });
  configureHttp(app);
  await app.init();

  return {
    app,
    server: app.getHttpServer(),
    prisma: app.get(PrismaService),
    uploadDir,
    stop: async () => {
      await app.close();
      await database.drop();
      await rm(uploadDir, { recursive: true, force: true });
    },
  };
}
