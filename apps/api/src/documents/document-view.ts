import type {
  AuditEventView,
  DocumentData,
  DocumentSummary,
  Extraction as Reading,
  ExtractionAttemptView,
  Infos,
  Reason,
} from '@paperflow/shared';
import {
  type AuditEvent,
  type Document,
  type Extraction,
  Prisma,
} from '../../generated/prisma/client.js';

/** Ne garde que les champs publics : ni empreinte, ni chemin de stockage. */
export function toSummary(document: Document): DocumentSummary {
  const { id, filename, mimeType, sizeBytes, status, createdAt } = document;
  const infos = (document.infos ?? {}) as Infos;
  return {
    id,
    filename,
    mimeType,
    sizeBytes,
    status,
    createdAt: createdAt.toISOString(),
    apercu: {
      fournisseur: document.supplier,
      client: infos.clientNom || null,
      date: document.documentDate,
      echeance: infos.echeance || null,
      total: document.total?.toNumber() ?? null,
      devise: document.currency,
    },
  };
}

/**
 * Colonnes de `Document` qui résument ses données.
 *
 * @param data lecture ou correction, `null` si rien n'est exploitable
 */
export function overviewColumns(data: Reading | DocumentData | null) {
  return {
    supplier: data?.champs.fournisseur ?? null,
    documentDate: data?.champs.date ?? null,
    total: data?.champs.total ?? null,
    currency: data?.champs.devise ?? null,
    infos: data?.infos ?? Prisma.DbNull,
  };
}

/** Prépare un essai pour l'affichage. La réponse brute du modèle reste en base. */
export function toAttempt(extraction: Extraction): ExtractionAttemptView {
  return {
    id: extraction.id,
    attempt: extraction.attempt,
    model: extraction.model,
    promptVersion: extraction.promptVersion,
    valid: extraction.valid,
    parsed: extraction.parsed as ExtractionAttemptView['parsed'],
    errors: (extraction.errors ?? []) as string[],
    inputTokens: extraction.inputTokens,
    outputTokens: extraction.outputTokens,
    costUsd: extraction.costUsd.toNumber(),
    latencyMs: extraction.latencyMs,
    createdAt: extraction.createdAt.toISOString(),
  };
}

/** Prépare un événement d'audit pour l'affichage. */
export function toAuditEvent(event: AuditEvent): AuditEventView {
  return {
    id: event.id,
    action: event.action,
    actor: event.actor,
    meta: event.meta as AuditEventView['meta'],
    createdAt: event.createdAt.toISOString(),
  };
}

/** Lit les raisons gardées dans l'événement `REVIEW_REQUESTED`. */
export function reasonsOf(event: AuditEvent | undefined): Reason[] {
  return (event?.meta as { reasons?: Reason[] } | null | undefined)?.reasons ?? [];
}
