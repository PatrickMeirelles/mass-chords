import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MassDoc } from '../../shared/masses';
import { createFakeCaches } from './fake-caches';
import { buildManifest, computeStatus, filesToDelete, massFileUrls, type OfflineManifest } from './manifest';
import { cacheKey, isReauthNavigation, manifestKey, MASS_DATA_CACHE, matchRoute, SHEET_FILES_CACHE, shouldCache } from './policy';
import { downloadMass, listManifests, offlineStatuses, removeOffline, type OfflineEnv } from './store';
import { cacheFirst, networkFirst } from './strategies';

const ORIGIN = 'https://mass-chords.pages.dev';
const u = (path: string) => new URL(path, ORIGIN);
const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, ...init });
const pdf = (body = '%PDF-') => new Response(body, { headers: { 'Content-Type': 'application/pdf' } });

describe('matchRoute', () => {
  it('routes versioned PDFs and Mass data, same-origin GET only', () => {
    expect(matchRoute(u('/api/sheets/abc/file?v=2'), 'GET', ORIGIN)).toBe('sheet-file');
    expect(matchRoute(u('/api/sheets/abc/file'), 'GET', ORIGIN)).toBeNull(); // unversioned: not immutable
    expect(matchRoute(u('/api/masses'), 'GET', ORIGIN)).toBe('mass-data');
    expect(matchRoute(u('/api/masses/m1'), 'GET', ORIGIN)).toBe('mass-data');
    expect(matchRoute(u('/api/masses/m1'), 'PUT', ORIGIN)).toBeNull();
    expect(matchRoute(u('/api/masses/m1/duplicate'), 'GET', ORIGIN)).toBeNull();
    expect(matchRoute(u('/api/sheets'), 'GET', ORIGIN)).toBeNull();
    expect(matchRoute(new URL('https://evil.example/api/masses'), 'GET', ORIGIN)).toBeNull();
  });

  it('lets re-auth navigations through to the network', () => {
    expect(isReauthNavigation(u('/missas/1?reauth=123'))).toBe(true);
    expect(isReauthNavigation(u('/missas/1'))).toBe(false);
  });

  it('builds stable keys', () => {
    expect(cacheKey(u('/api/sheets/a/file?v=1'))).toBe('/api/sheets/a/file?v=1');
    expect(manifestKey('a b')).toBe('/__offline__/masses/a%20b');
  });
});

describe('shouldCache', () => {
  it('accepts real API answers', () => {
    expect(shouldCache(pdf(), 'sheet-file', ORIGIN)).toBe(true);
    expect(shouldCache(json({}), 'mass-data', ORIGIN)).toBe(true);
  });

  it('rejects errors, redirects, wrong types and Access login pages', () => {
    expect(shouldCache(new Response('x', { status: 500, headers: { 'Content-Type': 'application/pdf' } }), 'sheet-file', ORIGIN)).toBe(false);
    expect(shouldCache(new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }), 'mass-data', ORIGIN)).toBe(false);
    expect(shouldCache(json({}), 'sheet-file', ORIGIN)).toBe(false);
    const redirected = { ok: true, redirected: true, type: 'basic', url: `${ORIGIN}/x`, headers: new Headers({ 'Content-Type': 'application/json' }) } as Response;
    expect(shouldCache(redirected, 'mass-data', ORIGIN)).toBe(false);
    const opaque = { ok: false, redirected: false, type: 'opaqueredirect', url: '', headers: new Headers() } as unknown as Response;
    expect(shouldCache(opaque, 'mass-data', ORIGIN)).toBe(false);
    const foreign = { ok: true, redirected: false, type: 'cors', url: 'https://team.cloudflareaccess.com/x', headers: new Headers({ 'Content-Type': 'application/json' }) } as Response;
    expect(shouldCache(foreign, 'mass-data', ORIGIN)).toBe(false);
  });
});

