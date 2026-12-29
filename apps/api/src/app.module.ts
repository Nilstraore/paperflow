import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule } from './config/config.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { ApiErrorFilter } from './errors/api-error.filter.js';
import { HealthModule } from './health/health.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { ApiTokenGuard } from './security/api-token.guard.js';
import { StatsModule } from './stats/stats.module.js';
import { SuppliersModule } from './suppliers/suppliers.module.js';

/** Module racine de l'API. */
@Module({
  imports: [
    ConfigModule,
    HealthModule,
    DocumentsModule,
    ReviewsModule,
    StatsModule,
    SuppliersModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ApiErrorFilter },
    { provide: APP_GUARD, useClass: ApiTokenGuard },
  ],
})
export class AppModule {}
