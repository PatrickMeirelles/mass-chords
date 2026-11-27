import { describe, expect, it } from 'vitest';
import { hashPassword, parseHash, timingSafeEqual, verifyPassword } from './password';

describe('password hashing', () => {
  it('hashes with a random salt and verifies', async () => {
    const a = await hashPassword('Santa Cecília 22/11', 1000);
    const b = await hashPassword('Santa Cecília 22/11', 1000);
    expect(a).toMatch(/^pbkdf2-sha256\$1000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword('Santa Cecília 22/11', a, 1000)).toEqual({ ok: true, needsRehash: false });
    expect((await verifyPassword('santa cecília 22/11', a, 1000)).ok).toBe(false);
  });

  it('treats NFC and NFD spellings of the same password as equal', async () => {
    const h = await hashPassword('Cecília', 1000);
    expect((await verifyPassword('Cecília'.normalize('NFD'), h, 1000)).ok).toBe(true);
  });

  it('flags weaker hashes for rehash', async () => {
    const h = await hashPassword('x-long-password', 1000);
    expect(await verifyPassword('x-long-password', h, 5000)).toEqual({ ok: true, needsRehash: true });
  });

  it('never verifies a missing or malformed hash (e.g. the legacy user)', async () => {
    for (const stored of [null, '!', '', 'pbkdf2-sha256$abc$x$y', 'bcrypt$10$x$y', 'pbkdf2-sha256$999999999$AAAA$AAAA']) {
      expect((await verifyPassword('anything', stored, 1000)).ok).toBe(false);
    }
  });

  it('parses only well-formed hashes within the allowed iteration range', async () => {
    expect(parseHash(await hashPassword('p', 1000))).not.toBeNull();
    expect(parseHash('pbkdf2-sha256$10$AAAAAAAAAAAAAAAAAAAAAA==$AAAA')).toBeNull();
  });

  it('compares in constant time', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true);
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(false);
  });
});
