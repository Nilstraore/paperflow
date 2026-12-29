import { z } from 'zod';
import { DocumentDetailSchema, DocumentSummarySchema } from './documents.js';
import { DocumentDataSchema } from './extraction.js';
import { REASON_LABELS, type ReasonCode } from './rules.js';

const REASON_CODES = Object.keys(REASON_LABELS) as [ReasonCode, ...ReasonCode[]];

/** Raison d'un envoi en revue. */
export const ReasonSchema = z.object({ champ: z.string(), code: z.enum(REASON_CODES) });

const reviewer = z.string().trim().min(1, 'nom obligatoire').max(100);
const comment = z.string().trim().max(1000).optional();

/** Corps de `POST /documents/:id/review`. */
export const ReviewRequestSchema = z.discriminatedUnion('decision', [
  z.strictObject({
    decision: z.literal('VALIDATED'),
    reviewer,
    comment,
    /** Données finales, corrigées ou confirmées par le réviseur. */
    data: DocumentDataSchema,
    /** Le réviseur confirme qu'une incohérence vient bien du document, par exemple un rabais. */
    acceptWarnings: z.boolean().default(false),
  }),
  z.strictObject({ decision: z.literal('REJECTED'), reviewer, comment }),
]);
export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;
export type ReviewRequestInput = z.input<typeof ReviewRequestSchema>;

/** Document en attente de revue. */
export const ReviewQueueItemSchema = DocumentSummarySchema.extend({
  reasons: z.array(ReasonSchema),
});
export type ReviewQueueItem = z.infer<typeof ReviewQueueItemSchema>;

/** Page renvoyée par `GET /reviews/queue`, du plus ancien au plus récent. */
export const ReviewQueueSchema = z.object({
  items: z.array(ReviewQueueItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type ReviewQueue = z.infer<typeof ReviewQueueSchema>;

/** Détail complet d'un document, avec la revue. */
export const FullDocumentSchema = DocumentDetailSchema.extend({
  /** Raisons de la revue en attente. Vide si le document n'attend pas de revue. */
  reasons: z.array(ReasonSchema),
  /** Données retenues, seulement si le document est validé. */
  data: DocumentDataSchema.nullable(),
  review: z
    .object({
      reviewer: z.string(),
      decision: z.string(),
      comment: z.string().nullable(),
      createdAt: z.iso.datetime(),
    })
    .nullable(),
});
export type FullDocument = z.infer<typeof FullDocumentSchema>;

/** Événement d'audit. */
export const AuditEventSchema = z.object({
  id: z.uuid(),
  action: z.string(),
  actor: z.string(),
  meta: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.iso.datetime(),
});
export type AuditEventView = z.infer<typeof AuditEventSchema>;
