/**
 * Offline caching rules shared by the page and the service worker (spec 0001, §9).
 * No DOM/SW globals here so it can be unit-tested.
 */
export const MASS_DATA_CACHE = 'mass-data-v1';
export const SHEET_FILES_CACHE = 'sheet-files-v1';
export const OFFLINE_MANIFEST_PREFIX = '/__offline__/masses/';
export const NETWORK_TIMEOUT_MS = 3000;

export type RouteKind = 'sheet-file' | 'mass-data' | null;

const SHEET_FILE = /^\/api\/sheets\/[^/]+\/file$/;
const MASS_DATA = /^\/api\/masses(\/[^/]+)?$/;

/** Which runtime cache (if any) handles a request. Only same-origin GETs. */
export function matchRoute(url: URL, method: string, origin: string): RouteKind {
  if (method !== 'GET' || url.origin !== origin) return null;
  if (SHEET_FILE.test(url.pathname) && url.searchParams.has('v')) return 'sheet-file';
  if (MASS_DATA.test(url.pathname) && !url.pathname.endsWith('/duplicate')) return 'mass-data';
  return null;
}

/**
 * A navigation carrying `?reauth=` must reach the network so Cloudflare Access can
 * run its login (the "Sua sessão expirou" button). Everything else gets the cached shell.
 */
export function isReauthNavigation(url: URL): boolean {
  return url.searchParams.has('reauth');
}

const EXPECTED_TYPE: Record<Exclude<RouteKind, null>, string> = {
  'sheet-file': 'application/pdf',
  'mass-data': 'application/json',
};

/**
 * Only cache real API answers: never a redirect, an error, a cross-origin final URL
 * or an Access login page (HTML) masquerading as data.
 */
export function shouldCache(res: Response, kind: Exclude<RouteKind, null>, origin: string): boolean {
  if (!res.ok || res.redirected || res.type === 'opaqueredirect' || res.type === 'opaque') return false;
  if (res.url && new URL(res.url).origin !== origin) return false;
  return (res.headers.get('Content-Type') ?? '').toLowerCase().startsWith(EXPECTED_TYPE[kind]);
}

/** Cache key: path + query, so the same resource matches regardless of host aliases. */
export function cacheKey(url: URL): string {
  return url.pathname + url.search;
}

export function manifestKey(massId: string): string {
  return `${OFFLINE_MANIFEST_PREFIX}${encodeURIComponent(massId)}`;
}
