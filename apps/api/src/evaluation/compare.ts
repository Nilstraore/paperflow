import { decimal, type EvaluationReport, table } from './report.js';

/**
 * Met plusieurs rapports côte à côte.
 *
 * @param reports rapports à comparer, le premier servant de référence
 * @returns un tableau Markdown
 * @throws Error si les rapports ne sont pas comparables : jeu différent, rapport simulé ou partiel
 */
export function compareReports(reports: readonly EvaluationReport[]): string {
  const [reference] = reports;
  if (!reference || reports.length < 2) {
    throw new Error('Donne au moins deux rapports.');
  }
  if (reports.some(({ config }) => config.simulated)) {
    throw new Error('Un rapport simulé ne mesure rien : il ne se compare pas.');
  }
  if (reports.some(({ config }) => config.skipped > 0)) {
    throw new Error("Un rapport partiel ne se compare pas : relance l'évaluation complète.");
  }
  if (reports.some(({ config }) => config.dataset !== reference.config.dataset)) {
    throw new Error('Ces rapports ne portent pas sur le même jeu de référence.');
  }

  const row = (label: string, value: (report: EvaluationReport) => string) => [
    label,
    ...reports.map(value),
  ];
  const chosen = ({ config, routing }: EvaluationReport) =>
    routing.find((line) => line.threshold === config.threshold);
  const share = (count: number, total: number) =>
    total === 0 ? 'sans objet' : `${decimal((100 * count) / total, 1)} % (${count}/${total})`;

  return table(
    row('Mesure', ({ config }) => describe(config)),
    [
      row('Faux positifs dangereux', (report) =>
        share(chosen(report)?.dangerous.length ?? 0, report.summary.documents),
      ),
      row('Documents parfaits', ({ summary }) => share(summary.perfect, summary.documents)),
      row('Envoyés en revue', (report) =>
        share(chosen(report)?.reviewed ?? 0, report.summary.documents),
      ),
      row('Coût moyen', ({ summary }) => `${decimal(summary.averageCostUsd, 4)} $ US`),
      row('Durée moyenne', ({ summary }) => `${decimal(summary.averageLatencyMs / 1000, 1)} s`),
      row('Essais par document', ({ summary }) => decimal(summary.averageAttempts, 2)),
      ...Object.keys(reference.summary.fields).map((champ) =>
        row(`Champ ${champ}`, ({ summary }) => {
          const field = summary.fields[champ];
          return share(field?.correct ?? 0, field?.total ?? 0);
        }),
      ),
    ],
  );
}

function describe({
  model,
  effort,
  promptVersion,
  preprocessed,
  threshold,
}: EvaluationReport['config']): string {
  const images = preprocessed ? ', images prétraitées' : '';
  return `${model}, effort ${effort}, prompt ${promptVersion}, seuil ${threshold}${images}`;
}
