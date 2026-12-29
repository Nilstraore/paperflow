import { type Extraction, ExtractionSchema } from '@paperflow/shared';
import type { LlmClient, LlmRequest, LlmResponse } from '../llm/llm-client.js';

/** Un appel au modèle et le verdict du schéma. */
export interface ExtractionAttempt extends Omit<LlmResponse, 'output' | 'stopReason'> {
  readonly attempt: number;
  readonly promptVersion: string;
  readonly rawOutput: { readonly stopReason: string; readonly output: unknown };
  readonly parsed: Extraction | null;
  readonly valid: boolean;
  /** Champs refusés et raisons, sans les valeurs lues. */
  readonly errors: readonly string[];
}

/** Document à lire et réglages de l'extraction. */
export interface ExtractionInput extends Omit<LlmRequest, 'previousErrors'> {
  readonly client: LlmClient;
  readonly maxAttempts: number;
  /** Appelée après chaque essai, avant le suivant : un essai payé est ainsi toujours enregistré. */
  readonly onAttempt?: (attempt: ExtractionAttempt) => Promise<void>;
}

/** Résultat : `extraction` vaut `null` si aucun essai n'a respecté le schéma. */
export interface ExtractionResult {
  readonly extraction: Extraction | null;
  readonly attempts: readonly ExtractionAttempt[];
}

/**
 * Demande une extraction, la valide, et recommence avec les erreurs si elle est refusée.
 *
 * Cette fonction ne connaît ni NestJS ni la base : le worker et le script d'évaluation l'utilisent
 * tous les deux.
 *
 * @param input document, client et réglages
 * @returns l'extraction valide, ou `null`, et le détail des essais
 * @throws LlmError si le modèle n'a pas pu répondre
 */
export async function runExtraction(input: ExtractionInput): Promise<ExtractionResult> {
  const { client, maxAttempts, onAttempt, ...request } = input;
  const attempts: ExtractionAttempt[] = [];
  let previousErrors: readonly string[] = [];

  while (attempts.length < maxAttempts) {
    const { output, stopReason, ...usage } = await client.extract({ ...request, previousErrors });
    const { parsed, errors } = validate(output, stopReason);
    const attempt: ExtractionAttempt = {
      ...usage,
      attempt: attempts.length + 1,
      promptVersion: request.prompt.version,
      rawOutput: { stopReason, output },
      parsed,
      valid: parsed !== null,
      errors,
    };
    attempts.push(attempt);
    await onAttempt?.(attempt);
    if (parsed) {
      return { extraction: parsed, attempts };
    }
    previousErrors = errors;
  }

  return { extraction: null, attempts };
}

function validate(
  output: unknown,
  stopReason: string,
): { parsed: Extraction | null; errors: string[] } {
  if (output === null) {
    return { parsed: null, errors: [`aucune extraction rendue (${stopReason})`] };
  }
  const result = ExtractionSchema.safeParse(output);
  return result.success
    ? { parsed: result.data, errors: [] }
    : {
        parsed: null,
        errors: result.error.issues.map((issue) => `${issue.path.join('.')} : ${issue.message}`),
      };
}
