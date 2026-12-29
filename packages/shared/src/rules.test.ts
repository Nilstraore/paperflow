import { describe, expect, it } from 'vitest';
import type { Extraction } from './extraction.js';
import { checkRules, type ConfidenceThreshold, reviewReasons } from './rules.js';

const SETTINGS = { today: '2026-12-28', amountTolerance: 0.01 };
type InvoiceExtraction = Extract<Extraction, { type: 'facture' }>;

/** Facture cohérente, dont on remplace quelques champs. */
function invoice(
  champs: Partial<InvoiceExtraction['champs']> = {},
  confiance: Partial<InvoiceExtraction['confiance']> = {},
): InvoiceExtraction {
  return {
    type: 'facture',
    champs: {
      fournisseur: 'Atelier Fictif',
      numero: 'F-1',
      date: '2026-12-28',
      devise: 'CAD',
      // 3 × 0,1 donne 0,30000000000000004 en JavaScript.
      lignes: [
        { description: 'Vis', quantite: 3, prixUnitaire: 0.1 },
        { description: 'Lampe', quantite: 2, prixUnitaire: 49.85 },
      ],
      sousTotal: 100,
      taxes: 14.98,
      total: 114.98,
      ...champs,
    },
    confiance: {
      fournisseur: 'haute',
      numero: 'haute',
      date: 'haute',
      devise: 'haute',
      lignes: 'haute',
      sousTotal: 'haute',
      taxes: 'haute',
      total: 'haute',
      ...confiance,
    },
  };
}

const receipt: Extraction = {
  type: 'recu',
  champs: {
    fournisseur: 'Café Modèle',
    date: '2026-01-05',
    devise: 'CAD',
    total: 4.5,
    moyenPaiement: null,
  },
  confiance: {
    fournisseur: 'haute',
    date: 'haute',
    devise: 'haute',
    total: 'haute',
    moyenPaiement: 'faible',
  },
};

describe('checkRules', () => {
  it('accepte une facture cohérente datée du jour', () => {
    expect(checkRules(invoice(), SETTINGS)).toEqual([]);
  });

  it.each([
    ['un centime d’écart accepté', { total: 114.99 }, []],
    ['deux centimes refusés', { total: 115 }, ['TOTAL_MISMATCH']],
    ['lignes et sous-total différents', { sousTotal: 90, total: 104.98 }, ['LINES_MISMATCH']],
    ['date de demain', { date: '2026-12-29' }, ['FUTURE_DATE']],
    ['date inexistante', { date: '2026-02-31' }, ['IMPOSSIBLE_DATE']],
    ['mois inexistant', { date: '2026-13-01' }, ['IMPOSSIBLE_DATE']],
    ['devise inconnue', { devise: 'ZZZ' }, ['UNKNOWN_CURRENCY']],
    ['devise en minuscules', { devise: 'cad' }, ['UNKNOWN_CURRENCY']],
  ])('%s', (_name, champs, codes) => {
    expect(checkRules(invoice(champs), SETTINGS).map((reason) => reason.code)).toEqual(codes);
  });

  it('cumule les incohérences', () => {
    const reasons = checkRules(invoice({ date: '2030-01-01', devise: 'XYZ', total: 1 }), SETTINGS);

    expect(reasons.map((reason) => reason.champ)).toEqual(['date', 'devise', 'total']);
  });

  it('contrôle le total avec les lignes quand le sous-total n’est pas imprimé', () => {
    expect(checkRules(invoice({ sousTotal: null }), SETTINGS)).toEqual([]);
    expect(checkRules(invoice({ sousTotal: null, total: 200 }), SETTINGS)).toEqual([
      { champ: 'total', code: 'TOTAL_MISMATCH' },
    ]);
  });

  it('compte zéro taxe seulement si le document n’en imprime pas', () => {
    expect(checkRules(invoice({ taxes: null }, { taxes: 'faible' }), SETTINGS)).toEqual([]);
    expect(checkRules(invoice({ taxes: null }, { taxes: 'absente' }), SETTINGS)).toEqual([
      { champ: 'total', code: 'TOTAL_MISMATCH' },
    ]);
  });

  it('ne compare pas un montant absent', () => {
    expect(checkRules(invoice({ taxes: null, lignes: null }), SETTINGS)).toEqual([]);
  });
});

describe('reviewReasons', () => {
  const reasonsFor = (extraction: Extraction, confidenceThreshold: ConfidenceThreshold) =>
    reviewReasons(extraction, { ...SETTINGS, confidenceThreshold });

  it('laisse passer une facture sûre et cohérente', () => {
    expect(reasonsFor(invoice(), 'faible')).toEqual([]);
  });

  it('accepte un reçu sans moyen de paiement, qui est facultatif', () => {
    expect(reasonsFor(receipt, 'moyenne')).toEqual([]);
  });

  it.each([
    ['aucune', 0],
    ['faible', 1],
    ['moyenne', 2],
  ] as const)('applique le seuil « %s » aux champs critiques', (threshold, expected) => {
    const extraction = invoice({}, { total: 'faible', date: 'moyenne' });

    expect(reasonsFor(extraction, threshold)).toHaveLength(expected);
  });

  it("ignore une confiance faible sur un champ qui n'est pas critique", () => {
    expect(reasonsFor(invoice({}, { lignes: 'faible' }), 'faible')).toEqual([]);
  });

  it("ne signale qu'une fois un champ absent et incertain", () => {
    expect(reasonsFor(invoice({ total: null }, { total: 'faible' }), 'faible')).toEqual([
      { champ: 'total', code: 'MISSING' },
    ]);
  });

  it('accepte un contrat sans numéro ni sous-total', () => {
    const contract = invoice(
      { numero: null, sousTotal: null },
      { numero: 'absente', sousTotal: 'absente' },
    );

    expect(reasonsFor(contract, 'moyenne')).toEqual([]);
  });

  it('envoie en revue un champ facultatif présent mais illisible', () => {
    expect(reasonsFor(invoice({ numero: null }, { numero: 'faible' }), 'aucune')).toEqual([
      { champ: 'numero', code: 'MISSING' },
    ]);
  });

  it.each(['fournisseur', 'date', 'devise', 'total'])('exige toujours %s', (champ) => {
    const reasons = reasonsFor(invoice({ [champ]: null }, { [champ]: 'absente' }), 'faible');

    expect(reasons).toEqual([{ champ, code: 'MISSING' }]);
  });
});
