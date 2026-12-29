import { AsyncLocalStorage } from 'node:async_hooks';

/** Identifiants ajoutés à chaque ligne de journal : une requête ou un document. */
export interface LogContext {
  readonly requestId?: string;
  readonly documentId?: string;
}

const storage = new AsyncLocalStorage<LogContext>();

/**
 * Exécute une fonction avec des identifiants. Tout ce qu'elle appelle, même plus tard et de façon
 * asynchrone, les retrouve sans qu'on les passe en paramètre.
 *
 * @param context identifiants
 * @param run fonction à exécuter
 * @returns son résultat
 */
export function runWithContext<T>(context: LogContext, run: () => T): T {
  return storage.run(context, run);
}

/** @returns les identifiants en cours, ou un objet vide */
export function currentContext(): LogContext {
  return storage.getStore() ?? {};
}
