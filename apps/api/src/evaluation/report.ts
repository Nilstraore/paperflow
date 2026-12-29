import type { ConfidenceThreshold, RuleSettings } from '@paperflow/shared';
import { CATEGORY_LABELS, CategorySchema } from './expected.js';
import { type DocumentResult, route, type Routing, type Summary, summarize } from './score.js';

/** Tout ce qu'il faut pour refaire la même évaluation. */
export interface EvaluationConfig {
  readonly date: string;
  readonly model: string;
  readonly effort: string;
  readonly promptVersion: string;
  /** Vrai si les images ont été redressées et contrastées. */
  readonly preprocessed: boolean;
  readonly maxAttempts: number;
  readonly threshold: ConfidenceThreshold;
  readonly amountTolerance: number;
  readonly dataset: string;
  /** Vrai avec le faux client : le rapport ne mesure alors aucun modèle. */
  readonly simulated: boolean;
  readonly skipped: number;
}

/** Rapport complet, écrit en JSON à côté du texte. */
export interface EvaluationReport {
  readonly config: EvaluationConfig;
  readonly summary: Summary;
  readonly routing: readonly Routing[];
  readonly results: readonly DocumentResult[];
}

const THRESHOLDS: readonly ConfidenceThreshold[] = ['aucune', 'faible', 'moyenne'];

/**
 * Calcule les mesures d'une évaluation.
 *
 * @param config réglages
 * @param results documents lus
 */
export function buildReport(
  config: EvaluationConfig,
  results: readonly DocumentResult[],
): EvaluationReport {
  const rules: RuleSettings = { today: config.date, amountTolerance: config.amountTolerance };
  const read = results.filter((result) => !result.failure);
  return {
    config,
    summary: summarize(read),
    routing: THRESHOLDS.map((threshold) => route(read, threshold, rules)),
    results,
  };
}

/** @returns le nom du rapport, sans extension */
export function reportName(config: EvaluationConfig): string {
  const { date, promptVersion, model, effort, preprocessed } = config;
  return [date, promptVersion, model, effort, ...(preprocessed ? ['pretraite'] : [])].join('-');
}

/**
 * Met le rapport en forme.
 *
 * @param report mesures
 * @returns le texte, en Markdown
 */
export function renderReport({ config, summary, routing, results }: EvaluationReport): string {
  const failures = results.filter((result) => result.failure);
  const read = results.filter((result) => !result.failure);
  const chosen = routing.find((line) => line.threshold === config.threshold);
  const share = (count: number, total: number) =>
    total === 0 ? 'sans objet' : `${decimal((100 * count) / total, 1)} % (${count}/${total})`;

  return [
    `# Évaluation du ${config.date}`,
    ...(config.simulated
      ? [
          '> **Rapport simulé.** Le faux client invente ses réponses. Ce fichier vérifie le script, il ne mesure aucun modèle.',
        ]
      : []),
    ...(config.skipped > 0
      ? [
          `> **Rapport partiel.** ${config.skipped} documents du jeu n'ont pas été lus (plafond de coût, ou option --limit).`,
        ]
      : []),
    '## Configuration',
    table(
      ['Réglage', 'Valeur'],
      [
        ['Modèle', `\`${config.model}\``],
        ['Effort', config.effort],
        ['Prompt', config.promptVersion],
        ['Images prétraitées', config.preprocessed ? 'oui' : 'non'],
        ['Essais au plus par document', String(config.maxAttempts)],
        ['Seuil de confiance', config.threshold],
        ['Tolérance sur les montants', decimal(config.amountTolerance, 2)],
        ['Empreinte du jeu de référence', `\`${config.dataset}\``],
      ],
    ),
    '## Résultats',
    table(
      ['Mesure', 'Valeur'],
      [
        [
          '**Faux positifs dangereux** (validés automatiquement avec une erreur)',
          share(chosen?.dangerous.length ?? 0, summary.documents),
        ],
        ['Documents parfaits', share(summary.perfect, summary.documents)],
        ['Envoyés en revue', share(chosen?.reviewed ?? 0, summary.documents)],
        ['Coût moyen par document', `${decimal(summary.averageCostUsd, 4)} $ US`],
        ['Durée moyenne par document', `${decimal(summary.averageLatencyMs / 1000, 1)} s`],
        ['Essais par document', decimal(summary.averageAttempts, 2)],
        ['Documents non lus à cause d’une panne', String(failures.length)],
      ],
    ),
    chosen && chosen.dangerous.length > 0
      ? `Faux positifs dangereux : ${chosen.dangerous.join(', ')}.`
      : '',
    '## Exactitude par champ',
    table(
      ['Champ', 'Exactitude'],
      Object.entries(summary.fields).map(([champ, { correct, total }]) => [
        champ,
        share(correct, total),
      ]),
    ),
    '## Par difficulté',
    table(
      ['Catégorie', 'Documents parfaits'],
      CategorySchema.options.map((category) => {
        const group = summarize(read.filter((result) => result.category === category));
        return [CATEGORY_LABELS[category], share(group.perfect, group.documents)];
      }),
    ),
    '## Seuils de confiance',
    'Mêmes lectures, seule la décision change. Un seuil plus strict envoie plus de documents en revue et devrait laisser passer moins d’erreurs.',
    table(
      ['Seuil', 'Envoyés en revue', 'Faux positifs dangereux'],
      routing.map(({ threshold, reviewed, dangerous }) => [
        threshold,
        share(reviewed, summary.documents),
        share(dangerous.length, summary.documents),
      ]),
    ),
    '## Erreurs',
    renderErrors(read, failures),
    '## Lire ces mesures',
    `Le jeu est petit (${summary.documents} documents) et entièrement synthétique. Un seul document change chaque taux de ${decimal(100 / Math.max(1, summary.documents), 1)} point. La réponse d'un modèle varie d'un appel à l'autre : deux évaluations identiques peuvent différer légèrement. Ces chiffres ne prédisent pas la précision sur de vrais documents.`,
    '',
  ]
    .filter((block, index, all) => block !== '' || index === all.length - 1)
    .join('\n\n')
    .trimEnd()
    .concat('\n');
}

function renderErrors(
  read: readonly DocumentResult[],
  failures: readonly DocumentResult[],
): string {
  // Le jeu est synthétique : montrer les valeurs lues ne révèle rien, et aide à comprendre.
  const rows = read.flatMap(({ name, verdicts, truth, extraction }) => {
    if (!extraction) {
      return [[name, 'tous', 'aucune lecture valide', '', '']];
    }
    const expected: Record<string, unknown> = { type: truth.type, ...truth.champs };
    const actual: Record<string, unknown> = { type: extraction.type, ...extraction.champs };
    return Object.entries(verdicts)
      .filter(([, verdict]) => verdict !== 'juste')
      .map(([champ, verdict]) => [
        name,
        champ,
        verdict,
        show(expected[champ]),
        show(actual[champ]),
      ]);
  });
  const failed = failures.map(({ name, failure = '' }) => [name, '', 'panne', '', failure]);
  const all = [...rows, ...failed];
  return all.length === 0
    ? 'Aucune.'
    : table(['Document', 'Champ', 'Verdict', 'Attendu', 'Lu'], all);
}

function show(value: unknown): string {
  return `\`${JSON.stringify(value ?? null)}\``;
}

/** Tableau Markdown. */
export function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]) =>
    `| ${cells.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
}

/** Nombre avec une virgule. */
export function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}
