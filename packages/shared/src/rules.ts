import type { Confidence, DocumentData, Extraction } from './extraction.js';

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
const RANK: Record<Confidence | 'aucune', number> = { aucune: 0, faible: 1, moyenne: 2, haute: 3 };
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
  { type, champs }: Extraction | DocumentData,
  { today, amountTolerance }: RuleSettings,
): Reason[] {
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
    if (lignes !== null && sousTotal !== null) {
      const sum = lignes.reduce((acc, line) => acc + line.quantite * line.prixUnitaire, 0);
      if (differ(sum, sousTotal)) {
        reasons.push({ champ: 'sousTotal', code: 'LINES_MISMATCH' });
      }
    }
    if (sousTotal !== null && taxes !== null && total !== null) {
      if (differ(sousTotal + taxes, total)) {
        reasons.push({ champ: 'total', code: 'TOTAL_MISMATCH' });
      }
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
    .filter(([champ, value]) => value === null && champ !== 'moyenPaiement')
    .map(([champ]): Reason => ({ champ, code: 'MISSING' }));
  const alreadyMissing = new Set(missing.map((reason) => reason.champ));
  const confidence: Record<string, Confidence> = extraction.confiance;
  const uncertain = CRITICAL_FIELDS[extraction.type]
    .filter(
      (champ) =>
        !alreadyMissing.has(champ) &&
        RANK[confidence[champ] ?? 'faible'] <= RANK[settings.confidenceThreshold],
    )
    .map((champ): Reason => ({ champ, code: 'LOW_CONFIDENCE' }));

  return [...missing, ...checkRules(extraction, settings), ...uncertain];
}

/** `2026-02-31` a le bon format mais n'existe pas : `Date` le décale au 3 mars. */
function isRealDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}
