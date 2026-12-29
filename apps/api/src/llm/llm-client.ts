import type { AcceptedMimeType } from '../documents/file-type.js';
import type { Prompt } from '../extraction/prompts/prompt.js';

/** Document à lire, et consignes à suivre. */
export interface LlmRequest {
  readonly content: Buffer;
  readonly mimeType: AcceptedMimeType;
  /** Nom d'origine. Seul le faux client s'en sert : il n'est jamais envoyé à l'API Claude. */
  readonly filename: string;
  readonly prompt: Prompt;
  /** Erreurs de l'essai précédent, à corriger. Vide au premier essai. */
  readonly previousErrors: readonly string[];
}

/** Réponse brute, dont rien n'est encore validé. */
export interface LlmResponse {
  readonly model: string;
  /** Arguments donnés à l'outil, ou `null` si le modèle ne l'a pas appelé correctement. */
  readonly output: unknown;
  readonly stopReason: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly latencyMs: number;
}

/** Client d'un modèle de langage. Une classe abstraite sert aussi de jeton d'injection. */
export abstract class LlmClient {
  /** Modèle utilisé, pour vérifier son prix avant tout appel payant. */
  abstract readonly model: string;

  /**
   * Demande au modèle d'extraire les champs d'un document.
   *
   * @param request document et consignes
   * @returns la réponse brute
   * @throws LlmError si le modèle n'a pas pu répondre
   */
  abstract extract(request: LlmRequest): Promise<LlmResponse>;
}

/** Échec d'appel au modèle. Le message ne contient jamais le corps de la requête. */
export class LlmError extends Error {
  /**
   * @param message explication sans donnée sensible
   * @param retryable vrai si une nouvelle tentative plus tard peut réussir
   */
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}
