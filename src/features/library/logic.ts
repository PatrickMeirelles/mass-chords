import { compareTitles, normalize } from '../../../shared/search';
import { MAX_PDF_BYTES, type Sheet } from '../../../shared/sheets';
import { normalizeTag } from '../../../shared/tags';

export function sortSheets(sheets: readonly Sheet[]): Sheet[] {
  return [...sheets].sort((a, b) => compareTitles(a.title, b.title));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

/** Client-side pre-check; the server re-validates (magic bytes, size). */
export function validatePdfFile(file: { name: string; size: number; type: string }): string | null {
  const looksPdf = file.type === 'application/pdf' || (file.type === '' && /\.pdf$/i.test(file.name));
  if (!looksPdf) return 'Escolha um arquivo PDF.';
  if (file.size === 0) return 'O arquivo está vazio.';
  if (file.size > MAX_PDF_BYTES) return 'O PDF passa de 10 MB.';
  return null;
}

/**
 * Tag suggestions for the input: known tags (most used first) then defaults,
 * minus the selected ones, filtered accent-insensitively by what was typed.
 */
export function suggestTags(input: string, selected: readonly string[], known: readonly string[], limit = 8): string[] {
  const q = normalize(input);
  const taken = new Set(selected.map(normalizeTag));
  const unique = [...new Set(known)].filter((tag) => !taken.has(tag));
  if (!q) return unique.slice(0, limit);
  const matches = unique.filter((tag) => normalize(tag).includes(q));
  const prefix = matches.filter((tag) => normalize(tag).startsWith(q));
  const rest = matches.filter((tag) => !normalize(tag).startsWith(q));
  return [...prefix, ...rest].slice(0, limit);
}

/** "natal, páscoa," → tags to add + remaining text. Comma or Enter commits a tag. */
export function splitTagInput(text: string): { tags: string[]; rest: string } {
  const parts = text.split(',');
  const rest = parts.pop() ?? '';
  return { tags: parts.map(normalizeTag).filter(Boolean), rest };
}
