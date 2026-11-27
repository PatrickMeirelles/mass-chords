import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { ERROR_CODES } from '../shared/api';
import type { AppEnv } from './env';
import { HttpError } from './errors';

/** Fixed identity used when AUTH_MODE=dev (local development only). */
export const DEV_EMAIL = 'dev@localhost.test';

export const ACCESS_JWT_HEADER = 'Cf-Access-Jwt-Assertion';

/** Resolves the key set used to verify Access JWTs for a given team origin. */
export type KeySetResolver = (teamOrigin: string) => JWTVerifyGetKey;

// One remote JWKS per team domain, cached for the lifetime of the isolate.
// jose handles key rotation (refetch on unknown `kid`) and its own cooldown.
const remoteKeySets = new Map<string, JWTVerifyGetKey>();

export const remoteKeySetResolver: KeySetResolver = (teamOrigin) => {
  let keySet = remoteKeySets.get(teamOrigin);
  if (!keySet) {
    keySet = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', teamOrigin));
    remoteKeySets.set(teamOrigin, keySet);
  }
  return keySet;
};

/** "team.cloudflareaccess.com", "https://team.cloudflareaccess.com/" → "https://team.cloudflareaccess.com" */
export function teamOrigin(teamDomain: string): string {
  const trimmed = teamDomain.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed.replace(/^http:/i, 'https:') : `https://${trimmed}`;
}

export function parseAllowedEmails(value: string | undefined): Set<string> | null {
  const emails = (value ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return emails.length ? new Set(emails) : null;
}

/**
 * Verifies the Cloudflare Access JWT on every request (spec 0001, §6).
 * Defense in depth: Access already blocks unauthenticated traffic at the edge.
 */
export function accessAuth(resolveKeySet: KeySetResolver = remoteKeySetResolver) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const env = c.env;

    if (env.AUTH_MODE === 'dev') {
      c.set('email', DEV_EMAIL);
      return next();
    }

    const teamDomain = env.ACCESS_TEAM_DOMAIN?.trim();
    const audience = env.ACCESS_AUD?.trim();
    if (!teamDomain || !audience) {
      // Fail closed: never serve data when auth is not configured.
      throw new HttpError(500, ERROR_CODES.AUTH_MISCONFIGURED, 'Autenticação não configurada no servidor.');
    }

    const token = c.req.header(ACCESS_JWT_HEADER);
    if (!token) {
      throw new HttpError(401, ERROR_CODES.UNAUTHENTICATED, 'Sessão ausente ou expirada.');
    }

    const issuer = teamOrigin(teamDomain);
    let email: unknown;
    try {
      const { payload } = await jwtVerify(token, resolveKeySet(issuer), {
        issuer,
        audience,
        algorithms: ['RS256'],
      });
      email = payload.email;
    } catch (err) {
      if (err instanceof joseErrors.JOSEError) {
        throw new HttpError(401, ERROR_CODES.UNAUTHENTICATED, 'Sessão inválida ou expirada.');
      }
      throw err;
    }

    if (typeof email !== 'string' || !email) {
      throw new HttpError(401, ERROR_CODES.UNAUTHENTICATED, 'Sessão sem e-mail.');
    }

    const allowed = parseAllowedEmails(env.ALLOWED_EMAILS);
    if (allowed && !allowed.has(email.toLowerCase())) {
      throw new HttpError(403, ERROR_CODES.FORBIDDEN, 'Este e-mail não tem acesso.');
    }

    c.set('email', email);
    return next();
  });
}
