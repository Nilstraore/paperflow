import type { ConfidenceThreshold, HealthResponse } from '@paperflow/shared';
import { z } from 'zod';
import { PROMPT_VERSIONS, type PromptVersion } from '../extraction/prompts/index.js';
import { type Effort, EFFORTS } from '../llm/anthropic-llm-client.js';

/** Jeton d'injection de la configuration : une interface n'existe plus à l'exécution. */
export const APP_CONFIG = Symbol('APP_CONFIG');

/** Configuration validée de l'application. */
export interface AppConfig {
  readonly port: number;
  readonly databaseUrl: string;
  /** Dossier des fichiers téléversés. */
  readonly uploadDir: string;
  readonly maxUploadBytes: number;
  readonly mode: HealthResponse['mode'];
  /** Vrai si le mode réel est demandé sans clé : l'application est alors restée en mode démo. */
  readonly missingApiKey: boolean;
  /** Réglages de l'API Claude. La clé ne doit jamais être journalisée. */
  readonly claude: { readonly apiKey: string; readonly model: string; readonly effort: Effort };
  readonly promptVersion: PromptVersion;
  /** Nombre total d'essais, premier compris. */
  readonly maxExtractionAttempts: number;
  /** Nombre de prises en charge avant d'abandonner un document (panne de l'API ou du worker). */
  readonly maxJobAttempts: number;
  /** Sans nouvelles pendant ce délai, un traitement est repris par un autre worker. */
  readonly jobTimeoutSeconds: number;
  /** Les traitements s'arrêtent jusqu'au lendemain à cette dépense. */
  readonly dailyCostLimitUsd: number;
  /** Jeton demandé par l'API. Vide : aucune protection. Ne doit jamais être journalisé. */
  readonly apiToken: string;
  readonly uploadsPerMinute: number;
  /** Les documents plus anciens sont supprimés par `npm run purge`. */
  readonly retentionDays: number;
  /** Dossier des rapports d'évaluation, lu par le tableau de bord. */
  readonly reportsDir: string;
  /** Règles d'envoi en revue. */
  readonly review: {
    readonly amountTolerance: number;
    readonly confidenceThreshold: ConfidenceThreshold;
    readonly timeZone: string;
  };
}

function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('fr', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'doit commencer par postgresql://'),
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(20).default(10),
  LLM_MODE: z.enum(['mock', 'anthropic']).default('mock'),
  ANTHROPIC_API_KEY: z.string().trim().default(''),
  CLAUDE_MODEL: z.string().min(1).default('claude-opus-5-6'),
  CLAUDE_EFFORT: z.enum(EFFORTS).default('medium'),
  PROMPT_VERSION: z.enum(PROMPT_VERSIONS).default('v3'),
  MAX_EXTRACTION_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  MAX_JOB_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  JOB_TIMEOUT_SECONDS: z.coerce.number().int().min(1).max(3600).default(60),
  DAILY_COST_LIMIT_USD: z.coerce.number().min(0).default(5),
  API_TOKEN: z
    .string()
    .trim()
    .default('')
    .refine((token) => token === '' || token.length >= 16, '16 caractères au moins'),
  UPLOADS_PER_MINUTE: z.coerce.number().int().min(1).default(30),
  RETENTION_DAYS: z.coerce.number().int().min(1).default(90),
  EVAL_REPORTS_DIR: z.string().min(1).default('../../eval/reports'),
  AMOUNT_TOLERANCE: z.coerce.number().min(0).max(1).default(0.01),
  REVIEW_CONFIDENCE: z.enum(['aucune', 'faible', 'moyenne']).default('faible'),
  BUSINESS_TIMEZONE: z
    .string()
    .default('America/Toronto')
    .refine(isTimeZone, 'fuseau horaire inconnu'),
});

/**
 * Valide les variables d'environnement et en déduit la configuration.
 *
 * @param env variables d'environnement, passées en paramètre pour pouvoir les remplacer en test
 * @returns la configuration typée
 * @throws Error si une variable est absente ou invalide ; le message la nomme sans donner sa valeur
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const result = EnvSchema.safeParse(env);

  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `- ${issue.path.join('.')} : ${issue.message}`,
    );
    throw new Error(`Configuration invalide, vérifie le fichier .env :\n${problems.join('\n')}`);
  }

  const values = result.data;
  const wantsRealMode = values.LLM_MODE === 'anthropic';
  const hasApiKey = values.ANTHROPIC_API_KEY !== '';

  return {
    port: values.PORT,
    databaseUrl: values.DATABASE_URL,
    uploadDir: values.UPLOAD_DIR,
    maxUploadBytes: Math.round(values.MAX_UPLOAD_MB * 1024 * 1024),
    mode: wantsRealMode && hasApiKey ? 'real' : 'demo',
    missingApiKey: wantsRealMode && !hasApiKey,
    claude: {
      apiKey: values.ANTHROPIC_API_KEY,
      model: values.CLAUDE_MODEL,
      effort: values.CLAUDE_EFFORT,
    },
    promptVersion: values.PROMPT_VERSION,
    maxExtractionAttempts: values.MAX_EXTRACTION_ATTEMPTS,
    maxJobAttempts: values.MAX_JOB_ATTEMPTS,
    jobTimeoutSeconds: values.JOB_TIMEOUT_SECONDS,
    dailyCostLimitUsd: values.DAILY_COST_LIMIT_USD,
    apiToken: values.API_TOKEN,
    uploadsPerMinute: values.UPLOADS_PER_MINUTE,
    retentionDays: values.RETENTION_DAYS,
    reportsDir: values.EVAL_REPORTS_DIR,
    review: {
      amountTolerance: values.AMOUNT_TOLERANCE,
      confidenceThreshold: values.REVIEW_CONFIDENCE,
      timeZone: values.BUSINESS_TIMEZONE,
    },
  };
}
