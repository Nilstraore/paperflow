import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { AnthropicLlmClient } from './anthropic-llm-client.js';
import { LlmClient } from './llm-client.js';
import { MockLlmClient } from './mock-llm-client.js';

const DEMO_DELAY_MS = 800;

/** Choisit le client selon le mode : c'est le seul endroit qui fait la différence. */
@Module({
  providers: [
    {
      provide: LlmClient,
      inject: [APP_CONFIG],
      useFactory: ({ mode, claude }: AppConfig): LlmClient =>
        mode === 'real'
          ? AnthropicLlmClient.create(claude.apiKey, claude.model, claude.effort)
          : new MockLlmClient(DEMO_DELAY_MS),
    },
  ],
  exports: [LlmClient],
})
export class LlmModule {}
