import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { PROMPT_V1 } from '../extraction/prompts/v1.js';
import { PROMPT_V4 } from '../extraction/prompts/v4.js';
import { AnthropicLlmClient } from './anthropic-llm-client.js';
import type { LlmRequest } from './llm-client.js';

const REQUEST: LlmRequest = {
  content: Buffer.from('contenu'),
  mimeType: 'application/pdf',
  filename: 'nom-confidentiel.pdf',
  prompt: PROMPT_V1,
  previousErrors: [],
};
const TOOL_CALL = {
  type: 'tool_use',
  name: 'enregistrer_extraction',
  input: { extraction: { type: 'recu' } },
};

/** Client dont l'appel réseau est remplacé. Aucun test n'atteint la vraie API. */
function clientWith(create: () => Promise<unknown>) {
  const spy = vi.fn(create);
  const sdk = { messages: { create: spy } } as unknown as Anthropic;
  return { client: new AnthropicLlmClient(sdk, 'claude-opus-5-6', 'medium'), spy };
}

const answer = (stop_reason: string, content: unknown[]) => () =>
  Promise.resolve({
    model: 'claude-opus-5-6',
    stop_reason,
    content,
    usage: {
      input_tokens: 100,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
      output_tokens: 20,
    },
  });

describe('AnthropicLlmClient', () => {
  it("renvoie les arguments de l'outil et la consommation", async () => {
    const { client } = clientWith(answer('tool_use', [TOOL_CALL]));

    expect(await client.extract(REQUEST)).toMatchObject({
      model: 'claude-opus-5-6',
      output: { type: 'recu' },
      stopReason: 'tool_use',
      inputTokens: 100,
      outputTokens: 20,
    });
  });

  it('ne demande les informations complémentaires que si le prompt le prévoit', async () => {
    const infos = { clientNom: 'Client Fictif' };
    const input = { ...TOOL_CALL.input, infos };
    const { client, spy } = clientWith(answer('tool_use', [{ ...TOOL_CALL, input }]));
    const { output } = await client.extract({ ...REQUEST, prompt: PROMPT_V4 });
    await client.extract(REQUEST);
    const [detailed, simple] = spy.mock.calls.map((call) => JSON.stringify(call));

    expect(output).toEqual({ type: 'recu', infos });
    expect(detailed).toContain('clientNom');
    expect(simple).not.toContain('clientNom');
  });

  it('envoie un PDF comme document, une image comme image, et jamais le nom du fichier', async () => {
    const { client, spy } = clientWith(answer('tool_use', [TOOL_CALL]));
    await client.extract(REQUEST);
    await client.extract({ ...REQUEST, mimeType: 'image/png' });
    const sent = JSON.stringify(spy.mock.calls);

    expect(sent).toContain('"type":"document"');
    expect(sent).toContain('"type":"image"');
    expect(sent).not.toContain('nom-confidentiel');
  });

  it("transmet les erreurs de l'essai précédent", async () => {
    const { client, spy } = clientWith(answer('tool_use', [TOOL_CALL]));
    await client.extract({ ...REQUEST, previousErrors: ['champs.date : format invalide'] });

    expect(JSON.stringify(spy.mock.calls)).toContain('champs.date : format invalide');
  });

  it.each(['max_tokens', 'refusal', 'schema_enforcement_failed'])(
    'ignore une réponse interrompue (%s), même si un appel est présent',
    async (stopReason) => {
      const { client } = clientWith(answer(stopReason, [TOOL_CALL]));

      expect(await client.extract(REQUEST)).toMatchObject({ output: null, stopReason });
    },
  );

  it("renvoie null si le modèle répond en texte sans appeler l'outil", async () => {
    const { client } = clientWith(answer('end_turn', [{ type: 'text', text: 'Voici…' }]));

    expect(await client.extract(REQUEST)).toMatchObject({ output: null });
  });

  it.each([
    [429, true],
    [529, true],
    [400, false],
    [401, false],
  ])(
    'traduit une erreur %i (nouvel essai utile : %s) sans en répéter le corps',
    async (status, retryable) => {
      const { client } = clientWith(() =>
        Promise.reject(
          Anthropic.APIError.generate(status, {}, 'corps-confidentiel', new Headers()),
        ),
      );
      const error: unknown = await client.extract(REQUEST).catch((caught: unknown) => caught);

      expect(error).toMatchObject({ name: 'LlmError', retryable });
      expect(String(error)).not.toContain('corps-confidentiel');
    },
  );
});
