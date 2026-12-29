import { RequestError } from '../api.js';

/** Message d'attente, annoncé aux lecteurs d'écran. */
export function Loading({ children }: { children: string }) {
  return (
    <p role="status" className="loading muted">
      {children}
    </p>
  );
}

/** Attente pendant que le modèle lit : un surligneur parcourt une feuille. */
export function ReadingInProgress() {
  return (
    <div className="reading">
      <div className="reading-sheet" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <p role="status">Lecture en cours. Cette page se met à jour toute seule.</p>
    </div>
  );
}

/** Explique un échec et, si possible, propose de recommencer. */
export function ErrorMessage({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const isKnown = error instanceof RequestError;
  return (
    <div role="alert" className="notice notice-bad">
      <p>{isKnown ? error.message : 'La réponse du serveur est inattendue.'}</p>
      {isKnown && error.details.length > 0 && (
        <ul>
          {error.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {onRetry && (
        <button type="button" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}
