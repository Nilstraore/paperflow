import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Client } from 'pg';

const DEFAULT_URL = 'postgresql://paperflow:paperflow@localhost:5432/paperflow';
const TEMPLATE = 'paperflow_test_template';

/** Adresse d'une autre base sur le même serveur que `DATABASE_URL`. */
function urlOf(database: string): string {
  const url = new URL(process.env.DATABASE_URL ?? DEFAULT_URL);
  url.pathname = `/${database}`;
  return url.toString();
}

/** Exécute des commandes d'administration sur le serveur PostgreSQL. */
async function administrate(...statements: string[]): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL ?? DEFAULT_URL });
  await client.connect();
  try {
    for (const statement of statements) {
      await client.query(statement);
    }
  } finally {
    await client.end();
  }
}

/**
 * Prépare une base modèle avec les vraies migrations. Appelée une fois par Vitest.
 *
 * La base de l'application n'est jamais touchée.
 */
export async function setup(): Promise<void> {
  await administrate(
    `DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`,
    `CREATE DATABASE ${TEMPLATE}`,
  );
  await promisify(execFile)('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: urlOf(TEMPLATE) },
  });
}

/** Supprime la base modèle à la fin des tests. */
export async function teardown(): Promise<void> {
  await administrate(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`);
}

/**
 * Crée une base vide pour un fichier de tests, ce qui permet de les lancer en parallèle.
 *
 * @returns son adresse, et une fonction qui la supprime
 */
export async function createTestDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const name = `paperflow_test_${randomUUID().replaceAll('-', '')}`;
  await administrate(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE}`);
  return {
    url: urlOf(name),
    drop: () => administrate(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`),
  };
}
