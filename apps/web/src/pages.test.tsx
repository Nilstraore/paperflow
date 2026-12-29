import type { DocumentStatus } from '@paperflow/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';

const ID = 'b8f7c1de-6a57-4a37-9c39-3f4e7f1a2b3c';
const summary = (status: DocumentStatus) => ({
  id: ID,
  filename: 'facture-test.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  status,
  createdAt: '2026-04-02T12:00:00.000Z',
  apercu: {
    fournisseur: 'Atelier Fictif',
    client: 'Client Fictif',
    date: '2026-04-02',
    echeance: '2026-05-02',
    total: 125,
    devise: 'CAD',
  },
});
const champs = {
  fournisseur: 'Atelier Fictif',
  numero: 'F-1',
  date: '2026-04-02',
  devise: 'CAD',
  lignes: [{ description: 'Pose', quantite: 2, prixUnitaire: 50 }],
  sousTotal: 100,
  taxes: 15,
  total: 125,
};
const attempt = {
  id: '5e0c7c0e-7f0a-4a52-9f35-0a4d1f6b7c8d',
  attempt: 1,
  model: 'demo-simule',
  promptVersion: 'v1',
  valid: true,
  parsed: {
    type: 'facture',
    champs,
    confiance: Object.fromEntries(Object.keys(champs).map((champ) => [champ, 'haute'])),
  },
  errors: [],
  inputTokens: 1000,
  outputTokens: 200,
  costUsd: 0.001,
  latencyMs: 40,
  createdAt: '2026-04-02T12:00:01.000Z',
};
const toReview = {
  ...summary('NEEDS_REVIEW'),
  attempts: [attempt],
  reasons: [{ champ: 'total', code: 'TOTAL_MISMATCH' }],
  data: null,
  review: null,
};

type Answer = Response | ((init?: RequestInit) => Response);
let answers: Record<string, Answer>;
const calls: { path: string; init: RequestInit | undefined }[] = [];

