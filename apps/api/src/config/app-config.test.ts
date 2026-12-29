import { describe, expect, it } from 'vitest';
import { loadConfig } from './app-config.js';

const DATABASE_URL = 'postgresql://paperflow:motdepasse-factice@db:5432/paperflow';

describe('loadConfig', () => {
  it('démarre en mode démo par défaut, sans clé API', () => {
    expect(loadConfig({ DATABASE_URL })).toMatchObject({
      port: 3000,
      mode: 'demo',
      missingApiKey: false,
    });
  });

  it('passe en mode réel avec LLM_MODE=anthropic et une clé', () => {
    const config = loadConfig({
      DATABASE_URL,
      LLM_MODE: 'anthropic',
      ANTHROPIC_API_KEY: 'cle-factice',
    });

    expect(config).toMatchObject({ mode: 'real', missingApiKey: false });
  });

  it('reste en mode démo et le signale si la clé est vide', () => {
    const config = loadConfig({ DATABASE_URL, LLM_MODE: 'anthropic', ANTHROPIC_API_KEY: '  ' });

    expect(config).toMatchObject({ mode: 'demo', missingApiKey: true });
  });

  it('reste en mode démo si une clé est fournie sans demander le mode réel', () => {
    const config = loadConfig({ DATABASE_URL, ANTHROPIC_API_KEY: 'cle-factice' });

    expect(config).toMatchObject({ mode: 'demo', missingApiKey: false });
  });

  it.each([
    ['DATABASE_URL', {}],
    ['DATABASE_URL', { DATABASE_URL: 'mysql://db/paperflow' }],
    ['LLM_MODE', { DATABASE_URL, LLM_MODE: 'openai' }],
    ['PORT', { DATABASE_URL, PORT: 'abc' }],
    ['PORT', { DATABASE_URL, PORT: '70000' }],
    ['BUSINESS_TIMEZONE', { DATABASE_URL, BUSINESS_TIMEZONE: 'Lune/Mer' }],
    ['API_TOKEN', { DATABASE_URL, API_TOKEN: 'court' }],
    ['DAILY_COST_LIMIT_USD', { DATABASE_URL, DAILY_COST_LIMIT_USD: '-1' }],
    ['RETENTION_DAYS', { DATABASE_URL, RETENTION_DAYS: '0' }],
  ])('refuse de démarrer et nomme la variable %s invalide', (name, env) => {
    expect(() => loadConfig(env)).toThrow(name);
  });

  it("n'affiche jamais la valeur refusée, qui peut contenir un secret", () => {
    const load = () => loadConfig({ DATABASE_URL: 'mysql://root:motdepasse-factice@db/x' });

    expect(load).toThrow(/^(?!.*motdepasse-factice)/s);
  });
});
