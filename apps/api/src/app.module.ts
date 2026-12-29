import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';

/** Module racine de l'API. */
@Module({ imports: [ConfigModule, HealthModule] })
export class AppModule {}
