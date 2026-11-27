import type { MassDoc, MassItem, MassSection } from '../../../shared/masses';
import { sheetFileUrl } from '../../../shared/sheets';

/** Sections you can land on in Modo Missa: visible and with at least one item. */
export function playableSections(doc: Pick<MassDoc, 'sections'>): MassSection[] {
  return doc.sections.filter((s) => !s.hidden && s.items.length > 0);
}

/** Index entries: hidden sections omitted, empty ones present but disabled. */
export function indexEntries(doc: Pick<MassDoc, 'sections'>) {
  const playable = playableSections(doc);
  return doc.sections
    .filter((s) => !s.hidden)
    .map((s) => ({ section: s, position: playable.indexOf(s), empty: s.items.length === 0 }));
}

export function clampIndex(index: number, length: number): number {
  if (length === 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

export function step(index: number, length: number, dir: -1 | 1): number {
  return clampIndex(index + dir, length);
}

/** Keeps the same section selected (by kind) when the document changes. */
export function reindex(prev: MassSection[], next: MassSection[], index: number): number {
  const kind = prev[index]?.kind;
  const found = next.findIndex((s) => s.kind === kind);
  return found >= 0 ? found : clampIndex(index, next.length);
}

export function itemUrls(section: MassSection | undefined): string[] {
  return section ? section.items.map((i: MassItem) => sheetFileUrl({ id: i.sheetId, fileVersion: i.fileVersion })) : [];
}

/** PDFs to keep loaded: current section ±1 (spec 0001, §8.4). */
export function retainedUrls(sections: readonly MassSection[], index: number): Set<string> {
  return new Set([index - 1, index, index + 1].flatMap((i) => itemUrls(sections[i])));
}

export type NavKey = 'next' | 'prev' | 'index' | null;

export function keyToAction(key: string): NavKey {
  switch (key) {
    case 'ArrowRight':
    case 'PageDown':
      return 'next';
    case 'ArrowLeft':
    case 'PageUp':
      return 'prev';
    case 'i':
    case 'I':
      return 'index';
    default:
      return null;
  }
}
