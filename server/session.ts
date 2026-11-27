import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { ERROR_CODES } from '../shared/api';
import { SESSION_DAYS } from '../shared/auth';
import type { AppEnv, Env, SessionUser } from './env';
import { HttpError } from './errors';

/** Sessions (spec 0002, §5.3): random token in an HttpOnly cookie, its SHA-256 in D1. */
const DAY = 24 * 60 * 60 * 1000;
const SLIDE_AFTER = DAY;

const isDev = (env: Env) => env.AUTH_MODE === 'dev';
/** Name as sent by the browser. In production the `__Host-` prefix pins it to this host over HTTPS. */
export const cookieName = (env: Env) => (isDev(env) ? 'cecilia_session' : '__Host-cecilia_session');
const baseName = 'cecilia_session';

export function b64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cookieOptions(env: Env) {
  return isDev(env)
    ? { httpOnly: true, secure: false, sameSite: 'Lax' as const, path: '/' }
    : { httpOnly: true, secure: true, sameSite: 'Lax' as const, path: '/', prefix: 'host' as const };
}

function setSessionCookie(c: Context<AppEnv>, token: string) {
  setCookie(c, baseName, token, { ...cookieOptions(c.env), maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, baseName, cookieOptions(c.env));
}

export async function createSession(c: Context<AppEnv>, userId: string, now = new Date()): Promise<void> {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const iso = now.toISOString();
  const expires = new Date(now.getTime() + SESSION_DAYS * DAY).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(await sha256Hex(token), userId, iso, expires, iso, (c.req.header('User-Agent') ?? '').slice(0, 200) || null)
    .run();
  setSessionCookie(c, token);
}

interface SessionRow {
  user_id: string;
  expires_at: string;
  last_seen_at: string;
  email: string;
  display_name: string;
}

/** Resolves the session cookie, or null. Extends the expiry at most once a day (sliding). */
export async function readSession(c: Context<AppEnv>, now = new Date()): Promise<{ user: SessionUser; hash: string } | null> {
  const raw = isDev(c.env) ? getCookie(c, baseName) : getCookie(c, baseName, 'host');
  if (!raw || raw.length > 100) return null;
  const hash = await sha256Hex(raw);
  const row = await c.env.DB.prepare(
    `SELECT s.user_id, s.expires_at, s.last_seen_at, u.email, u.display_name
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?`,
  )
    .bind(hash)
    .first<SessionRow>();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= now.getTime()) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE id_hash = ?`).bind(hash).run();
    return null;
  }
  if (now.getTime() - new Date(row.last_seen_at).getTime() > SLIDE_AFTER) {
    await c.env.DB.prepare(`UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id_hash = ?`)
      .bind(now.toISOString(), new Date(now.getTime() + SESSION_DAYS * DAY).toISOString(), hash)
      .run();
    setSessionCookie(c, raw); // refresh the cookie's Max-Age as well
  }
  return { user: { id: row.user_id, email: row.email, displayName: row.display_name }, hash };
}

export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await readSession(c);
  if (!session) throw new HttpError(401, ERROR_CODES.UNAUTHENTICATED, 'Sessão ausente ou expirada.');
  c.set('user', session.user);
  c.set('sessionHash', session.hash);
  await next();
});