describe('strategies', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('cacheFirst serves the cache and only fetches on a miss', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(SHEET_FILES_CACHE);
    const fetchFn = vi.fn(async () => pdf('one'));
    expect(await (await cacheFirst('/f?v=1', cache, fetchFn, 'sheet-file', ORIGIN)).text()).toBe('one');
    expect(await (await cacheFirst('/f?v=1', cache, fetchFn, 'sheet-file', ORIGIN)).text()).toBe('one');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('cacheFirst does not store a login page', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(SHEET_FILES_CACHE);
    await cacheFirst('/f?v=1', cache, async () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }), 'sheet-file', ORIGIN);
    expect(await cache.match('/f?v=1')).toBeUndefined();
  });

  it('networkFirst prefers the network and refreshes the cache', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(MASS_DATA_CACHE);
    await cache.put('/api/masses', json({ v: 'old' }));
    const res = await networkFirst('/api/masses', cache, async () => json({ v: 'new' }), 'mass-data', ORIGIN);
    expect(await res.json()).toEqual({ v: 'new' });
    expect(await (await cache.match('/api/masses'))!.json()).toEqual({ v: 'new' });
  });

  it('networkFirst falls back to the cache when offline', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(MASS_DATA_CACHE);
    await cache.put('/api/masses', json({ v: 'cached' }));
    const res = await networkFirst('/api/masses', cache, async () => Promise.reject(new TypeError('offline')), 'mass-data', ORIGIN);
    expect(await res.json()).toEqual({ v: 'cached' });
  });

  it('networkFirst falls back to the cache after 3s on a slow network', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(MASS_DATA_CACHE);
    await cache.put('/api/masses', json({ v: 'cached' }));
    const slow = () => new Promise<Response>((resolve) => setTimeout(() => resolve(json({ v: 'late' })), 10_000));
    const pending = networkFirst('/api/masses', cache, slow, 'mass-data', ORIGIN);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await (await pending).json()).toEqual({ v: 'cached' });
  });

  it('networkFirst keeps waiting when nothing is cached, and rethrows network errors', async () => {
    const { caches } = createFakeCaches();
    const cache = await caches.open(MASS_DATA_CACHE);
    const slow = () => new Promise<Response>((resolve) => setTimeout(() => resolve(json({ v: 'late' })), 5000));
    const pending = networkFirst('/api/masses', cache, slow, 'mass-data', ORIGIN);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await (await pending).json()).toEqual({ v: 'late' });

    await expect(networkFirst('/x', cache, async () => Promise.reject(new TypeError('offline')), 'mass-data', ORIGIN)).rejects.toThrow('offline');
  });
});

const doc = (id: string, version: number, sheetIds: string[]): MassDoc => ({
  id,
  name: `Missa ${id}`,
  date: '2026-11-29',
  version,
  createdAt: '',
  updatedAt: '',
  sections: [
    { id: 's1', kind: 'entrance', hidden: false, items: sheetIds.map((s, i) => ({ id: `i${i}`, sheetId: s, title: s, fileVersion: 1, key: null, notes: null })) },
    { id: 's2', kind: 'final', hidden: true, items: sheetIds.slice(0, 1).map((s) => ({ id: 'h', sheetId: s, title: s, fileVersion: 1, key: null, notes: null })) },
  ],
});

describe('manifest logic', () => {
  it('lists unique versioned file URLs', () => {
    expect(massFileUrls(doc('m', 1, ['a', 'b']))).toEqual(['/api/sheets/a/file?v=1', '/api/sheets/b/file?v=1']);
  });

  it('computes status', () => {
    const m = buildManifest(doc('m', 3, ['a']));
    expect(computeStatus(null, true, 3)).toBe('none');
    expect(computeStatus(m, true, 3)).toBe('available');
    expect(computeStatus(m, true, undefined)).toBe('available'); // offline: version unknown
    expect(computeStatus(m, true, 4)).toBe('stale');
    expect(computeStatus(m, false, 3)).toBe('stale');
  });

  it('only deletes files no other offline Mass uses', () => {
    const a: OfflineManifest = { ...buildManifest(doc('a', 1, ['x', 'y'])) };
    const b: OfflineManifest = { ...buildManifest(doc('b', 1, ['y', 'z'])) };
    expect(filesToDelete(a, [a, b])).toEqual(['/api/sheets/x/file?v=1']);
    expect(filesToDelete(a, [a])).toEqual(a.files);
  });
});

