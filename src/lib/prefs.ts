import { useSyncExternalStore } from 'react';

/** Device-local preferences (not synced): theme and PDF color inversion. */
export type ThemePref = 'system' | 'light' | 'dark';

export interface Prefs {
  theme: ThemePref;
  invertPdf: boolean;
}

export const DEFAULT_PREFS: Prefs = { theme: 'system', invertPdf: false };
const KEY = 'mass-chords:prefs';

export function parsePrefs(raw: string | null): Prefs {
  try {
    const v = JSON.parse(raw ?? '{}') as Partial<Prefs>;
    return {
      theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : 'system',
      invertPdf: v.invertPdf === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
}

/** Next value for the one-tap toggle in Modo Missa: flips the theme currently shown. */
export function toggledTheme(pref: ThemePref, systemDark: boolean): ThemePref {
  const next = resolveTheme(pref, systemDark) === 'dark' ? 'light' : 'dark';
  // Going back to what the system shows means "follow the system" again.
  return next === (systemDark ? 'dark' : 'light') ? 'system' : next;
}

let current: Prefs = typeof localStorage === 'undefined' ? DEFAULT_PREFS : parsePrefs(localStorage.getItem(KEY));
const listeners = new Set<() => void>();

function apply(prefs: Prefs) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (prefs.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = prefs.theme;
}
apply(current);

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // ignore (private mode)
  }
  apply(current);
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

const darkQuery = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)');

export function useSystemDark(): boolean {
  return useSyncExternalStore(
    (l) => {
      darkQuery?.addEventListener('change', l);
      return () => darkQuery?.removeEventListener('change', l);
    },
    () => darkQuery?.matches ?? false,
  );
}
