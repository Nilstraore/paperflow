import { randomUUID } from 'node:crypto';
import { readdir, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DocumentStatus } from '../../generated/prisma/client.js';
import { startTestApi, type TestApi } from '../../test/api.js';
import { FileStorage } from '../storage/file-storage.js';
import { RetentionService } from './retention.service.js';

const DAY_MS = 86_400_000;
let api: TestApi;
let retention: RetentionService;

/** Enregistre un document reçu il y a `days` jours. */
async function add(days: number, status: DocumentStatus = 'VALIDATED'): Promise<string> {
  const storagePath = await api.app.get(FileStorage).save(Buffer.from('%PDF-'));
  const { id } = await api.prisma.document.create({
    data: {
      filename: 'a.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5,
      sha256: randomUUID(),
      storagePath,
      status,
      createdAt: new Date(Date.now() - days * DAY_MS),
      events: { create: { action: 'DOCUMENT_UPLOADED', actor: 'operateur' } },
      reviews: { create: { reviewer: 'Awa', decision: 'VALIDATED' } },
    },
  });
  return id;
}

describe('Durée de conservation', () => {
  beforeAll(async () => {
    api = await startTestApi();
    retention = new RetentionService(api.prisma, api.app.get(FileStorage), () => new Date());
  });
  beforeEach(async () => {
    await api.prisma.document.deleteMany();
    await api.prisma.auditEvent.deleteMany();
    await retention.purge(1);
  });
  afterAll(() => api.stop());

  it('supprime le document, sa revue et son fichier, mais garde l’audit', async () => {
    const files = (await readdir(api.uploadDir)).length;
    await add(31);
    const recent = await add(29);

    expect(await retention.count(30)).toBe(1);
    expect(await retention.purge(30)).toMatchObject({ documents: 1 });
    expect((await api.prisma.document.findMany()).map(({ id }) => id)).toEqual([recent]);
    expect(await api.prisma.review.count()).toBe(1);
    expect(await readdir(api.uploadDir)).toHaveLength(files + 1);

    const events = await api.prisma.auditEvent.findMany({ where: { documentId: null } });
    expect(events.map(({ action }) => action).sort()).toEqual([
      'DOCUMENTS_PURGED',
      'DOCUMENT_UPLOADED',
    ]);
  });

  it('ne supprime rien quand on demande seulement le compte', async () => {
    await add(31);
    await retention.count(30);

    expect(await api.prisma.document.count()).toBe(1);
  });

  it.each(['UPLOADED', 'PROCESSING'] as const)('épargne un document %s', async (status) => {
    await add(365, status);

    expect(await retention.purge(30)).toMatchObject({ documents: 0 });
  });

  it('supprime un vieux fichier sans document, mais pas un fichier récent', async () => {
    const storage = api.app.get(FileStorage);
    const old = await storage.save(Buffer.from('a'));
    const recent = await storage.save(Buffer.from('b'));
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000);
    await utimes(join(api.uploadDir, old), twoHoursAgo, twoHoursAgo);

    expect(await retention.purge(30)).toEqual({ documents: 0, orphans: 1 });
    const names = await readdir(api.uploadDir);
    expect(names).toContain(recent);
    expect(names).not.toContain(old);
  });
});
