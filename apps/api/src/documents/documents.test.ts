import { type DocumentPage, type UploadResponse } from '@paperflow/shared';
import { readdir } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
let api: TestApi;

/** Contenu reconnu comme PDF ; `label` rend chaque fichier différent. */
const pdf = (label: string) => Buffer.from(`%PDF-1.4\n% synthétique ${label}`);

const upload = (content: Buffer, filename = 'facture.pdf') =>
  request(api.server).post('/documents').attach('file', content, filename);

describe('/documents', () => {
  beforeAll(async () => {
    api = await startTestApi({ MAX_UPLOAD_MB: '0.001' });
  });
  beforeEach(() => api.prisma.document.deleteMany());
  afterAll(() => api.stop());

  describe('POST', () => {
    it('accepte un PDF, le stocke sous un nom généré et écrit un événement d’audit', async () => {
      const response = await upload(pdf('a'), 'été 2026.pdf');
      const { id } = response.body as UploadResponse;

      expect(response.status).toBe(202);
      expect(response.body).toEqual({ id, status: 'UPLOADED', duplicate: false });
      const document = await api.prisma.document.findUniqueOrThrow({
        where: { id },
        include: { events: true },
      });
      expect(document.filename).toBe('été 2026.pdf');
      expect(document.events.map((event) => event.action)).toEqual(['DOCUMENT_UPLOADED']);
      expect(await readdir(api.uploadDir)).toContain(document.storagePath);
      expect(document.storagePath).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('ne retraite pas un fichier déjà connu, même renommé', async () => {
      const first = (await upload(pdf('double'))).body as UploadResponse;
      const second = await upload(pdf('double'), 'autre-nom.pdf');

      expect(second.status).toBe(200);
      expect(second.body).toEqual({ id: first.id, status: 'UPLOADED', duplicate: true });
      expect(await api.prisma.document.count()).toBe(1);
    });

    it("n'enregistre qu'un document pour des envois simultanés, sans laisser de fichier", async () => {
      const filesBefore = (await readdir(api.uploadDir)).length;
      const responses = await Promise.all([1, 2, 3, 4].map(() => upload(pdf('simultané'))));

      expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 200, 202]);
      expect(await api.prisma.document.count()).toBe(1);
      expect((await readdir(api.uploadDir)).length).toBe(filesBefore + 1);
    });

    it('refuse un fichier trop gros', async () => {
      const response = await upload(Buffer.concat([pdf('gros'), Buffer.alloc(2000)]));

      expect(response.status).toBe(413);
      expect(response.body).toMatchObject({ statusCode: 413, code: 'FILE_TOO_LARGE' });
    });

    it('refuse un exécutable renommé en PDF', async () => {
      const response = await upload(Buffer.from('MZ exécutable'), 'facture.pdf');

      expect(response.status).toBe(415);
      expect(response.body).toMatchObject({ code: 'UNSUPPORTED_FILE_TYPE' });
      expect(await api.prisma.document.count()).toBe(0);
    });

    it('refuse une requête sans fichier', async () => {
      const response = await request(api.server).post('/documents');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: 'FILE_MISSING' });
    });
  });

  describe('GET', () => {
    it('pagine et filtre par statut, du plus récent au plus ancien', async () => {
      await upload(pdf('1'), '1.pdf');
      await upload(pdf('2'), '2.pdf');
      const third = (await upload(pdf('3'), '3.pdf')).body as UploadResponse;
      await api.prisma.document.update({ where: { id: third.id }, data: { status: 'VALIDATED' } });

      const page = await request(api.server).get('/documents?page=2&pageSize=2');
      const filtered = await request(api.server).get('/documents?status=VALIDATED');

      expect(page.body).toMatchObject({ total: 3, page: 2, pageSize: 2 });
      expect((page.body as DocumentPage).items.map((item) => item.filename)).toEqual(['1.pdf']);
      expect((filtered.body as DocumentPage).items.map((item) => item.id)).toEqual([third.id]);
    });

    it.each([
      ['le fichier, sans tenir compte des majuscules', 'FACTURE-A', 1],
      ['le fournisseur', 'papeterie', 1],
      ['le client', 'awa', 1],
      ['un caractère spécial de LIKE, pris tel quel', '%', 0],
      ['rien de connu', 'introuvable', 0],
    ])('cherche dans %s', async (_case, text, expected) => {
      const { id } = (await upload(pdf('a'), 'facture-a.pdf')).body as UploadResponse;
      await upload(pdf('b'), 'autre.pdf');
      await api.prisma.document.update({
        where: { id },
        data: { supplier: 'Papeterie Exemple', total: 74.75, infos: { clientNom: 'Awa Exemple' } },
      });

      const response = await request(api.server).get('/documents').query({ q: text });
      const { items, total } = response.body as DocumentPage;

      expect(total).toBe(expected);
      if (expected === 1) {
        expect(items[0]?.apercu).toMatchObject({
          fournisseur: 'Papeterie Exemple',
          client: 'Awa Exemple',
          total: 74.75,
          echeance: null,
        });
      }
    });

    it.each(['status=INCONNU', 'page=0', 'pageSize=1000', 'page=abc', `q=${'a'.repeat(101)}`])(
      'refuse le paramètre invalide %s',
      async (query) => {
        const response = await request(api.server).get(`/documents?${query}`);

        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({ code: 'INVALID_INPUT' });
      },
    );

    it('renvoie un document sans son empreinte ni son chemin de stockage', async () => {
      const { id } = (await upload(pdf('détail'))).body as UploadResponse;
      const response = await request(api.server).get(`/documents/${id}`);

      expect(response.status).toBe(200);
      expect(Object.keys(response.body as object).sort()).toEqual([
        'apercu',
        'attempts',
        'createdAt',
        'data',
        'filename',
        'id',
        'mimeType',
        'reasons',
        'review',
        'sizeBytes',
        'status',
      ]);
    });

    it('renvoie le fichier d’origine avec son type réel', async () => {
      const { id } = (await upload(pdf('fichier'), 'image.png')).body as UploadResponse;
      const response = await request(api.server).get(`/documents/${id}/file`);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.body).toEqual(pdf('fichier'));
    });

    it('répond 404 pour un document inconnu et 400 pour un identifiant mal formé', async () => {
      const unknown = await request(api.server).get(`/documents/${UNKNOWN_ID}`);
      const malformed = await request(api.server).get('/documents/abc');

      expect(unknown.status).toBe(404);
      expect(unknown.body).toMatchObject({ code: 'DOCUMENT_NOT_FOUND' });
      expect(malformed.status).toBe(400);
    });

    it('donne la même forme à une route inconnue', async () => {
      const response = await request(api.server).get('/nulle-part');

      expect(response.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    });
  });
});
