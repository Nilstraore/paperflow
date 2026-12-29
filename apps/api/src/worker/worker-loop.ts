import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { JobProcessor } from '../jobs/job-processor.js';

const IDLE_MS = 1000;
const ERROR_MS = 5000;

/** Boucle du worker : traite la file tant qu'elle contient quelque chose, puis attend. */
@Injectable()
export class WorkerLoop implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkerLoop.name);
  private readonly stop = new AbortController();
  private running: Promise<void> = Promise.resolve();

  /** @param processor exécute un traitement à la fois */
  constructor(private readonly processor: JobProcessor) {}

  /** Lance la boucle sans bloquer le démarrage. */
  onApplicationBootstrap(): void {
    this.running = this.run();
  }

  /** À l'arrêt, ne prend plus de traitement et laisse finir celui en cours. */
  async onModuleDestroy(): Promise<void> {
    this.stop.abort();
    await this.running;
  }

  private async run(): Promise<void> {
    while (!this.stop.signal.aborted) {
      let pause: number;
      try {
        pause = (await this.processor.runNext()) ? 0 : IDLE_MS;
      } catch (error) {
        this.logger.error(`File inaccessible : ${error instanceof Error ? error.name : 'erreur'}`);
        pause = ERROR_MS;
      }
      if (pause > 0) {
        // L'arrêt interrompt l'attente : ce n'est pas une erreur.
        await sleep(pause, undefined, { signal: this.stop.signal }).catch(() => undefined);
      }
    }
  }
}
