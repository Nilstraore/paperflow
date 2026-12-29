import { z } from 'zod';
import { InfosSchema } from './extraction.js';

/** Un fournisseur, d'après ses documents validés. */
export const SupplierSchema = z.object({
  nom: z.string(),
  documents: z.number().int(),
  /** Un total par devise : on n'additionne pas des dollars et des euros. */
  totaux: z.array(z.object({ devise: z.string(), total: z.number() })),
  dernierDocument: z.string().nullable(),
  /** Coordonnées lues sur le document le plus récent. */
  infos: InfosSchema,
});
export type Supplier = z.infer<typeof SupplierSchema>;

/** Réponse de `GET /suppliers`, du plus fréquent au moins fréquent. */
export const SupplierListSchema = z.object({ items: z.array(SupplierSchema) });
export type SupplierList = z.infer<typeof SupplierListSchema>;
