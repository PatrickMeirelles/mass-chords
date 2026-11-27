import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { computeStatus, type OfflineManifest, type OfflineStatus } from './manifest';
import { allFilesPresent, browserEnv, downloadMass, listManifests, offlineSupported, removeOffline } from './store';

export const offlineKey = ['offline'] as const;

export interface OfflineEntry {
  manifest: OfflineManifest;
  filesPresent: boolean;
}

/** Downloaded Masses on this device, keyed by id. Empty when offline isn't supported. */
export function useOfflineEntries() {
  return useQuery({
    queryKey: offlineKey,
    enabled: offlineSupported(),
    networkMode: 'always', // reads Cache Storage only
    queryFn: async () => {
      const env = browserEnv();
      const entries = new Map<string, OfflineEntry>();
      for (const m of await listManifests(env)) entries.set(m.massId, { manifest: m, filesPresent: await allFilesPresent(env, m) });
      return entries;
    },
  });
}

export function statusOf(entries: Map<string, OfflineEntry> | undefined, massId: string, serverVersion?: number): OfflineStatus {
  const e = entries?.get(massId);
  return computeStatus(e?.manifest ?? null, e?.filesPresent ?? false, serverVersion);
}

export function useDownloadMass() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: (massId: string) => downloadMass(browserEnv(), massId, (done, total) => setProgress({ done, total })),
    onSettled: () => {
      setProgress(null);
      return qc.invalidateQueries({ queryKey: offlineKey });
    },
  });
  return { ...mutation, progress };
}

export function useRemoveOffline() {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (massId: string) => removeOffline(browserEnv(), massId),
    onSettled: () => qc.invalidateQueries({ queryKey: offlineKey }),
  });
}

export function useStorageEstimate() {
  return useQuery({
    queryKey: ['storage-estimate'],
    enabled: typeof navigator !== 'undefined' && !!navigator.storage?.estimate,
    networkMode: 'always',
    queryFn: async () => {
      const [estimate, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? Promise.resolve(false)]);
      return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0, persisted };
    },
  });
}
