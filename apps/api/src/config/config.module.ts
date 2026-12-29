import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from './app-config.js';
import { CLOCK } from './clock.js';

/** Rend la configuration (`APP_CONFIG`) et l'horloge (`CLOCK`) disponibles partout. */
@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig(process.env) },
    { provide: CLOCK, useValue: () => new Date() },
  ],
  exports: [APP_CONFIG, CLOCK],
})
export class ConfigModule {}
