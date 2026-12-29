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
        <Tile label="Dépense du jour" note={`Plafond : ${formatCost(costs.dailyLimitUsd)}`}>
          {formatCost(costs.todayUsd)}
        </Tile>
        <Tile label="Coût par document" note={`Total : ${formatCost(costs.totalUsd)}`}>
          {formatCost(costs.averagePerDocumentUsd)}
        </Tile>
        <Tile
          label="Envoyés en vérification"
          note={`${review.sentToReview} sur ${review.decided} documents lus`}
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
          <table>
            <tbody>
              {DocumentStatusSchema.options.map((status) => (
                <tr key={status}>
                  <td>
                    <Link to={`/?etat=${status}`}>
                      <StatusBadge status={status} />
                    </Link>
                  </td>
                  <td className="number">{documents.byStatus[status] ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
      <p>
        Aucune évaluation réelle. Les chiffres ci-dessus décrivent les volumes, pas la qualité des
        lectures. Pour la mesurer, lance <code>npm run eval</code> avec une clé API.
      </p>
    );
  }
  const { date, model, promptVersion, documents, perfect, dangerous } = evaluation;
  return (
    <dl>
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

function Tile({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children}
        <span className="muted">{note}</span>
      </dd>
    </div>
  );
}
