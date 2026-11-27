import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../server/app';
import { sha256Hex } from '../server/session';
import { TURNSTILE_VERIFY_URL } from '../server/turnstile';
import {
  apiRequest,
  caller,
  COOKIE,
  createUser,
  errorCode,
  jsonInit,
  resetDb,
  sessionCookieFrom,
  testEnv,
  type TestUser,
} from './helpers';

const anon = caller(null);
const signupBody = (over: Record<string, unknown> = {}) => ({
  displayName: '  Maria   da Silva ',
  email: ' Maria@Example.com ',
  password: 'cantando-a-deus-22',
  turnstileToken: 'ok-token',
  ...over,
});

/** Turnstile: tokens starting with "ok" pass. */
function mockTurnstile() {
  const real = globalThis.fetch;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url !== TURNSTILE_VERIFY_URL) return real(input, init);
    const token = String((init?.body as FormData).get('response'));
    return Response.json({ success: token.startsWith('ok') });
  });
}

const withCookie = (cookie: string) => ({ Cookie: cookie });
const me = (cookie: string) => app.fetch(apiRequest('/api/me', { headers: withCookie(cookie) }), testEnv());

beforeEach(async () => {
  await resetDb();
  mockTurnstile();
});
afterEach(() => vi.restoreAllMocks());

describe('POST /api/auth/signup', () => {
  it('creates the account, normalizes input and signs in with a secure cookie', async () => {
    const res = await anon('/api/auth/signup', jsonInit(signupBody()));
    expect(res.status, await res.clone().text()).toBe(201);
    expect(await res.json()).toMatchObject({ email: 'maria@example.com', displayName: 'Maria da Silva' });

    const header = res.headers.getSetCookie().find((h) => h.startsWith(`${COOKIE}=`))!;
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/Secure/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).toMatch(/Path=\//);
    expect(header).toMatch(/Max-Age=5184000/); // 60 days

    const cookie = sessionCookieFrom(res)!;
    const meRes = await me(cookie);
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toMatchObject({
      email: 'maria@example.com',
      displayName: 'Maria da Silva',
      usage: { bytes: 0, sheets: 0 },
      quota: { bytes: 500 * 1024 * 1024, sheets: 1000 },
    });

    // Only the hash of the token is stored, and the password is hashed with PBKDF2.
    const token = cookie.split('=')[1]!;
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?').bind(await sha256Hex(token)).first('n')).toBe(1);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?').bind(token).first('n')).toBe(0);
    expect(String(await env.DB.prepare(`SELECT password_hash FROM users WHERE email = 'maria@example.com'`).first('password_hash'))).toMatch(
      /^pbkdf2-sha256\$1000\$/,
    );
  });

  it('rejects a duplicate email (case-insensitive) with 409', async () => {
    await anon('/api/auth/signup', jsonInit(signupBody()));
    const res = await anon('/api/auth/signup', jsonInit(signupBody({ email: 'MARIA@example.com' })));
    expect(res.status).toBe(409);
    expect(await errorCode(res)).toBe('EMAIL_TAKEN');
  });

  it('validates name, email and password strength', async () => {
    for (const [over, message] of [
      [{ displayName: '   ' }, 'Informe seu nome.'],
      [{ email: 'nope' }, 'Informe um email válido.'],
      [{ password: 'curta' }, 'Use pelo menos 8 caracteres.'],
      [{ password: 'senha123' }, 'Essa senha é muito comum. Escolha outra.'],
      [{ password: 'maria-2026-xyz' }, 'A senha não pode conter seu email.'],
    ] as const) {
      const res = await anon('/api/auth/signup', jsonInit(signupBody(over)));
      expect(res.status).toBe(422);
      expect(((await res.json()) as { error: { message: string } }).error.message).toBe(message);
    }
  });

  it('requires a valid Turnstile token outside dev mode', async () => {
    const res = await anon('/api/auth/signup', jsonInit(signupBody({ turnstileToken: 'bad' })));
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('CAPTCHA_FAILED');
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE id != 'legacy'`).first('n')).toBe(0);
  });

  it('fails closed when Turnstile is not configured', async () => {
    const res = await caller(null, { TURNSTILE_SECRET: '' })('/api/auth/signup', jsonInit(signupBody()));
    expect(res.status).toBe(500);
    expect(await errorCode(res)).toBe('AUTH_MISCONFIGURED');
  });

  it('dev mode skips Turnstile and uses a plain localhost cookie', async () => {
    const res = await caller(null, { AUTH_MODE: 'dev', TURNSTILE_SECRET: '' })('/api/auth/signup', jsonInit(signupBody({ turnstileToken: undefined })));
    expect(res.status).toBe(201);
    const header = res.headers.getSetCookie()[0]!;
    expect(header).toMatch(/^cecilia_session=/);
    expect(header).not.toMatch(/Secure/i);
  });

  it('limits sign-ups per IP (5 per hour)', async () => {
    const fromIp = (i: number) =>
      anon('/api/auth/signup', { ...jsonInit(signupBody({ email: `p${i}@example.com` })), headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' } });
    for (let i = 0; i < 5; i++) expect((await fromIp(i)).status).toBe(201);
    const res = await fromIp(5);
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('RATE_LIMITED');
  });
});

describe('POST /api/auth/login', () => {
  let user: TestUser;
  beforeEach(async () => {
    user = await createUser('joao@example.com', 'violao-na-missa-7');
  });

  it('signs in with the right password (email is case-insensitive)', async () => {
    const res = await anon('/api/auth/login', jsonInit({ email: ' JOAO@example.com', password: 'violao-na-missa-7' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: user.id, email: 'joao@example.com' });
    const cookie = sessionCookieFrom(res)!;
    expect((await me(cookie)).status).toBe(200);
  });

  it('answers the same generic error for a wrong password and an unknown email', async () => {
    const wrong = await anon('/api/auth/login', jsonInit({ email: 'joao@example.com', password: 'errada-123456' }));
    const unknown = await anon('/api/auth/login', jsonInit({ email: 'ninguem@example.com', password: 'errada-123456' }));
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: { code: 'INVALID_CREDENTIALS', message: 'Email ou senha incorretos.' } });
      expect(sessionCookieFrom(res)).toBeNull();
    }
  });

  it('locks an email after 10 failures in 15 minutes, even with the right password', async () => {
    for (let i = 0; i < 10; i++) await anon('/api/auth/login', jsonInit({ email: 'joao@example.com', password: `errada-${i}-xx` }));
    const res = await anon('/api/auth/login', jsonInit({ email: 'joao@example.com', password: 'violao-na-missa-7' }));
    expect(res.status).toBe(429);
    expect(await errorCode(res)).toBe('RATE_LIMITED');
  });

  it('a successful login clears the email failure counter', async () => {
    for (let i = 0; i < 9; i++) await anon('/api/auth/login', jsonInit({ email: 'joao@example.com', password: `errada-${i}-xx` }));
    expect((await anon('/api/auth/login', jsonInit({ email: 'joao@example.com', password: 'violao-na-missa-7' }))).status).toBe(200);
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM auth_attempts WHERE key = 'login-email:joao@example.com'`).first('n')).toBe(0);
  });

  it('upgrades a weaker hash on login', async () => {
    const res = await caller(null, { PBKDF2_ITERATIONS: '2000' })('/api/auth/login', jsonInit({ email: 'joao@example.com', password: 'violao-na-missa-7' }));
    expect(res.status).toBe(200);
    expect(String(await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first('password_hash'))).toMatch(
      /^pbkdf2-sha256\$2000\$/,
    );
  });
});

