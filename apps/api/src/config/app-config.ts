import type { HealthResponse } from '@paperflow/shared';
import { z } from 'zod';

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
}

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'doit commencer par postgresql://'),
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().max(20).default(10),
  LLM_MODE: z.enum(['mock', 'anthropic']).default('mock'),
  ANTHROPIC_API_KEY: z.string().trim().default(''),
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

  const { PORT, DATABASE_URL, UPLOAD_DIR, MAX_UPLOAD_MB, LLM_MODE, ANTHROPIC_API_KEY } =
    result.data;
  const wantsRealMode = LLM_MODE === 'anthropic';
  const hasApiKey = ANTHROPIC_API_KEY !== '';

  return {
    port: PORT,
    databaseUrl: DATABASE_URL,
    uploadDir: UPLOAD_DIR,
    maxUploadBytes: Math.round(MAX_UPLOAD_MB * 1024 * 1024),
    mode: wantsRealMode && hasApiKey ? 'real' : 'demo',
    missingApiKey: wantsRealMode && !hasApiKey,
  };
}
