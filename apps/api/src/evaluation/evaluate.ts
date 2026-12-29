import type { Prompt } from '../extraction/prompts/prompt.js';
import { type ExtractionAttempt, runExtraction } from '../extraction/run-extraction.js';
import { type LlmClient, LlmError } from '../llm/llm-client.js';
import { costOf, type Price } from '../pricing/pricing.service.js';
import type { DatasetItem } from './dataset.js';
import { compareFields, type DocumentResult, totalsOf } from './score.js';

/** Réglages d'une évaluation. */
export interface EvaluationInput {
  readonly items: readonly DatasetItem[];
  readonly client: LlmClient;
  readonly prompt: Prompt;
  readonly price: Price;
  readonly maxAttempts: number;
  /** Aucun nouveau document n'est lu une fois ce coût atteint. */
  readonly maxCostUsd: number;
  readonly concurrency: number;
  /** Modifie l'image avant de l'envoyer au modèle. */
  readonly prepare?: (item: DatasetItem) => Promise<DatasetItem>;
  readonly onProgress?: (result: DocumentResult) => void;
}

/** Résultats, dans l'ordre du jeu. */
export interface EvaluationOutput {
  readonly results: readonly DocumentResult[];
  /** Documents non lus parce que le plafond de coût est atteint. */
  readonly skipped: number;
}

/**
 * Lit chaque document avec le même code que le worker, puis compare à la vérité terrain.
 *
 * @param input jeu, modèle et réglages
 * @throws LlmError si l'API refuse la demande (clé invalide, modèle inconnu) : continuer serait inutile
 */
export async function evaluate(input: EvaluationInput): Promise<EvaluationOutput> {
  const { items, maxCostUsd, concurrency, onProgress } = input;
  const results = new Map<string, DocumentResult>();
  const waiting = [...items];
  let spent = 0;

  const reader = async (): Promise<void> => {
    while (spent < maxCostUsd) {
      const item = waiting.shift();
      if (!item) {
        return;
      }
      const result = await read((await input.prepare?.(item)) ?? item, input);
      spent += result.costUsd;
      results.set(item.name, result);
      onProgress?.(result);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, reader));

  return {
    results: items.flatMap((item) => results.get(item.name) ?? []),
    skipped: waiting.length,
  };
}

async function read(
  item: DatasetItem,
  { client, prompt, price, maxAttempts }: EvaluationInput,
): Promise<DocumentResult> {
  const { name, content, mimeType, expected } = item;
  const attempts: ExtractionAttempt[] = [];
  const describe = (extraction: DocumentResult['extraction']) => ({
    name,
    category: expected.categorie,
    truth: expected.attendu,
    extraction,
    verdicts: compareFields(expected.attendu, extraction),
    ...totalsOf(attempts, (attempt) =>
      costOf(price, attempt.inputTokens, attempt.outputTokens).toNumber(),
    ),
  });

  try {
    const { extraction } = await runExtraction({
      client,
      content,
      mimeType,
      filename: name,
      prompt,
      maxAttempts,
      onAttempt: (attempt) => {
        attempts.push(attempt);
        return Promise.resolve();
      },
    });
    return describe(extraction);
  } catch (error) {
    if (error instanceof LlmError && error.retryable) {
      return { ...describe(null), failure: error.message };
    }
    throw error;
  }
}
