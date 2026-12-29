import { DocumentDataSchema } from '@paperflow/shared';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROMPTS } from '../extraction/prompts/index.js';
import { runExtraction } from '../extraction/run-extraction.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { encodeDemoData } from '../synthetic/demo-data.js';
import { CONTRACT, renderContract } from './example-contract.js';

const COMMITTED = resolve(import.meta.dirname, '../../../../eval/exemples/contrat-abonnement.pdf');

describe('Contrat d’exemple', () => {
  it('correspond au fichier du dépôt', async () => {
    expect((await readFile(COMMITTED)).equals(await renderContract())).toBe(true);
  });

  it('entre dans le schéma sans sous-total, et le faux client le déclare absent', async () => {
    expect(DocumentDataSchema.parse(CONTRACT)).toEqual(CONTRACT);

    const { extraction } = await runExtraction({
      client: new MockLlmClient(),
      content: Buffer.concat([await renderContract(), encodeDemoData(CONTRACT)]),
      mimeType: 'application/pdf',
      filename: 'contrat.pdf',
      prompt: PROMPTS.v4,
      maxAttempts: 1,
      onAttempt: () => Promise.resolve(),
    });

    expect(extraction).toMatchObject({
      champs: { sousTotal: null, taxes: 52.71 },
      infos: { clientNom: 'Camille Exemple', echeance: '2026-02-15' },
      confiance: { sousTotal: 'absente', taxes: 'haute' },
    });
  });
});
