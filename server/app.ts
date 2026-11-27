import { Hono } from 'hono';
import { ERROR_CODES, type MeResponse } from '../shared/api';
import { accessAuth, type KeySetResolver } from './auth';
import type { AppEnv } from './env';
import { massRoutes } from './routes/masses';
import { sheetRoutes } from './routes/sheets';
import { errorResponse, HttpError } from './errors';

export interface AppOptions {
  /** Override JWKS resolution (tests use a local key set). */
  resolveKeySet?: KeySetResolver;
}

export function createApp(options: AppOptions = {}) {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    await next();
    // API responses are per-user and must never be cached by shared caches.
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'private, no-store');
  });

  app.use('*', accessAuth(options.resolveKeySet));

  app.get('/me', (c) => c.json<MeResponse>({ email: c.get('email') }));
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
