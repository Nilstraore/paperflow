import type { Prompt } from './prompt.js';
import { PROMPT_V1 } from './v1.js';
import { PROMPT_V2 } from './v2.js';
import { PROMPT_V3 } from './v3.js';
import { PROMPT_V4 } from './v4.js';

/** Versions disponibles, choisies par la variable PROMPT_VERSION. */
export const PROMPTS = {
  v1: PROMPT_V1,
  v2: PROMPT_V2,
  v3: PROMPT_V3,
  v4: PROMPT_V4,
} as const satisfies Record<string, Prompt>;
export type PromptVersion = keyof typeof PROMPTS;
export const PROMPT_VERSIONS = Object.keys(PROMPTS) as [PromptVersion, ...PromptVersion[]];
