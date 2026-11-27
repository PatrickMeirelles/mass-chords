import { describe, expect, it } from 'vitest';
import { parsePrefs, resolveTheme, toggledTheme } from './prefs';

describe('prefs', () => {
  it('parses stored prefs defensively', () => {
    expect(parsePrefs(null)).toEqual({ theme: 'system', invertPdf: false });
    expect(parsePrefs('{"theme":"dark","invertPdf":true}')).toEqual({ theme: 'dark', invertPdf: true });
    expect(parsePrefs('{"theme":"blue","invertPdf":"yes"}')).toEqual({ theme: 'system', invertPdf: false });
    expect(parsePrefs('nope')).toEqual({ theme: 'system', invertPdf: false });
  });

  it('resolves the theme', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('toggles what is shown, returning to "system" when it matches', () => {
    expect(toggledTheme('system', false)).toBe('dark');
    expect(toggledTheme('dark', false)).toBe('system');
    expect(toggledTheme('system', true)).toBe('light');
    expect(toggledTheme('light', true)).toBe('system');
  });
});
