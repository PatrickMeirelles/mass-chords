import { NETWORK_TIMEOUT_MS, shouldCache, type RouteKind } from './policy';

export interface CacheLike {
  match(key: string): Promise<Response | undefined>;
  put(key: string, res: Response): Promise<void>;
}

type Fetch = () => Promise<Response>;
type Kind = Exclude<RouteKind, null>;

/** Immutable resources (versioned PDF URLs): cache, else network (and store). */
export async function cacheFirst(key: string, cache: CacheLike, fetchFn: Fetch, kind: Kind, origin: string): Promise<Response> {
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetchFn();
  if (shouldCache(res, kind, origin)) await cache.put(key, res.clone());
  return res;
}

/**
 * Network first with a timeout; falls back to the cache when the network is slow
 * or down. If nothing is cached, keeps waiting for the network (or its error).
 */
export async function networkFirst(
  key: string,
  cache: CacheLike,
  fetchFn: Fetch,
  kind: Kind,
  origin: string,
  timeoutMs = NETWORK_TIMEOUT_MS,
): Promise<Response> {
  const network = fetchFn().then(async (res) => {
    if (shouldCache(res, kind, origin)) await cache.put(key, res.clone());
    return res;
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => (timer = setTimeout(() => resolve('timeout'), timeoutMs)));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
  } catch {
    // network failed before the timeout → try the cache below
  } finally {
    clearTimeout(timer);
  }
  const cached = await cache.match(key);
  if (cached) {
    network.catch(() => {}); // let it finish in the background
    return cached;
  }
  return network;
}
