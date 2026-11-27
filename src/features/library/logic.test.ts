import { describe, expect, it } from 'vitest';
import type { Sheet } from '../../../shared/sheets';
import { formatBytes, sortSheets, splitTagInput, suggestTags, validatePdfFile } from './logic';

const sheet = (title: string): Sheet => ({ id: title, title, tags: [], fileVersion: 1, sizeBytes: 1, createdAt: '', updatedAt: '' });

describe('library logic', () => {
  it('sorts titles with pt-BR collation', () => {
    expect(sortSheets([sheet('Óh'), sheet('ave'), sheet('Ágape'), sheet('Bendito')]).map((s) => s.title)).toEqual([
      'Ágape',
      'ave',
      'Bendito',
      'Óh',
    ]);
  });

  it('formats sizes', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1,5 MB');
  });

  it('pre-validates files', () => {
    expect(validatePdfFile({ name: 'a.pdf', size: 10, type: 'application/pdf' })).toBeNull();
    expect(validatePdfFile({ name: 'a.PDF', size: 10, type: '' })).toBeNull();
    expect(validatePdfFile({ name: 'a.png', size: 10, type: 'image/png' })).toMatch(/PDF/);
    expect(validatePdfFile({ name: 'a.pdf', size: 0, type: 'application/pdf' })).toMatch(/vazio/);
    expect(validatePdfFile({ name: 'a.pdf', size: 11 * 1024 * 1024, type: 'application/pdf' })).toMatch(/10 MB/);
  });

  it('suggests tags accent-insensitively, without selected ones, prefix first', () => {
    const known = ['tempo comum', 'comunhão', 'natal', 'comunhão', 'ação de graças'];
    expect(suggestTags('', ['natal'], known)).toEqual(['tempo comum', 'comunhão', 'ação de graças']);
    expect(suggestTags('COMU', [], known)).toEqual(['comunhão', 'tempo comum']);
    expect(suggestTags('acao', [], known)).toEqual(['ação de graças']);
    expect(suggestTags('', [], known, 2)).toHaveLength(2);
  });

  it('splits typed tags on commas', () => {
    expect(splitTagInput('Natal, páscoa ,ad')).toEqual({ tags: ['natal', 'páscoa'], rest: 'ad' });
    expect(splitTagInput('natal')).toEqual({ tags: [], rest: 'natal' });
    expect(splitTagInput(' , x,')).toEqual({ tags: ['x'], rest: '' });
  });
});
