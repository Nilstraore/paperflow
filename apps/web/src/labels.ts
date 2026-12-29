import type { AuditEventView, DocumentData, DocumentStatus, InfoField } from '@paperflow/shared';
import { REASON_LABELS } from '@paperflow/shared';

/** États, dans les mots de l'utilisateur. */
export const STATUS_LABELS: Record<DocumentStatus, string> = {
  UPLOADED: 'En attente',
  PROCESSING: 'En traitement',
  NEEDS_REVIEW: 'À vérifier',
  VALIDATED: 'Validé',
  REJECTED: 'Rejeté',
  FAILED: 'Échec',
};

/** Types de documents. */
export const TYPE_LABELS: Record<DocumentData['type'], string> = {
  facture: 'Facture ou contrat',
  recu: 'Reçu',
};

const FIELD_LABELS: Record<string, string> = {
  '*': 'Tout le document',
  type: 'Type',
  fournisseur: 'Fournisseur',
  numero: 'Numéro',
  date: 'Date',
  devise: 'Devise',
  lignes: 'Lignes',
  sousTotal: 'Sous-total',
  taxes: 'Taxes',
  total: 'Total',
  moyenPaiement: 'Moyen de paiement',
  fournisseurAdresse: 'Adresse du fournisseur',
  fournisseurTelephone: 'Téléphone du fournisseur',
  fournisseurCourriel: 'Courriel du fournisseur',
  fournisseurSite: 'Site web',
  fournisseurTaxes: 'Numéros de TPS et TVQ',
  clientNom: 'Client',
  clientNumero: 'Numéro de client',
  clientAdresse: 'Adresse du client',
  clientTelephone: 'Téléphone du client',
  clientCourriel: 'Courriel du client',
  echeance: 'Échéance',
  modalites: 'Modalités de paiement',
  periodeDebut: 'Début de la période',
  periodeFin: 'Fin de la période',
  commande: 'Bon de commande',
};

/** Informations complémentaires, rangées comme elles sont affichées. Le titre dit déjà de qui on parle. */
export const INFO_GROUPS: readonly {
  readonly title: string;
  readonly fields: readonly (readonly [field: InfoField, label: string])[];
}[] = [
  {
    title: 'Fournisseur',
    fields: [
      ['fournisseurAdresse', 'Adresse'],
      ['fournisseurTelephone', 'Téléphone'],
      ['fournisseurCourriel', 'Courriel'],
      ['fournisseurSite', 'Site web'],
      ['fournisseurTaxes', 'TPS et TVQ'],
    ],
  },
  {
    title: 'Client',
    fields: [
      ['clientNom', 'Nom'],
      ['clientNumero', 'Numéro'],
      ['clientAdresse', 'Adresse'],
      ['clientTelephone', 'Téléphone'],
      ['clientCourriel', 'Courriel'],
    ],
  },
  {
    title: 'Paiement et période',
    fields: [
      ['echeance', 'Échéance'],
      ['modalites', 'Modalités'],
      ['periodeDebut', 'Début'],
      ['periodeFin', 'Fin'],
      ['commande', 'Bon de commande'],
    ],
  },
];

/** Nom d'un champ, ou son nom technique s'il est inconnu. */
export function fieldLabel(champ: string): string {
  return FIELD_LABELS[champ] ?? champ;
}

const ACTION_LABELS: Record<string, string> = {
  DOCUMENT_UPLOADED: 'Document téléversé',
  PROCESSING_STARTED: 'Traitement commencé',
  PROCESSING_RESUMED: 'Traitement repris après une interruption',
  PROCESSING_RETRY_SCHEDULED: 'Nouvelle tentative prévue',
  PROCESSING_FAILED: 'Traitement abandonné',
  EXTRACTION_ATTEMPTED: 'Lecture par le modèle',
  AUTO_VALIDATED: 'Validé automatiquement',
  REVIEW_REQUESTED: 'Envoyé en vérification',
  REVIEW_VALIDATED: 'Validé par une personne',
  REVIEW_REJECTED: 'Rejeté par une personne',
  REPROCESS_REQUESTED: 'Nouveau traitement demandé',
};

/** Phrase courte qui décrit un événement d'audit. */
export function describeEvent({ action, meta }: AuditEventView): string {
  const label = ACTION_LABELS[action] ?? action;
  if (action === 'EXTRACTION_ATTEMPTED' && meta) {
    return `${label} : essai ${String(meta.attempt)} ${meta.valid ? 'accepté' : 'refusé'}`;
  }
  if (action === 'REVIEW_VALIDATED' && Array.isArray(meta?.correctedFields)) {
    const fields = meta.correctedFields.map((champ) => fieldLabel(String(champ)).toLowerCase());
    return fields.length > 0 ? `${label}, avec correction : ${fields.join(', ')}` : label;
  }
  return label;
}

/** Texte d'une raison d'envoi en revue. */
export function describeReason(code: keyof typeof REASON_LABELS): string {
  return REASON_LABELS[code];
}

const dateTime = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'medium', timeStyle: 'short' });

/** @param iso date au format ISO */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

const calendarDay = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'medium', timeZone: 'UTC' });

/** @param day date au format AAAA-MM-JJ */
export function formatDay(day: string): string {
  return calendarDay.format(new Date(day));
}

/**
 * Écrit en toutes lettres une date lue sur un document.
 *
 * @param text date AAAA-MM-JJ, ou un autre texte, rendu tel quel : le document peut être mal écrit
 */
export function formatReadDate(text: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))
    ? formatDay(text)
    : text;
}

/**
 * Le code de la devise suit le montant : « $ » serait ambigu entre plusieurs pays.
 *
 * @param value montant
 * @param currency code à trois lettres, ou `null` s'il n'a pas été lu
 */
export function formatAmount(value: number, currency: string | null): string {
  const amount = value.toLocaleString('fr-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
  return currency ? `${amount} ${currency}` : amount;
}

/** @param ratio nombre entre 0 et 1 */
export function formatPercent(ratio: number): string {
  return ratio.toLocaleString('fr-CA', { style: 'percent', maximumFractionDigits: 0 });
}

/** @param bytes taille en octets */
export function formatSize(bytes: number): string {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'Ko'] : [bytes / 1e6, 'Mo'];
  return `${value.toLocaleString('fr-CA', { maximumFractionDigits: 1 })} ${unit}`;
}

/** @param usd montant en dollars américains */
export function formatCost(usd: number): string {
  return `${usd.toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} $ US`;
}
