import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from './health.js';

describe('HealthResponseSchema', () => {
  it('accepte une réponse saine en mode démo', () => {
    const response = { status: 'ok', mode: 'demo', database: 'up' };

    expect(HealthResponseSchema.parse(response)).toEqual(response);
  });

  it('accepte une réponse en erreur quand la base est arrêtée', () => {
    const response = { status: 'error', mode: 'real', database: 'down' };

    expect(HealthResponseSchema.parse(response)).toEqual(response);
  });

  it('refuse un mode inconnu', () => {
    const response = { status: 'ok', mode: 'test', database: 'up' };

    expect(HealthResponseSchema.safeParse(response).success).toBe(false);
  });

  it('refuse une réponse incomplète', () => {
    expect(HealthResponseSchema.safeParse({ status: 'ok' }).success).toBe(false);
  });

  it('refuse un champ non prévu, pour ne pas exposer de détail interne', () => {
    const response = {
      status: 'error',
      mode: 'demo',
      database: 'down',
      detail: 'connexion refusée sur db:5432',
    };

    expect(HealthResponseSchema.safeParse(response).success).toBe(false);
  });

  it('refuse un état « ok » alors que la base est arrêtée', () => {
    const response = { status: 'ok', mode: 'demo', database: 'down' };

    expect(HealthResponseSchema.safeParse(response).success).toBe(false);
  });
});
