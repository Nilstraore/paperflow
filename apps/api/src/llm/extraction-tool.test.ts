import { describe, expect, it } from 'vitest';
import { EXTRACTION_TOOL } from './extraction-tool.js';

/** Rassemble tous les noms de clés d'un schéma JSON. */
function keysOf(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(keysOf);
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) => [key, ...keysOf(value)]);
}

/** Rassemble tous les objets décrits par un schéma JSON. */
function objectsOf(node: unknown): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(objectsOf);
  if (typeof node !== 'object' || node === null) return [];
  const nested = Object.values(node).flatMap(objectsOf);
  return 'type' in node && node.type === 'object' ? [{ ...node }, ...nested] : nested;
}

describe('EXTRACTION_TOOL', () => {
  it("n'utilise aucun mot-clé refusé par le mode strict de l'API", () => {
    const keys = keysOf(EXTRACTION_TOOL.input_schema);

    for (const forbidden of ['oneOf', 'minLength', 'pattern', 'exclusiveMinimum', 'minItems']) {
      expect(keys).not.toContain(forbidden);
    }
  });

  it('interdit les champs en trop et rend tous les champs obligatoires', () => {
    const objects = objectsOf(EXTRACTION_TOOL.input_schema);

    expect(objects.length).toBeGreaterThan(5);
    for (const object of objects) {
      expect(object.additionalProperties).toBe(false);
      expect(object.required).toEqual(Object.keys(object.properties as object));
    }
  });
});