describe('sessions', () => {
  let user: TestUser;
  beforeEach(async () => {
    user = await createUser('ana@example.com', 'salmo-responsorial-1');
  });

  it('every data route needs a session', async () => {
    for (const path of ['/api/me', '/api/sheets', '/api/tags', '/api/masses', '/api/masses/x', '/api/sheets/x/file']) {
      const res = await anon(path);
      expect(res.status, path).toBe(401);
      expect(await errorCode(res)).toBe('UNAUTHENTICATED');
    }
    expect((await anon('/api/sheets', { method: 'POST' })).status).toBe(401);
  });

  it('ignores garbage and forged cookies', async () => {
    for (const cookie of [`${COOKIE}=nope`, `cecilia_session=${user.cookie.split('=')[1]}`, `${COOKIE}=${'x'.repeat(500)}`]) {
      expect((await me(cookie)).status).toBe(401);
    }
  });

  it('expired sessions are rejected and removed', async () => {
    const token = user.cookie.split('=')[1]!;
    await env.DB.prepare(`UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE user_id = ?`).bind(user.id).run();
    expect((await me(user.cookie)).status).toBe(401);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?').bind(await sha256Hex(token)).first('n')).toBe(0);
  });

  it('slides the expiry forward when the session is used after a day', async () => {
    const old = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    const soon = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString();
    await env.DB.prepare(`UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE user_id = ?`).bind(old, soon, user.id).run();
    const res = await me(user.cookie);
    expect(res.status).toBe(200);
    expect(sessionCookieFrom(res)).toBe(user.cookie); // cookie Max-Age refreshed
    const expires = String(await env.DB.prepare('SELECT expires_at FROM sessions WHERE user_id = ?').bind(user.id).first('expires_at'));
    expect(new Date(expires).getTime()).toBeGreaterThan(Date.now() + 59 * 24 * 3600 * 1000);
  });

  it('does not write on every request (within a day)', async () => {
    const before = await env.DB.prepare('SELECT last_seen_at FROM sessions WHERE user_id = ?').bind(user.id).first('last_seen_at');
    const res = await me(user.cookie);
    expect(sessionCookieFrom(res)).toBeNull();
    expect(await env.DB.prepare('SELECT last_seen_at FROM sessions WHERE user_id = ?').bind(user.id).first('last_seen_at')).toBe(before);
  });

  it('logout ends this session only; logout-all ends every session', async () => {
    const login = () => anon('/api/auth/login', jsonInit({ email: 'ana@example.com', password: 'salmo-responsorial-1' }));
    const second = sessionCookieFrom(await login())!;
    const third = sessionCookieFrom(await login())!;

    const out = await caller(user)('/api/auth/logout', { method: 'POST' });
    expect(out.status).toBe(204);
    expect(out.headers.getSetCookie().some((h) => h.startsWith(`${COOKIE}=;`) || /Max-Age=0/.test(h))).toBe(true);
    expect((await me(user.cookie)).status).toBe(401);
    expect((await me(second)).status).toBe(200);

    expect((await app.fetch(apiRequest('/api/auth/logout-all', { method: 'POST', headers: withCookie(second) }), testEnv())).status).toBe(204);
    expect((await me(second)).status).toBe(401);
    expect((await me(third)).status).toBe(401);
  });
});

