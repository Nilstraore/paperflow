import { z } from 'zod';

/**
 * Réponse de `GET /health`, partagée par l'API (qui la produit) et l'interface (qui la lit).
 *
 * - `status` : `ok` si l'application peut travailler, `error` sinon ;
 * - `mode` : `demo` avec le faux client Claude, `real` avec l'API Claude ;
 * - `database` : état de la connexion à PostgreSQL.
 *
 * L'objet est strict : un champ non prévu est refusé, ce qui évite d'exposer un détail interne
 * (adresse, message d'erreur) par inadvertance.
 */
export const HealthResponseSchema = z
  .strictObject({
    status: z.enum(['ok', 'error']),
    mode: z.enum(['demo', 'real']),
    database: z.enum(['up', 'down']),
  })
  .refine((health) => health.status === 'error' || health.database === 'up', {
    message: 'Le statut ne peut pas être « ok » quand la base est arrêtée.',
    path: ['status'],
  });

/** Type déduit du schéma : une seule source de vérité pour la validation et le typage. */
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
