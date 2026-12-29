import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { APP_CONFIG, loadConfig } from '../config/app-config.js';
import { DatabaseProbe } from '../database/database-probe.js';

const DATABASE_URL = 'postgresql://paperflow:motdepasse-factice@db:5432/paperflow';
let app: INestApplication<Server>;

/** Démarre l'API avec une base simulée et les variables d'environnement données. */
async function startApi(databaseIsUp: boolean, env: Record<string, string> = {}): Promise<Server> {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(loadConfig({ DATABASE_URL, ...env }))
    .overrideProvider(DatabaseProbe)
    .useValue({ isUp: () => Promise.resolve(databaseIsUp) })
    .compile();
  app = module.createNestApplication();
  await app.init();
  return app.getHttpServer();
}

describe('GET /health', () => {
  afterEach(() => app.close());

  it('répond 200 en mode démo quand la base est disponible', async () => {
    const response = await request(await startApi(true)).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', mode: 'demo', database: 'up' });
  });

  it('annonce le mode réel quand il est demandé avec une clé', async () => {
    const env = { LLM_MODE: 'anthropic', ANTHROPIC_API_KEY: 'cle-factice' };
    const response = await request(await startApi(true, env)).get('/health');

    expect(response.body).toMatchObject({ mode: 'real' });
    expect(response.text).not.toContain('cle-factice');
  });

  it('répond 503 sans détail interne quand la base est arrêtée', async () => {
    const response = await request(await startApi(false)).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', mode: 'demo', database: 'down' });
  });
});
