import { env } from 'cloudflare:workers';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import type { Env } from '../server/env';

export const TEAM_DOMAIN = 'test-team.cloudflareaccess.com';
export const ISSUER = `https://${TEAM_DOMAIN}`;
export const AUD = 'test-aud-tag';
export const EMAIL = 'owner@example.com';

export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: env.DB,
    SHEETS: env.SHEETS,
    ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
    ACCESS_AUD: AUD,
    ...overrides,
  };
}

/** A local RSA key pair standing in for the Access signing keys. */
export async function createAccessKeys(kid = 'test-key') {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  const keySet = createLocalJWKSet({ keys: [jwk] });

  async function sign(claims: JWTPayload = {}, opts: { expiresIn?: string | number; key?: CryptoKey } = {}) {
    let jwt = new SignJWT({ email: EMAIL, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuedAt()
      .setIssuer(ISSUER)
      .setAudience(AUD)
      .setExpirationTime(opts.expiresIn ?? '1h');
    if (claims.iss !== undefined) jwt = jwt.setIssuer(String(claims.iss));
    if (claims.aud !== undefined) jwt = jwt.setAudience(claims.aud as string | string[]);
    return jwt.sign(opts.key ?? privateKey);
  }

  return { keySet, sign, resolveKeySet: () => keySet };
}

export function apiRequest(path: string, init: RequestInit = {}) {
  return new Request(`https://mass-chords.pages.dev${path}`, init);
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
  ]);
  const objects = await env.SHEETS.list();
  if (objects.objects.length) await env.SHEETS.delete(objects.objects.map((o) => o.key));
}
