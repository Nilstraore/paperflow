import { z } from 'zod';
import { ExtractionSchema } from './extraction.js';

/** États possibles d'un document (section 4.1 de SPEC.md). */
export const DocumentStatusSchema = z.enum([
  'UPLOADED',
  'PROCESSING',
  'NEEDS_REVIEW',
  'VALIDATED',
  'REJECTED',
  'FAILED',
]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

/** L'essentiel d'un document déjà lu, pour les listes. Un champ non lu vaut `null`. */
export const DocumentOverviewSchema = z.object({
  fournisseur: z.string().nullable(),
  client: z.string().nullable(),
  date: z.string().nullable(),
  echeance: z.string().nullable(),
  total: z.number().nullable(),
  devise: z.string().nullable(),
});
export type DocumentOverview = z.infer<typeof DocumentOverviewSchema>;

/** Ce que l'API montre d'un document dans une liste. */
export const DocumentSummarySchema = z.object({
  id: z.uuid(),
  filename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  status: DocumentStatusSchema,
  createdAt: z.iso.datetime(),
  apercu: DocumentOverviewSchema,
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

/** Page de documents renvoyée par `GET /documents`. */
export const DocumentPageSchema = z.object({
  items: z.array(DocumentSummarySchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type DocumentPage = z.infer<typeof DocumentPageSchema>;

/** Paramètres de `GET /documents`. Ils arrivent en texte dans l'adresse, d'où la conversion. */
export const DocumentQuerySchema = z.object({
  status: DocumentStatusSchema.optional(),
  /** Cherché dans le nom du fichier, du fournisseur et du client. */
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type DocumentQuery = z.infer<typeof DocumentQuerySchema>;

/** Réponse de `POST /documents`. `duplicate` signale un fichier déjà connu, non retraité. */
export const UploadResponseSchema = z.object({
  id: z.uuid(),
  status: DocumentStatusSchema,
  duplicate: z.boolean(),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

/** Forme commune à toutes les erreurs de l'API. */
export const ApiErrorSchema = z.object({
  statusCode: z.number().int(),
  code: z.string(),
  message: z.string(),
  details: z.array(z.string()).optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorSchema>;

/** Un appel au modèle, tel que montré dans l'historique d'un document. */
export const ExtractionAttemptSchema = z.object({
  id: z.uuid(),
  attempt: z.number().int(),
  model: z.string(),
  promptVersion: z.string(),
  valid: z.boolean(),
  parsed: ExtractionSchema.nullable(),
  errors: z.array(z.string()),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  costUsd: z.number(),
  latencyMs: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type ExtractionAttemptView = z.infer<typeof ExtractionAttemptSchema>;

/** Détail d'un document. Les essais vont du plus récent au plus ancien. */
export const DocumentDetailSchema = DocumentSummarySchema.extend({
  attempts: z.array(ExtractionAttemptSchema),
});
export type DocumentDetail = z.infer<typeof DocumentDetailSchema>;
