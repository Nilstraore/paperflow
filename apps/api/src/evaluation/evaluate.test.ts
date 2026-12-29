import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { PROMPTS } from '../extraction/prompts/index.js';
import { LlmClient, LlmError, type LlmRequest } from '../llm/llm-client.js';
import type { DatasetItem } from './dataset.js';
import { evaluate } from './evaluate.js';
import type { Truth } from './expected.js';

const TRUTH: Truth = {
  type: 'recu',
  champs: {
    fournisseur: 'Café Modèle',
    date: '2026-05-19',
    devise: 'CAD',
    total: 14.35,
    moyenPaiement: null,
  },
};
const confiance = Object.fromEntries(Object.keys(TRUTH.champs).map((champ) => [champ, 'haute']));
const items: DatasetItem[] = ['a', 'b', 'c', 'd'].map((name) => ({
  name,
  content: Buffer.from('%PDF-'),
  mimeType: 'application/pdf',
  expected: { categorie: 'propre', attendu: TRUTH },
}));

/** Modèle dont la réponse dépend du document. */
class ScriptedClient extends LlmClient {
  readonly model = 'test';
  constructor(private readonly answer: (request: LlmRequest) => unknown) {
    super();
  }
  extract(request: LlmRequest) {
    return Promise.resolve().then(() => ({
      model: this.model,
      output: this.answer(request),
      stopReason: 'tool_use',
      inputTokens: 1_000_000,
      outputTokens: 0,
      latencyMs: 10,
    }));
  }
}

const run = (answer: (request: LlmRequest) => unknown, maxCostUsd = 100) =>
  evaluate({
    items,
    client: new ScriptedClient(answer),
    prompt: PROMPTS.v1,
    price: { inputPerMTok: new Prisma.Decimal(1), outputPerMTok: new Prisma.Decimal(1) },
    maxAttempts: 2,
    maxCostUsd,
    concurrency: 1,
  });

describe('evaluate', () => {
  it('compte tous les essais dans le coût, y compris les refusés', async () => {
    const { results } = await run(({ filename, previousErrors }) =>
      filename === 'b' && previousErrors.length === 0 ? {} : { ...TRUTH, confiance },
    );

    expect(results.map((result) => [result.name, result.attempts, result.costUsd])).toEqual([
      ['a', 1, 1],
      ['b', 2, 2],
      ['c', 1, 1],
      ['d', 1, 1],
    ]);
  });

  it('arrête de lire quand le plafond de coût est atteint', async () => {
    const { results, skipped } = await run(() => ({ ...TRUTH, confiance }), 2);

    expect(results).toHaveLength(2);
    expect(skipped).toBe(2);
  });

  it('continue après une panne passagère', async () => {
    const { results } = await run(({ filename }) => {
      if (filename === 'a') throw new LlmError('panne', true);
      return { ...TRUTH, confiance };
    });

    expect(results.map((result) => result.failure)).toEqual([
      'panne',
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('s’arrête tout de suite si la clé est refusée', async () => {
    const refused = run(() => {
      throw new LlmError('401', false);
    });

    await expect(refused).rejects.toThrow('401');
  });
});
