import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from './App.js';

/** Affiche la page d'état avec une réponse simulée de l'API. */
function renderApp(answer: () => Promise<Response>): void {
  vi.stubGlobal('fetch', vi.fn(answer));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/etat']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('État du système', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("affiche l'état et le bandeau du mode démo", async () => {
    renderApp(() => Promise.resolve(Response.json({ status: 'ok', mode: 'demo', database: 'up' })));

    expect(await screen.findByText('Mode démo : données simulées')).toBeTruthy();
    expect(screen.getByText('En ligne')).toBeTruthy();
    expect(screen.getByText('Connectée')).toBeTruthy();
  });

  it("n'affiche pas le bandeau en mode réel", async () => {
    renderApp(() => Promise.resolve(Response.json({ status: 'ok', mode: 'real', database: 'up' })));

    expect(await screen.findByText('Réel (API Claude)')).toBeTruthy();
    expect(screen.queryByText('Mode démo : données simulées')).toBeNull();
  });

  it('signale la base arrêtée quand l’API répond 503', async () => {
    renderApp(() =>
      Promise.resolve(
        Response.json({ status: 'error', mode: 'demo', database: 'down' }, { status: 503 }),
      ),
    );

    expect(await screen.findByText('Injoignable')).toBeTruthy();
  });

  it("affiche un état de chargement en attendant l'API", () => {
    renderApp(() => new Promise(() => undefined));

    expect(screen.getByText('Vérification de l’état…')).toBeTruthy();
  });

  it.each([
    ["l'API est injoignable", () => Promise.reject(new TypeError('réseau'))],
    ['la réponse est inattendue', () => Promise.resolve(Response.json({ hello: 'world' }))],
  ])('affiche une erreur utile quand %s', async (_case, answer) => {
    renderApp(answer);

    expect((await screen.findByRole('alert')).textContent).toContain('L’API ne répond pas');
  });
});
