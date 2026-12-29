import type { UploadResponse } from '@paperflow/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import { LlmClient } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { ExtractionService } from './extraction.service.js';

let api: TestApi;
let extraction: ExtractionService;

/** Téléverse un document dont le nom choisit le cas simulé, puis le traite. */
async function processFile(filename: string) {
  const response = await request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-1.4 ${filename}`), filename);
  const { id } = response.body as UploadResponse;
  const error: unknown = await extraction.process(id).catch((caught: unknown) => caught);
  const document = await api.prisma.document.findUniqueOrThrow({
    where: { id },
    include: {
      extractions: { orderBy: { attempt: 'asc' } },
      events: { orderBy: { createdAt: 'asc' } },
    },
  });
  return { ...document, error, actions: document.events.map((event) => event.action) };
}

describe('ExtractionService', () => {
  beforeAll(async () => {
    api = await startTestApi({}, (module) =>
      module.overrideProvider(LlmClient).useValue(new MockLlmClient()),
    );
    extraction = api.app.get(ExtractionService);
  });
  afterAll(() => api.stop());

  it('valide une facture correcte et enregistre jetons, coût et versions', async () => {
    const document = await processFile('facture.pdf');
    const [attempt] = document.extractions;

    expect(document.status).toBe('VALIDATED');
    expect(document.extractions).toHaveLength(1);
    expect(attempt).toMatchObject({ valid: true, model: 'demo-simule', promptVersion: 'v1' });
    expect(attempt?.costUsd.toNumber()).toBeCloseTo(
      ((attempt?.inputTokens ?? 0) * 4 + (attempt?.outputTokens ?? 0) * 20) / 1_000_000,
      6,
    );
    expect(document.actions).toEqual([
      'DOCUMENT_UPLOADED',
      'PROCESSING_STARTED',
      'EXTRACTION_ATTEMPTED',
      'AUTO_VALIDATED',
    ]);
  });

  it('valide au second essai', async () => {
    const document = await processFile('essai.pdf');

    expect(document.status).toBe('VALIDATED');
    expect(document.extractions.map((attempt) => attempt.valid)).toEqual([false, true]);
  });

  it('envoie en revue après deux essais invalides', async () => {
    const document = await processFile('photo floue.pdf');

    expect(document.status).toBe('NEEDS_REVIEW');
    expect(document.extractions.map((attempt) => attempt.parsed)).toEqual([null, null]);
    expect(document.actions.at(-1)).toBe('REVIEW_REQUESTED');
  });

  it('envoie en revue un champ illisible, sans recommencer', async () => {
    const document = await processFile('illisible.pdf');

    expect(document.status).toBe('NEEDS_REVIEW');
    expect(document.extractions).toHaveLength(1);
    expect(document.events.at(-1)?.meta).toEqual({
      reasons: [{ champ: 'fournisseur', code: 'MISSING' }],
    });
  });

  it("n'écrit aucun verdict si l'API est en panne", async () => {
    const document = await processFile('panne.pdf');

    expect(document.error).toMatchObject({ name: 'LlmError', retryable: true });
    expect(document.status).toBe('PROCESSING');
    expect(document.extractions).toHaveLength(0);
  });

  it('refuse de traiter deux fois un document déjà validé', async () => {
    const { id } = await processFile('facture bis.pdf');

    await expect(extraction.process(id)).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
  });
});
