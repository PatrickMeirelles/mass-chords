// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REMEMBERED_USER_KEY } from '../lib/session';
import { RedirectIfSignedIn } from './RequireAuth';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ME = { id: 'u1', email: 'ana@x.com', displayName: 'Ana', usage: { bytes: 0, sheets: 0 }, quota: { bytes: 1, sheets: 1 } };
const fetchMock = vi.fn<typeof fetch>();

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/', element: <RedirectIfSignedIn><p>landing</p></RedirectIfSignedIn> },
      { path: '/entrar', element: <RedirectIfSignedIn><p>login</p></RedirectIfSignedIn> },
      { path: '*', element: <p>app</p> },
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

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RedirectIfSignedIn (the server decides, not localStorage)', () => {
  it('a valid session cookie skips the landing even if this device forgot the user', async () => {
    fetchMock.mockResolvedValue(json(ME));
    const router = renderAt('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/me');
    expect(JSON.parse(localStorage.getItem(REMEMBERED_USER_KEY)!).id).toBe('u1');
  });

  it('/entrar with a session goes straight to where the person wanted to go', async () => {
    fetchMock.mockResolvedValue(json(ME));
    const router = renderAt('/entrar?volta=%2Fbiblioteca');
    await waitFor(() => expect(router.state.location.pathname).toBe('/biblioteca'));
  });

  it('a stale localStorage entry does not skip the login when the server says no session', async () => {
    localStorage.setItem(REMEMBERED_USER_KEY, JSON.stringify({ id: 'u1', displayName: 'Ana' }));
    fetchMock.mockResolvedValue(json({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, 401));
    const router = renderAt('/entrar');
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe('/entrar');
    expect(screen.getByText('login')).toBeTruthy();
  });

  it('offline, a remembered user opens the app (downloaded Masses)', async () => {
    localStorage.setItem(REMEMBERED_USER_KEY, JSON.stringify({ id: 'u1', displayName: 'Ana' }));
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const router = renderAt('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
  });

  it('a link to a landing section stays on the landing', async () => {
    fetchMock.mockResolvedValue(json(ME));
    const router = renderAt('/#santa-cecilia');
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe('/');
  });
});
