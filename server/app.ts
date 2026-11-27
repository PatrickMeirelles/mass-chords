import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { ERROR_CODES } from '../shared/api';
import type { AppEnv } from './env';
import { errorResponse, HttpError } from './errors';
import { authRoutes, meRoutes } from './routes/auth';
import { massRoutes } from './routes/masses';
import { sheetRoutes } from './routes/sheets';
import { requireSession } from './session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defense (spec 0002, §5.4): besides SameSite=Lax cookies, every state-changing
 * request must come from this same origin. Browsers always send `Origin` on such requests.
 * In dev mode the Vite proxy (another localhost port) is accepted too.
 */
export const sameOrigin = createMiddleware<AppEnv>(async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method)) {
    const origin = c.req.header('Origin');
    const own = new URL(c.req.url).origin;
    const devLocal = c.env.AUTH_MODE === 'dev' && !!origin && /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin);
    if (origin !== own && !devLocal) {
      throw new HttpError(403, ERROR_CODES.FORBIDDEN, 'Origem da requisição não permitida.');
    }
  }
  await next();
});

export function createApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    await next();
    // API responses are per-user and must never be cached by shared caches.
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'private, no-store');
    // public/_headers only applies to static files, not to Functions responses.
    c.res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  });

  app.use('*', sameOrigin);

  // Public routes.
  app.route('/', authRoutes);

  // Everything else needs a session.
  app.use('/me', requireSession);
  app.use('/me/*', requireSession);
  app.use('/sheets', requireSession);
  app.use('/sheets/*', requireSession);
  app.use('/tags', requireSession);
  app.use('/masses', requireSession);
  app.use('/masses/*', requireSession);

  app.route('/', meRoutes);
  app.route('/', sheetRoutes);
  app.route('/', massRoutes);

  app.notFound((c) => errorResponse(c, 404, ERROR_CODES.NOT_FOUND, 'Rota não encontrada.'));

  app.onError((err, c) => {
    if (err instanceof HttpError) return errorResponse(c, err.status, err.code, err.message);
    console.error(err);
    return errorResponse(c, 500, ERROR_CODES.INTERNAL, 'Erro interno.');
  });

  return app;
}

export const app = createApp();
export type App = typeof app;
