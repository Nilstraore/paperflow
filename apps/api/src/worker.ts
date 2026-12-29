import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { createLogger, logMode } from './logging.js';
import { WorkerModule } from './worker/worker.module.js';

const logger = createLogger();
// Même injection de dépendances que l'API, mais sans serveur HTTP.
const app = await NestFactory.createApplicationContext(WorkerModule, { logger });

app.enableShutdownHooks();
logMode(logger, app.get<AppConfig>(APP_CONFIG));
logger.log('Worker prêt. Aucun traitement avant le jalon J3.');
