import type { HealthResponse } from '@paperflow/shared';
import { Loading } from '../components/Feedback.js';
import { useHealth } from '../use-health.js';

/** État de l'API, de la base et mode de fonctionnement. */
export function HealthPage() {
  const { data, isError } = useHealth();
  return (
    <>
      <h1>État du système</h1>
      {isError ? (
        <ApiUnreachable />
      ) : data ? (
        <HealthDetails health={data} />
      ) : (
        <Loading>Vérification de l’état…</Loading>
      )}
    </>
  );
}

/** Message affiché quand l'API est injoignable ou répond de façon inattendue. */
function ApiUnreachable() {
  return (
    <p role="alert" className="notice notice-bad">
      L’API ne répond pas. Vérifie que le service « api » est démarré avec{' '}
      <code>docker compose ps</code>.
    </p>
  );
}

/** Détail de l'état renvoyé par l'API. */
function HealthDetails({ health }: { health: HealthResponse }) {
  const databaseIsUp = health.database === 'up';
  return (
    <dl className="sheet">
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
