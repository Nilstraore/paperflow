import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { APP_CONFIG, type AppConfig } from './config/app-config.js';
import { createLogger, logMode } from './logging.js';
import { configureHttp } from './security/configure-http.js';

const logger = createLogger();
const app = await NestFactory.create(AppModule, { logger });
const config = app.get<AppConfig>(APP_CONFIG);

// Ferme proprement les connexions quand Docker envoie SIGTERM.
configureHttp(app);
app.enableShutdownHooks();
logMode(logger, config);
await app.listen(config.port);
