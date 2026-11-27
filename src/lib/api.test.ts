import { describe, expect, it } from 'vitest';
import { meResponseSchema } from '../../shared/api';
import { apiFetch, apiJson, ApiRequestError, isSessionExpired, NetworkError, SessionExpiredError } from './api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

const fakeFetch = (res: Response | (() => never)) => async () => (typeof res === 'function' ? res() : res);

describe('isSessionExpired', () => {
  it('detects 401, 3xx and HTML responses', () => {
    expect(isSessionExpired(new Response(null, { status: 401 }))).toBe(true);
    expect(isSessionExpired(new Response(null, { status: 302 }))).toBe(true);
    expect(isSessionExpired(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }))).toBe(true);
  });

  it('detects opaque and followed redirects', () => {
    expect(isSessionExpired({ type: 'opaqueredirect', redirected: false, status: 0, headers: new Headers() } as Response)).toBe(true);
    expect(isSessionExpired({ type: 'basic', redirected: true, status: 200, headers: new Headers() } as Response)).toBe(true);
  });

  it('accepts normal JSON and binary responses', () => {
    expect(isSessionExpired(json({ ok: true }))).toBe(false);
    expect(isSessionExpired(json({ error: { code: 'X', message: 'x' } }, 404))).toBe(false);
    expect(isSessionExpired(new Response('%PDF-', { headers: { 'Content-Type': 'application/pdf' } }))).toBe(false);
  });
});

describe('apiFetch', () => {
  it('sends same-origin credentials and does not follow redirects', async () => {
    let seen: RequestInit | undefined;
    await apiFetch('/api/me', {}, async (_url, init) => {
      seen = init;
      return json({});
    });
    expect(seen).toMatchObject({ credentials: 'same-origin', redirect: 'manual' });
  });

  it('throws SessionExpiredError on 401', async () => {
    await expect(apiFetch('/api/me', {}, fakeFetch(json({ error: { code: 'UNAUTHENTICATED', message: 'x' } }, 401)))).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
  });

  it('maps the error envelope to ApiRequestError', async () => {
    const err = await apiFetch('/api/x', {}, fakeFetch(json({ error: { code: 'SHEET_IN_USE', message: 'Em uso' } }, 409))).catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err).toMatchObject({ status: 409, code: 'SHEET_IN_USE', message: 'Em uso' });
  });

  it('maps non-envelope errors to HTTP_ERROR', async () => {
    const err = await apiFetch('/api/x', {}, fakeFetch(new Response('boom', { status: 502 }))).catch((e) => e);
    expect(err).toMatchObject({ status: 502, code: 'HTTP_ERROR' });
  });

  it('wraps fetch failures in NetworkError', async () => {
    const failing = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(apiFetch('/api/me', {}, failing)).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('apiJson', () => {
  it('parses with the schema', async () => {
    await expect(apiJson(meResponseSchema, '/api/me', {}, fakeFetch(json({ email: 'a@b.com' })))).resolves.toEqual({ email: 'a@b.com' });
  });

  it('rejects responses that do not match the schema', async () => {
    await expect(apiJson(meResponseSchema, '/api/me', {}, fakeFetch(json({ email: 'nope' })))).rejects.toThrow();
  });
});
