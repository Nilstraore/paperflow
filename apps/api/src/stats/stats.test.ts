import { type Stats, StatsSchema } from '@paperflow/shared';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import { CLOCK } from '../config/clock.js';
import { JobProcessor } from '../jobs/job-processor.js';
import { LlmClient } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';

let api: TestApi;
let reportsDir: string;
let counter = 0;
/** 20 h à Toronto le 28, déjà le 29 en temps universel. */
let now = new Date('2026-12-29T01:00:00Z');

async function upload(filename: string): Promise<void> {
  counter += 1;
  await request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-1.4 ${String(counter)}`), filename);
}
const read = async (): Promise<Stats> =>
  StatsSchema.parse((await request(api.server).get('/stats')).body);
const runNext = () => api.app.get(JobProcessor).runNext();

/** Ajoute une dépense à un moment précis. */
async function spend(costUsd: number, createdAt: string): Promise<void> {
  counter += 1;
  await api.prisma.document.create({
    data: {
      filename: 'a.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1,
      sha256: String(counter),
      storagePath: 'x',
      status: 'VALIDATED',
      extractions: {
        create: {
          attempt: 1,
          model: 'demo-simule',
          promptVersion: 'v1',
          rawOutput: {},
          valid: true,
          inputTokens: 1,
          outputTokens: 1,
          costUsd,
          latencyMs: 100,
          createdAt: new Date(createdAt),
        },
      },
    },
  });
}

describe('Tableau de bord et plafond de coût', () => {
  beforeAll(async () => {
    reportsDir = await mkdtemp(join(tmpdir(), 'rapports-'));
    api = await startTestApi(
      { DAILY_COST_LIMIT_USD: '1', EVAL_REPORTS_DIR: reportsDir },
      (builder) =>
        builder
          .overrideProvider(LlmClient)
          .useValue(new MockLlmClient())
          .overrideProvider(CLOCK)
          .useValue(() => now),
    );
  });
  beforeEach(async () => {
    now = new Date('2026-12-29T01:00:00Z');
    await api.prisma.document.deleteMany();
    await api.prisma.auditEvent.deleteMany();
  });
  afterAll(async () => {
    await api.stop();
    await rm(reportsDir, { recursive: true });
  });

  it('rend des zéros sur une base vide', async () => {
    const stats = await read();

    expect(stats).toMatchObject({
      documents: { total: 0, byStatus: {} },
      review: { decided: 0, sentToReview: 0 },
      costs: { todayUsd: 0, dailyLimitUsd: 1, suspended: false, averagePerDocumentUsd: 0 },
      lastEvaluation: null,
    });
    expect(stats.costs.daily).toHaveLength(30);
    expect(stats.costs.daily.at(-1)).toEqual({ day: '2026-12-28', costUsd: 0 });
  });

  it('compte les documents envoyés en revue', async () => {
    await upload('correcte.pdf');
    await upload('flou.pdf');
    await upload('en-attente.pdf');
    await runNext();
    await runNext();
    const stats = await read();

    expect(stats.documents).toEqual({
      total: 3,
      byStatus: { VALIDATED: 1, NEEDS_REVIEW: 1, UPLOADED: 1 },
    });
    expect(stats.review).toEqual({ decided: 2, sentToReview: 1 });
  });

  it('range chaque dépense dans son jour local', async () => {
    await spend(0.25, '2026-12-28T04:59:00Z'); // le 27 à 23 h 59
    await spend(0.5, '2026-12-28T05:00:00Z'); // le 28 à minuit
    await spend(0.125, '2026-12-29T00:30:00Z'); // le 28 à 19 h 30
    const { costs } = await read();

    expect(costs.daily.slice(-2)).toEqual([
      { day: '2026-12-27', costUsd: 0.25 },
      { day: '2026-12-28', costUsd: 0.625 },
    ]);
    expect(costs).toMatchObject({ todayUsd: 0.625, totalUsd: 0.875, suspended: false });
  });

  it('suspend les traitements au plafond, le note une seule fois, et reprend le lendemain', async () => {
    await spend(1, '2026-12-28T12:00:00Z');
    await upload('correcte.pdf');

    expect(await Promise.all([runNext(), runNext(), runNext()])).toEqual([false, false, false]);
    expect((await read()).costs.suspended).toBe(true);
    const events = await api.prisma.auditEvent.findMany({
      where: { action: 'DAILY_LIMIT_REACHED' },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.meta).toEqual({ spentUsd: 1, limitUsd: 1 });

    now = new Date('2026-12-29T05:00:00Z');
    expect(await runNext()).toBe(true);
    expect((await read()).documents.byStatus).toEqual({ VALIDATED: 2 });
  });

  it('montre la dernière évaluation réelle et complète', async () => {
    const report = (config: object) =>
      JSON.stringify({
        config: {
          date: '2026-12-01',
          model: 'modele-test',
          promptVersion: 'v1',
          threshold: 'faible',
          simulated: false,
          skipped: 0,
          ...config,
        },
        summary: { documents: 40, perfect: 30 },
        routing: [
          { threshold: 'aucune', dangerous: ['a', 'b'] },
          { threshold: 'faible', dangerous: ['a'] },
        ],
      });
    await writeFile(join(reportsDir, '2026-12-01-v1.json'), report({}));
    await writeFile(join(reportsDir, '2026-12-02-v1.json'), report({ simulated: true }));
    await writeFile(join(reportsDir, '2026-12-03-v1.json'), report({ skipped: 37 }));
    await writeFile(join(reportsDir, '2026-12-04-v1.json'), 'pas du JSON');

    expect((await read()).lastEvaluation).toEqual({
      date: '2026-12-01',
      model: 'modele-test',
      promptVersion: 'v1',
      documents: 40,
      perfect: 30,
      dangerous: 1,
    });
  });
});
