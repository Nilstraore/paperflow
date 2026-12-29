import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { RetentionModule } from './retention/retention.module.js';
import { RetentionService } from './retention/retention.service.js';

/** Supprime les documents trop anciens. Sans `--confirm`, annonce seulement ce qui serait supprimé. */
const app = await NestFactory.createApplicationContext(RetentionModule, { logger: ['error'] });
try {
  const { retentionDays } = app.get<AppConfig>(APP_CONFIG);
  const retention = app.get(RetentionService);
  if (process.argv.includes('--confirm')) {
    const { documents, orphans } = await retention.purge(retentionDays);
    console.log(
      `${String(documents)} documents de plus de ${String(retentionDays)} jours supprimés, et ${String(orphans)} fichiers sans document.`,
    );
  } else {
    console.log(
      `${String(await retention.count(retentionDays))} documents ont plus de ${String(retentionDays)} jours. Ajoute --confirm pour les supprimer définitivement.`,
    );
  }
} finally {
  await app.close();
}
