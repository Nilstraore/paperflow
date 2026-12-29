import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { fetchReviewQueue } from '../api.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { Pagination } from '../components/Pagination.js';
import { describeReason, fieldLabel, formatAmount, formatDateTime } from '../labels.js';

/** Documents qu'une personne doit vérifier, du plus ancien au plus récent. */
export function ReviewsPage() {
  const [page, setPage] = useState(1);
  const queue = useQuery({
    queryKey: ['reviews', page],
    queryFn: () => fetchReviewQueue(page),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <h1>À vérifier</h1>
      <p className="intro">Les documents que le contrôle automatique n’a pas pu valider.</p>
      {queue.isError ? (
        <ErrorMessage error={queue.error} onRetry={() => void queue.refetch()} />
      ) : !queue.data ? (
        <Loading>Chargement de la file…</Loading>
      ) : queue.data.items.length === 0 ? (
        <p className="empty">
          Rien à vérifier. <Link to="/">Voir tous les documents</Link>
        </p>
      ) : (
        <>
          <ul className="queue cards">
            {queue.data.items.map((item) => (
              <li key={item.id} className="card">
                <h2>
                  <Link to={`/documents/${item.id}`} className="cover">
                    {item.filename}
                  </Link>
                </h2>
                {item.apercu.fournisseur && (
                  <p>
                    {item.apercu.fournisseur}
                    {item.apercu.total !== null &&
                      `, ${formatAmount(item.apercu.total, item.apercu.devise)}`}
                  </p>
                )}
                <p className="muted">Reçu le {formatDateTime(item.createdAt)}</p>
                <ul className="marks">
                  {item.reasons.map(({ champ, code }) => (
                    <li key={`${champ}-${code}`} className="mark">
                      {champ !== '*' && <strong>{fieldLabel(champ)} : </strong>}
                      {describeReason(code)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <Pagination {...queue.data} onChange={setPage} />
        </>
      )}
    </>
  );
}
