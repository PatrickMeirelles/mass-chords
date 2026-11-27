import { describe, expect, it, vi } from 'vitest';
import { MASS_DATA_CACHE, SHEET_FILES_CACHE } from '../offline/policy';
import { NetworkError, SessionExpiredError } from './api';
import { clearLocalData, loginPathFor, rememberedUser, rememberUser, REMEMBERED_USER_KEY, safeReturnPath } from './session';
import { guardDecision } from '../routes/RequireAuth';

function memoryStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    map: m,
  };
}

describe('safeReturnPath (no open redirects)', () => {
  it('keeps app paths', () => {
    expect(safeReturnPath('/missas/abc')).toBe('/missas/abc');
    expect(safeReturnPath('/biblioteca?q=gloria')).toBe('/biblioteca?q=gloria');
  });
  it('rejects anything that could leave the app or loop', () => {
    for (const bad of [null, '', 'https://evil.com', '//evil.com', '/\\evil.com', 'missas', '/', '/entrar', '/cadastro?x=1', '/redefinir-senha', '/esqueci-senha', 'javascript:alert(1)']) {
      expect(safeReturnPath(bad)).toBe('/missas');
    }
  });
  it('builds the login path with the way back', () => {
    expect(loginPathFor({ pathname: '/missas/1', search: '?x=2' })).toBe('/entrar?volta=%2Fmissas%2F1%3Fx%3D2');
    expect(loginPathFor({ pathname: '/', search: '' })).toBe('/entrar');
  });
});

describe('remembered user', () => {
  it('stores only id and name, and survives garbage', () => {
    const s = memoryStorage();
    rememberUser({ id: 'u1', displayName: 'Ana', email: 'secret@x.com' } as never, s);
    expect(JSON.parse(s.map.get(REMEMBERED_USER_KEY)!)).toEqual({ id: 'u1', displayName: 'Ana' });
    expect(rememberedUser(s)).toEqual({ id: 'u1', displayName: 'Ana' });
    expect(rememberedUser(memoryStorage({ [REMEMBERED_USER_KEY]: '{oops' }))).toBeNull();
    expect(rememberedUser(memoryStorage({ [REMEMBERED_USER_KEY]: '{"id":1}' }))).toBeNull();
  });

  it('clearLocalData wipes the account, recents and offline caches', async () => {
    const s = memoryStorage({ [REMEMBERED_USER_KEY]: '{}', 'mass-chords:recent-sheets': '[]', 'mass-chords:prefs': '{"theme":"dark"}' });
    const del = vi.fn(async () => true);
    await clearLocalData({ storage: s, caches: { delete: del } });
    expect([...s.map.keys()]).toEqual(['mass-chords:prefs']); // device prefs stay
    expect(del.mock.calls.map((c) => (c as unknown[])[0])).toEqual([MASS_DATA_CACHE, SHEET_FILES_CACHE]);
  });
});

describe('guardDecision', () => {
  it('renders when signed in', () => {
    expect(guardDecision({ hasData: true, error: null, remembered: false })).toBe('render');
  });
  it('sends to login when the session is gone, even if remembered', () => {
    expect(guardDecision({ hasData: false, error: new SessionExpiredError(), remembered: true })).toBe('login');
  });
  it('lets a remembered user in offline (downloaded Masses)', () => {
    expect(guardDecision({ hasData: false, error: new NetworkError('x'), remembered: true })).toBe('render');
    expect(guardDecision({ hasData: false, error: new NetworkError('x'), remembered: false })).toBe('offline-unknown');
  });
  it('shows the app immediately while loading for a remembered user', () => {
    expect(guardDecision({ hasData: false, error: null, remembered: true })).toBe('render');
    expect(guardDecision({ hasData: false, error: null, remembered: false })).toBe('wait');
  });
});
