import { describe, expect, it } from 'vitest';
import { buildSearchText, compareTitles, escapeLike, likePattern, normalize } from './search';

describe('normalize', () => {
  it('strips accents, lowercases and collapses whitespace', () => {
    expect(normalize('  Ação  de\tGraças ')).toBe('acao de gracas');
    expect(normalize('GLÓRIA')).toBe('gloria');
    expect(normalize('Comunhão')).toBe(normalize('comunhao'));
  });

  it('handles precomposed and decomposed input the same', () => {
    expect(normalize('Coração')).toBe(normalize('Coração'));
  });
});

describe('escapeLike / likePattern', () => {
  it('escapes %, _ and backslash', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
  });

  it('wraps the normalized query, or returns null when blank', () => {
    expect(likePattern('Glória')).toBe('%gloria%');
    expect(likePattern('  ')).toBeNull();
    expect(likePattern(undefined)).toBeNull();
    expect(likePattern('50%')).toBe('%50\\%%');
  });
});

describe('buildSearchText', () => {
  it('joins title and tags normalized', () => {
    expect(buildSearchText('Santo, Santo', ['santo', 'páscoa'])).toBe('santo, santo santo pascoa');
  });
});

describe('compareTitles', () => {
  it('sorts with pt-BR collation and numbers naturally', () => {
    const titles = ['Salmo 10', 'Óh vem', 'agua viva', 'Água pura', 'Salmo 2', 'Amém'];
    expect([...titles].sort(compareTitles)).toEqual(['Água pura', 'agua viva', 'Amém', 'Óh vem', 'Salmo 2', 'Salmo 10']);
  });
});
