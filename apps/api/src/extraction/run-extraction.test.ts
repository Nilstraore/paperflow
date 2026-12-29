import { describe, expect, it } from 'vitest';
import { LlmClient, type LlmRequest, type LlmResponse } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';
import { PROMPT_V1 } from './prompts/v1.js';
import { runExtraction } from './run-extraction.js';

/** Faux client qui renvoie des sorties prévues, dans l'ordre, et garde les demandes reçues. */
class ScriptedClient extends LlmClient {
  readonly model = 'test';
  readonly requests: LlmRequest[] = [];

  constructor(private readonly outputs: unknown[]) {
    super();
  }

  extract(request: LlmRequest): Promise<LlmResponse> {
    const output = this.outputs[this.requests.push(request) - 1];
    return Promise.resolve({
      model: this.model,
      output: output ?? null,
      stopReason: output ? 'tool_use' : 'refusal',
      inputTokens: 10,
      outputTokens: 5,
      latencyMs: 1,
    });
  }
}

const FILE = {
  content: Buffer.from('%PDF-'),
  mimeType: 'application/pdf',
  filename: 'recu.pdf',
} as const;
const valid = (
  await new MockLlmClient().extract({
    ...FILE,
    prompt: PROMPT_V1,
    previousErrors: [],
  })
).output as { champs: object };
const invalid = { ...valid, champs: { ...valid.champs, date: '3 mars', total: 'douze' } };

const run = (client: LlmClient) =>
  runExtraction({ ...FILE, client, prompt: PROMPT_V1, maxAttempts: 2 });

describe('runExtraction', () => {
  it('accepte une sortie valide dès le premier essai', async () => {
    const result = await run(new ScriptedClient([valid]));

    expect(result.extraction).toEqual(valid);
    expect(result.attempts).toMatchObject([{ attempt: 1, valid: true, promptVersion: 'v1' }]);
  });

  it('corrige au second essai, en transmettant les erreurs sans les valeurs lues', async () => {
    const client = new ScriptedClient([invalid, valid]);
    const result = await run(client);

    expect(result.extraction).toEqual(valid);
    expect(result.attempts.map((attempt) => attempt.valid)).toEqual([false, true]);
    const errors = client.requests[1]?.previousErrors.join('\n');
    expect(errors).toContain('champs.date');
    expect(errors).toContain('champs.total');
    expect(errors).not.toMatch(/3 mars|douze/);
  });

  it('abandonne après le nombre maximal d’essais', async () => {
    const client = new ScriptedClient([invalid, invalid, valid]);
    const result = await run(client);

    expect(result.extraction).toBeNull();
    expect(client.requests).toHaveLength(2);
  });

  it('accepte un champ nul : c’est une réponse honnête, pas une erreur de format', async () => {
    const partial = { ...valid, champs: { ...valid.champs, total: null } };
    const result = await run(new ScriptedClient([partial]));

    expect(result.extraction?.champs.total).toBeNull();
  });

  it("compte comme invalide une réponse sans appel d'outil", async () => {
    const result = await run(new ScriptedClient([null, null]));

    expect(result.extraction).toBeNull();
    expect(result.attempts[0]?.errors).toEqual(['aucune extraction rendue (refusal)']);
  });
});
