import { Hono, type Context } from 'hono';
import { ERROR_CODES } from '../../shared/api';
import {
  changePasswordSchema,
  forgotSchema,
  loginSchema,
  passwordProblem,
  patchMeSchema,
  QUOTA_BYTES,
  QUOTA_SHEETS,
  RESET_TOKEN_MINUTES,
  resetSchema,
  signupSchema,
  type MeResponse,
} from '../../shared/auth';
import {
  consumeResetToken,
  deleteSession,
  deleteSessions,
  findUserByEmail,
  findUserById,
  insertUser,
  replaceResetToken,
  updateDisplayName,
  updatePasswordHash,
  usageOf,
} from '../db/users';
import { resetEmail, sendEmail } from '../email';
import type { AppEnv } from '../env';
import { HttpError } from '../errors';
import { DEFAULT_ITERATIONS, hashPassword, verifyPassword } from '../password';
import { clearAttempts, forgotLimits, isLimited, loginLimits, recordAttempt, signupLimits } from '../ratelimit';
import { b64url, clearSessionCookie, createSession, requireSession, sha256Hex } from '../session';
import { verifyTurnstile } from '../turnstile';
import { parseOr422, readJson } from '../validate';

const nowIso = () => new Date().toISOString();
const clientIp = (c: Context<AppEnv>) => c.req.header('CF-Connecting-IP') ?? 'unknown';
const iterations = (c: Context<AppEnv>) => {
  const n = Number(c.env.PBKDF2_ITERATIONS);
  return Number.isInteger(n) && n > 0 ? Math.min(n, DEFAULT_ITERATIONS) : DEFAULT_ITERATIONS;
};
const rateLimited = () =>
  new HttpError(429, ERROR_CODES.RATE_LIMITED, 'Muitas tentativas. Tente de novo em alguns minutos.');
const invalidCredentials = () => new HttpError(401, ERROR_CODES.INVALID_CREDENTIALS, 'Email ou senha incorretos.');

