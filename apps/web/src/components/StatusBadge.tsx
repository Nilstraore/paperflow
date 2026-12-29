import type { DocumentStatus } from '@paperflow/shared';
import { STATUS_LABELS } from '../labels.js';

/** État d'un document. La couleur renforce le mot, elle ne le remplace pas. */
export function StatusBadge({ status }: { status: DocumentStatus }) {
  return <span className={`status status-${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span>;
}
