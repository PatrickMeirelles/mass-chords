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
