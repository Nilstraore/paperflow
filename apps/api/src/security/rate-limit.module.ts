import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';

/**
 * Limite le nombre de demandes par adresse, sur les routes qui portent `ThrottlerGuard`.
 *
 * Le compte est gardé en mémoire : il repart de zéro au redémarrage et n'est pas partagé entre
 * plusieurs instances de l'API.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: ({ uploadsPerMinute }: AppConfig) => [{ ttl: 60_000, limit: uploadsPerMinute }],
    }),
  ],
})
export class RateLimitModule {}
