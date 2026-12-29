import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compareReports } from './compare.js';
import { REPORTS_DIR } from './dataset.js';
import type { EvaluationReport } from './report.js';

/** Affiche un tableau à partir de noms de rapports : npm run eval:compare -- <nom> <nom> */
try {
  const reports = await Promise.all(
    process.argv.slice(2).map(async (name) => {
      const path = join(REPORTS_DIR, name.replace(/(\.json|\.md)?$/, '.json'));
      // Fichier écrit par notre propre script : sa forme est connue.
      return JSON.parse(await readFile(path, 'utf8')) as EvaluationReport;
    }),
  );
  console.log(compareReports(reports));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
