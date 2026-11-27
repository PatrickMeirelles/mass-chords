import type { z } from 'zod';
import { apiErrorSchema } from '../../shared/api';

/** The Access session is gone; a full page reload goes through the Access login. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Sua sessão expirou — toque para entrar de novo');
    this.name = 'SessionExpiredError';
  }
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/** Network failure (offline, DNS, CORS-blocked redirect…). */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Sem conexão com o servidor', { cause });
    this.name = 'NetworkError';
  }
}

function isJson(res: Response): boolean {
  return (res.headers.get('Content-Type') ?? '').toLowerCase().includes('application/json');
}

/**
 * True when a response means "Access wants you to log in again" (spec 0001, §6.4):
 * a redirect (followed or not), a 401, or an HTML page where JSON was expected.
 */
export function isSessionExpired(res: Response): boolean {
  if (res.type === 'opaqueredirect' || res.redirected) return true;
  if (res.status === 401) return true;
  if (res.status >= 300 && res.status < 400) return true;
  return !isJson(res) && (res.headers.get('Content-Type') ?? '').includes('text/html');
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function apiFetch(path: string, init: RequestInit = {}, fetchImpl: FetchLike = fetch): Promise<Response> {
  let res: Response;
  try {
    res = await fetchImpl(path, { credentials: 'same-origin', redirect: 'manual', ...init });
  } catch (err) {
    throw new NetworkError(err);
  }

  if (isSessionExpired(res)) throw new SessionExpiredError();

  if (!res.ok) {
    let body: unknown;
    if (isJson(res)) body = await res.json().catch(() => undefined);
    const parsed = apiErrorSchema.safeParse(body);
    if (parsed.success) {
      throw new ApiRequestError(res.status, parsed.data.error.code, parsed.data.error.message, body);
    }
    throw new ApiRequestError(res.status, 'HTTP_ERROR', `Erro ${res.status}`, body);
  }
  return res;
}

export async function apiJson<S extends z.ZodType>(
  schema: S,
  path: string,
  init?: RequestInit,
  fetchImpl?: FetchLike,
): Promise<z.infer<S>> {
  const res = await apiFetch(path, init, fetchImpl);
  if (!isJson(res)) throw new SessionExpiredError();
  return schema.parse(await res.json());
}
