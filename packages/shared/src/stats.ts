import { z } from 'zod';
import { DocumentStatusSchema } from './documents.js';

const usd = z.number().nonnegative();

/** Dernier rapport d'évaluation réel. */
export const LastEvaluationSchema = z.object({
  date: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  documents: z.number().int(),
  perfect: z.number().int(),
  /** Documents validés automatiquement avec une erreur. */
  dangerous: z.number().int(),
});
export type LastEvaluation = z.infer<typeof LastEvaluationSchema>;

/** Réponse de `GET /stats`. */
export const StatsSchema = z.object({
  documents: z.object({
    total: z.number().int(),
    byStatus: z.partialRecord(DocumentStatusSchema, z.number().int()),
  }),
  review: z.object({
    /** Documents dont la lecture est terminée. */
    decided: z.number().int(),
    /** Ceux que le contrôle automatique a envoyés à une personne. */
    sentToReview: z.number().int(),
  }),
  costs: z.object({
    todayUsd: usd,
    dailyLimitUsd: usd,
    /** Vrai si le plafond du jour est atteint. */
    suspended: z.boolean(),
    totalUsd: usd,
    averagePerDocumentUsd: usd,
    /** Un élément par jour, du plus ancien au plus récent, jours sans dépense compris. */
    daily: z.array(z.object({ day: z.string(), costUsd: usd })),
  }),
  averageLatencyMs: z.number(),
  lastEvaluation: LastEvaluationSchema.nullable(),
});
export type Stats = z.infer<typeof StatsSchema>;
