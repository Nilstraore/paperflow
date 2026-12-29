import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { type AcceptedMimeType, detectMimeType } from '../documents/file-type.js';
import { type ExpectedFile, ExpectedFileSchema } from './expected.js';

/** npm lance les scripts depuis `apps/api`. */
const EVAL_DIR = resolve('../../eval');
export const DATASET_DIR = join(EVAL_DIR, 'dataset');
export const REPORTS_DIR = join(EVAL_DIR, 'reports');

const TRUTH_SUFFIX = '.expected.json';

/** Un document à lire et sa vérité terrain. */
export interface DatasetItem {
  readonly name: string;
  readonly content: Buffer;
  readonly mimeType: AcceptedMimeType;
  readonly expected: ExpectedFile;
}

/** Jeu chargé. L'empreinte change si un seul fichier change. */
export interface Dataset {
  readonly items: readonly DatasetItem[];
  readonly fingerprint: string;
}

/**
 * Charge un jeu de référence.
 *
 * @param directory dossier qui contient les documents et leurs fichiers `*.expected.json`
 * @throws Error si un document n'a pas de vérité terrain, si l'inverse est vrai, ou si un fichier est
 *   invalide : un jeu incomplet fausserait les mesures sans que personne ne le voie
 */
export async function loadDataset(directory: string): Promise<Dataset> {
  const names = (await readdir(directory)).filter((name) => !name.startsWith('.')).sort();
  const truths = new Set(names.filter((name) => name.endsWith(TRUTH_SUFFIX)));
  const hash = createHash('sha256');
  const items: DatasetItem[] = [];

  for (const name of names.filter((candidate) => !truths.has(candidate))) {
    const truthName = name.replace(/\.\w+$/, TRUTH_SUFFIX);
    if (!truths.delete(truthName)) {
      throw new Error(`Vérité terrain manquante pour ${name}.`);
    }
    const content = await readFile(join(directory, name));
    const truth = await readFile(join(directory, truthName), 'utf8');
    const mimeType = detectMimeType(content);
    if (!mimeType) {
      throw new Error(`Format non accepté : ${name}.`);
    }
    const expected = ExpectedFileSchema.safeParse(JSON.parse(truth));
    if (!expected.success) {
      throw new Error(`${truthName} : ${expected.error.issues[0]?.message ?? 'contenu invalide'}`);
    }
    hash.update(name).update(content).update(truth);
    items.push({ name, content, mimeType, expected: expected.data });
  }
  const [orphan] = truths;
  if (orphan) {
    throw new Error(`Document manquant pour ${orphan}.`);
  }
  return { items, fingerprint: hash.digest('hex').slice(0, 12) };
}
