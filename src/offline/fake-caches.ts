/** In-memory CacheStorage for tests (only what the offline code uses). */
export function createFakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (k: RequestInfo | URL) => {
    const s = typeof k === 'string' ? k : k instanceof URL ? k.href : k.url;
    const u = new URL(s, 'http://localhost');
    return u.pathname + u.search;
  };
  const open = async (name: string) => {
    let store = stores.get(name);
    if (!store) stores.set(name, (store = new Map()));
    const s = store;
    return {
      async match(k: RequestInfo | URL) {
        return s.get(keyOf(k))?.clone();
      },
      async put(k: RequestInfo | URL, res: Response) {
        s.set(keyOf(k), res.clone());
      },
      async delete(k: RequestInfo | URL) {
        return s.delete(keyOf(k));
      },
      async keys() {
        return [...s.keys()].map((k) => new Request(`http://localhost${k}`));
      },
    } as unknown as Cache;
  };
  return { caches: { open } as Pick<CacheStorage, 'open'>, stores };
}