describe('account settings', () => {
  let user: TestUser;
  beforeEach(async () => {
    user = await createUser('rita@example.com', 'aclamacao-ao-evangelho');
  });

  it('changes the display name', async () => {
    const res = await caller(user)('/api/me', jsonInit({ displayName: ' Rita  Lee ' }, 'PATCH'));
    expect(res.status).toBe(200);
    expect(await (await me(user.cookie)).json()).toMatchObject({ displayName: 'Rita Lee' });
  });

  it('changes the password and signs out every other device', async () => {
    const other = sessionCookieFrom(await anon('/api/auth/login', jsonInit({ email: 'rita@example.com', password: 'aclamacao-ao-evangelho' })))!;

    const wrong = await caller(user)('/api/me/password', jsonInit({ currentPassword: 'errada-1234', newPassword: 'nova-senha-forte-9' }));
    expect(wrong.status).toBe(422);
    expect(await errorCode(wrong)).toBe('INVALID_CREDENTIALS');

    const weak = await caller(user)('/api/me/password', jsonInit({ currentPassword: 'aclamacao-ao-evangelho', newPassword: '12345678' }));
    expect(weak.status).toBe(422);

    const ok = await caller(user)('/api/me/password', jsonInit({ currentPassword: 'aclamacao-ao-evangelho', newPassword: 'nova-senha-forte-9' }));
    expect(ok.status).toBe(204);
    expect((await me(user.cookie)).status).toBe(200); // this device stays signed in
    expect((await me(other)).status).toBe(401);
    expect((await anon('/api/auth/login', jsonInit({ email: 'rita@example.com', password: 'nova-senha-forte-9' }))).status).toBe(200);
    expect((await anon('/api/auth/login', jsonInit({ email: 'rita@example.com', password: 'aclamacao-ao-evangelho' }))).status).toBe(401);
  });
});

describe('same-origin check (CSRF)', () => {
  it('refuses state-changing requests from another origin or without Origin', async () => {
    const user = await createUser();
    const send = (origin: string | null) => {
      const headers = new Headers({ 'Content-Type': 'application/json', Cookie: user.cookie });
      if (origin) headers.set('Origin', origin);
      const req = new Request('https://cecilia.pages.dev/api/masses', { method: 'POST', headers, body: JSON.stringify({ name: 'X', date: '2026-11-29' }) });
      return app.fetch(req, testEnv());
    };
    expect((await send('https://evil.example')).status).toBe(403);
    expect((await send(null)).status).toBe(403);
    expect((await send('https://cecilia.pages.dev')).status).toBe(201);
  });

  it('also protects login (no login CSRF)', async () => {
    const req = new Request('https://cecilia.pages.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ email: 'a@b.com', password: 'whatever-123' }),
    });
    expect((await app.fetch(req, testEnv())).status).toBe(403);
  });

  it('dev mode accepts the Vite proxy origin on localhost', async () => {
    const user = await createUser();
    const req = new Request('http://localhost:8788/api/masses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', Cookie: `cecilia_session=${user.cookie.split('=')[1]}` },
      body: JSON.stringify({ name: 'X', date: '2026-11-29' }),
    });
    expect((await app.fetch(req, testEnv({ AUTH_MODE: 'dev' }))).status).toBe(201);
  });
});

describe('API response headers', () => {
  it('every API answer is private and not indexable (even errors)', async () => {
    for (const res of [await caller(null)('/api/me'), await caller(await createUser())('/api/me')]) {
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    }
  });
});
