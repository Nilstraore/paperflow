import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig } from '../config/app-config.js';
import { localDate } from '../config/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { PROMPTS } from '../extraction/prompts/index.js';
import { AnthropicLlmClient } from '../llm/anthropic-llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { PricingService } from '../pricing/pricing.service.js';
import { DATASET_DIR, loadDataset, REPORTS_DIR } from './dataset.js';
import { evaluate } from './evaluate.js';
import { preprocess } from './preprocess.js';
import { buildReport, type EvaluationConfig, renderReport, reportName } from './report.js';

const HELP = `Évalue l'extraction sur le jeu de référence.

  npm run eval -- [options]

  --mock              essaie le script avec le faux client, sans rien mesurer
  --prompt <version>  version du prompt (sinon PROMPT_VERSION)
  --model <nom>       modèle Claude (sinon CLAUDE_MODEL)
  --effort <niveau>   low, medium ou high (sinon CLAUDE_EFFORT)
  --preprocess        redresse et contraste les images avant de les envoyer
  --limit <n>         ne lit que les n premiers documents
  --max-cost <usd>    arrête de lire à ce coût (5 par défaut)
`;
const CONCURRENCY = 4;

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      mock: { type: 'boolean', default: false },
      prompt: { type: 'string' },
      model: { type: 'string' },
      effort: { type: 'string' },
      preprocess: { type: 'boolean', default: false },
      limit: { type: 'string' },
      'max-cost': { type: 'string', default: '5' },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    return;
  }
  const limit = positive('--limit', values.limit ?? '1000');
  const maxCostUsd = positive('--max-cost', values['max-cost']);
  // Les options passent par la même validation que le fichier .env.
  const config = loadConfig({
    ...process.env,
    ...(values.prompt && { PROMPT_VERSION: values.prompt }),
    ...(values.model && { CLAUDE_MODEL: values.model }),
    ...(values.effort && { CLAUDE_EFFORT: values.effort }),
    LLM_MODE: values.mock ? 'mock' : 'anthropic',
  });
  if (config.missingApiKey) {
    throw new Error(
      'Une évaluation réelle demande une clé dans ANTHROPIC_API_KEY, et consomme des crédits. Pour essayer le script sans clé : npm run eval -- --mock',
    );
  }

  const { claude, review } = config;
  const client = values.mock
    ? new MockLlmClient()
    : AnthropicLlmClient.create(claude.apiKey, claude.model, claude.effort);
  const prisma = new PrismaService(config);
  try {
    const price = await new PricingService(prisma).getPrice(client.model);
    const dataset = await loadDataset(DATASET_DIR);
    const items = dataset.items.slice(0, limit);
    console.log(
      `${String(items.length)} documents, ${client.model}, arrêt à ${String(maxCostUsd)} $ US.`,
    );

    const { results, skipped } = await evaluate({
      items,
      client,
      prompt: PROMPTS[config.promptVersion],
      price,
      maxAttempts: config.maxExtractionAttempts,
      maxCostUsd,
      concurrency: CONCURRENCY,
      ...(values.preprocess && { prepare: preprocess }),
      onProgress: ({ name, failure }) => console.log(`  ${name}${failure ? ` : ${failure}` : ''}`),
    });

    const evaluation: EvaluationConfig = {
      date: localDate(new Date(), review.timeZone),
      model: client.model,
      effort: claude.effort,
      promptVersion: config.promptVersion,
      preprocessed: values.preprocess,
      maxAttempts: config.maxExtractionAttempts,
      threshold: review.confidenceThreshold,
      amountTolerance: review.amountTolerance,
      dataset: dataset.fingerprint,
      simulated: values.mock,
      skipped: skipped + dataset.items.length - items.length,
    };
    const report = buildReport(evaluation, results);
    // Un rapport simulé reste hors de Git, pour ne jamais passer pour une mesure.
    const directory = values.mock ? join(REPORTS_DIR, 'simules') : REPORTS_DIR;
    const path = join(directory, reportName(evaluation));
    await mkdir(directory, { recursive: true });
    await writeFile(`${path}.md`, renderReport(report));
    await writeFile(`${path}.json`, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Rapport : ${path}.md`);
  } finally {
    await prisma.$disconnect();
  }
}

function positive(option: string, text: string): number {
  const value = Number(text);
  if (!(value > 0)) {
    throw new Error(`${option} attend un nombre supérieur à zéro.`);
  }
  return value;
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
