/**
 * Client side of accounts (spec 0002, §5.6): the last signed-in user is remembered on
 * the device (id + name only) so the installed app opens offline straight to the
 * downloaded Masses, and everything local is wiped on logout or account switch.
 */
import { MASS_DATA_CACHE, SHEET_FILES_CACHE } from '../offline/policy';

export const REMEMBERED_USER_KEY = 'cecilia:user';
/** Device-local data that belongs to one account (cleared on logout / switch). */
export const PER_USER_STORAGE_KEYS = ['mass-chords:recent-sheets', 'cecilia:tutorial-pending'];

export interface RememberedUser {
  id: string;
  displayName: string;
}

export function rememberedUser(storage: Pick<Storage, 'getItem'> = localStorage): RememberedUser | null {
  try {
    const v = JSON.parse(storage.getItem(REMEMBERED_USER_KEY) ?? 'null') as RememberedUser | null;
    return v && typeof v.id === 'string' && typeof v.displayName === 'string' ? v : null;
  } catch {
    return null;
  }
}

export function rememberUser(user: RememberedUser, storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(REMEMBERED_USER_KEY, JSON.stringify({ id: user.id, displayName: user.displayName }));
}

/**
 * Where to go after login. Only same-app paths: "/missas/1" yes; "//evil.com",
 * "https://evil.com", "/\\evil.com" or the auth pages themselves → "/missas".
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/missas';
  if (/^\/(entrar|cadastro|esqueci-senha|redefinir-senha)(\/|\?|#|$)/.test(value) || value === '/') return '/missas';
  return value;
}

export function loginPathFor(current: { pathname: string; search: string }): string {
  const back = `${current.pathname}${current.search}`;
  return back === '/' || back.startsWith('/entrar') ? '/entrar' : `/entrar?volta=${encodeURIComponent(back)}`;
}

/** Removes every trace of the previous account from this device. */
export async function clearLocalData(
  deps: { storage?: Pick<Storage, 'removeItem'>; caches?: Pick<CacheStorage, 'delete'> } = {},
): Promise<void> {
  const storage = deps.storage ?? localStorage;
  storage.removeItem(REMEMBERED_USER_KEY);
  for (const key of PER_USER_STORAGE_KEYS) storage.removeItem(key);
  const cacheStorage = deps.caches ?? (typeof caches === 'undefined' ? undefined : caches);
  if (cacheStorage) await Promise.all([cacheStorage.delete(MASS_DATA_CACHE), cacheStorage.delete(SHEET_FILES_CACHE)]);
}
