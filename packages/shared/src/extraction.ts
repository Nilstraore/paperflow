import { z } from 'zod';

/**
 * Certitude déclarée par le modèle pour un champ.
 *
 * `absente` accompagne un `null` et veut dire : le document n'imprime pas cette information. C'est
 * différent d'une information présente mais illisible, qui demande une vérification.
 */
export const ConfidenceSchema = z.enum(['absente', 'faible', 'moyenne', 'haute']);
export type Confidence = z.infer<typeof ConfidenceSchema>;

/** Une ligne de facture. */
export const InvoiceLineSchema = z.strictObject({
  description: z.string(),
  quantite: z.number().positive(),
  prixUnitaire: z.number().nonnegative(),
});

/**
 * Facture, ou contrat qui en tient lieu.
 *
 * Certaines informations n'existent pas sur tous les documents (voir `OPTIONAL_FIELDS`). Elles valent
 * alors `null`.
 */
export const InvoiceSchema = z.strictObject({
  fournisseur: z.string().min(1),
  numero: z.string().min(1).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date attendue au format AAAA-MM-JJ'),
  devise: z.string().length(3),
  lignes: z.array(InvoiceLineSchema).min(1).nullable(),
  sousTotal: z.number().nonnegative().nullable(),
  taxes: z.number().nonnegative().nullable(),
  total: z.number().nonnegative(),
});
export type Invoice = z.infer<typeof InvoiceSchema>;

/** Reçu complet. Seul le moyen de paiement est facultatif. */
export const ReceiptSchema = z.strictObject({
  fournisseur: z.string().min(1),
  date: InvoiceSchema.shape.date,
  devise: InvoiceSchema.shape.devise,
  total: InvoiceSchema.shape.total,
  moyenPaiement: z.string().min(1).nullable(),
});
export type Receipt = z.infer<typeof ReceiptSchema>;

/** Champs qui peuvent manquer sur un document valide. Tous les autres sont obligatoires. */
export const OPTIONAL_FIELDS: ReadonlySet<string> = new Set([
  'numero',
  'lignes',
  'sousTotal',
  'taxes',
  'moyenPaiement',
]);

/** Données finales d'un document : tous les champs obligatoires sont présents. */
export const DocumentDataSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('facture'), champs: InvoiceSchema }),
  z.strictObject({ type: z.literal('recu'), champs: ReceiptSchema }),
]);
export type DocumentData = z.infer<typeof DocumentDataSchema>;

const invoice = InvoiceSchema.shape;
const receipt = ReceiptSchema.shape;

/**
 * Ce que le modèle doit renvoyer : les mêmes champs, mais `null` s'ils sont illisibles, chacun avec
 * une confiance. Mieux vaut un `null` honnête qu'une valeur devinée.
 */
export const ExtractionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('facture'),
    champs: z.strictObject({
      fournisseur: invoice.fournisseur.nullable(),
      numero: invoice.numero,
      date: invoice.date.nullable(),
      devise: invoice.devise.nullable(),
      lignes: invoice.lignes,
      sousTotal: invoice.sousTotal,
      taxes: invoice.taxes,
      total: invoice.total.nullable(),
    }),
    confiance: z.strictObject({
      fournisseur: ConfidenceSchema,
      numero: ConfidenceSchema,
      date: ConfidenceSchema,
      devise: ConfidenceSchema,
      lignes: ConfidenceSchema,
      sousTotal: ConfidenceSchema,
      taxes: ConfidenceSchema,
      total: ConfidenceSchema,
    }),
  }),
  z.strictObject({
    type: z.literal('recu'),
    champs: z.strictObject({
      fournisseur: receipt.fournisseur.nullable(),
      date: receipt.date.nullable(),
      devise: receipt.devise.nullable(),
      total: receipt.total.nullable(),
      moyenPaiement: receipt.moyenPaiement,
    }),
    confiance: z.strictObject({
      fournisseur: ConfidenceSchema,
      date: ConfidenceSchema,
      devise: ConfidenceSchema,
      total: ConfidenceSchema,
      moyenPaiement: ConfidenceSchema,
    }),
  }),
]);
export type Extraction = z.infer<typeof ExtractionSchema>;
