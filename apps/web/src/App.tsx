import type { HealthResponse } from '@paperflow/shared';
import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from './api.js';

const REFRESH_MS = 10_000;

/** Page d'accueil : affiche l'état de l'API, de la base et le mode de fonctionnement. */
export function App() {
  const { data, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: REFRESH_MS,
    // La page se rafraîchit déjà toute seule : un échec doit se voir immédiatement.
    retry: false,
  });

  return (
    <>
      {!isError && data?.mode === 'demo' && <p className="banner">Mode démo : données simulées</p>}
      <main>
        <h1>Paperflow</h1>
        <p className="intro">
          Extraction de données à partir de documents, avec validation et revue humaine.
        </p>
        <h2>État du système</h2>
        {isError ? <ApiError /> : data ? <HealthDetails health={data} /> : <Loading />}
      </main>
    </>
  );
}

/** Message affiché avant la première réponse. */
function Loading() {
  return <p role="status">Vérification de l'état…</p>;
}

/** Message affiché quand l'API est injoignable ou répond de façon inattendue. */
function ApiError() {
  return (
    <p role="alert" className="error">
      L'API ne répond pas. Vérifie que le service « api » est démarré avec{' '}
      <code>docker compose ps</code>.
    </p>
  );
}

/** Détail de l'état renvoyé par l'API. */
function HealthDetails({ health }: { health: HealthResponse }) {
  const databaseIsUp = health.database === 'up';

  return (
    <dl>
      <div>
        <dt>API</dt>
        <dd className="good">En ligne</dd>
      </div>
      <div>
        <dt>Base de données</dt>
        <dd className={databaseIsUp ? 'good' : 'bad'}>
          {databaseIsUp ? 'Connectée' : 'Injoignable'}
        </dd>
      </div>
      <div>
        <dt>Mode</dt>
        <dd>{health.mode === 'real' ? 'Réel (API Claude)' : 'Démo'}</dd>
      </div>
    </dl>
  );
}
