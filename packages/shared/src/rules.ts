import {
  type Confidence,
  type DocumentData,
  type Extraction,
  OPTIONAL_FIELDS,
} from './extraction.js';

/** Raisons d'un envoi en revue, avec leur explication pour le réviseur. */
export const REASON_LABELS = {
  INVALID: 'Le modèle n’a pas rendu de données exploitables.',
  MISSING: 'Champ illisible ou absent.',
  LOW_CONFIDENCE: 'Lecture incertaine.',
  LINES_MISMATCH: 'La somme des lignes ne correspond pas au sous-total.',
  TOTAL_MISMATCH: 'Le sous-total et les taxes ne correspondent pas au total.',
  IMPOSSIBLE_DATE: 'Cette date n’existe pas.',
  FUTURE_DATE: 'Cette date est dans le futur.',
  UNKNOWN_CURRENCY: 'Devise inconnue.',
} as const;
export type ReasonCode = keyof typeof REASON_LABELS;

/** Un problème, sans la valeur lue. */
export interface Reason {
  readonly champ: string;
  readonly code: ReasonCode;
}

/** Réglages des règles de cohérence. */
export interface RuleSettings {
  /** Date du jour, au format AAAA-MM-JJ. */
  readonly today: string;
  /** Écart accepté entre deux montants. */
  readonly amountTolerance: number;
}

/** Confiance à partir de laquelle un champ critique part en revue. `aucune` désactive ce contrôle. */
export type ConfidenceThreshold = 'aucune' | 'faible' | 'moyenne';

/** Champs dont une erreur aurait des conséquences : on ne les valide pas sur une lecture douteuse. */
const CRITICAL_FIELDS: Record<Extraction['type'], readonly string[]> = {
  facture: ['fournisseur', 'numero', 'date', 'devise', 'total'],
  recu: ['fournisseur', 'date', 'devise', 'total'],
};
const RANK: Record<Confidence | 'aucune', number> = {
  aucune: 0,
  absente: 1,
  faible: 1,
  moyenne: 2,
  haute: 3,
};
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));
/** Absorbe l'imprécision des nombres à virgule, par exemple 0.1 + 0.2. */
const EPSILON = 1e-9;

/**
 * Vérifie la cohérence des champs présents. Ne corrige jamais rien.
 *
 * @param data données extraites, ou corrigées par un réviseur
 * @param settings date du jour et tolérance
 * @returns les incohérences trouvées
 */
export function checkRules(
  data: Extraction | DocumentData,
  { today, amountTolerance }: RuleSettings,
): Reason[] {
  const { type, champs } = data;
  const reasons: Reason[] = [];
  const differ = (a: number, b: number) => Math.abs(a - b) > amountTolerance + EPSILON;

  if (champs.date !== null) {
    if (!isRealDate(champs.date)) {
      reasons.push({ champ: 'date', code: 'IMPOSSIBLE_DATE' });
    } else if (champs.date > today) {
      reasons.push({ champ: 'date', code: 'FUTURE_DATE' });
    }
  }
  if (champs.devise !== null && !CURRENCIES.has(champs.devise)) {
    reasons.push({ champ: 'devise', code: 'UNKNOWN_CURRENCY' });
  }
  if (type === 'facture') {
    const { lignes, sousTotal, taxes, total } = champs;
    const sum = lignes?.reduce((acc, line) => acc + line.quantite * line.prixUnitaire, 0) ?? null;
    if (sum !== null && sousTotal !== null && differ(sum, sousTotal)) {
      reasons.push({ champ: 'sousTotal', code: 'LINES_MISMATCH' });
    }
    // Sans sous-total imprimé, la somme des lignes en tient lieu : le total reste contrôlé.
    const base = sousTotal ?? sum;
    // Pas de taxes sur le document : rien à ajouter. Des taxes illisibles : on ne peut rien conclure.
    const noTaxes = !('confiance' in data) || confidenceOf(data, 'taxes') === 'absente';
    const added = taxes ?? (noTaxes ? 0 : null);
    if (base !== null && added !== null && total !== null && differ(base + added, total)) {
      reasons.push({ champ: 'total', code: 'TOTAL_MISMATCH' });
    }
  }
  return reasons;
}

/**
 * Décide si une extraction conforme au schéma doit tout de même être vérifiée par une personne.
 *
 * @param extraction données rendues par le modèle
 * @param settings réglages des règles, et seuil de confiance
 * @returns les raisons de l'envoi en revue ; une liste vide permet la validation automatique
 */
export function reviewReasons(
  extraction: Extraction,
  settings: RuleSettings & { readonly confidenceThreshold: ConfidenceThreshold },
): Reason[] {
  const missing = Object.entries(extraction.champs)
    .filter(([champ, value]) => value === null && !isLegitimatelyAbsent(extraction, champ))
    .map(([champ]): Reason => ({ champ, code: 'MISSING' }));
  const uncertain = CRITICAL_FIELDS[extraction.type]
    .filter(
      (champ) =>
        (extraction.champs as Record<string, unknown>)[champ] !== null &&
        RANK[confidenceOf(extraction, champ)] <= RANK[settings.confidenceThreshold],
    )
    .map((champ): Reason => ({ champ, code: 'LOW_CONFIDENCE' }));

  return [...missing, ...checkRules(extraction, settings), ...uncertain];
}

/** Le moyen de paiement n'est jamais exigé. Les autres champs facultatifs doivent être déclarés absents. */
function isLegitimatelyAbsent(extraction: Extraction, champ: string): boolean {
  return (
    champ === 'moyenPaiement' ||
    (OPTIONAL_FIELDS.has(champ) && confidenceOf(extraction, champ) === 'absente')
  );
}

function confidenceOf({ confiance }: Extraction, champ: string): Confidence {
  return (confiance as Record<string, Confidence>)[champ] ?? 'faible';
}

/** `2026-02-31` a le bon format mais n'existe pas : `Date` le décale au 3 mars. */
function isRealDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}
