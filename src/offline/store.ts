/**
 * Page-side offline operations (download / remove / inspect) on Cache Storage.
 * `caches` and `fetch` are injectable for tests.
 */
import { massDocSchema, type MassDoc } from '../../shared/masses';
import { buildManifest, computeStatus, filesToDelete, isManifest, type OfflineManifest, type OfflineStatus } from './manifest';
import { MASS_DATA_CACHE, manifestKey, OFFLINE_MANIFEST_PREFIX, SHEET_FILES_CACHE, shouldCache } from './policy';

export interface OfflineEnv {
  caches: Pick<CacheStorage, 'open'>;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  origin: string;
  persist?: () => Promise<boolean>;
}

export function offlineSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window && 'serviceWorker' in navigator;
}

export function browserEnv(): OfflineEnv {
  return {
    caches: window.caches,
    fetch: (url, init) => fetch(url, { credentials: 'same-origin', redirect: 'manual', ...init }),
    origin: location.origin,
    persist: navigator.storage?.persist ? () => navigator.storage.persist() : undefined,
  };
}

export class OfflineDownloadError extends Error {}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
}

async function fetchCacheable(env: OfflineEnv, url: string, kind: 'sheet-file' | 'mass-data'): Promise<Response> {
  let res: Response;
  try {
    res = await env.fetch(url);
  } catch {
    throw new OfflineDownloadError('Sem conexão. Conecte-se para baixar.');
  }
  if (!shouldCache(res, kind, env.origin)) {
    throw new OfflineDownloadError(res.status === 401 || res.type === 'opaqueredirect' ? 'Sua sessão expirou.' : `Falha ao baixar (${res.status || 'erro'}).`);
  }
  return res;
}

/** "Baixar para offline" (spec 0001, §9): doc, list, every PDF, then the manifest. */
export async function downloadMass(env: OfflineEnv, massId: string, onProgress?: (done: number, total: number) => void): Promise<OfflineManifest> {
  const data = await env.caches.open(MASS_DATA_CACHE);
  const files = await env.caches.open(SHEET_FILES_CACHE);

  const docUrl = `/api/masses/${encodeURIComponent(massId)}`;
  const docRes = await fetchCacheable(env, docUrl, 'mass-data');
  const doc: MassDoc = massDocSchema.parse(await docRes.clone().json());
  await data.put(docUrl, docRes);

  // The list too, so the Missas screen works offline.
  const listRes = await fetchCacheable(env, '/api/masses', 'mass-data').catch(() => null);
  if (listRes) await data.put('/api/masses', listRes);

  const manifest = buildManifest(doc);
  let done = 0;
  onProgress?.(done, manifest.files.length);
  for (const url of manifest.files) {
    if (!(await files.match(url))) {
      const res = await fetchCacheable(env, url, 'sheet-file');
      await files.put(url, res);
    }
    onProgress?.(++done, manifest.files.length);
  }

  await data.put(manifestKey(massId), jsonResponse(manifest));
  await env.persist?.().catch(() => false);
  return manifest;
}

export async function listManifests(env: Pick<OfflineEnv, 'caches'>): Promise<OfflineManifest[]> {
  const data = await env.caches.open(MASS_DATA_CACHE);
  const keys = await data.keys();
  const out: OfflineManifest[] = [];
  for (const req of keys) {
    if (!new URL(req.url, 'http://x').pathname.startsWith(OFFLINE_MANIFEST_PREFIX)) continue;
    const res = await data.match(req);
    const value: unknown = await res?.json().catch(() => null);
    if (isManifest(value)) out.push(value);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export async function allFilesPresent(env: Pick<OfflineEnv, 'caches'>, manifest: OfflineManifest): Promise<boolean> {
  const files = await env.caches.open(SHEET_FILES_CACHE);
  for (const url of manifest.files) if (!(await files.match(url))) return false;
  return true;
}

/** Offline state of every downloaded Mass, keyed by id (server versions optional). */
export async function offlineStatuses(
  env: Pick<OfflineEnv, 'caches'>,
  serverVersions: ReadonlyMap<string, number> = new Map(),
): Promise<Map<string, { status: OfflineStatus; manifest: OfflineManifest }>> {
  const out = new Map<string, { status: OfflineStatus; manifest: OfflineManifest }>();
  for (const m of await listManifests(env)) {
    out.set(m.massId, { manifest: m, status: computeStatus(m, await allFilesPresent(env, m), serverVersions.get(m.massId)) });
  }
  return out;
}

/** "Remover offline": the manifest plus files no other offline Mass uses. */
export async function removeOffline(env: Pick<OfflineEnv, 'caches'>, massId: string): Promise<void> {
  const manifests = await listManifests(env);
  const target = manifests.find((m) => m.massId === massId);
  const data = await env.caches.open(MASS_DATA_CACHE);
  await data.delete(manifestKey(massId));
  if (!target) return;
  const files = await env.caches.open(SHEET_FILES_CACHE);
  await Promise.all(filesToDelete(target, manifests).map((url) => files.delete(url)));
}
