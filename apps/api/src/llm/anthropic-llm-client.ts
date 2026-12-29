import Anthropic from '@anthropic-ai/sdk';
import { DETAILED_EXTRACTION_TOOL, EXTRACTION_TOOL } from './extraction-tool.js';
import { LlmClient, LlmError, type LlmRequest, type LlmResponse } from './llm-client.js';

/** Effort de réflexion demandé au modèle : plus il est haut, plus l'appel coûte. */
export const EFFORTS = ['low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORTS)[number];

/** Place laissée à la réflexion et à la réponse. Au-delà, la réponse est coupée. */
const MAX_OUTPUT_TOKENS = 16_000;

/** Client réel : envoie le document à l'API Claude. Chaque appel consomme des crédits. */
export class AnthropicLlmClient extends LlmClient {
  /**
   * @param sdk client officiel, configuré avec la clé, le délai et les nouveaux essais
   * @param model identifiant du modèle
   * @param effort effort de réflexion
   */
  constructor(
    private readonly sdk: Anthropic,
    readonly model: string,
    private readonly effort: Effort,
  ) {
    super();
  }

  /**
   * Crée le client à partir d'une clé.
   *
   * Le SDK recommence lui-même les appels refusés (débit dépassé, erreur temporaire, coupure), avec
   * un délai croissant et plafonné.
   *
   * @param apiKey clé de l'API
   * @param model identifiant du modèle
   * @param effort effort de réflexion
   */
  static create(apiKey: string, model: string, effort: Effort): AnthropicLlmClient {
    return new AnthropicLlmClient(
      new Anthropic({ apiKey, timeout: 120_000, maxRetries: 2 }),
      model,
      effort,
    );
  }

  /** @inheritdoc */
  async extract(request: LlmRequest): Promise<LlmResponse> {
    const startedAt = performance.now();
    const message = await this.send(request);
    const { usage } = message;
    // Un appel d'outil n'est complet que si le modèle s'est arrêté pour cette raison.
    const call =
      message.stop_reason === 'tool_use'
        ? message.content.find(
            (block): block is Anthropic.ToolUseBlock =>
              block.type === 'tool_use' && block.name === EXTRACTION_TOOL.name,
          )
        : undefined;

    return {
      model: this.model,
      output: toOutput(call?.input),
      stopReason: message.stop_reason ?? 'inconnu',
      inputTokens:
        usage.input_tokens +
        (usage.cache_creation_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }

  private async send(request: LlmRequest): Promise<Anthropic.Message> {
    try {
      return await this.sdk.messages.create({
        model: this.model,
        max_tokens: MAX_OUTPUT_TOKENS,
        output_config: { effort: this.effort },
        system: request.prompt.system,
        tools: [request.prompt.readsInfos ? DETAILED_EXTRACTION_TOOL : EXTRACTION_TOOL],
        // Les modèles actuels refusent qu'on force un outil : la consigne le demande, et l'absence
        // d'appel est traitée comme un essai invalide.
        tool_choice: { type: 'auto', disable_parallel_tool_use: true },
        messages: [
          { role: 'user', content: [toBlock(request), { type: 'text', text: toText(request) }] },
        ],
      });
    } catch (error) {
      if (error instanceof Anthropic.APIConnectionError) {
        throw new LlmError("L'API Claude est injoignable.", true);
      }
      if (error instanceof Anthropic.APIError) {
        const status = Number(error.status);
        const retryable = status === 408 || status === 409 || status === 429 || status >= 500;
        throw new LlmError(`L'API Claude a répondu ${String(status)}.`, retryable);
      }
      throw error;
    }
  }
}

/** Réunit les champs et les informations complémentaires, que l'outil reçoit côte à côte. */
function toOutput(input: unknown): unknown {
  const { extraction, infos } = (input ?? {}) as { extraction?: unknown; infos?: unknown };
  return infos !== undefined && typeof extraction === 'object' && extraction !== null
    ? { ...extraction, infos }
    : (extraction ?? null);
}

function toBlock({ content, mimeType }: LlmRequest): Anthropic.ContentBlockParam {
  const data = content.toString('base64');
  return mimeType === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: mimeType, data } }
    : { type: 'image', source: { type: 'base64', media_type: mimeType, data } };
}

function toText({ prompt, previousErrors }: LlmRequest): string {
  if (previousErrors.length === 0) {
    return prompt.user;
  }
  const errors = previousErrors.map((error) => `- ${error}`).join('\n');
  return `${prompt.user}\n\nUn premier essai a été refusé pour ces raisons :\n${errors}\nRelis le document et corrige ces points. Si un champ reste illisible, mets null.`;
}