function fakeServer(docs: Record<string, MassDoc>, opts: { failFile?: string } = {}) {
  const calls: string[] = [];
  const fetchFn = vi.fn(async (url: string) => {
    calls.push(url);
    if (url === '/api/masses') return json({ masses: Object.values(docs).map((d) => ({ id: d.id, name: d.name, date: d.date, version: d.version, updatedAt: '', itemCount: 1 })) });
    const mass = url.match(/^\/api\/masses\/(.+)$/);
    if (mass) return docs[mass[1]!] ? json(docs[mass[1]!]) : json({ error: { code: 'NOT_FOUND', message: '' } }, { status: 404 });
    if (opts.failFile && url.includes(opts.failFile)) return new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
    return pdf(url);
  });
  return { fetchFn, calls };
}

describe('download / remove', () => {
  it('downloads doc, list and PDFs with progress, then writes the manifest', async () => {
    const { caches, stores } = createFakeCaches();
    const { fetchFn } = fakeServer({ m1: doc('m1', 2, ['a', 'b']) });
    const persist = vi.fn(async () => true);
    const env: OfflineEnv = { caches, fetch: fetchFn, origin: ORIGIN, persist };
    const progress: string[] = [];

    const manifest = await downloadMass(env, 'm1', (d, t) => progress.push(`${d} de ${t}`));
    expect(progress).toEqual(['0 de 2', '1 de 2', '2 de 2']);
    expect(manifest).toMatchObject({ massId: 'm1', version: 2, files: ['/api/sheets/a/file?v=1', '/api/sheets/b/file?v=1'] });
    expect([...stores.get(SHEET_FILES_CACHE)!.keys()]).toEqual(manifest.files);
    expect([...stores.get(MASS_DATA_CACHE)!.keys()].sort()).toEqual(['/__offline__/masses/m1', '/api/masses', '/api/masses/m1']);
    expect(persist).toHaveBeenCalled();
    expect(await listManifests(env)).toEqual([manifest]);
  });

  it('skips PDFs already cached (shared between Masses)', async () => {
    const { caches } = createFakeCaches();
    const { fetchFn, calls } = fakeServer({ m1: doc('m1', 1, ['a', 'b']), m2: doc('m2', 1, ['b', 'c']) });
    const env: OfflineEnv = { caches, fetch: fetchFn, origin: ORIGIN };
    await downloadMass(env, 'm1');
    calls.length = 0;
    await downloadMass(env, 'm2');
    expect(calls.filter((c) => c.includes('/file'))).toEqual(['/api/sheets/c/file?v=1']);
  });

  it('fails without writing a manifest when a file comes back as a login page', async () => {
    const { caches } = createFakeCaches();
    const { fetchFn } = fakeServer({ m1: doc('m1', 1, ['a', 'b']) }, { failFile: '/b/' });
    const env: OfflineEnv = { caches, fetch: fetchFn, origin: ORIGIN };
    await expect(downloadMass(env, 'm1')).rejects.toThrow(/Falha ao baixar/);
    expect(await listManifests(env)).toEqual([]);
  });

  it('reports statuses against server versions and detects missing files', async () => {
    const { caches, stores } = createFakeCaches();
    const { fetchFn } = fakeServer({ m1: doc('m1', 1, ['a']), m2: doc('m2', 1, ['b']) });
    const env: OfflineEnv = { caches, fetch: fetchFn, origin: ORIGIN };
    await downloadMass(env, 'm1');
    await downloadMass(env, 'm2');

    let statuses = await offlineStatuses(env, new Map([['m1', 1], ['m2', 5]]));
    expect(statuses.get('m1')!.status).toBe('available');
    expect(statuses.get('m2')!.status).toBe('stale');

    stores.get(SHEET_FILES_CACHE)!.delete('/api/sheets/a/file?v=1'); // evicted
    statuses = await offlineStatuses(env);
    expect(statuses.get('m1')!.status).toBe('stale');
  });

  it('removes the manifest and only unshared files', async () => {
    const { caches, stores } = createFakeCaches();
    const { fetchFn } = fakeServer({ m1: doc('m1', 1, ['a', 'b']), m2: doc('m2', 1, ['b']) });
    const env: OfflineEnv = { caches, fetch: fetchFn, origin: ORIGIN };
    await downloadMass(env, 'm1');
    await downloadMass(env, 'm2');

    await removeOffline(env, 'm1');
    expect((await listManifests(env)).map((m) => m.massId)).toEqual(['m2']);
    expect([...stores.get(SHEET_FILES_CACHE)!.keys()]).toEqual(['/api/sheets/b/file?v=1']);
    await removeOffline(env, 'unknown'); // no-op
  });
});
