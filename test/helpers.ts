import { env } from 'cloudflare:workers';
import { app } from '../server/app';
import type { Env } from '../server/env';
import { hashPassword } from '../server/password';
import { sha256Hex } from '../server/session';

export const ORIGIN = 'https://cecilia.pages.dev';
export const COOKIE = '__Host-cecilia_session';
export const TEST_ITERATIONS = 1000; // fast hashes in tests; production uses 100k

export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: env.DB,
    SHEETS: env.SHEETS,
    TURNSTILE_SECRET: 'test-turnstile-secret',
    PBKDF2_ITERATIONS: String(TEST_ITERATIONS),
    RESEND_API_KEY: 'test-resend-key',
    RESEND_FROM: 'Cecília <nao-responda@example.com>',
    ...overrides,
  };
}

/** Builds an API request like a browser would: state-changing methods carry `Origin`. */
export function apiRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const method = (init.method ?? 'GET').toUpperCase();
  if (!['GET', 'HEAD'].includes(method) && !headers.has('Origin')) headers.set('Origin', ORIGIN);
  return new Request(`${ORIGIN}${path}`, { ...init, headers });
}

export interface TestUser {
  id: string;
  email: string;
  password: string;
  cookie: string;
}

/** Inserts a user and a session directly (fast path for tests that are not about auth). */
export async function createUser(email = `user-${crypto.randomUUID().slice(0, 8)}@example.com`, password = 'cifras-de-teste-1'): Promise<TestUser> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(id, email, 'Pessoa de Teste', await hashPassword(password, TEST_ITERATIONS), now, now)
    .run();
  const token = crypto.randomUUID();
  const expires = new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString();
  await env.DB.prepare(`INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(await sha256Hex(token), id, now, expires, now)
    .run();
  return { id, email, password, cookie: `${COOKIE}=${token}` };
}

/** A fetch against the app as `user` (or anonymous). */
export function caller(user: TestUser | null, envOverrides: Partial<Env> = {}) {
  return (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (user) headers.set('Cookie', user.cookie);
    return app.fetch(apiRequest(path, { ...init, headers }), testEnv(envOverrides));
  };
}

export const jsonInit = (body: unknown, method = 'POST'): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

/** Cookie value set by a response (`name=value`), or null. */
export function sessionCookieFrom(res: Response): string | null {
  for (const header of res.headers.getSetCookie()) {
    const [pair] = header.split(';');
    if (pair?.startsWith(`${COOKIE}=`) && pair.length > COOKIE.length + 1) return pair;
  }
  return null;
}

/** Minimal valid-looking PDF bytes (only the magic header matters to the API). */
export function fakePdf(extra = ''): Uint8Array {
  return new TextEncoder().encode(`%PDF-1.4\n${extra}\n%%EOF\n`);
}

export function uploadForm(opts: { title?: string; tags?: string[]; file?: Blob; name?: string } = {}) {
  const form = new FormData();
  const file = opts.file ?? new Blob([fakePdf()], { type: 'application/pdf' });
  form.set('file', file, opts.name ?? 'cifra.pdf');
  if (opts.title !== undefined) form.set('title', opts.title);
  for (const tag of opts.tags ?? []) form.append('tags', tag);
  return form;
}

export async function resetDb() {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM mass_items'),
    env.DB.prepare('DELETE FROM mass_sections'),
    env.DB.prepare('DELETE FROM masses'),
    env.DB.prepare('DELETE FROM sheets'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM password_resets'),
    env.DB.prepare('DELETE FROM auth_attempts'),
    env.DB.prepare(`DELETE FROM users WHERE id != 'legacy'`),
  ]);
  const objects = await env.SHEETS.list();
  if (objects.objects.length) await env.SHEETS.delete(objects.objects.map((o) => o.key));
}
