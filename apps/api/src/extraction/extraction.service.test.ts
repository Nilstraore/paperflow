import type { Extraction, UploadResponse } from '@paperflow/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import { LlmClient } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { JobProcessor } from '../jobs/job-processor.js';

let api: TestApi;
let processor: JobProcessor;

/** Téléverse un document dont le nom choisit le cas simulé, puis le traite. */
async function processFile(filename: string) {
  const response = await request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-1.4 ${filename}`), filename);
  const { id } = response.body as UploadResponse;
  await processor.runNext();
  const document = await api.prisma.document.findUniqueOrThrow({
    where: { id },
    include: {
      extractions: { orderBy: { attempt: 'asc' } },
      events: { orderBy: { createdAt: 'asc' } },
    },
  });
  return { ...document, actions: document.events.map((event) => event.action) };
}

describe('Extraction et verdict', () => {
  beforeAll(async () => {
    api = await startTestApi({}, (module) =>
      module.overrideProvider(LlmClient).useValue(new MockLlmClient()),
    );
    processor = api.app.get(JobProcessor);
  });
  afterAll(() => api.stop());

  it('valide une facture correcte et enregistre jetons, coût et versions', async () => {
    const document = await processFile('facture.pdf');
    const [attempt] = document.extractions;

    expect(document.status).toBe('VALIDATED');
    expect(document.extractions).toHaveLength(1);
    expect(attempt).toMatchObject({ valid: true, model: 'demo-simule', promptVersion: 'v4' });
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

  it('garde l’essentiel de la lecture sur le document', async () => {
    const document = await processFile('facture-apercu.pdf');
    const parsed = document.extractions[0]?.parsed as Extraction;

    expect(document.supplier).toBe(parsed.champs.fournisseur);
    expect(document.total?.toNumber()).toBe(parsed.champs.total);
    expect(document.infos).toMatchObject({ clientNom: 'Entreprise Démonstration' });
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
    expect(document.supplier).toBeNull();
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

  it.each([
    ['incohérent.pdf', 'total', 'TOTAL_MISMATCH'],
    ['incertain.pdf', 'total', 'LOW_CONFIDENCE'],
    ['futur.pdf', 'date', 'FUTURE_DATE'],
  ])('envoie %s en revue sans modifier la valeur lue', async (filename, champ, code) => {
    const document = await processFile(filename);
    const [attempt] = document.extractions;

    expect(document.status).toBe('NEEDS_REVIEW');
    expect(document.events.at(-1)?.meta).toEqual({ reasons: [{ champ, code }] });
    expect(attempt?.parsed).toEqual((attempt?.rawOutput as { output: unknown }).output);
  });
});
