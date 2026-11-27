/**
 * Accent- and case-insensitive search helpers (spec 0001, §4 "Search").
 * Used by the server to build `search_text` and by both sides to normalize queries.
 */
export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Escapes LIKE wildcards; use with `ESCAPE '\'`. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** `%<escaped normalized query>%`, or null when the query is blank. */
export function likePattern(query: string | undefined | null): string | null {
  const q = normalize(query ?? '');
  return q ? `%${escapeLike(q)}%` : null;
}

export function buildSearchText(title: string, tags: readonly string[]): string {
  return normalize([title, ...tags].join(' '));
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/** pt-BR ordering ("Água" next to "agua", "Salmo 2" before "Salmo 10"). */
export function compareTitles(a: string, b: string): number {
  return collator.compare(a, b);
}
