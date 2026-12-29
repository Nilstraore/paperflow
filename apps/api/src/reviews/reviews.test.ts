import type {
  AuditEventView,
  DocumentData,
  FullDocument,
  ReviewQueue,
  UploadResponse,
} from '@paperflow/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApi, type TestApi } from '../../test/api.js';
import { ALLOWED_FROM, changeStatus } from '../documents/document-status.js';
import { JobProcessor } from '../jobs/job-processor.js';
import { LlmClient } from '../llm/llm-client.js';
import { MockLlmClient } from '../llm/mock-llm-client.js';

let api: TestApi;
let counter = 0;

/** Facture cohérente saisie par un réviseur. */
const CORRECTED: DocumentData = {
  type: 'facture',
  champs: {
    fournisseur: 'Atelier Fictif',
    numero: 'SECRET-123',
    date: '2026-04-02',
    devise: 'CAD',
    lignes: [{ description: 'Pose', quantite: 2, prixUnitaire: 50 }],
    sousTotal: 100,
    taxes: 15,
    total: 115,
  },
};
const APPROVAL = { decision: 'VALIDATED', reviewer: 'Awa', data: CORRECTED };

/** Téléverse et traite un document ; son nom choisit le cas simulé. */
async function processed(filename: string): Promise<string> {
  counter += 1;
  const response = await request(api.server)
    .post('/documents')
    .attach('file', Buffer.from(`%PDF-1.4 ${String(counter)}`), filename);
  await api.app.get(JobProcessor).runNext();
  return (response.body as UploadResponse).id;
}
const decide = (id: string, body: object) =>
  request(api.server).post(`/documents/${id}/review`).send(body);
const detail = async (id: string) =>
  (await request(api.server).get(`/documents/${id}`)).body as FullDocument;
const audit = async (id: string) =>
  (await request(api.server).get(`/documents/${id}/audit`)).body as AuditEventView[];

