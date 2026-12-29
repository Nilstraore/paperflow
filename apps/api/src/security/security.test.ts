import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';

const TOKEN = 'jeton-factice-pour-les-tests';
let api: TestApi;

const upload = (content: string) =>
  request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-${content}`), 'a.pdf');

describe('Protection de l’API', () => {
  afterEach(() => api.stop());

  it('demande le jeton partout, sauf sur /health', async () => {
    api = await startTestApi({ API_TOKEN: TOKEN });
    const get = (path: string, token?: string) => {
      const call = request(api.server).get(path);
      return token === undefined ? call : call.set('Authorization', `Bearer ${token}`);
    };

    expect((await get('/health')).status).toBe(200);
    for (const path of ['/documents', '/reviews/queue', '/stats']) {
      expect((await get(path)).status).toBe(401);
      expect((await get(path, 'faux')).status).toBe(401);
      expect((await get(path, TOKEN)).status).toBe(200);
    }
    const refused = await upload('1');
    expect(refused.status).toBe(401);
    expect(refused.body).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(await api.prisma.document.count()).toBe(0);
  });

  it('limite les envois d’une même adresse', async () => {
    api = await startTestApi({ UPLOADS_PER_MINUTE: '2' });
    const statuses = [];
    for (const content of ['1', '2', '3']) {
      statuses.push((await upload(content)).status);
    }

    expect(statuses).toEqual([202, 202, 429]);
    // La lecture reste possible.
    expect((await request(api.server).get('/documents')).status).toBe(200);
  });

  it('envoie des en-têtes de sécurité, et aucun accès aux autres sites', async () => {
    api = await startTestApi();
    const { headers } = await request(api.server)
      .get('/documents')
      .set('Origin', 'https://exemple.invalid');

    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['content-security-policy']).toBeDefined();
    expect(headers['x-powered-by']).toBeUndefined();
    expect(headers['access-control-allow-origin']).toBeUndefined();
  });

  it('refuse un envoi déclenché par un autre site', async () => {
    api = await startTestApi();
    const response = await upload('1').set('Sec-Fetch-Site', 'cross-site');

    expect(response.status).toBe(403);
    expect(await api.prisma.document.count()).toBe(0);
  });

  it('reprend un identifiant de requête correct, et remplace un identifiant suspect', async () => {
    api = await startTestApi();
    const idFor = async (id: string) =>
      (await request(api.server).get('/health').set('X-Request-Id', id)).headers['x-request-id'];

    expect(await idFor('demande-12345')).toBe('demande-12345');
    expect(await idFor('{"level":"faux"}')).toMatch(/^[0-9a-f-]{36}$/);
  });
});
