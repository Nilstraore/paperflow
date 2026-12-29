import { ExtractionSchema } from '@paperflow/shared';
import { z } from 'zod';

const [invoice, receipt] = ExtractionSchema.options;

/** Niveaux de difficulté du jeu de référence. */
export const CategorySchema = z.enum(['propre', 'legere', 'forte']);
export type Category = z.infer<typeof CategorySchema>;
export const CATEGORY_LABELS: Record<Category, string> = {
  propre: 'Propre',
  legere: 'Dégradation légère',
  forte: 'Dégradation forte',
};

/** Vérité terrain. Un champ vaut `null` quand il n'est pas sur le document : le deviner est une erreur. */
export const TruthSchema = z.discriminatedUnion('type', [
  invoice.omit({ confiance: true }),
  receipt.omit({ confiance: true }),
]);
export type Truth = z.infer<typeof TruthSchema>;

/** Contenu d'un fichier `*.expected.json`. */
export const ExpectedFileSchema = z.strictObject({
  categorie: CategorySchema,
  /** Piège volontaire, expliqué pour la relecture. */
  particularite: z.string().optional(),
  attendu: TruthSchema,
});
export type ExpectedFile = z.infer<typeof ExpectedFileSchema>;
