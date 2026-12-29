import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@paperflow/shared';
import type { Response } from 'express';
import { Public } from '../security/api-token.guard.js';
import { HealthService } from './health.service.js';

/** Expose l'état de l'application. */
@Public()
@Controller('health')
export class HealthController {
  /** @param health service qui calcule l'état */
  constructor(private readonly health: HealthService) {}

  /**
   * `GET /health`.
   *
   * @param response réponse HTTP ; `passthrough` laisse NestJS envoyer lui-même le corps
   * @returns l'état, avec le code 200 si tout va bien et 503 sinon
   */
  @Get()
  async getHealth(@Res({ passthrough: true }) response: Response): Promise<HealthResponse> {
    const health = await this.health.check();
    response.status(health.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return health;
  }
}
