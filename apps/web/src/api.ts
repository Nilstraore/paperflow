import { HealthResponseSchema, type HealthResponse } from '@paperflow/shared';

/**
 * Lit l'état de l'application.
 *
 * Le code 503 n'est pas traité comme un échec : l'API a répondu et décrit elle-même le problème.
 *
 * @returns l'état, validé par le schéma partagé
 * @throws Error si l'API est injoignable ou si sa réponse n'a pas la forme attendue
 */
export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health');
  return HealthResponseSchema.parse(await response.json());
}