describe('Revue humaine', () => {
  beforeAll(async () => {
    api = await startTestApi({}, (builder) =>
      builder.overrideProvider(LlmClient).useValue(new MockLlmClient()),
    );
  });
  beforeEach(() => api.prisma.document.deleteMany());
  afterAll(() => api.stop());

  it('liste les documents à vérifier avec leurs raisons, du plus ancien au plus récent', async () => {
    const first = await processed('incohérent.pdf');
    await processed('correcte.pdf');
    const second = await processed('flou.pdf');
    const { body } = (await request(api.server).get('/reviews/queue')) as { body: ReviewQueue };

    expect(body.items.map((item) => item.id)).toEqual([first, second]);
    expect(body.items[0]?.reasons).toEqual([{ champ: 'total', code: 'TOTAL_MISMATCH' }]);
    expect(body.items[1]?.reasons).toEqual([{ champ: '*', code: 'INVALID' }]);
  });

  it('valide avec les données corrigées, sans toucher à ce que le modèle avait lu', async () => {
    const id = await processed('incohérent.pdf');
    const before = (await detail(id)).attempts;
    const response = await decide(id, { ...APPROVAL, comment: 'Total relu' });
    const after = await detail(id);

    expect(response.status).toBe(204);
    expect(after).toMatchObject({
      status: 'VALIDATED',
      reasons: [],
      data: CORRECTED,
      review: { reviewer: 'Awa', decision: 'VALIDATED', comment: 'Total relu' },
    });
    expect(after.attempts).toEqual(before);
  });

  it('corrige une information, et la retient avec le résumé du document', async () => {
    const id = await processed('incohérent.pdf');
    const { attempts } = await detail(id);
    const read = attempts[0]?.parsed;
    const infos = { ...read?.infos, clientNom: 'Client Corrigé' };
    await decide(id, { ...APPROVAL, data: { ...CORRECTED, infos } });
    const after = await detail(id);
    const validated = (await audit(id)).find(({ action }) => action === 'REVIEW_VALIDATED');

    expect(after.data?.infos).toEqual(infos);
    expect(after.apercu).toMatchObject({ client: 'Client Corrigé', total: 115 });
    expect(validated?.meta?.correctedFields).toContain('clientNom');
    expect(validated?.meta?.correctedFields).not.toContain('echeance');
    expect(JSON.stringify(validated)).not.toContain('Client Corrigé');
  });

  it('refuse une information inconnue ou trop longue', async () => {
    const id = await processed('incohérent.pdf');
    for (const infos of [{ carteBancaire: '4' }, { clientNom: 'a'.repeat(1001) }]) {
      expect((await decide(id, { ...APPROVAL, data: { ...CORRECTED, infos } })).status).toBe(400);
    }
  });

  it('valide un contrat sans numéro ni sous-total', async () => {
    const id = await processed('flou.pdf');
    const data = { ...CORRECTED, champs: { ...CORRECTED.champs, numero: null, sousTotal: null } };

    expect((await decide(id, { ...APPROVAL, data })).status).toBe(204);
    expect(await detail(id)).toMatchObject({ status: 'VALIDATED', data });
  });

  it("garde dans l'audit les champs corrigés, mais pas leur contenu", async () => {
    const id = await processed('flou.pdf');
    await decide(id, APPROVAL);
    const events = await audit(id);

    expect(events.at(-1)).toMatchObject({ action: 'REVIEW_VALIDATED', actor: 'Awa' });
    expect(events.at(-1)?.meta?.correctedFields).toContain('numero');
    expect(JSON.stringify(events)).not.toContain('SECRET-123');
  });

  it('rejette un document', async () => {
    const id = await processed('flou.pdf');
    await decide(id, { decision: 'REJECTED', reviewer: 'Awa', comment: 'Illisible' });

    expect(await detail(id)).toMatchObject({ status: 'REJECTED', data: null });
  });

  it('demande une confirmation si les données restent incohérentes', async () => {
    const id = await processed('incohérent.pdf');
    const data = { ...CORRECTED, champs: { ...CORRECTED.champs, total: 105 } };
    const refused = await decide(id, { ...APPROVAL, data });
    const accepted = await decide(id, { ...APPROVAL, data, acceptWarnings: true });

    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'RULES_NOT_MET' });
    expect((refused.body as { details: string[] }).details[0]).toContain('total');
    expect(accepted.status).toBe(204);
    expect((await audit(id)).at(-1)?.meta).toMatchObject({ acceptedWarnings: ['TOTAL_MISMATCH'] });
  });

  it.each([
    ['sans nom de réviseur', { ...APPROVAL, reviewer: ' ' }],
    ['sans données', { decision: 'VALIDATED', reviewer: 'Awa' }],
    ['avec un champ manquant', { ...APPROVAL, data: { type: 'recu', champs: {} } }],
    ['avec une décision inconnue', { ...APPROVAL, decision: 'PEUT_ETRE' }],
  ])('refuse une décision %s', async (_name, body) => {
    const id = await processed('flou.pdf');
    const response = await decide(id, body);

    expect(response.status).toBe(400);
    expect((await detail(id)).status).toBe('NEEDS_REVIEW');
  });

  it("n'accepte qu'une seule de deux décisions simultanées", async () => {
    const id = await processed('flou.pdf');
    const responses = await Promise.all([
      decide(id, APPROVAL),
      decide(id, { decision: 'REJECTED', reviewer: 'Bob' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([204, 409]);
    expect(await api.prisma.review.count({ where: { documentId: id } })).toBe(1);
  });

  it('refuse la revue d’un document déjà validé ou pas encore traité', async () => {
    const validated = await processed('correcte.pdf');
    expect((await decide(validated, APPROVAL)).status).toBe(409);

    await api.prisma.document.update({
      where: { id: validated },
      data: { status: 'PROCESSING' },
    });
    expect((await decide(validated, APPROVAL)).status).toBe(409);
  });

  it('ne montre plus une ancienne revue après un retraitement', async () => {
    const id = await processed('flou.pdf');
    await decide(id, { decision: 'REJECTED', reviewer: 'Awa' });
    await request(api.server).post(`/documents/${id}/reprocess`);
    await api.app.get(JobProcessor).runNext();

    expect(await detail(id)).toMatchObject({ status: 'NEEDS_REVIEW', review: null });
  });

  it("écrit un événement d'audit pour chaque transition permise, et refuse les autres", async () => {
    const statuses = Object.keys(ALLOWED_FROM) as (keyof typeof ALLOWED_FROM)[];
    for (const from of statuses) {
      for (const to of statuses) {
        const id = await processed('correcte.pdf');
        await api.prisma.document.update({ where: { id }, data: { status: from } });
        const before = (await audit(id)).length;
        const result = await api.prisma
          .$transaction((tx) => changeStatus(tx, id, to, { action: 'TEST', actor: 'test' }))
          .then(
            () => 'permise',
            () => 'refusée',
          );
        const allowed = ALLOWED_FROM[to].includes(from);

        expect([from, to, result]).toEqual([from, to, allowed ? 'permise' : 'refusée']);
        expect((await audit(id)).length - before).toBe(allowed ? 1 : 0);
        expect((await detail(id)).status).toBe(allowed ? to : from);
      }
    }
  }, 20_000);
});
