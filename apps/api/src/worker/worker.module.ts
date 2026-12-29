import { Module } from '@nestjs/common';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { ProcessingModule } from '../jobs/processing.module.js';
import { CLOCK, Heartbeat, HEARTBEAT_FILE } from './heartbeat.js';
import { WorkerLoop } from './worker-loop.js';

/** Module racine du worker. */
@Module({
  imports: [ConfigModule, DatabaseModule, ProcessingModule],
  providers: [
    WorkerLoop,
    Heartbeat,
    { provide: HEARTBEAT_FILE, useValue: join(tmpdir(), 'worker-heartbeat') },
    { provide: CLOCK, useValue: () => new Date() },
  ],
})
export class WorkerModule {}
