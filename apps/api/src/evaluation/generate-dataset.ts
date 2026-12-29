import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATASET_DIR } from './dataset.js';
import { generateDataset } from './dataset-generator.js';
import { renderContract } from './example-contract.js';

/** Écrit le jeu de référence dans `eval/dataset/`, à la place du précédent, puis le contrat d'exemple. */
await mkdir(DATASET_DIR, { recursive: true });
for (const name of await readdir(DATASET_DIR)) {
  if (/^\d{2}-/.test(name)) {
    await rm(join(DATASET_DIR, name));
  }
}
const entries = await generateDataset();
for (const { filename, content, expected } of entries) {
  await writeFile(join(DATASET_DIR, filename), content);
  const truth = filename.replace(/\.\w+$/, '.expected.json');
  await writeFile(join(DATASET_DIR, truth), `${JSON.stringify(expected, null, 2)}\n`);
}
console.log(`${String(entries.length)} documents écrits dans ${DATASET_DIR}.`);

const examples = join(DATASET_DIR, '../exemples');
await mkdir(examples, { recursive: true });
await writeFile(join(examples, 'contrat-abonnement.pdf'), await renderContract());
