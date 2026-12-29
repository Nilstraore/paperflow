import { DocumentStatusSchema, type DocumentSummary } from '@paperflow/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { fetchDocuments } from '../api.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { Pagination } from '../components/Pagination.js';
import { SearchBox } from '../components/SearchBox.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { UploadZone } from '../components/UploadZone.js';
import { formatAmount, formatDateTime, formatReadDate, STATUS_LABELS } from '../labels.js';
import { isPending, REFRESH_MS } from '../refresh.js';

/** Liste des documents, avec téléversement, recherche et filtre par état. */
export function DocumentsPage() {
  // Les filtres vivent dans l'adresse : la page peut être rechargée ou partagée telle quelle.
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const status = DocumentStatusSchema.nullable().catch(null).parse(params.get('etat'));
  const text = (params.get('q') ?? '').trim().slice(0, 100);
  const documents = useQuery({
    queryKey: ['documents', page, status, text],
    queryFn: () => fetchDocuments({ page, status, text }),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) =>
      state.data?.items.some((item) => isPending(item.status)) ? REFRESH_MS : false,
  });
  /** Change un filtre et garde les autres. Une nouvelle sélection repart de la première page. */
  const goTo = (next: { page?: number; status?: string | null; text?: string }) => {
    const filter = { status, text, ...next };
    setParams({
      ...(filter.status && { etat: filter.status }),
      ...(filter.text && { q: filter.text }),
      ...(next.page && next.page > 1 && { page: String(next.page) }),
    });
  };

  return (
    <>
      <h1>Documents</h1>
      <UploadZone />
      <div className="toolbar">
        <SearchBox value={text} onSearch={(next) => goTo({ text: next })} />
        <div className="chips" role="group" aria-label="État">
          {[null, ...DocumentStatusSchema.options].map((option) => (
            <button
              key={option ?? 'tous'}
              type="button"
              aria-pressed={option === status}
              onClick={() => goTo({ status: option })}
            >
              {option ? STATUS_LABELS[option] : 'Tous'}
            </button>
          ))}
        </div>
      </div>
      {documents.isError ? (
        <ErrorMessage error={documents.error} onRetry={() => void documents.refetch()} />
      ) : !documents.data ? (
        <Loading>Chargement des documents…</Loading>
      ) : documents.data.items.length === 0 ? (
        <p className="empty">
          {text
            ? `Aucun document ne correspond à « ${text} ».`
            : status
              ? 'Aucun document dans cet état.'
              : 'Aucun document pour l’instant. Dépose un premier fichier ci-dessus.'}
        </p>
      ) : (
        <>
          <DocumentTable items={documents.data.items} />
          <Pagination {...documents.data} onChange={(next) => goTo({ page: next })} />
        </>
      )}
    </>
  );
}

/** Tableau sur un écran large, cartes sur un écran étroit : `data-label` remplace alors l'en-tête. */
function DocumentTable({ items }: { items: readonly DocumentSummary[] }) {
  return (
    <div className="table-fit">
      <table className="documents">
        <thead>
          <tr>
            <th scope="col">Document</th>
            <th scope="col">Client</th>
            <th scope="col">Date</th>
            <th scope="col">Échéance</th>
            <th scope="col" className="number">
              Total
            </th>
            <th scope="col">État</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ id, filename, status, createdAt, apercu }) => (
            <tr key={id} className={isPending(status) ? 'pending' : undefined}>
              <td className="main-cell">
                <Link to={`/documents/${id}`} className="cover">
                  {filename}
                </Link>
                <span className="muted">
                  {apercu.fournisseur ?? `Reçu le ${formatDateTime(createdAt)}`}
                </span>
              </td>
              <td data-label="Client">{apercu.client}</td>
              <td data-label="Date" className="day">
                {apercu.date && formatReadDate(apercu.date)}
              </td>
              <td data-label="Échéance" className="day">
                {apercu.echeance && formatReadDate(apercu.echeance)}
              </td>
              <td data-label="Total" className="number total">
                {apercu.total !== null && formatAmount(apercu.total, apercu.devise)}
              </td>
              <td className="status-cell">
                <StatusBadge status={status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
