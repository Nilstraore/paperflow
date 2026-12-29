import {
  type ConfidenceThreshold,
  type Extraction,
  reviewReasons,
  type RuleSettings,
} from '@paperflow/shared';
import type { ExtractionAttempt } from '../extraction/run-extraction.js';
import type { Category, Truth } from './expected.js';

/**
 * Verdict d'un champ.
 * - `juste` : bonne valeur, ou `null` alors que le champ n'est pas sur le document ;
 * - `faux` : mauvaise valeur ;
 * - `non lu` : `null` ou aucune lecture, alors que le champ est sur le document ;
 * - `inventé` : une valeur, alors que le champ n'est pas sur le document.
 */
export type FieldVerdict = 'juste' | 'faux' | 'non lu' | 'inventé';

/** Mesures d'un document. */
export interface DocumentResult {
  readonly name: string;
  readonly category: Category;
  readonly truth: Truth;
  readonly extraction: Extraction | null;
  readonly verdicts: Readonly<Record<string, FieldVerdict>>;
  readonly attempts: number;
  readonly costUsd: number;
  readonly latencyMs: number;
  /** Raison d'une panne de l'API. Ce document n'entre pas dans les mesures de lecture. */
  readonly failure?: string;
}

/** Mesures d'un groupe de documents. */
export interface Summary {
  readonly documents: number;
  readonly perfect: number;
  readonly averageAttempts: number;
  readonly averageCostUsd: number;
  readonly averageLatencyMs: number;
  /** Champ, nombre de réponses justes, nombre de documents concernés. */
  readonly fields: Readonly<Record<string, { readonly correct: number; readonly total: number }>>;
}

/** Effet d'un seuil de confiance. */
export interface Routing {
  readonly threshold: ConfidenceThreshold;
  readonly reviewed: number;
  /** Documents validés automatiquement alors qu'un champ est faux : l'erreur que personne ne voit. */
  readonly dangerous: readonly string[];
}

/** Compare deux textes sans tenir compte des majuscules ni des espaces répétés. */
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
/** Un demi-centime : absorbe l'imprécision des nombres à virgule, mais pas un centime d'erreur. */
const sameNumber = (a: number, b: number) => Math.abs(a - b) < 0.005;

function sameValue(expected: unknown, actual: unknown): boolean {
  if (typeof expected === 'number' && typeof actual === 'number') {
    return sameNumber(expected, actual);
  }
  if (typeof expected === 'string' && typeof actual === 'string') {
    return normalize(expected) === normalize(actual);
  }
  if (Array.isArray(expected) && Array.isArray(actual)) {
    return (
      expected.length === actual.length &&
      expected.every((line, index) => sameValue(line, actual[index]))
    );
  }
  if (isRecord(expected) && isRecord(actual)) {
    return Object.keys(expected).every((key) => sameValue(expected[key], actual[key]));
  }
  return expected === actual;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Compare chaque champ à la vérité terrain.
 *
 * @param truth valeurs imprimées sur le document
 * @param extraction lecture du modèle, ou `null` si aucune n'était valide
 */
export function compareFields(
  truth: Truth,
  extraction: Extraction | null,
): Record<string, FieldVerdict> {
  const read: Record<string, unknown> = extraction?.type === truth.type ? extraction.champs : {};
  const verdicts: Record<string, FieldVerdict> = {
    type: !extraction ? 'non lu' : extraction.type === truth.type ? 'juste' : 'faux',
  };
  for (const [champ, expected] of Object.entries(truth.champs)) {
    const actual = read[champ] ?? null;
    if (actual === null) {
      // Sans aucune lecture, un champ absent du document n'a pas été « reconnu » absent.
      verdicts[champ] = expected === null && champ in read ? 'juste' : 'non lu';
    } else if (expected === null) {
      verdicts[champ] = 'inventé';
    } else {
      verdicts[champ] = sameValue(expected, actual) ? 'juste' : 'faux';
    }
  }
  return verdicts;
}

/** @returns vrai si tous les champs sont justes */
export function isPerfect({ verdicts }: DocumentResult): boolean {
  return Object.values(verdicts).every((verdict) => verdict === 'juste');
}

/**
 * @param results documents lus, sans les pannes
 * @returns leurs mesures moyennes
 */
export function summarize(results: readonly DocumentResult[]): Summary {
  const average = (value: (result: DocumentResult) => number) =>
    results.reduce((sum, result) => sum + value(result), 0) / Math.max(1, results.length);
  const fields: Record<string, { correct: number; total: number }> = {};
  for (const { verdicts } of results) {
    for (const [champ, verdict] of Object.entries(verdicts)) {
      const field = (fields[champ] ??= { correct: 0, total: 0 });
      field.total += 1;
      field.correct += verdict === 'juste' ? 1 : 0;
    }
  }
  return {
    documents: results.length,
    perfect: results.filter(isPerfect).length,
    averageAttempts: average((result) => result.attempts),
    averageCostUsd: average((result) => result.costUsd),
    averageLatencyMs: average((result) => result.latencyMs),
    fields,
  };
}

/**
 * Rejoue la décision d'envoi en revue avec un seuil, sans nouvel appel au modèle.
 *
 * @param results documents lus
 * @param threshold seuil de confiance à essayer
 * @param rules mêmes règles de cohérence que l'application
 */
export function route(
  results: readonly DocumentResult[],
  threshold: ConfidenceThreshold,
  rules: RuleSettings,
): Routing {
  const validated = results.filter(
    ({ extraction }) =>
      extraction &&
      reviewReasons(extraction, { ...rules, confidenceThreshold: threshold }).length === 0,
  );
  return {
    threshold,
    reviewed: results.length - validated.length,
    dangerous: validated.filter((result) => !isPerfect(result)).map((result) => result.name),
  };
}

/** Additionne le coût et la durée des essais d'un document. */
export function totalsOf(
  attempts: readonly ExtractionAttempt[],
  cost: (attempt: ExtractionAttempt) => number,
): Pick<DocumentResult, 'attempts' | 'costUsd' | 'latencyMs'> {
  return {
    attempts: attempts.length,
    costUsd: attempts.reduce((sum, attempt) => sum + cost(attempt), 0),
    latencyMs: attempts.reduce((sum, attempt) => sum + attempt.latencyMs, 0),
  };
}
