import type Anthropic from '@anthropic-ai/sdk';
import { FullInfosSchema, ReadingSchema } from '@paperflow/shared';
import { z } from 'zod';

/** Contraintes que le mode strict n'accepte pas. zod les vérifie ensuite sur la réponse. */
const UNSUPPORTED = new Set([
  '$schema',
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'minItems',
  'maxItems',
]);

/** Adapte un schéma JSON produit par zod au sous-ensemble accepté par l'API. */
function toStrictSchema(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(toStrictSchema);
  }
  if (typeof node !== 'object' || node === null) {
    return node;
  }
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSUPPORTED.has(key))
      .map(([key, value]) => [key === 'oneOf' ? 'anyOf' : key, toStrictSchema(value)]),
  );
}

const READING = { extraction: ReadingSchema };

/**
 * Outil que le modèle doit appeler pour rendre son résultat.
 *
 * Son schéma est déduit du schéma zod : les deux ne peuvent pas diverger. Un outil exige un objet à
 * la racine, d'où l'enveloppe `extraction` autour du choix entre facture et reçu.
 */
export const EXTRACTION_TOOL: Anthropic.Tool = toolFor(z.strictObject(READING));

/** Même outil, avec les coordonnées, l'échéance et la période. */
export const DETAILED_EXTRACTION_TOOL: Anthropic.Tool = toolFor(
  z.strictObject({ ...READING, infos: FullInfosSchema }),
);

function toolFor(schema: z.ZodType): Anthropic.Tool {
  return {
    name: 'enregistrer_extraction',
    description:
      'Enregistre les champs lus dans le document. À appeler une seule fois, avec tous les champs. ' +
      'Un champ illisible ou absent vaut null.',
    strict: true,
    input_schema: toStrictSchema(z.toJSONSchema(schema)) as Anthropic.Tool.InputSchema,
  };
}
