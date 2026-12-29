import type { DocumentOverview } from '@paperflow/shared';
import { formatAmount, formatReadDate } from '../labels.js';

/** L'essentiel d'un document, surligné comme sur une feuille : qui, combien, quand. */
export function Overview({ apercu }: { apercu: DocumentOverview }) {
  const { fournisseur, client, date, echeance, total, devise } = apercu;
  if (fournisseur === null && total === null) {
    return null;
  }
  return (
    <div className="overview">
      <p className="overview-main">
        {fournisseur && <span className="overview-supplier">{fournisseur}</span>}
        {total !== null && <strong className="marker">{formatAmount(total, devise)}</strong>}
      </p>
      <dl>
        {[
          ['Client', client],
          ['Émis le', date && formatReadDate(date)],
          ['Échéance', echeance && formatReadDate(echeance)],
        ].map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </div>
  );
}