/** Public: sign-up, login and logout (spec 0002, §5.5). */
export const authRoutes = new Hono<AppEnv>()
  .post('/auth/signup', async (c) => {
    const body = parseOr422(signupSchema, await readJson(c.req));
    const ip = clientIp(c);
    if (await isLimited(c.env.DB, signupLimits(ip))) throw rateLimited();

    if (c.env.AUTH_MODE !== 'dev') {
      const secret = c.env.TURNSTILE_SECRET?.trim();
      if (!secret) throw new HttpError(500, ERROR_CODES.AUTH_MISCONFIGURED, 'Cadastro não configurado no servidor.');
      if (!(await verifyTurnstile(secret, body.turnstileToken, ip))) {
        throw new HttpError(400, ERROR_CODES.CAPTCHA_FAILED, 'Não foi possível confirmar que você não é um robô. Tente de novo.');
      }
    }

    await recordAttempt(c.env.DB, [`signup-ip:${ip}`]);
    const id = crypto.randomUUID();
    const created = await insertUser(c.env.DB, {
      id,
      email: body.email,
      displayName: body.displayName,
      passwordHash: await hashPassword(body.password, iterations(c)),
      now: nowIso(),
    });
    if (!created) throw new HttpError(409, ERROR_CODES.EMAIL_TAKEN, 'Já existe uma conta com este email.');

    await createSession(c, id);
    return c.json({ id, email: body.email, displayName: body.displayName }, 201);
  })

  .post('/auth/login', async (c) => {
    const { email, password } = parseOr422(loginSchema, await readJson(c.req));
    const ip = clientIp(c);
    const limits = loginLimits(email, ip);
    if (await isLimited(c.env.DB, limits)) throw rateLimited();

    const user = await findUserByEmail(c.env.DB, email);
    const target = iterations(c);
    const { ok, needsRehash } = await verifyPassword(password, user?.password_hash ?? null, target);
    if (!user || !ok) {
      await recordAttempt(c.env.DB, limits.map((l) => l.key));
      throw invalidCredentials();
    }
    if (needsRehash) await updatePasswordHash(c.env.DB, user.id, await hashPassword(password, target), nowIso());
    await clearAttempts(c.env.DB, `login-email:${email}`);
    await createSession(c, user.id);
    return c.json({ id: user.id, email: user.email, displayName: user.display_name });
  })

  // Password reset (spec 0002, §5.7). Same answer whether or not the account exists.
  .post('/auth/forgot', async (c) => {
    const { email } = parseOr422(forgotSchema, await readJson(c.req));
    const apiKey = c.env.RESEND_API_KEY?.trim();
    const from = c.env.RESEND_FROM?.trim();
    const dev = c.env.AUTH_MODE === 'dev';
    if (!dev && (!apiKey || !from)) {
      throw new HttpError(500, ERROR_CODES.AUTH_MISCONFIGURED, 'Recuperação de senha não configurada no servidor.');
    }
    const ip = clientIp(c);
    const limits = forgotLimits(email, ip);
    if (await isLimited(c.env.DB, limits)) throw rateLimited();
    await recordAttempt(c.env.DB, limits.map((l) => l.key));

    // The Origin was checked by sameOrigin: it is this app (or localhost in dev).
    const origin = c.req.header('Origin') ?? new URL(c.req.url).origin;
    const work = (async () => {
      const user = await findUserByEmail(c.env.DB, email);
      if (!user || user.id === 'legacy') return;
      const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
      await replaceResetToken(c.env.DB, user.id, await sha256Hex(token), new Date(), RESET_TOKEN_MINUTES);
      const link = `${origin}/redefinir-senha#${token}`;
      if (apiKey && from) await sendEmail(apiKey, from, resetEmail(user.email, user.display_name, link, RESET_TOKEN_MINUTES));
      else console.log(`[dev] Link para redefinir a senha de ${user.email}: ${link}`);
    })().catch((err) => console.error('password reset email failed', err));
    // In production the email goes out after the answer, so timing reveals nothing.
    let background = false;
    try {
      c.executionCtx.waitUntil(work);
      background = true;
    } catch {
      // No execution context (tests): just wait.
    }
    if (!background) await work;
    return c.json({ ok: true });
  })

  .post('/auth/reset', async (c) => {
    const { token, password } = parseOr422(resetSchema, await readJson(c.req));
    const invalid = () =>
      new HttpError(400, ERROR_CODES.RESET_TOKEN_INVALID, 'Este link expirou ou já foi usado. Peça um novo.');
    // Check the password against a still-unused token first, so a weak password
    // does not burn the link.
    const hash = await sha256Hex(token);
    const pending = await c.env.DB.prepare(
      `SELECT u.email FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > ?`,
    )
      .bind(hash, nowIso())
      .first<{ email: string }>();
    if (!pending) throw invalid();
    const problem = passwordProblem(password, pending.email);
    if (problem) throw new HttpError(422, ERROR_CODES.VALIDATION, problem);

    const userId = await consumeResetToken(c.env.DB, hash, new Date());
    const user = userId ? await findUserById(c.env.DB, userId) : null;
    if (!user) throw invalid();
    await updatePasswordHash(c.env.DB, user.id, await hashPassword(password, iterations(c)), nowIso());
    // Whoever had the old password is out everywhere.
    await deleteSessions(c.env.DB, user.id);
    await clearAttempts(c.env.DB, `login-email:${user.email}`);
    await createSession(c, user.id);
    return c.json({ id: user.id, email: user.email, displayName: user.display_name });
  })

  .post('/auth/logout', requireSession, async (c) => {
    await deleteSession(c.env.DB, c.get('sessionHash'));
    clearSessionCookie(c);
    return c.body(null, 204);
  })

  .post('/auth/logout-all', requireSession, async (c) => {
    await deleteSessions(c.env.DB, c.get('user').id);
    clearSessionCookie(c);
    return c.body(null, 204);
  });

/** Authenticated: the current account. */
export const meRoutes = new Hono<AppEnv>()
  .get('/me', async (c) => {
    const user = c.get('user');
    const body: MeResponse = {
      ...user,
      usage: await usageOf(c.env.DB, user.id),
      quota: { bytes: QUOTA_BYTES, sheets: QUOTA_SHEETS },
    };
    return c.json(body);
  })

  .patch('/me', async (c) => {
    const { displayName } = parseOr422(patchMeSchema, await readJson(c.req));
    await updateDisplayName(c.env.DB, c.get('user').id, displayName, nowIso());
    return c.json({ ...c.get('user'), displayName });
  })

  .post('/me/password', async (c) => {
    const { currentPassword, newPassword } = parseOr422(changePasswordSchema, await readJson(c.req));
    const user = await findUserById(c.env.DB, c.get('user').id);
    if (!user) throw new HttpError(401, ERROR_CODES.UNAUTHENTICATED, 'Sessão ausente ou expirada.');
    const ip = clientIp(c);
    const limits = loginLimits(user.email, ip);
    if (await isLimited(c.env.DB, limits)) throw rateLimited();
    if (!(await verifyPassword(currentPassword, user.password_hash)).ok) {
      await recordAttempt(c.env.DB, limits.map((l) => l.key));
      throw new HttpError(422, ERROR_CODES.INVALID_CREDENTIALS, 'A senha atual está incorreta.');
    }
    const problem = passwordProblem(newPassword, user.email);
    if (problem) throw new HttpError(422, ERROR_CODES.VALIDATION, problem);
    await updatePasswordHash(c.env.DB, user.id, await hashPassword(newPassword, iterations(c)), nowIso());
    // Every other device must log in again with the new password.
    await deleteSessions(c.env.DB, user.id, c.get('sessionHash'));
    return c.body(null, 204);
  });
