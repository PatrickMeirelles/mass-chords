import type { z } from 'zod';
import { apiErrorSchema } from '../../shared/api';

/** No valid session (spec 0002): the app sends the person to /entrar. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Sua sessão expirou. Entre de novo.');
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
 * True when a response means "not signed in": a redirect (followed or not), a 401,
 * or an HTML page where JSON was expected. A 401 with a JSON error code other than
 * UNAUTHENTICATED (e.g. wrong password at login) is a normal error; see apiFetch.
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

  if (res.status === 401 && isJson(res)) {
    const parsed = apiErrorSchema.safeParse(await res.clone().json().catch(() => undefined));
    if (parsed.success && parsed.data.error.code !== 'UNAUTHENTICATED') {
      throw new ApiRequestError(401, parsed.data.error.code, parsed.data.error.message, parsed.data);
    }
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
