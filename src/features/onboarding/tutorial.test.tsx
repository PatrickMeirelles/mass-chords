// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLocalData } from '../../lib/session';
import { LoginPage } from '../../routes/LoginPage';
import { SignupPage } from '../../routes/SignupPage';
import { TutorialDialog } from './TutorialDialog';
import { closeTutorial, openTutorial, resetTutorialState, TUTORIAL_PENDING_KEY } from './tutorial';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/cadastro', element: <SignupPage /> },
      { path: '*', element: <TutorialDialog /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
  resetTutorialState();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const heading = (name: string) => screen.queryByRole('heading', { name });

describe('welcome tutorial (spec 0003)', () => {
  it('opens right after sign-up', async () => {
    fetchMock.mockResolvedValue(json({ id: 'u2', email: 'bia@x.com', displayName: 'Bia' }, 201));
    const router = renderAt('/cadastro');
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Bia' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'bia@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
    expect(localStorage.getItem(TUTORIAL_PENDING_KEY)).toBe('1');
    expect(await screen.findByRole('heading', { name: 'Boas-vindas ao Cecília' })).toBeTruthy();
  });

  it('does not open after a plain login', async () => {
    fetchMock.mockResolvedValue(json({ id: 'u1', email: 'ana@x.com', displayName: 'Ana' }));
    const router = renderAt('/entrar');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
    expect(localStorage.getItem(TUTORIAL_PENDING_KEY)).toBeNull();
    expect(heading('Boas-vindas ao Cecília')).toBeNull();
  });

  it('walks through the steps and ends in the library', async () => {
    localStorage.setItem(TUTORIAL_PENDING_KEY, '1');
    const router = renderAt('/missas');
    expect(heading('Boas-vindas ao Cecília')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Passo 1 de 5' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    expect(heading('1. Guarde suas cifras')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(heading('Boas-vindas ao Cecília')).toBeTruthy();
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
    expect(heading('4. Na hora da Missa')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Começar pela Biblioteca' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/biblioteca'));
    expect(heading('4. Na hora da Missa')).toBeNull();
    expect(localStorage.getItem(TUTORIAL_PENDING_KEY)).toBeNull();
  });

  it('"Pular" closes it for good; Ajustes can reopen it from the first step', () => {
    localStorage.setItem(TUTORIAL_PENDING_KEY, '1');
    renderAt('/missas');
    fireEvent.click(screen.getByRole('button', { name: 'Pular' }));
    expect(heading('Boas-vindas ao Cecília')).toBeNull();
    expect(localStorage.getItem(TUTORIAL_PENDING_KEY)).toBeNull();
    act(() => openTutorial());
    expect(heading('Boas-vindas ao Cecília')).toBeTruthy();
    act(() => closeTutorial());
  });

  it('is wiped with the rest of the account data on logout', async () => {
    localStorage.setItem(TUTORIAL_PENDING_KEY, '1');
    await clearLocalData({ caches: { delete: async () => true } });
    expect(localStorage.getItem(TUTORIAL_PENDING_KEY)).toBeNull();
  });
});
