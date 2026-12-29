import type { Extraction } from '@paperflow/shared';
import { describe, expect, it } from 'vitest';
import type { Truth } from './expected.js';
import { buildReport, type EvaluationConfig, renderReport, reportName } from './report.js';
import { compareFields, type DocumentResult, route, summarize } from './score.js';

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
type ReceiptExtraction = Extract<Extraction, { type: 'recu' }>;

/** Lecture juste, dont on change quelques champs. */
function reading(
  champs: Partial<ReceiptExtraction['champs']> = {},
  confiance: Partial<ReceiptExtraction['confiance']> = {},
): Extraction {
  return {
    type: 'recu',
    champs: { ...(TRUTH.champs as ReceiptExtraction['champs']), ...champs },
    confiance: {
      fournisseur: 'haute',
      date: 'haute',
      devise: 'haute',
      total: 'haute',
      moyenPaiement: 'haute',
      ...confiance,
    },
  };
}

function result(name: string, extraction: Extraction | null): DocumentResult {
  return {
    name,
    category: 'propre',
    truth: TRUTH,
    extraction,
    verdicts: compareFields(TRUTH, extraction),
    attempts: 1,
    costUsd: 0.02,
    latencyMs: 1000,
  };
}

const RULES = { today: '2026-12-28', amountTolerance: 0.01 };
const CONFIG: EvaluationConfig = {
  date: '2026-12-28',
  model: 'modele-test',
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

describe('compareFields', () => {
  it('accepte une lecture exacte, champ absent compris', () => {
    expect(new Set(Object.values(compareFields(TRUTH, reading())))).toEqual(new Set(['juste']));
  });

  it('ignore les majuscules et les espaces en trop', () => {
    expect(compareFields(TRUTH, reading({ fournisseur: ' CAFÉ  MODÈLE ' })).fournisseur).toBe(
      'juste',
    );
  });

  it.each([
    ['total', { total: 14.36 }, 'faux'],
    ['date', { date: '2026-05-10' }, 'faux'],
    ['fournisseur', { fournisseur: 'Cafe Modele' }, 'faux'],
    ['total', { total: null }, 'non lu'],
    ['moyenPaiement', { moyenPaiement: 'Visa' }, 'inventé'],
  ] as const)('juge %s : %o est « %s »', (champ, champs, verdict) => {
    expect(compareFields(TRUTH, reading(champs))[champ]).toBe(verdict);
  });

  it('ne donne aucun point sans lecture valide', () => {
    expect(new Set(Object.values(compareFields(TRUTH, null)))).toEqual(new Set(['non lu']));
  });

  it('compte une ligne de facture manquante comme fausse', () => {
    const line = { description: 'Vis', quantite: 2, prixUnitaire: 3 };
    const truth = { type: 'facture', champs: { lignes: [line, line] } } as unknown as Truth;
    const read = { type: 'facture', champs: { lignes: [line] } } as unknown as Extraction;

    expect(compareFields(truth, read)).toEqual({ type: 'juste', lignes: 'faux' });
  });
});

describe('Mesures', () => {
  const results = [
    result('juste', reading()),
    result('faux-sûr', reading({ total: 41.35 })),
    result('faux-hésitant', reading({ total: 41.35 }, { total: 'moyenne' })),
    result('non-lu', reading({ total: null })),
  ];

  it('compte les documents parfaits et les champs justes', () => {
    const summary = summarize(results);

    expect(summary).toMatchObject({ documents: 4, perfect: 1, averageCostUsd: 0.02 });
    expect(summary.fields.total).toEqual({ correct: 1, total: 4 });
  });

  it('un seuil plus strict échange des erreurs contre des revues', () => {
    expect(route(results, 'faible', RULES)).toMatchObject({
      reviewed: 1,
      dangerous: ['faux-sûr', 'faux-hésitant'],
    });
    expect(route(results, 'moyenne', RULES)).toMatchObject({
      reviewed: 2,
      dangerous: ['faux-sûr'],
    });
  });

  it('écrit les mesures et les erreurs dans le rapport', () => {
    const text = renderReport(buildReport(CONFIG, results));

    expect(text).toContain('50,0 % (2/4)');
    expect(text).toContain('| faux-sûr | total | faux | `14.35` | `41.35` |');
    expect(text).not.toContain('simulé');
    expect(reportName(CONFIG)).toBe('2026-12-28-v1-modele-test-medium');
  });

  it('écarte les pannes des mesures, mais les signale', () => {
    const failed = { ...result('panne', null), failure: "L'API Claude a répondu 529." };
    const report = buildReport(CONFIG, [...results, failed]);

    expect(report.summary.documents).toBe(4);
    expect(renderReport(report)).toContain("| panne |  | panne |  | L'API Claude a répondu 529. |");
  });

  it('avertit quand le rapport est simulé, partiel ou vide', () => {
    const text = renderReport(buildReport({ ...CONFIG, simulated: true, skipped: 3 }, []));

    expect(text).toContain('**Rapport simulé.**');
    expect(text).toContain('3 documents du jeu');
    expect(text).toContain('sans objet');
  });
});
