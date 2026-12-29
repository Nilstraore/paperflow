import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseProbe } from '../database/database-probe.js';
import { Heartbeat } from './heartbeat.js';

const NOW = new Date('2026-12-29T00:00:00.000Z');
let directory: string;
let file: string;

/** Crée un signal de vie avec une base simulée et une horloge fixe. */
function heartbeatWith(databaseIsUp: boolean): Heartbeat {
  const probe = { isUp: () => Promise.resolve(databaseIsUp) } as unknown as DatabaseProbe;
  return new Heartbeat(probe, file, () => NOW);
}

describe('Heartbeat', () => {
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'paperflow-'));
    file = join(directory, 'heartbeat');
  });
  afterEach(() => rm(directory, { recursive: true }));

  it("écrit l'heure dans le fichier quand la base répond", async () => {
    await heartbeatWith(true).beat();

    await expect(readFile(file, 'utf8')).resolves.toBe(NOW.toISOString());
  });

  it("n'écrit rien quand la base est arrêtée, pour que Docker voie le worker en panne", async () => {
    await heartbeatWith(false).beat();

    await expect(readFile(file, 'utf8')).rejects.toThrow('ENOENT');
  });
});
