import { SECTIONS } from './sections';

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;

/** Display form stored in D1: trimmed, single spaces, lowercase (accents kept). */
export function normalizeTag(tag: string): string {
  return tag.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
}

/** Normalizes, drops blanks and duplicates, keeps first-seen order. */
export function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    const tag = normalizeTag(raw);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

export const SEASON_TAGS = ['advento', 'natal', 'quaresma', 'semana santa', 'páscoa', 'pentecostes', 'tempo comum', 'mariana'];

/** Suggestions offered in the upload/edit form (spec 0001, §8.3). */
export const TAG_SUGGESTIONS: readonly string[] = normalizeTags([...SECTIONS.map((s) => s.label), ...SEASON_TAGS]);
