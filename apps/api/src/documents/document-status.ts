import { HttpStatus } from '@nestjs/common';
import type { DocumentStatus } from '@paperflow/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../errors/api-error.js';

/** Pour chaque état, les états depuis lesquels on peut l'atteindre. Tout le reste est interdit. */
export const ALLOWED_FROM: Record<DocumentStatus, readonly DocumentStatus[]> = {
  // Retour en file d'attente, sur demande explicite de retraitement.
  UPLOADED: ['NEEDS_REVIEW', 'VALIDATED', 'REJECTED', 'FAILED'],
  PROCESSING: ['UPLOADED'],
  NEEDS_REVIEW: ['PROCESSING'],
  VALIDATED: ['PROCESSING', 'NEEDS_REVIEW'],
  REJECTED: ['NEEDS_REVIEW'],
  FAILED: ['UPLOADED', 'PROCESSING'],
};

/** Événement d'audit qui accompagne un changement d'état. */
export interface StatusEvent {
  readonly action: string;
  readonly actor: string;
  readonly meta?: Prisma.InputJsonObject;
}

/**
 * Change l'état d'un document et écrit l'événement d'audit correspondant.
 *
 * C'est le seul endroit du code qui modifie `status` : aucune transition ne peut donc échapper à
 * l'audit. La condition sur l'état actuel est dans la requête SQL, pour qu'une seule de deux
 * demandes simultanées réussisse.
 *
 * @param tx transaction en cours
 * @param documentId identifiant du document
 * @param to nouvel état
 * @param event événement à écrire, sans contenu de document
 * @param from états de départ acceptés, si l'appelant doit en exclure certains
 * @throws ApiError 409 si la transition est interdite
 */
export async function changeStatus(
  tx: Prisma.TransactionClient,
  documentId: string,
  to: DocumentStatus,
  event: StatusEvent,
  from: readonly DocumentStatus[] = ALLOWED_FROM[to],
): Promise<void> {
  const allowed = from.filter((status) => ALLOWED_FROM[to].includes(status));
  const { count } = await tx.document.updateMany({
    where: { id: documentId, status: { in: allowed } },
    data: { status: to },
  });
  if (count === 0) {
    throw new ApiError(
      HttpStatus.CONFLICT,
      'INVALID_TRANSITION',
      "L'état actuel du document ne permet pas cette action.",
    );
  }
  await tx.auditEvent.create({ data: { documentId, ...event } });
}