/** Ouvre une page avec des réponses choisies par adresse. */
function open(path: string, extra: Record<string, Answer> = {}): void {
  Object.assign(answers, extra);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const page = (items: object[]) =>
  Response.json({ items, total: items.length, page: 1, pageSize: 20 });

describe('Pages', () => {
  beforeEach(() => {
    sessionStorage.clear();
    calls.length = 0;
    answers = {
      '/api/health': Response.json({ status: 'ok', mode: 'demo', database: 'up' }),
      '/api/reviews/queue?page=1': page([]),
      '/api/documents?page=1': page([]),
      [`/api/documents/${ID}/audit`]: Response.json([]),
      [`/api/documents/${ID}/file`]: new Response('%PDF-1.4'),
    };
    vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
      calls.push({ path, init });
      const answer = answers[path];
      return answer
        ? Promise.resolve(typeof answer === 'function' ? answer(init) : answer.clone())
        : Promise.reject(new TypeError(`Adresse imprévue : ${path}`));
    });
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:test', revokeObjectURL: () => undefined }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('invite à déposer un premier document quand la liste est vide', async () => {
    open('/');

    expect(await screen.findByText(/Dépose un premier fichier/)).toBeTruthy();
  });

  it('filtre les documents par état', async () => {
    open('/', {
      '/api/documents?page=1': page([summary('VALIDATED')]),
      '/api/documents?page=1&status=FAILED': page([]),
    });
    expect(await screen.findByRole('link', { name: 'facture-test.pdf' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Échec' }));

    expect(await screen.findByText('Aucun document dans cet état.')).toBeTruthy();
  });

  it('cherche après une pause, garde le filtre et dit ce qui n’a pas été trouvé', async () => {
    open('/?etat=VALIDATED', {
      '/api/documents?page=1&status=VALIDATED': page([summary('VALIDATED')]),
      '/api/documents?page=1&status=VALIDATED&q=atelier': page([]),
    });
    expect(await screen.findByText('Atelier Fictif')).toBeTruthy();

    await userEvent.type(screen.getByLabelText('Chercher un document'), 'atelier ');

    expect(await screen.findByText(/ne correspond à « atelier »/)).toBeTruthy();
    expect(calls.filter(({ path }) => path.includes('q='))).toHaveLength(1);
  });

  it('montre les fournisseurs, leurs coordonnées et un lien vers leurs documents', async () => {
    open('/fournisseurs', {
      '/api/suppliers': Response.json({
        items: [
          {
            nom: 'Café & Cie',
            documents: 2,
            totaux: [{ devise: 'CAD', total: 1234.5 }],
            dernierDocument: '2026-04-02',
            infos: { fournisseurTelephone: '514 555-0100' },
          },
        ],
      }),
    });

    const link = await screen.findByRole('link', { name: 'Café & Cie' });
    expect(link.getAttribute('href')).toBe('/?q=Caf%C3%A9+%26+Cie');
    expect(screen.getByText('514 555-0100')).toBeTruthy();
    expect(screen.getByText(/2 documents validés/)).toBeTruthy();
  });

  it('affiche les coordonnées lues, et seulement celles du document', async () => {
    const infos = {
      fournisseurAdresse: '45, rue des Modèles',
      clientNom: '',
      echeance: '2026-05-02',
    };
    open(`/documents/${ID}`, {
      [`/api/documents/${ID}`]: Response.json({
        ...toReview,
        ...summary('VALIDATED'),
        data: { type: 'facture', champs, infos },
      }),
    });

    expect(await screen.findByText('45, rue des Modèles')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Paiement et période' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Client' })).toBeNull();
  });

  it('permet de corriger une information et de l’envoyer', async () => {
    const sent: { data: { infos: object } }[] = [];
    open(`/documents/${ID}`, {
      [`/api/documents/${ID}`]: Response.json({
        ...toReview,
        attempts: [{ ...attempt, parsed: { ...attempt.parsed, infos: { clientNom: 'Cliant' } } }],
      }),
      [`/api/documents/${ID}/review`]: (init) => {
        sent.push(JSON.parse(init?.body as string) as (typeof sent)[number]);
        return new Response(null, { status: 204 });
      },
    });
    const name = await screen.findByLabelText('Nom');
    await userEvent.clear(name);
    await userEvent.type(name, 'Client');
    await userEvent.type(screen.getByLabelText('Ton nom'), 'Awa');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));

    expect(await screen.findByRole('heading', { name: 'À vérifier' })).toBeTruthy();
    expect(sent[0]?.data.infos).toEqual({ clientNom: 'Client' });
  });

  it('explique une panne et permet de réessayer', async () => {
    open('/', { '/api/documents?page=1': new Response('Bad gateway', { status: 502 }) });
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    answers['/api/documents?page=1'] = page([summary('VALIDATED')]);

    await userEvent.click(retry);

    expect(await screen.findByText('facture-test.pdf')).toBeTruthy();
  });

  it('annonce le résultat de chaque envoi, refus compris', async () => {
    open('/', {
      '/api/documents': (init) =>
        ((init?.body as FormData).get('file') as File).name === 'ok.pdf'
          ? Response.json({ id: ID, status: 'UPLOADED', duplicate: true })
          : Response.json(
              { statusCode: 415, code: 'UNSUPPORTED_FILE_TYPE', message: 'Format non accepté.' },
              { status: 415 },
            ),
    });
    await userEvent.upload(
      screen.getByLabelText('Fichiers à envoyer'),
      [new File(['a'], 'notes.txt'), new File(['b'], 'ok.pdf')],
      { applyAccept: false },
    );

    expect(await screen.findByText(/notes\.txt : Format non accepté/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ok.pdf' }).getAttribute('href')).toContain(ID);
  });

  it('signale un document introuvable', async () => {
    open(`/documents/${ID}`, {
      [`/api/documents/${ID}`]: Response.json(
        { statusCode: 404, code: 'DOCUMENT_NOT_FOUND', message: "Ce document n'existe pas." },
        { status: 404 },
      ),
    });

    expect((await screen.findByRole('alert')).textContent).toContain("n'existe pas");
  });

  it('exige un nom avant toute décision', async () => {
    open(`/documents/${ID}`, { [`/api/documents/${ID}`]: Response.json(toReview) });
    await userEvent.click(await screen.findByRole('button', { name: 'Rejeter' }));

    expect(screen.getByText(/Écris ton nom/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Ton nom'));
    expect(calls.some((call) => call.path.endsWith('/review'))).toBe(false);
  });

  it('montre la raison à côté du champ, puis envoie la valeur corrigée', async () => {
    const sent: unknown[] = [];
    open(`/documents/${ID}`, {
      [`/api/documents/${ID}`]: Response.json(toReview),
      [`/api/documents/${ID}/review`]: (init) => {
        sent.push(JSON.parse(init?.body as string));
        return new Response(null, { status: 204 });
      },
    });
    const total = await screen.findByLabelText('Total');
    expect(document.getElementById(total.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'Le sous-total et les taxes ne correspondent pas au total.',
    );

    await userEvent.clear(total);
    await userEvent.type(total, '115,00');
    await userEvent.type(screen.getByLabelText('Ton nom'), 'Awa');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));

    expect(await screen.findByRole('heading', { name: 'À vérifier' })).toBeTruthy();
    expect(sent).toEqual([
      {
        decision: 'VALIDATED',
        reviewer: 'Awa',
        data: { type: 'facture', champs: { ...champs, total: 115 }, infos: {} },
        acceptWarnings: false,
      },
    ]);
  });

  it('demande une confirmation quand les montants restent incohérents', async () => {
    open(`/documents/${ID}`, {
      [`/api/documents/${ID}`]: Response.json(toReview),
      [`/api/documents/${ID}/review`]: (init) =>
        (init?.body as string).includes('"acceptWarnings":true')
          ? new Response(null, { status: 204 })
          : Response.json(
              {
                statusCode: 422,
                code: 'RULES_NOT_MET',
                message: 'Les données restent incohérentes.',
              },
              { status: 422 },
            ),
    });
    await userEvent.type(await screen.findByLabelText('Ton nom'), 'Awa');
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));
    await userEvent.click(await screen.findByLabelText(/le document est bien écrit ainsi/));
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }));

    expect(await screen.findByRole('heading', { name: 'À vérifier' })).toBeTruthy();
  });

  it('demande le jeton, puis l’envoie avec chaque lecture', async () => {
    const withToken = (body: Response) => (init?: RequestInit) =>
      new Headers(init?.headers).get('authorization') === 'Bearer bon-jeton'
        ? body.clone()
        : Response.json(
            { statusCode: 401, code: 'UNAUTHORIZED', message: 'Jeton absent ou faux.' },
            { status: 401 },
          );
    open('/', {
      '/api/reviews/queue?page=1': withToken(page([])),
      '/api/documents?page=1': withToken(page([summary('VALIDATED')])),
    });
    await userEvent.type(await screen.findByLabelText(/Jeton/), 'mauvais');
    await userEvent.click(screen.getByRole('button', { name: 'Entrer' }));
    expect(await screen.findByText('Ce jeton a été refusé.')).toBeTruthy();

    await userEvent.clear(screen.getByLabelText(/Jeton/));
    await userEvent.type(screen.getByLabelText(/Jeton/), 'bon-jeton');
    await userEvent.click(screen.getByRole('button', { name: 'Entrer' }));

    expect(await screen.findByText('facture-test.pdf')).toBeTruthy();
  });

  it('affiche les coûts et l’absence d’évaluation', async () => {
    open('/tableau-de-bord', {
      '/api/stats': Response.json({
        documents: { total: 4, byStatus: { VALIDATED: 3, NEEDS_REVIEW: 1 } },
        review: { decided: 4, sentToReview: 1 },
        costs: {
          todayUsd: 5,
          dailyLimitUsd: 5,
          suspended: true,
          totalUsd: 6,
          averagePerDocumentUsd: 1.5,
          daily: [
            { day: '2026-12-27', costUsd: 0 },
            { day: '2026-12-28', costUsd: 5 },
          ],
        },
        averageLatencyMs: 800,
        lastEvaluation: null,
      }),
    });

    expect(await screen.findByText(/Les traitements sont suspendus/)).toBeTruthy();
    expect(screen.getByText('1 sur 4 documents lus')).toBeTruthy();
    expect(screen.getByText(/Aucune évaluation réelle/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /Dépense par jour/ })).toBeTruthy();
  });
});
