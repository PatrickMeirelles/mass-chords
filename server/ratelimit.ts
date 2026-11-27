/** Sliding-window attempt counting in D1 (spec 0002, §5.4). */
export interface Limit {
  key: string;
  max: number;
  windowMs: number;
}

const MIN = 60 * 1000;
const LONGEST_WINDOW = 60 * MIN;

export async function isLimited(db: D1Database, limits: readonly Limit[], now = Date.now()): Promise<boolean> {
  if (!limits.length) return false;
  const res = await db.batch(
    limits.map((l) =>
      db
        .prepare(`SELECT COUNT(*) AS n FROM auth_attempts WHERE key = ? AND at > ?`)
        .bind(l.key, new Date(now - l.windowMs).toISOString()),
    ),
  );
  return res.some((r, i) => ((r.results[0] as { n: number } | undefined)?.n ?? 0) >= limits[i]!.max);
}

export async function recordAttempt(db: D1Database, keys: readonly string[], now = Date.now()): Promise<void> {
  const at = new Date(now).toISOString();
  await db.batch([
    ...keys.map((k) => db.prepare(`INSERT INTO auth_attempts (key, at) VALUES (?, ?)`).bind(k, at)),
    // Opportunistic cleanup: nothing older than the longest window matters.
    db.prepare(`DELETE FROM auth_attempts WHERE at < ?`).bind(new Date(now - LONGEST_WINDOW).toISOString()),
  ]);
}

export async function clearAttempts(db: D1Database, key: string): Promise<void> {
  await db.prepare(`DELETE FROM auth_attempts WHERE key = ?`).bind(key).run();
}

export const loginLimits = (email: string, ip: string): Limit[] => [
  { key: `login-email:${email}`, max: 10, windowMs: 15 * MIN },
  { key: `login-ip:${ip}`, max: 30, windowMs: 15 * MIN },
];

export const signupLimits = (ip: string): Limit[] => [{ key: `signup-ip:${ip}`, max: 5, windowMs: 60 * MIN }];

export const forgotLimits = (email: string, ip: string): Limit[] => [
  { key: `forgot-email:${email}`, max: 3, windowMs: 60 * MIN },
  { key: `forgot-ip:${ip}`, max: 10, windowMs: 60 * MIN },
];
