import { checkRules } from '@paperflow/shared';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateDataset, RECIPES } from './dataset-generator.js';
import { type Dataset, loadDataset } from './dataset.js';

const COMMITTED = resolve(import.meta.dirname, '../../../../eval/dataset');
const count = ({ items }: Dataset, category: string) =>
  items.filter((item) => item.expected.categorie === category).length;

describe('Jeu de référence', () => {
  it('contient 40 documents, avec la répartition prévue', async () => {
    const dataset = await loadDataset(COMMITTED);

    expect(dataset.items).toHaveLength(40);
    expect(['propre', 'legere', 'forte'].map((name) => count(dataset, name))).toEqual([20, 12, 8]);
  });

  it('a des montants cohérents, sauf quand un rabais les sépare', async () => {
    const { items } = await loadDataset(COMMITTED);
    const incoherent = items.filter(
      ({ expected }) =>
        checkRules(expected.attendu as Parameters<typeof checkRules>[0], {
          today: '2026-12-28',
          amountTolerance: 0.01,
        }).length > 0,
    );

    expect(incoherent).toHaveLength(2);
    expect(incoherent.every(({ expected }) => expected.particularite?.includes('rabais'))).toBe(
      true,
    );
  });

  it('correspond à ce que produit le générateur', async () => {
    const { items } = await loadDataset(COMMITTED);
    // Les images dépendent de la version de la bibliothèque : seuls les PDF sont comparés à l'octet.
    const pdfOnly = RECIPES.filter((recipe) => recipe.format === 'pdf').length;
    const generated = await generateDataset(RECIPES.slice(0, 11));

    expect(pdfOnly).toBeGreaterThanOrEqual(11);
    for (const [index, entry] of generated.entries()) {
      expect(items[index]?.name).toBe(entry.filename);
      expect(items[index]?.expected).toEqual(entry.expected);
      expect(items[index]?.content.equals(entry.content)).toBe(true);
    }
  });

  it('dégrade une image toujours de la même façon', async () => {
    const recipes = RECIPES.filter((recipe) => recipe.category === 'forte').slice(-1);
    const [[first], [second]] = await Promise.all([
      generateDataset(recipes),
      generateDataset(recipes),
    ]);

    expect(first?.content.equals(second?.content ?? Buffer.alloc(0))).toBe(true);
  });
});

describe('loadDataset', () => {
  let directory: string;
  const truth = JSON.stringify({
    categorie: 'propre',
    attendu: {
      type: 'recu',
      champs: { fournisseur: 'A', date: null, devise: null, total: null, moyenPaiement: null },
    },
  });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'jeu-'));
    await writeFile(join(directory, 'a.pdf'), '%PDF-1.4');
    await writeFile(join(directory, 'a.expected.json'), truth);
  });
  afterEach(() => rm(directory, { recursive: true }));

  it('change d’empreinte quand un fichier change', async () => {
    const before = await loadDataset(directory);
    await writeFile(join(directory, 'a.pdf'), '%PDF-1.5');

    expect((await loadDataset(directory)).fingerprint).not.toBe(before.fingerprint);
  });

  it.each([
    ['un document sans vérité terrain', 'b.pdf', '%PDF-1.4', 'Vérité terrain manquante'],
    ['une vérité terrain sans document', 'b.expected.json', truth, 'Document manquant'],
    ['une vérité terrain mal formée', 'a.expected.json', '{"categorie":"propre"}', 'a.expected'],
    ['un format inconnu', 'a.pdf', 'texte', 'Format non accepté'],
  ])('refuse %s', async (_name, file, content, message) => {
    await writeFile(join(directory, file), content);

    await expect(loadDataset(directory)).rejects.toThrow(message);
  });
});
