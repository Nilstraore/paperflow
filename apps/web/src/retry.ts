import { RequestError } from './api.js';

/** Ne recommence qu'après une panne réseau : un refus de l'API resterait un refus. */
export function retryPolicy(failures: number, error: Error): boolean {
  return failures < 2 && error instanceof RequestError && error.code === 'NETWORK';
}
