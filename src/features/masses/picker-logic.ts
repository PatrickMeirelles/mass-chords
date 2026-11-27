import { compareTitles, normalize } from '../../../shared/search';
import type { Sheet } from '../../../shared/sheets';

/** Accent-insensitive match on title and tags, plus an optional exact tag. */
export function filterSheets(sheets: readonly Sheet[], query: string, tag: string | null): Sheet[] {
  const q = normalize(query);
  return sheets.filter(
    (s) => (!tag || s.tags.includes(tag)) && (!q || normalize([s.title, ...s.tags].join(' ')).includes(q)),
  );
}

/** Recently used first (most recent first), then the rest alphabetically. */
export function orderForPicker(sheets: readonly Sheet[], recentIds: readonly string[]): { recent: Sheet[]; others: Sheet[] } {
  const byId = new Map(sheets.map((s) => [s.id, s]));
  const recent = recentIds.map((id) => byId.get(id)).filter((s): s is Sheet => !!s);
  const recentSet = new Set(recent.map((s) => s.id));
  const others = sheets.filter((s) => !recentSet.has(s.id)).sort((a, b) => compareTitles(a.title, b.title));
  return { recent, others };
}

const RECENT_KEY = 'mass-chords:recent-sheets';
export const MAX_RECENT = 6;

export function pushRecent(list: readonly string[], id: string, max = MAX_RECENT): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

export function loadRecent(storage: Pick<Storage, 'getItem'> = localStorage): string[] {
  try {
    const value = JSON.parse(storage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(id: string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): void {
  try {
    storage.setItem(RECENT_KEY, JSON.stringify(pushRecent(loadRecent(storage), id)));
  } catch {
    // Private mode / quota: recents are a nicety.
  }
}
