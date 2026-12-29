import type { UploadResponse } from '@paperflow/shared';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import { LlmClient } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { JobProcessor } from './job-processor.js';
import { JobQueue } from './job-queue.js';

let api: TestApi;
let processor: JobProcessor;
let queue: JobQueue;
const model = new MockLlmClient(5);

async function upload(filename: string): Promise<string> {
  const response = await request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-1.4 ${filename}`), filename);
  return (response.body as UploadResponse).id;
}

const statusOf = async (id: string) =>
  (await api.prisma.document.findUniqueOrThrow({ where: { id } })).status;
const actionsOf = async (documentId: string) =>
  (
    await api.prisma.auditEvent.findMany({ where: { documentId }, orderBy: { createdAt: 'asc' } })
  ).map((event) => event.action);
/** Rend un traitement disponible tout de suite, sans attendre le délai prévu. */
const skipDelay = () => api.prisma.job.updateMany({ data: { runAfter: new Date(0) } });
/** Fait croire que le worker qui tenait ce traitement ne répond plus. */
const abandon = (documentId: string) =>
  api.prisma.job.updateMany({ where: { documentId }, data: { lockedAt: new Date(0) } });

describe('File de traitement', () => {
  beforeAll(async () => {
    api = await startTestApi({ MAX_JOB_ATTEMPTS: '2' }, (builder) =>
      builder.overrideProvider(LlmClient).useValue(model),
    );
    processor = api.app.get(JobProcessor);
    queue = api.app.get(JobQueue);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await api.prisma.document.deleteMany();
  });
  afterAll(() => api.stop());

  it('traite chaque document une seule fois avec plusieurs workers en parallèle', async () => {
    const ids = await Promise.all(
      Array.from({ length: 20 }, (_, index) => upload(`${String(index)}.pdf`)),
    );
    const drain = async () => {
      let count = 0;
      while (await processor.runNext()) count += 1;
      return count;
    };
    const counts = await Promise.all([drain(), drain(), drain()]);

    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(20);
    // Preuve que le travail a bien été partagé, et non fait par une seule boucle.
    expect(counts.filter((count) => count > 0).length).toBeGreaterThan(1);
    const perDocument = await api.prisma.extraction.groupBy({ by: ['documentId'], _count: true });
    expect(perDocument).toHaveLength(ids.length);
    expect(perDocument.every((group) => group._count === 1)).toBe(true);
  });

  it('renvoie faux quand la file est vide', async () => {
    await expect(processor.runNext()).resolves.toBe(false);
  });

  it('reprend un traitement abandonné, mais pas un traitement en cours', async () => {
    const id = await upload('a.pdf');
    await queue.claim();
    await expect(processor.runNext()).resolves.toBe(false);

    await abandon(id);
    await expect(processor.runNext()).resolves.toBe(true);
    expect(await statusOf(id)).toBe('VALIDATED');
  });

  it("abandonne le résultat d'un worker dépassé", async () => {
    const id = await upload('b.pdf');
    const extract = model.extract.bind(model);
    // Pendant le premier appel, le verrou expire et un second worker fait tout le travail.
    vi.spyOn(model, 'extract').mockImplementationOnce(async (input) => {
      await abandon(id);
      await processor.runNext();
      return extract(input);
    });
    await processor.runNext();

    const actions = await actionsOf(id);
    expect(await statusOf(id)).toBe('VALIDATED');
    expect(actions.filter((action) => action === 'AUTO_VALIDATED')).toHaveLength(1);
    expect(actions).toContain('PROCESSING_RESUMED');
  });

  it('attend avant de relancer après une panne, puis abandonne à la limite', async () => {
    const id = await upload('panne.pdf');
    await processor.runNext();

    expect(await statusOf(id)).toBe('PROCESSING');
    await expect(processor.runNext()).resolves.toBe(false);

    await skipDelay();
    await processor.runNext();
    expect(await statusOf(id)).toBe('FAILED');
    expect((await actionsOf(id)).slice(-2)).toEqual(['PROCESSING_RESUMED', 'PROCESSING_FAILED']);
  });

  it('abandonne un document qui fait mourir le worker à chaque fois', async () => {
    const id = await upload('mortel.pdf');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await queue.claim();
      await abandon(id);
    }
    await processor.runNext();

    expect(await statusOf(id)).toBe('FAILED');
  });

  it('retraite un document sur demande, une seule fois à la fois', async () => {
    const id = await upload('c.pdf');
    const reprocess = () => request(api.server).post(`/documents/${id}/reprocess`);
    expect((await reprocess()).status).toBe(409);

    await processor.runNext();
    const responses = await Promise.all([reprocess(), reprocess()]);
    expect(responses.map((response) => response.status).sort()).toEqual([202, 409]);

    await processor.runNext();
    expect(await statusOf(id)).toBe('VALIDATED');
    expect(await api.prisma.extraction.count({ where: { documentId: id } })).toBe(2);
  });

  it("montre l'historique des essais dans le détail", async () => {
    const id = await upload('essai.pdf');
    await processor.runNext();
    const { body } = (await request(api.server).get(`/documents/${id}`)) as {
      body: { attempts: object[] };
    };

    expect(body.attempts).toMatchObject([
      { attempt: 2, valid: true, errors: [] },
      { attempt: 1, valid: false, parsed: null },
    ]);
    expect(body.attempts[0]).not.toHaveProperty('rawOutput');
  });
});
