import {
  type DocumentData,
  DocumentDataSchema,
  type Extraction,
  INFO_FIELDS,
  type InfoField,
  type Infos,
  type Invoice,
  OPTIONAL_FIELDS,
} from '@paperflow/shared';

/** Une ligne de facture en cours de saisie. */
export interface LineDraft {
  /** Clé stable pour React : la position change quand on retire une ligne. */
  readonly key: string;
  readonly description: string;
  readonly quantite: string;
  readonly prixUnitaire: string;
}

/** Champs simples, tous gardés en texte pendant la saisie. */
export const SIMPLE_FIELDS = {
  facture: ['fournisseur', 'numero', 'date', 'devise', 'sousTotal', 'taxes', 'total'],
  recu: ['fournisseur', 'date', 'devise', 'total', 'moyenPaiement'],
} as const;
export type SimpleField = (typeof SIMPLE_FIELDS)[DocumentData['type']][number];

const AMOUNTS: ReadonlySet<string> = new Set(['sousTotal', 'taxes', 'total']);

/** État du formulaire de revue. */
export interface ReviewDraft {
  readonly type: DocumentData['type'];
  readonly fields: Readonly<Record<SimpleField, string>>;
  readonly lines: readonly LineDraft[];
  readonly infos: Readonly<Record<InfoField, string>>;
}

let nextKey = 0;

/** @returns une ligne vide */
export function emptyLine(): LineDraft {
  nextKey += 1;
  return { key: `ligne-${String(nextKey)}`, description: '', quantite: '1', prixUnitaire: '' };
}

/**
 * Prépare le formulaire à partir de ce que le modèle a lu.
 *
 * @param extraction dernière lecture, ou `null` si rien n'est exploitable
 */
export function toDraft(extraction: Extraction | null): ReviewDraft {
  const champs: Partial<Record<SimpleField | 'lignes', unknown>> = extraction?.champs ?? {};
  const text = (field: SimpleField) => {
    const value = champs[field];
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  };
  const lines = (champs.lignes ?? []) as NonNullable<Invoice['lignes']>;

  return {
    type: extraction?.type ?? 'facture',
    fields: {
      fournisseur: text('fournisseur'),
      numero: text('numero'),
      date: text('date'),
      devise: text('devise'),
      sousTotal: text('sousTotal'),
      taxes: text('taxes'),
      total: text('total'),
      moyenPaiement: text('moyenPaiement'),
    },
    lines:
      lines.length > 0
        ? lines.map((line) => ({
            ...emptyLine(),
            description: line.description,
            quantite: String(line.quantite),
            prixUnitaire: String(line.prixUnitaire),
          }))
        : [emptyLine()],
    infos: Object.fromEntries(
      INFO_FIELDS.map((field) => [field, extraction?.infos?.[field] ?? '']),
    ) as Record<InfoField, string>,
  };
}

/** Résultat de la lecture du formulaire. Les erreurs sont rangées par champ, comme `lignes.0`. */
export type DraftResult =
  | { readonly data: DocumentData; readonly errors: null }
  | { readonly data: null; readonly errors: Readonly<Record<string, string>> };

/**
 * Convertit le formulaire en données, avec le même schéma que l'API.
 *
 * @param draft saisie du réviseur
 */
export function fromDraft({ type, fields, lines, infos }: ReviewDraft): DraftResult {
  const champs: Record<string, unknown> = {};
  for (const field of SIMPLE_FIELDS[type]) {
    const value = fields[field].trim();
    champs[field] =
      value === '' && OPTIONAL_FIELDS.has(field)
        ? null
        : AMOUNTS.has(field)
          ? parseAmount(value)
          : value;
  }
  if (type === 'facture') {
    // Une seule ligne laissée vide veut dire que le document n'en a pas.
    const [only] = lines;
    const isEmpty = lines.length === 1 && !only?.description.trim() && !only?.prixUnitaire.trim();
    champs.lignes = isEmpty
      ? null
      : lines.map((line) => ({
          description: line.description.trim(),
          quantite: parseAmount(line.quantite),
          prixUnitaire: parseAmount(line.prixUnitaire),
        }));
  }

  const result = DocumentDataSchema.safeParse({ type, champs, infos: filled(infos) });
  if (result.success) {
    return { data: result.data, errors: null };
  }
  const errors: Record<string, string> = {};
  for (const { path } of result.error.issues) {
    const [, field = '', index] = path;
    errors[index === undefined ? String(field) : `${String(field)}.${String(index)}`] = errorFor(
      String(field),
    );
  }
  return { data: null, errors };
}

/** Ne garde que les informations remplies : un texte vide veut dire « pas sur le document ». */
function filled(infos: Readonly<Record<InfoField, string>>): Infos {
  const kept: Infos = {};
  for (const field of INFO_FIELDS) {
    const value = infos[field].trim();
    if (value) {
      kept[field] = value;
    }
  }
  return kept;
}

/** Accepte « 1 234,50 » comme « 1234.50 ». Rend `NaN`, refusé par le schéma, si ce n'est pas un nombre. */
function parseAmount(value: string): number {
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  return normalized === '' ? NaN : Number(normalized);
}

function errorFor(field: string): string {
  if (field === 'date') return 'Écris la date au format AAAA-MM-JJ.';
  if (field === 'devise') return 'Écris le code à trois lettres, par exemple CAD.';
  if (field === 'lignes') return 'Écris une quantité et un prix, par exemple 2 et 12,50.';
  if (AMOUNTS.has(field)) return 'Écris un montant, par exemple 12,50.';
  return 'Remplis ce champ.';
}
