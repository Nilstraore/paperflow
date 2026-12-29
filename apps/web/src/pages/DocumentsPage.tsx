import { DocumentStatusSchema, type DocumentSummary } from '@paperflow/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { fetchDocuments } from '../api.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { Pagination } from '../components/Pagination.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { UploadZone } from '../components/UploadZone.js';
import { formatDateTime, formatSize, STATUS_LABELS } from '../labels.js';
import { isPending, REFRESH_MS } from '../refresh.js';

/** Liste des documents, avec téléversement et filtre par état. */
export function DocumentsPage() {
  // Le filtre vit dans l'adresse : la page peut être rechargée ou partagée telle quelle.
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const status = DocumentStatusSchema.nullable().catch(null).parse(params.get('etat'));
  const documents = useQuery({
    queryKey: ['documents', page, status],
    queryFn: () => fetchDocuments(page, status),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) =>
      state.data?.items.some((item) => isPending(item.status)) ? REFRESH_MS : false,
  });
  const goTo = (next: { page?: number; status?: string | null }) => {
    const nextStatus = next.status === undefined ? status : next.status;
    setParams({
      ...(nextStatus && { etat: nextStatus }),
      ...(next.page && next.page > 1 && { page: String(next.page) }),
    });
  };

  return (
    <>
      <h1>Documents</h1>
      <UploadZone />
      <label className="filter">
        État
        <select value={status ?? ''} onChange={(event) => goTo({ status: event.target.value })}>
          <option value="">Tous</option>
          {DocumentStatusSchema.options.map((option) => (
            <option key={option} value={option}>
              {STATUS_LABELS[option]}
            </option>
          ))}
        </select>
      </label>
      {documents.isError ? (
        <ErrorMessage error={documents.error} onRetry={() => void documents.refetch()} />
      ) : !documents.data ? (
        <Loading>Chargement des documents…</Loading>
      ) : documents.data.items.length === 0 ? (
        <p className="empty">
          {status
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

function DocumentTable({ items }: { items: readonly DocumentSummary[] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Fichier</th>
            <th scope="col">État</th>
            <th scope="col">Reçu le</th>
            <th scope="col" className="number">
              Taille
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <Link to={`/documents/${item.id}`}>{item.filename}</Link>
              </td>
              <td>
                <StatusBadge status={item.status} />
              </td>
              <td>{formatDateTime(item.createdAt)}</td>
              <td className="number">{formatSize(item.sizeBytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
