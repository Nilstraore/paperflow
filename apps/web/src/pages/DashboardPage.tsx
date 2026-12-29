import { DocumentStatusSchema, type Stats } from '@paperflow/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { fetchStats } from '../api.js';
import { CostChart } from '../components/CostChart.js';
import { ErrorMessage, Loading } from '../components/Feedback.js';
import { StatusBadge } from '../components/StatusBadge.js';
import { formatCost, formatDay, formatPercent } from '../labels.js';

/** Coûts, taux de revue et dernière évaluation. */
export function DashboardPage() {
  const stats = useQuery({ queryKey: ['stats'], queryFn: fetchStats, refetchInterval: 10_000 });
  return (
    <>
      <h1>Tableau de bord</h1>
      {stats.isError ? (
        <ErrorMessage error={stats.error} onRetry={() => void stats.refetch()} />
      ) : !stats.data ? (
        <Loading>Calcul des chiffres…</Loading>
      ) : (
        <Figures stats={stats.data} />
      )}
    </>
  );
}

function Figures({ stats }: { stats: Stats }) {
  const { documents, review, costs, averageLatencyMs } = stats;
  return (
    <>
      {costs.suspended && (
        <p className="notice notice-bad">
          Les traitements sont suspendus : la dépense du jour a atteint le plafond. Ils reprendront
          demain. Pour reprendre avant, augmente DAILY_COST_LIMIT_USD dans .env, puis relance les
          services.
        </p>
      )}
      <dl className="tiles">
        <Tile
          label="Dépense du jour"
          note={`Plafond : ${formatCost(costs.dailyLimitUsd)}`}
          ratio={costs.dailyLimitUsd > 0 ? costs.todayUsd / costs.dailyLimitUsd : 1}
        >
          {formatCost(costs.todayUsd)}
        </Tile>
        <Tile label="Coût par document" note={`Total : ${formatCost(costs.totalUsd)}`}>
          {formatCost(costs.averagePerDocumentUsd)}
        </Tile>
        <Tile
          label="Envoyés en vérification"
          note={`${review.sentToReview} sur ${review.decided} documents lus`}
          ratio={review.decided === 0 ? 0 : review.sentToReview / review.decided}
        >
          {review.decided === 0 ? 'Aucun' : formatPercent(review.sentToReview / review.decided)}
        </Tile>
        <Tile label="Durée d’une lecture" note="Moyenne par appel au modèle">
          {(averageLatencyMs / 1000).toLocaleString('fr-CA', { maximumFractionDigits: 1 })} s
        </Tile>
      </dl>

      <section>
        <h2>Dépense par jour</h2>
        <CostChart daily={costs.daily} />
      </section>

      <div className="columns">
        <section>
          <h2>Documents par état</h2>
          <ul className="sheet states">
            {DocumentStatusSchema.options.map((status) => {
              const count = documents.byStatus[status] ?? 0;
              return (
                <li key={status} className={`status-${status.toLowerCase()}`}>
                  <Link to={`/?etat=${status}`}>
                    <StatusBadge status={status} />
                  </Link>
                  <Bar ratio={documents.total === 0 ? 0 : count / documents.total} />
                  <span className="number">{count}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2>Dernière évaluation</h2>
          <LastEvaluation evaluation={stats.lastEvaluation} />
        </section>
      </div>
    </>
  );
}

function LastEvaluation({ evaluation }: { evaluation: Stats['lastEvaluation'] }) {
  if (!evaluation) {
    return (
      <p className="sheet">
        Aucune évaluation réelle. Les chiffres ci-dessus décrivent les volumes, pas la qualité des
        lectures. Pour la mesurer, lance <code>npm run eval</code> avec une clé API.
      </p>
    );
  }
  const { date, model, promptVersion, documents, perfect, dangerous } = evaluation;
  return (
    <dl className="sheet">
      <div>
        <dt>Documents parfaits</dt>
        <dd>
          {formatPercent(perfect / documents)} ({perfect} sur {documents})
        </dd>
      </div>
      <div>
        <dt>Validés avec une erreur</dt>
        <dd>{dangerous}</dd>
      </div>
      <div>
        <dt>Configuration</dt>
        <dd>
          {model}, prompt {promptVersion}, le {formatDay(date)}
        </dd>
      </div>
    </dl>
  );
}

interface TileProps {
  readonly label: string;
  readonly note: string;
  /** Part atteinte, entre 0 et 1, dessinée sous le chiffre. */
  readonly ratio?: number;
  readonly children: ReactNode;
}

function Tile({ label, note, ratio, children }: TileProps) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children}
        <span className="muted">{note}</span>
        {ratio !== undefined && <Bar ratio={ratio} />}
      </dd>
    </div>
  );
}

/** Barre décorative : le chiffre écrit à côté dit déjà tout. */
function Bar({ ratio }: { ratio: number }) {
  return (
    <span className="bar" aria-hidden="true">
      <span style={{ width: `${String(Math.min(1, ratio) * 100)}%` }} />
    </span>
  );
}
