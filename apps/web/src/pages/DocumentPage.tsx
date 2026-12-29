import type { AuditEventView, ExtractionAttemptView, FullDocument } from '@paperflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { fetchAudit, fetchDocument, reprocessDocument } from '../api.js';
import { DocumentFields } from '../components/DocumentFields.js';
import { ErrorMessage, Loading, ReadingInProgress } from '../components/Feedback.js';
import { FilePreview } from '../components/FilePreview.js';
import { Icon } from '../components/Icon.js';
import { Overview } from '../components/Overview.js';
import { ReviewForm } from '../components/ReviewForm.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { describeEvent, formatCost, formatDateTime } from '../labels.js';
import { isPending, REFRESH_MS } from '../refresh.js';

/** Un document : l'original à gauche, ce qui en a été lu à droite. */
export function DocumentPage() {
  const { id = '' } = useParams();
  // Sur un petit écran, une seule des deux parties est visible à la fois.
  const [side, setSide] = useState<'data' | 'file'>('data');
  const document = useQuery({
    queryKey: ['document', id],
    queryFn: () => fetchDocument(id),
    refetchInterval: ({ state }) =>
      state.data && isPending(state.data.status) ? REFRESH_MS : false,
  });

  if (document.isError) {
    return <ErrorMessage error={document.error} onRetry={() => void document.refetch()} />;
  }
  if (!document.data) {
    return <Loading>Chargement du document…</Loading>;
  }
  const { data } = document;

  return (
    <>
      <Link to="/" className="back">
        <Icon name="back" />
        Tous les documents
      </Link>
      <header className="title">
        <h1>{data.filename}</h1>
        <StatusBadge status={data.status} />
      </header>
      {!isPending(data.status) && <Overview apercu={data.apercu} />}
      <div className="switch" role="group" aria-label="Partie affichée">
        <button type="button" aria-pressed={side === 'data'} onClick={() => setSide('data')}>
          Données lues
        </button>
        <button type="button" aria-pressed={side === 'file'} onClick={() => setSide('file')}>
          Original
        </button>
      </div>
      <div className="desk" data-side={side}>
        <section aria-label="Document original" className="desk-file">
          <FilePreview id={data.id} filename={data.filename} mimeType={data.mimeType} />
        </section>
        <section aria-label="Données lues" className="desk-data">
          <Reading document={data} />
          <Reprocess document={data} />
        </section>
      </div>
      <Attempts attempts={data.attempts} />
      {/* L'état fait partie de la clé : l'historique est relu quand il change. */}
      <Audit id={data.id} status={data.status} />
    </>
  );
}

/** Contenu de droite, selon l'état du document. */
function Reading({ document }: { document: FullDocument }) {
  const navigate = useNavigate();
  const lastReading = document.attempts[0]?.parsed ?? null;

  switch (document.status) {
    case 'UPLOADED':
    case 'PROCESSING':
      return <ReadingInProgress />;
    case 'NEEDS_REVIEW':
      return (
        <ReviewForm
          // Un nouveau traitement donne une nouvelle lecture, donc un formulaire neuf.
          key={document.attempts[0]?.id}
          documentId={document.id}
          extraction={lastReading}
          reasons={document.reasons}
          onDone={() => void navigate('/revue')}
        />
      );
    case 'FAILED':
      return (
        <p className="notice notice-bad">
          Le document n’a pas pu être lu après plusieurs tentatives. Relance le traitement quand le
          service est rétabli.
        </p>
      );
    case 'REJECTED':
    case 'VALIDATED':
      return (
        <>
          {document.review && (
            <p className="notice">
              {document.status === 'VALIDATED' ? 'Validé' : 'Rejeté'} par{' '}
              <strong>{document.review.reviewer}</strong> le{' '}
              {formatDateTime(document.review.createdAt)}.
              {document.review.comment && ` « ${document.review.comment} »`}
            </p>
          )}
          {document.data && <DocumentFields data={document.data} />}
          {!document.data && lastReading && (
            <DocumentFields data={lastReading} reasons={document.reasons} />
          )}
        </>
      );
  }
}

function Reprocess({ document }: { document: FullDocument }) {
  const queryClient = useQueryClient();
  const reprocess = useMutation({
    mutationFn: () => reprocessDocument(document.id),
    onSettled: () => queryClient.invalidateQueries(),
  });
  if (isPending(document.status)) {
    return null;
  }
  return (
    <div className="reprocess">
      <button type="button" disabled={reprocess.isPending} onClick={() => reprocess.mutate()}>
        Relancer la lecture
      </button>
      <span className="muted">Remplace le résultat actuel. L’historique est gardé.</span>
      {reprocess.isError && <ErrorMessage error={reprocess.error} />}
    </div>
  );
}

function Attempts({ attempts }: { attempts: readonly ExtractionAttemptView[] }) {
  if (attempts.length === 0) {
    return null;
  }
  const total = attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  return (
    <section>
      <h2>Lectures par le modèle</h2>
      <p className="muted">Coût total : {formatCost(total)}</p>
      <div className="scroll sheet" tabIndex={0} role="region" aria-label="Lectures par le modèle">
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Résultat</th>
              <th scope="col">Modèle</th>
              <th scope="col">Prompt</th>
              <th scope="col" className="number">
                Jetons lus
              </th>
              <th scope="col" className="number">
                Jetons écrits
              </th>
              <th scope="col" className="number">
                Durée
              </th>
              <th scope="col" className="number">
                Coût
              </th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((attempt) => (
              <tr key={attempt.id}>
                <td>{formatDateTime(attempt.createdAt)}</td>
                <td>
                  Essai {attempt.attempt} {attempt.valid ? 'accepté' : 'refusé'}
                  {attempt.errors.length > 0 && (
                    <ul className="errors">
                      {attempt.errors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  )}
                </td>
                <td>{attempt.model}</td>
                <td>{attempt.promptVersion}</td>
                <td className="number">{attempt.inputTokens.toLocaleString('fr-CA')}</td>
                <td className="number">{attempt.outputTokens.toLocaleString('fr-CA')}</td>
                <td className="number">
                  {(attempt.latencyMs / 1000).toLocaleString('fr-CA', { maximumFractionDigits: 1 })}{' '}
                  s
                </td>
                <td className="number">{formatCost(attempt.costUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Audit({ id, status }: { id: string; status: string }) {
  const audit = useQuery({ queryKey: ['audit', id, status], queryFn: () => fetchAudit(id) });
  return (
    <section>
      <h2>Historique</h2>
      {audit.isError ? (
        <ErrorMessage error={audit.error} onRetry={() => void audit.refetch()} />
      ) : !audit.data ? (
        <Loading>Chargement de l’historique…</Loading>
      ) : (
        <ol className="history">
          {audit.data.map((event) => (
            <li key={event.id}>
              <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
              <span>
                {describeEvent(event)}
                <span className="muted">{actorOf(event)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function actorOf({ action, actor }: AuditEventView): string {
  return action.startsWith('REVIEW_') && actor !== 'system' ? `, par ${actor}` : '';
}
