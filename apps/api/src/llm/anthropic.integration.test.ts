import { ExtractionSchema } from '@paperflow/shared';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { PROMPT_V1 } from '../extraction/prompts/v1.js';
import { AnthropicLlmClient } from './anthropic-llm-client.js';

const { ANTHROPIC_API_KEY, CLAUDE_MODEL, INTEGRATION_FILE } = process.env;

/**
 * Appelle la vraie API : l'essai consomme des crédits. Il est donc ignoré, en CI comme en local, tant
 * que RUN_CLAUDE_TESTS=1 et INTEGRATION_FILE (un PDF synthétique) ne sont pas fournis.
 */
describe.skipIf(process.env.RUN_CLAUDE_TESTS !== '1' || !INTEGRATION_FILE)(
  'API Claude réelle',
  () => {
    it('rend une extraction conforme au schéma', { timeout: 180_000 }, async () => {
      const client = AnthropicLlmClient.create(
        ANTHROPIC_API_KEY ?? '',
        CLAUDE_MODEL ?? 'claude-opus-5-6',
        'medium',
      );
      const response = await client.extract({
        content: await readFile(INTEGRATION_FILE ?? ''),
        mimeType: 'application/pdf',
        filename: '',
        prompt: PROMPT_V1,
        previousErrors: [],
      });

      expect(ExtractionSchema.safeParse(response.output).success).toBe(true);
    });
  },
);
