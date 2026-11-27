/**
 * Password hashing (spec 0002, §5.2): PBKDF2-HMAC-SHA-256 via WebCrypto.
 * Format: "pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>".
 */
export const DEFAULT_ITERATIONS = 100_000; // Workers' WebCrypto maximum for PBKDF2
export const MIN_ITERATIONS = 1_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const enc = new TextEncoder();

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, HASH_BYTES * 8);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string, iterations = DEFAULT_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return `pbkdf2-sha256$${iterations}$${b64(salt)}$${b64(await derive(password, salt, iterations))}`;
}

interface Parsed {
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

export function parseHash(stored: string): Parsed | null {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return null;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > DEFAULT_ITERATIONS) return null;
  try {
    const salt = unb64(parts[2]!);
    const hash = unb64(parts[3]!);
    return hash.length === HASH_BYTES && salt.length >= 8 ? { iterations, salt, hash } : null;
  } catch {
    return null;
  }
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/**
 * Verifies a password. With an unknown user (`stored` null or invalid) it still derives
 * once with `fallbackIterations`, so response time does not reveal which emails exist.
 * `needsRehash` when the stored hash is weaker than `targetIterations`.
 */
export async function verifyPassword(
  password: string,
  stored: string | null,
  targetIterations = DEFAULT_ITERATIONS,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  const parsed = (stored && parseHash(stored)) || null;
  const p = parsed ?? { iterations: targetIterations, salt: new Uint8Array(SALT_BYTES), hash: new Uint8Array(HASH_BYTES) };
  const candidate = await derive(password, p.salt, p.iterations);
  const ok = parsed !== null && timingSafeEqual(candidate, p.hash);
  return { ok, needsRehash: ok && p.iterations < targetIterations };
}
