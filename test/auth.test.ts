import { generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { app as defaultApp, createApp } from '../server/app';
import { ACCESS_JWT_HEADER, DEV_EMAIL } from '../server/auth';
import { apiRequest, AUD, createAccessKeys, EMAIL, ISSUER, testEnv } from './helpers';

let keys: Awaited<ReturnType<typeof createAccessKeys>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  keys = await createAccessKeys();
  app = createApp({ resolveKeySet: keys.resolveKeySet });
});

const me = (token?: string, env = testEnv()) =>
  app.fetch(apiRequest('/api/me', { headers: token ? { [ACCESS_JWT_HEADER]: token } : {} }), env);

async function errorCode(res: Response) {
  const body = (await res.json()) as { error: { code: string } };
  return body.error.code;
}

describe('Access JWT middleware', () => {
  it('accepts a valid token and exposes the email', async () => {
    const res = await me(await keys.sign());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: EMAIL });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('accepts aud given as an array containing ACCESS_AUD', async () => {
    const res = await me(await keys.sign({ aud: ['other', AUD] }));
    expect(res.status).toBe(200);
  });

  it('rejects a missing header with 401', async () => {
    const res = await me();
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe('UNAUTHENTICATED');
  });

  it('rejects garbage tokens', async () => {
    expect((await me('not-a-jwt')).status).toBe(401);
  });

  it('rejects a wrong audience', async () => {
    expect((await me(await keys.sign({ aud: 'someone-else' }))).status).toBe(401);
  });

  it('rejects a wrong issuer', async () => {
    expect((await me(await keys.sign({ iss: 'https://evil.cloudflareaccess.com' }))).status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const expired = await keys.sign({}, { expiresIn: Math.floor(Date.now() / 1000) - 60 });
    expect((await me(expired)).status).toBe(401);
  });

  it('rejects a token not yet valid (nbf in the future)', async () => {
    expect((await me(await keys.sign({ nbf: Math.floor(Date.now() / 1000) + 3600 }))).status).toBe(401);
  });

  it('rejects a bad signature', async () => {
    const { privateKey: otherKey } = await generateKeyPair('RS256');
    expect((await me(await keys.sign({}, { key: otherKey }))).status).toBe(401);
  });

  it('rejects a token without email', async () => {
    expect((await me(await keys.sign({ email: undefined }))).status).toBe(401);
  });

  it('enforces ALLOWED_EMAILS case-insensitively', async () => {
    const token = await keys.sign({ email: 'Owner@Example.com' });
    expect((await me(token, testEnv({ ALLOWED_EMAILS: 'friend@example.com, owner@example.com' }))).status).toBe(200);

    const denied = await me(token, testEnv({ ALLOWED_EMAILS: 'friend@example.com' }));
    expect(denied.status).toBe(403);
    expect(await errorCode(denied)).toBe('FORBIDDEN');
  });

  it('accepts the team domain with scheme and trailing slash', async () => {
    const res = await me(await keys.sign(), testEnv({ ACCESS_TEAM_DOMAIN: `${ISSUER}/` }));
    expect(res.status).toBe(200);
  });

  it('fails closed with 500 when Access config is missing', async () => {
    for (const env of [
      testEnv({ ACCESS_TEAM_DOMAIN: undefined }),
      testEnv({ ACCESS_AUD: '' }),
      testEnv({ ACCESS_TEAM_DOMAIN: ' ', ACCESS_AUD: ' ' }),
    ]) {
      const res = await me(await keys.sign(), env);
      expect(res.status).toBe(500);
      expect(await errorCode(res)).toBe('AUTH_MISCONFIGURED');
    }
  });

  it('only skips verification for AUTH_MODE exactly "dev"', async () => {
    const dev = await defaultApp.fetch(apiRequest('/api/me'), testEnv({ AUTH_MODE: 'dev', ACCESS_AUD: undefined }));
    expect(dev.status).toBe(200);
    expect(await dev.json()).toEqual({ email: DEV_EMAIL });

    for (const mode of ['DEV', 'development', 'true', '']) {
      const res = await me(undefined, testEnv({ AUTH_MODE: mode }));
      expect(res.status).toBe(401);
    }
  });

  it('protects unknown routes too (no 404 leak before auth)', async () => {
    expect((await me(undefined)).status).toBe(401);
    const res = await app.fetch(apiRequest('/api/does-not-exist'), testEnv());
    expect(res.status).toBe(401);
    const authed = await app.fetch(
      apiRequest('/api/does-not-exist', { headers: { [ACCESS_JWT_HEADER]: await keys.sign() } }),
      testEnv(),
    );
    expect(authed.status).toBe(404);
    expect(await errorCode(authed)).toBe('NOT_FOUND');
  });
});
