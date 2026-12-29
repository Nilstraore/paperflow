import { describe, expect, it } from 'vitest';
import { compareReports } from './compare.js';
import { buildReport, type EvaluationConfig } from './report.js';
import type { DocumentResult } from './score.js';

const CONFIG: EvaluationConfig = {
  date: '2026-12-28',
  model: 'grand',
  effort: 'medium',
  promptVersion: 'v1',
  preprocessed: false,
  maxAttempts: 2,
  threshold: 'faible',
  amountTolerance: 0.01,
  dataset: 'abc',
  simulated: false,
  skipped: 0,
};
const RESULT = {
  name: 'a',
  category: 'propre',
  extraction: null,
  verdicts: { total: 'non lu' },
  attempts: 2,
  costUsd: 0.02,
  latencyMs: 1500,
} as unknown as DocumentResult;
const report = (config: Partial<EvaluationConfig> = {}, result: Partial<DocumentResult> = {}) =>
  buildReport({ ...CONFIG, ...config }, [{ ...RESULT, ...result }]);

describe('compareReports', () => {
  it('met les mesures côte à côte', () => {
    const text = compareReports([
      report(),
      report({ promptVersion: 'v2', preprocessed: true }, { verdicts: { total: 'juste' } }),
    ]);

    expect(text).toContain('prompt v2, seuil faible, images prétraitées');
    expect(text).toContain('| Champ total | 0,0 % (0/1) | 100,0 % (1/1) |');
  });

  it.each([
    ['simulé', { simulated: true }],
    ['partiel', { skipped: 2 }],
    ['même jeu', { dataset: 'autre' }],
  ])('refuse une comparaison trompeuse (%s)', (message, config) => {
    expect(() => compareReports([report(), report(config)])).toThrow(message);
  });

  it('demande au moins deux rapports', () => {
    expect(() => compareReports([report()])).toThrow('deux rapports');
  });
});
