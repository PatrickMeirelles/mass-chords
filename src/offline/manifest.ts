import type { MassDoc } from '../../shared/masses';
import { sheetFileUrl } from '../../shared/sheets';

export interface OfflineManifest {
  massId: string;
  name: string;
  date: string;
  version: number;
  downloadedAt: string;
  files: string[];
}

export type OfflineStatus = 'available' | 'stale' | 'none';

/** Versioned file URLs needed to play a Mass (hidden sections included: cheap and simpler). */
export function massFileUrls(doc: Pick<MassDoc, 'sections'>): string[] {
  const urls = doc.sections.flatMap((s) => s.items.map((i) => sheetFileUrl({ id: i.sheetId, fileVersion: i.fileVersion })));
  return [...new Set(urls)];
}

export function buildManifest(doc: MassDoc, now: Date = new Date()): OfflineManifest {
  return {
    massId: doc.id,
    name: doc.name,
    date: doc.date,
    version: doc.version,
    downloadedAt: now.toISOString(),
    files: massFileUrls(doc),
  };
}

/**
 * "Disponível offline": manifest + every file present + (if known) same version as the server.
 * "Offline desatualizada": downloaded, but the Mass changed or a file is missing.
 */
export function computeStatus(manifest: OfflineManifest | null, allFilesPresent: boolean, serverVersion?: number): OfflineStatus {
  if (!manifest) return 'none';
  if (!allFilesPresent) return 'stale';
  if (serverVersion !== undefined && serverVersion !== manifest.version) return 'stale';
  return 'available';
}

/** Files of `target` not referenced by any other offline Mass (reference counting). */
export function filesToDelete(target: OfflineManifest, others: readonly OfflineManifest[]): string[] {
  const kept = new Set(others.filter((m) => m.massId !== target.massId).flatMap((m) => m.files));
  return target.files.filter((f) => !kept.has(f));
}

export function isManifest(value: unknown): value is OfflineManifest {
  const v = value as OfflineManifest;
  return !!v && typeof v.massId === 'string' && typeof v.version === 'number' && Array.isArray(v.files);
}
