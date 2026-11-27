import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESEND_URL } from '../server/email';
import { sha256Hex } from '../server/session';
import { caller, createUser, errorCode, jsonInit, resetDb, sessionCookieFrom, ORIGIN } from './helpers';

let fetchSpy: ReturnType<typeof vi.spyOn<typeof globalThis, 'fetch'>>;
const sentEmails = () =>
  fetchSpy.mock.calls
    .filter((c) => String(c[0]) === RESEND_URL)
    .map((c) => ({ headers: new Headers((c[1] as RequestInit).headers), body: JSON.parse(String((c[1] as RequestInit).body)) }));
const tokenFrom = (email: { body: { text: string } }) => /redefinir-senha#([A-Za-z0-9_-]{43})/.exec(email.body.text)![1]!;

beforeEach(async () => {
  await resetDb();
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{"id":"x"}', { status: 200 }));
});
afterEach(() => fetchSpy.mockRestore());

async function requestLink(email: string) {
  const res = await caller(null)('/api/auth/forgot', jsonInit({ email }));
  expect(res.status).toBe(200);
  return res;
}

describe('POST /api/auth/forgot', () => {
  it('emails a one-hour link through Resend and stores only the hash', async () => {
    const user = await createUser('ana@example.com');
    await requestLink('Ana@Example.com ');
    const [email] = sentEmails();
    expect(email!.headers.get('Authorization')).toBe('Bearer test-resend-key');
    expect(email!.body).toMatchObject({ from: 'Cecília <nao-responda@example.com>', to: ['ana@example.com'], subject: 'Redefinir sua senha do Cecília' });
    const token = tokenFrom(email!);
    expect(email!.body.html).toContain(`${ORIGIN}/redefinir-senha#${token}`);
    const row = await env.DB.prepare('SELECT * FROM password_resets').first<{ token_hash: string; user_id: string; created_at: string; expires_at: string }>();
    expect(row!.user_id).toBe(user.id);
    expect(row!.token_hash).toBe(await sha256Hex(token));
    expect(Date.parse(row!.expires_at) - Date.parse(row!.created_at)).toBe(60 * 60_000);
  });

  it('answers the same for unknown emails and sends nothing', async () => {
    const res = await requestLink('ninguem@example.com');
    expect(await res.json()).toEqual({ ok: true });
    expect(sentEmails()).toHaveLength(0);
  });

  it('a new request replaces the previous link', async () => {
    await createUser('ana@example.com');
    await requestLink('ana@example.com');
    await requestLink('ana@example.com');
    const [first, second] = sentEmails().map(tokenFrom);
    expect((await caller(null)('/api/auth/reset', jsonInit({ token: first, password: 'nova-senha-boa-1' }))).status).toBe(400);
    expect((await caller(null)('/api/auth/reset', jsonInit({ token: second, password: 'nova-senha-boa-1' }))).status).toBe(200);
  });

  it('limits requests per email', async () => {
    await createUser('ana@example.com');
    for (let i = 0; i < 3; i++) await requestLink('ana@example.com');
    const res = await caller(null)('/api/auth/forgot', jsonInit({ email: 'ana@example.com' }));
    expect(res.status).toBe(429);
    expect(sentEmails()).toHaveLength(3);
  });

  it('fails closed without Resend configured (before looking up the email)', async () => {
    const res = await caller(null, { RESEND_API_KEY: undefined })('/api/auth/forgot', jsonInit({ email: 'ana@example.com' }));
    expect(res.status).toBe(500);
    expect(await errorCode(res)).toBe('AUTH_MISCONFIGURED');
  });

  it('in dev mode without Resend it logs the link instead', async () => {
    await createUser('ana@example.com');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await caller(null, { RESEND_API_KEY: undefined, AUTH_MODE: 'dev' })('/api/auth/forgot', jsonInit({ email: 'ana@example.com' }));
    expect(res.status).toBe(200);
    expect(log.mock.calls.flat().join(' ')).toMatch(/redefinir-senha#[A-Za-z0-9_-]{43}/);
    log.mockRestore();
  });

  it('requires the app Origin', async () => {
    const res = await caller(null)('/api/auth/forgot', { ...jsonInit({ email: 'a@b.com' }), headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
  });
});

describe('POST /api/auth/reset', () => {
  async function linkFor(email: string) {
    await requestLink(email);
    return tokenFrom(sentEmails().at(-1)!);
  }

  it('sets the new password, logs out every device and logs in this one', async () => {
    const user = await createUser('ana@example.com', 'senha-antiga-123');
    const token = await linkFor(user.email);
    const res = await caller(null)('/api/auth/reset', jsonInit({ token, password: 'cantando-a-deus-22' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: user.id, email: user.email, displayName: 'Pessoa de Teste' });
    const cookie = sessionCookieFrom(res);
    expect(cookie).toBeTruthy();

    // Old session gone; new one works.
    expect((await caller(user)('/api/me')).status).toBe(401);
    expect((await caller({ ...user, cookie: cookie! })('/api/me')).status).toBe(200);
    // Old password no longer works, the new one does.
    expect((await caller(null)('/api/auth/login', jsonInit({ email: user.email, password: 'senha-antiga-123' }))).status).toBe(401);
    expect((await caller(null)('/api/auth/login', jsonInit({ email: user.email, password: 'cantando-a-deus-22' }))).status).toBe(200);
  });

  it('a link works only once', async () => {
    const user = await createUser('ana@example.com');
    const token = await linkFor(user.email);
    expect((await caller(null)('/api/auth/reset', jsonInit({ token, password: 'cantando-a-deus-22' }))).status).toBe(200);
    const again = await caller(null)('/api/auth/reset', jsonInit({ token, password: 'outra-senha-boa-9' }));
    expect(again.status).toBe(400);
    expect(await errorCode(again)).toBe('RESET_TOKEN_INVALID');
  });

  it('rejects expired and made-up tokens', async () => {
    const user = await createUser('ana@example.com');
    const token = await linkFor(user.email);
    await env.DB.prepare(`UPDATE password_resets SET expires_at = ?`).bind(new Date(Date.now() - 1000).toISOString()).run();
    expect(await errorCode(await caller(null)('/api/auth/reset', jsonInit({ token, password: 'cantando-a-deus-22' })))).toBe('RESET_TOKEN_INVALID');
    const fake = 'A'.repeat(43);
    expect(await errorCode(await caller(null)('/api/auth/reset', jsonInit({ token: fake, password: 'cantando-a-deus-22' })))).toBe('RESET_TOKEN_INVALID');
    expect((await caller(null)('/api/auth/reset', jsonInit({ token: 'curto', password: 'cantando-a-deus-22' }))).status).toBe(422);
  });

  it('a weak password is refused without burning the link', async () => {
    const user = await createUser('ana@example.com');
    const token = await linkFor(user.email);
    const weak = await caller(null)('/api/auth/reset', jsonInit({ token, password: '12345678' }));
    expect(weak.status).toBe(422);
    expect((await caller(null)('/api/auth/reset', jsonInit({ token, password: 'cantando-a-deus-22' }))).status).toBe(200);
  });

  it("deleting the account removes its reset links", async () => {
    const user = await createUser('ana@example.com');
    await linkFor(user.email);
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM password_resets').first('n')).toBe(0);
  });
});
