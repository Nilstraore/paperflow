import type { DocumentStatus } from '@paperflow/shared';

/** Délai entre deux lectures pendant qu'un document est traité. */
export const REFRESH_MS = 1500;

/** @returns vrai si l'état va encore changer sans action de l'utilisateur */
export function isPending(status: DocumentStatus): boolean {
  return status === 'UPLOADED' || status === 'PROCESSING';
}
