import { Module } from '@nestjs/common';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { CLOCK, Heartbeat, HEARTBEAT_FILE } from './heartbeat.js';

/** Module racine du worker. Le traitement de la file arrive au jalon J3. */
@Module({
  imports: [ConfigModule, DatabaseModule],
  providers: [
    Heartbeat,
    { provide: HEARTBEAT_FILE, useValue: join(tmpdir(), 'worker-heartbeat') },
    { provide: CLOCK, useValue: () => new Date() },
  ],
})
export class WorkerModule {}
