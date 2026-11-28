export interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
}

export async function findUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db.prepare(`SELECT id, email, display_name, password_hash FROM users WHERE email = ?`).bind(email).first<UserRow>();
}

export async function findUserById(db: D1Database, id: string): Promise<UserRow | null> {
  return db.prepare(`SELECT id, email, display_name, password_hash FROM users WHERE id = ?`).bind(id).first<UserRow>();
}

/** Returns false when the email is already taken (UNIQUE). */
export async function insertUser(
  db: D1Database,
  user: { id: string; email: string; displayName: string; passwordHash: string; now: string },
): Promise<boolean> {
  try {
    await db
      .prepare(`INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(user.id, user.email, user.displayName, user.passwordHash, user.now, user.now)
      .run();
    return true;
  } catch (err) {
    if (/UNIQUE/i.test(String(err))) return false;
    throw err;
  }
}

export async function updatePasswordHash(db: D1Database, userId: string, hash: string, now: string): Promise<void> {
  await db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).bind(hash, now, userId).run();
}

export async function updateDisplayName(db: D1Database, userId: string, displayName: string, now: string): Promise<void> {
  await db.prepare(`UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?`).bind(displayName, now, userId).run();
}

export async function deleteSessions(db: D1Database, userId: string, exceptHash?: string): Promise<void> {
  await db
    .prepare(`DELETE FROM sessions WHERE user_id = ? AND id_hash IS NOT ?`)
    .bind(userId, exceptHash ?? null)
    .run();
}

export async function deleteSession(db: D1Database, hash: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE id_hash = ?`).bind(hash).run();
}

export async function usageOf(db: D1Database, userId: string): Promise<{ bytes: number; sheets: number }> {
  const row = await db
    .prepare(`SELECT COALESCE(SUM(size_bytes), 0) AS bytes, COUNT(*) AS sheets FROM sheets WHERE owner_id = ?`)
    .bind(userId)
    .first<{ bytes: number; sheets: number }>();
  return { bytes: row?.bytes ?? 0, sheets: row?.sheets ?? 0 };
}

/** Password reset tokens (spec 0002, §5.7): one live token per user. */
export async function replaceResetToken(db: D1Database, userId: string, tokenHash: string, now: Date, minutes: number): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM password_resets WHERE user_id = ?`).bind(userId),
    db
      .prepare(`INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
      .bind(tokenHash, userId, now.toISOString(), new Date(now.getTime() + minutes * 60_000).toISOString()),
  ]);
}

/** Email of the account behind a still-valid, unused token (it is not consumed). */
export async function pendingResetEmail(db: D1Database, tokenHash: string, now: Date): Promise<string | null> {
  const row = await db
    .prepare(`SELECT u.email FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > ?`)
    .bind(tokenHash, now.toISOString())
    .first<{ email: string }>();
  return row?.email ?? null;
}

/** Uses a token: returns its user if it was valid, and removes every token of that user. */
export async function consumeResetToken(db: D1Database, tokenHash: string, now: Date): Promise<string | null> {
  const row = await db
    .prepare(`DELETE FROM password_resets WHERE token_hash = ? RETURNING user_id, expires_at`)
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: string }>();
  if (!row) return null;
  await db.prepare(`DELETE FROM password_resets WHERE user_id = ?`).bind(row.user_id).run();
  return row.expires_at > now.toISOString() ? row.user_id : null;
}
