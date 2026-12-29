import type { SupplierList } from '@paperflow/shared';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import type { Prisma } from '../../generated/prisma/client.js';

let api: TestApi;

/** Enregistre un document déjà lu, sans passer par la file. */
const add = (data: Partial<Prisma.DocumentCreateInput>) =>
  api.prisma.document.create({
    data: {
      filename: 'facture.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1,
      sha256: randomUUID(),
      storagePath: randomUUID(),
      status: 'VALIDATED',
      currency: 'CAD',
      ...data,
    },
  });
const list = async () => ((await request(api.server).get('/suppliers')).body as SupplierList).items;

describe('GET /suppliers', () => {
  beforeAll(async () => {
    api = await startTestApi();
  });
  beforeEach(() => api.prisma.document.deleteMany());
  afterAll(() => api.stop());

  it('regroupe un nom écrit de deux façons et garde les coordonnées récentes', async () => {
    await add({ supplier: 'ATELIER  FICTIF', total: 0.1, documentDate: '2026-01-02', infos: {} });
    await add({
      supplier: 'Atelier Fictif',
      total: 0.2,
      documentDate: '2026-05-02',
      infos: { fournisseurTelephone: '514 555-0100' },
    });
    await add({ supplier: 'Café Modèle', total: 4 });

    expect(await list()).toEqual([
      {
        nom: 'Atelier Fictif',
        documents: 2,
        totaux: [{ devise: 'CAD', total: 0.3 }],
        dernierDocument: '2026-05-02',
        infos: { fournisseurTelephone: '514 555-0100' },
      },
      {
        nom: 'Café Modèle',
        documents: 1,
        totaux: [{ devise: 'CAD', total: 4 }],
        dernierDocument: null,
        infos: {},
      },
    ]);
  });

  it('n’additionne pas deux devises', async () => {
    await add({ supplier: 'Atelier Fictif', total: 10, documentDate: '2026-02-01' });
    await add({
      supplier: 'Atelier Fictif',
      total: 5,
      currency: 'EUR',
      documentDate: '2026-01-01',
    });

    expect((await list())[0]?.totaux).toEqual([
      { devise: 'CAD', total: 10 },
      { devise: 'EUR', total: 5 },
    ]);
  });

  it('ignore ce qui n’est pas validé ou n’a pas de fournisseur', async () => {
    await add({ supplier: 'Atelier Fictif', status: 'NEEDS_REVIEW' });
    await add({ supplier: null });

    expect(await list()).toEqual([]);
  });
});
