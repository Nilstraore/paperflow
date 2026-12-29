import type { DocumentData, Extraction, Reason } from '@paperflow/shared';
import { describeReason, fieldLabel, TYPE_LABELS } from '../labels.js';

interface DocumentFieldsProps {
  readonly data: DocumentData | Extraction;
  readonly reasons?: readonly Reason[];
}

/** Champs d'un document, en lecture seule. */
export function DocumentFields({ data, reasons = [] }: DocumentFieldsProps) {
  const { devise } = data.champs;
  const confidence: Record<string, string> = 'confiance' in data ? data.confiance : {};
  const amounts = new Set(['sousTotal', 'taxes', 'total']);
  const simple = Object.entries(data.champs).filter(
    (entry): entry is [string, string | number | null] => entry[0] !== 'lignes',
  );

  return (
    <>
      <dl>
        <div>
          <dt>Type</dt>
          <dd>{TYPE_LABELS[data.type]}</dd>
        </div>
        {simple.map(([champ, value]) => (
          <div key={champ}>
            <dt>{fieldLabel(champ)}</dt>
            <dd>
              {value === null ? (
                <span className="muted">
                  {!('confiance' in data) || confidence[champ] === 'absente'
                    ? 'Absent du document'
                    : 'Non lu'}
                </span>
              ) : amounts.has(champ) ? (
                formatAmount(Number(value), devise)
              ) : (
                value
              )}
              {confidence[champ] && !['haute', 'absente'].includes(confidence[champ]) && (
                <span className="muted"> (confiance {confidence[champ]})</span>
              )}
              {reasons
                .filter((reason) => reason.champ === champ)
                .map(({ code }) => (
                  <span key={code} className="mark">
                    {describeReason(code)}
                  </span>
                ))}
            </dd>
          </div>
        ))}
      </dl>
      {data.type === 'facture' && data.champs.lignes && (
        <div className="scroll">
          <table>
            <caption>Lignes</caption>
            <thead>
              <tr>
                <th scope="col">Description</th>
                <th scope="col" className="number">
                  Quantité
                </th>
                <th scope="col" className="number">
                  Prix unitaire
                </th>
              </tr>
            </thead>
            <tbody>
              {data.champs.lignes.map((line, index) => (
                <tr key={index}>
                  <td>{line.description}</td>
                  <td className="number">{line.quantite.toLocaleString('fr-CA')}</td>
                  <td className="number">{formatAmount(line.prixUnitaire, devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Le code de la devise suit le montant : « $ » serait ambigu entre plusieurs pays. */
function formatAmount(value: number, currency: string | null): string {
  const amount = value.toLocaleString('fr-CA', { minimumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}
