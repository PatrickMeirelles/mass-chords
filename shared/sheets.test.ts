import { describe, expect, it } from 'vitest';
import { sheetFileUrl, sheetPatchSchema, tagsSchema, titleFromFileName, titleSchema } from './sheets';
import { normalizeTags, TAG_SUGGESTIONS } from './tags';

describe('tags', () => {
  it('normalizes, dedupes and drops blanks keeping order', () => {
    expect(normalizeTags([' Comunhão ', 'comunhão', '', 'Tempo   Comum', 'COMUNHÃO'])).toEqual(['comunhão', 'tempo comum']);
  });

  it('limits count and length', () => {
    expect(tagsSchema.safeParse(Array.from({ length: 21 }, (_, i) => `t${i}`)).success).toBe(false);
    expect(tagsSchema.safeParse(['x'.repeat(41)]).success).toBe(false);
    expect(tagsSchema.parse(['A', 'a'])).toEqual(['a']);
  });

  it('suggests section labels and seasons', () => {
    expect(TAG_SUGGESTIONS).toContain('comunhão');
    expect(TAG_SUGGESTIONS).toContain('advento');
    expect(new Set(TAG_SUGGESTIONS).size).toBe(TAG_SUGGESTIONS.length);
  });
});

describe('title', () => {
  it('trims and requires 1..120 chars', () => {
    expect(titleSchema.parse('  Glória   a Deus ')).toBe('Glória a Deus');
    expect(titleSchema.safeParse('   ').success).toBe(false);
    expect(titleSchema.safeParse('x'.repeat(121)).success).toBe(false);
  });

  it('stores NFC even when given NFD (macOS file names)', () => {
    const nfd = 'Glo\u0301ria Comunha\u0303o';
    expect(titleSchema.parse(nfd)).toBe('Glória Comunhão'.normalize('NFC'));
    expect(titleFromFileName(`${nfd}.pdf`)).toBe('Glória Comunhão'.normalize('NFC'));
    expect(tagsSchema.parse(['Comunha\u0303o'])).toEqual(['comunhão'.normalize('NFC')]);
  });

  it('derives a title from a file name', () => {
    expect(titleFromFileName('Glória_a_Deus-v2.PDF')).toBe('Glória a Deus v2');
    expect(titleFromFileName('santo.pdf')).toBe('santo');
  });
});

describe('sheetPatchSchema', () => {
  it('requires at least one field and rejects unknown keys', () => {
    expect(sheetPatchSchema.safeParse({}).success).toBe(false);
    expect(sheetPatchSchema.safeParse({ title: 'x', foo: 1 }).success).toBe(false);
    expect(sheetPatchSchema.parse({ tags: ['Natal'] })).toEqual({ tags: ['natal'] });
  });
});

it('builds versioned file URLs', () => {
  expect(sheetFileUrl({ id: 'a b', fileVersion: 3 })).toBe('/api/sheets/a%20b/file?v=3');
});
