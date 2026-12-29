import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { fetchReviewQueue } from '../api.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { Pagination } from '../components/Pagination.js';
import { describeReason, fieldLabel, formatDateTime } from '../labels.js';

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
          <ul className="queue">
            {queue.data.items.map((item) => (
              <li key={item.id}>
                <div>
                  <Link to={`/documents/${item.id}`}>{item.filename}</Link>
                  <span className="muted"> reçu le {formatDateTime(item.createdAt)}</span>
                </div>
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
