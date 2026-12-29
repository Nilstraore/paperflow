import { describe, expect, it } from 'vitest';
import { DatabaseProbe } from './database-probe.js';
import type { PrismaService } from './prisma.service.js';

/** Fabrique une sonde dont la requête SQL se comporte comme demandé. */
function probeWith(query: () => Promise<unknown>): DatabaseProbe {
  return new DatabaseProbe({ $queryRaw: query } as unknown as PrismaService);
}

describe('DatabaseProbe', () => {
  it('répond vrai quand la requête réussit', async () => {
    await expect(probeWith(() => Promise.resolve([1])).isUp()).resolves.toBe(true);
  });

  it("répond faux, sans lever d'erreur, quand la base refuse la connexion", async () => {
    const probe = probeWith(() => Promise.reject(new Error('connexion refusée')));

    await expect(probe.isUp()).resolves.toBe(false);
  });

  it('répond faux quand la base ne répond pas à temps', async () => {
    const probe = probeWith(() => new Promise(() => undefined));

    await expect(probe.isUp(10)).resolves.toBe(false);
  });
});
