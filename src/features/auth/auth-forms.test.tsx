// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REMEMBERED_USER_KEY } from '../../lib/session';
import { LoginPage } from '../../routes/LoginPage';
import { SignupPage } from '../../routes/SignupPage';
import { ForgotPasswordPage } from '../../routes/ForgotPasswordPage';
import { ResetPasswordPage } from '../../routes/ResetPasswordPage';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/cadastro', element: <SignupPage /> },
      { path: '/esqueci-senha', element: <ForgotPasswordPage /> },
      { path: '/redefinir-senha', element: <ResetPasswordPage /> },
      { path: '*', element: <p>destino:{'{'}path{'}'}</p> },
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
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('logs in, remembers the user and goes back where the person was', async () => {
    fetchMock.mockResolvedValue(json({ id: 'u1', email: 'ana@x.com', displayName: 'Ana' }));
    const router = renderAt('/entrar?volta=%2Fmissas%2F42');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas/42'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(String(init!.body))).toEqual({ email: 'ana@x.com', password: 'cantando-a-deus' });
    expect(JSON.parse(localStorage.getItem(REMEMBERED_USER_KEY)!)).toEqual({ id: 'u1', displayName: 'Ana' });
  });

  it('shows the server message for wrong credentials and stays', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email ou senha incorretos.' } }, 401));
    const router = renderAt('/entrar');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Email ou senha incorretos.')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/entrar');
  });

  it('validates before calling the server', async () => {
    renderAt('/entrar');
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe um email válido.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('artwork', () => {
  it('login shows the harp; sign-up shows her crown of roses and lilies on the other side', () => {
    renderAt('/entrar');
    expect(document.querySelector('.auth__art img')!.getAttribute('src')).toBe('/landing/harp.svg');
    expect(document.querySelector('.auth__card-art')!.getAttribute('src')).toBe('/landing/harp-mini.svg');
    cleanup();
    renderAt('/cadastro');
    expect(document.querySelector('.auth__art--left img')!.getAttribute('src')).toBe('/landing/crown.svg');
    expect(document.querySelector('.auth__card-art')!.getAttribute('src')).toBe('/landing/crown-mini.svg');
  });
});

describe('SignupPage', () => {
  it('asks to type the password twice and catches typos before calling the server', async () => {
    renderAt('/cadastro');
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Bia' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'bia@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Digite a senha de novo.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: 'cantando-a-deos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('As senhas não coincidem.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows field errors from the shared rules', async () => {
    renderAt('/cadastro');
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: '12345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Informe seu nome.')).toBeTruthy();
    expect(screen.getByText('Informe um email válido.')).toBeTruthy();
    expect(screen.getByText('Essa senha é muito comum. Escolha outra.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('puts EMAIL_TAKEN under the email field with a way to log in', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'EMAIL_TAKEN', message: 'Já existe uma conta com este email.' } }, 409));
    renderAt('/cadastro');
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Já existe uma conta com este email.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Entrar com este email' }).getAttribute('href')).toBe('/entrar');
  });

  it('creates the account and opens the Masses', async () => {
    fetchMock.mockResolvedValue(json({ id: 'u2', email: 'bia@x.com', displayName: 'Bia' }, 201));
    const router = renderAt('/cadastro');
    fireEvent.change(screen.getByLabelText('Seu nome'), { target: { value: 'Bia' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'bia@x.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'cantando-a-deus' } });
    expect(screen.getByText('Boa')).toBeTruthy(); // strength hint
    fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: 'cantando-a-deus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
  });
});

describe('password reset pages', () => {
  const TOKEN = 'a'.repeat(43);

  it('"Esqueci minha senha" carries the typed email and always shows the same answer', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    const router = renderAt('/entrar');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.click(screen.getByRole('link', { name: 'Esqueci minha senha' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/esqueci-senha'));
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ana@x.com');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByText('Confira seu email')).toBeTruthy();
    expect(screen.getByText(/Se existir uma conta com ana@x.com/)).toBeTruthy();
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ email: 'ana@x.com' });
  });

  it('reads the token from the fragment, hides it and logs in with the new password', async () => {
    window.history.replaceState(null, '', `/redefinir-senha#${TOKEN}`);
    fetchMock.mockResolvedValue(json({ id: 'u1', email: 'ana@x.com', displayName: 'Ana' }));
    const router = renderAt('/redefinir-senha');
    expect(window.location.hash).toBe('');
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: '12345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    expect(await screen.findByText('Essa senha é muito comum. Escolha outra.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'cantando-a-deus-22' } });
    fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: 'cantando-a-deus-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    expect(await screen.findByText('As senhas não coincidem.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: 'cantando-a-deus-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/missas'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/auth/reset');
    expect(JSON.parse(String(init!.body))).toEqual({ token: TOKEN, password: 'cantando-a-deus-22' });
    expect(JSON.parse(localStorage.getItem(REMEMBERED_USER_KEY)!).id).toBe('u1');
  });

  it('an expired link offers a new one', async () => {
    window.history.replaceState(null, '', `/redefinir-senha#${TOKEN}`);
    fetchMock.mockResolvedValue(json({ error: { code: 'RESET_TOKEN_INVALID', message: 'x' } }, 400));
    renderAt('/redefinir-senha');
    fireEvent.change(screen.getByLabelText('Nova senha'), { target: { value: 'cantando-a-deus-22' } });
    fireEvent.change(screen.getByLabelText('Confirme a nova senha'), { target: { value: 'cantando-a-deus-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e entrar' }));
    expect(await screen.findByText('Link expirado')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pedir novo link' }).getAttribute('href')).toBe('/esqueci-senha');
  });

  it('without a token it goes straight to "Link expirado"', () => {
    window.history.replaceState(null, '', '/redefinir-senha');
    renderAt('/redefinir-senha');
    expect(screen.getByText('Link expirado')).toBeTruthy();
  });
});
