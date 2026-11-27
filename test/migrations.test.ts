import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

const now = '2026-11-27T12:00:00.000Z';

async function insertSheet(id: string) {
  await env.DB.prepare(
    `INSERT INTO sheets (id, title, search_text, r2_key, size_bytes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, 'Glória a Deus', 'gloria a deus', `sheets/${id}/1.pdf`, 1234, now, now)
    .run();
}

async function insertMass(id: string) {
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO masses (id, name, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`).bind(
      id,
      '1º Domingo do Advento',
      '2026-11-29',
      now,
      now,
    ),
    env.DB.prepare(`INSERT INTO mass_sections (id, mass_id, kind, position) VALUES (?, ?, ?, ?)`).bind(
      `${id}-s1`,
      id,
      'gloria',
      0,
    ),
  ]);
}

const count = async (table: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

describe('migrations 0001–0003', () => {
  it('creates all tables and indexes', async () => {
    const { results } = await env.DB.prepare(
      `SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name`,
    ).all<{ type: string; name: string }>();
    expect(results.map((r) => r.name)).toEqual([
      'auth_attempts',
      'idx_auth_attempts_key_at',
      'idx_mass_items_sheet',
      'idx_masses_date',
      'idx_masses_owner_date',
      'idx_password_resets_user',
      'idx_sessions_user',
      'idx_sheet_tags_tag',
      'idx_sheets_owner_title',
      'mass_items',
      'mass_sections',
      'masses',
      'password_resets',
      'sessions',
      'sheet_tags',
      'sheets',
      'users',
    ]);
  });

  it('applies defaults', async () => {
    await insertSheet('s-defaults');
    await insertMass('m-defaults');
    const sheet = await env.DB.prepare(`SELECT file_version FROM sheets WHERE id = ?`).bind('s-defaults').first();
    const mass = await env.DB.prepare(`SELECT version FROM masses WHERE id = ?`).bind('m-defaults').first();
    const section = await env.DB.prepare(`SELECT hidden FROM mass_sections WHERE mass_id = ?`).bind('m-defaults').first();
    expect(sheet).toEqual({ file_version: 1 });
    expect(mass).toEqual({ version: 1 });
    expect(section).toEqual({ hidden: 0 });
  });

  it('enforces one section of each kind per Mass', async () => {
    await insertMass('m-unique');
    await expect(
      env.DB.prepare(`INSERT INTO mass_sections (id, mass_id, kind, position) VALUES ('x', 'm-unique', 'gloria', 1)`).run(),
    ).rejects.toThrow(/UNIQUE/);
  });

  it('refuses deleting a sheet referenced by a Mass item (RESTRICT)', async () => {
    await insertSheet('s-used');
    await insertMass('m-used');
    await env.DB.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('i1', 'm-used-s1', 's-used', 0)`).run();
    await expect(env.DB.prepare(`DELETE FROM sheets WHERE id = 's-used'`).run()).rejects.toThrow(/FOREIGN KEY/);
  });

  it('cascades Mass deletion to sections and items, and sheet deletion to tags', async () => {
    await insertSheet('s-cascade');
    await insertMass('m-cascade');
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('i2', 'm-cascade-s1', 's-cascade', 0)`),
      env.DB.prepare(`INSERT INTO sheet_tags (sheet_id, tag) VALUES ('s-cascade', 'glória')`),
    ]);

    await env.DB.prepare(`DELETE FROM masses WHERE id = 'm-cascade'`).run();
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM mass_sections WHERE mass_id = 'm-cascade'`).first('n')).toBe(0);
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM mass_items WHERE id = 'i2'`).first('n')).toBe(0);

    await env.DB.prepare(`DELETE FROM sheets WHERE id = 's-cascade'`).run();
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM sheet_tags WHERE sheet_id = 's-cascade'`).first('n')).toBe(0);
  });

  it('rejects items pointing to unknown sheets', async () => {
    await insertMass('m-fk');
    await expect(
      env.DB.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('i3', 'm-fk-s1', 'nope', 0)`).run(),
    ).rejects.toThrow(/OWNER_MISMATCH|FOREIGN KEY/);
  });

  it('records the applied migrations', async () => {
    expect(await count('d1_migrations')).toBe(3);
  });
});

describe('migration 0002 (accounts)', () => {
  const addUser = (id: string) =>
    env.DB.prepare(`INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at) VALUES (?, ?, 'X', '!', ?, ?)`)
      .bind(id, `${id}@example.com`, now, now)
      .run();

  it('gives rows without an owner to the non-loggable legacy user', async () => {
    await insertSheet('s-legacy');
    expect(await env.DB.prepare(`SELECT owner_id FROM sheets WHERE id = 's-legacy'`).first('owner_id')).toBe('legacy');
    expect(await env.DB.prepare(`SELECT password_hash FROM users WHERE id = 'legacy'`).first('password_hash')).toBe('!');
  });

  it('refuses rows owned by unknown users', async () => {
    await expect(
      env.DB.prepare(`INSERT INTO masses (id, owner_id, name, date, created_at, updated_at) VALUES ('m-x', 'ghost', 'X', '2026-11-29', ?, ?)`)
        .bind(now, now)
        .run(),
    ).rejects.toThrow(/UNKNOWN_OWNER/);
  });

  it('refuses a Mass item that points to another user\'s sheet', async () => {
    await addUser('u-a');
    await env.DB.prepare(`INSERT INTO sheets (id, owner_id, title, search_text, r2_key, size_bytes, created_at, updated_at) VALUES ('s-a', 'u-a', 'A', 'a', 'k-a', 1, ?, ?)`)
      .bind(now, now)
      .run();
    await insertMass('m-legacy'); // owned by legacy
    await expect(
      env.DB.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('i-x', 'm-legacy-s1', 's-a', 0)`).run(),
    ).rejects.toThrow(/OWNER_MISMATCH/);
  });

  it('deleting a user deletes their sessions, Masses and sheets', async () => {
    await addUser('u-del');
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at) VALUES ('h', 'u-del', ?, ?, ?)`).bind(now, now, now),
      env.DB.prepare(`INSERT INTO sheets (id, owner_id, title, search_text, r2_key, size_bytes, created_at, updated_at) VALUES ('s-del', 'u-del', 'A', 'a', 'k-del', 1, ?, ?)`).bind(now, now),
      env.DB.prepare(`INSERT INTO masses (id, owner_id, name, date, created_at, updated_at) VALUES ('m-del', 'u-del', 'X', '2026-11-29', ?, ?)`).bind(now, now),
      env.DB.prepare(`INSERT INTO mass_sections (id, mass_id, kind, position) VALUES ('m-del-s', 'm-del', 'entrance', 0)`),
      env.DB.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('i-del', 'm-del-s', 's-del', 0)`),
    ]);
    await env.DB.prepare(`DELETE FROM users WHERE id = 'u-del'`).run();
    for (const [table, col] of [['sessions', 'user_id'], ['sheets', 'owner_id'], ['masses', 'owner_id']] as const) {
      expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = 'u-del'`).first('n')).toBe(0);
    }
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM mass_items WHERE id = 'i-del'`).first('n')).toBe(0);
  });

  it('upgrades a database that already has 0001 data without losing anything', async () => {
    const db = env.DB_UPGRADE;
    const [m1, m2] = env.TEST_MIGRATIONS;
    await applyD1Migrations(db, [m1!]);
    await db.batch([
      db.prepare(`INSERT INTO sheets (id, title, search_text, r2_key, size_bytes, created_at, updated_at) VALUES ('s1', 'Glória', 'gloria', 'sheets/s1/1.pdf', 10, ?, ?)`).bind(now, now),
      db.prepare(`INSERT INTO masses (id, name, date, created_at, updated_at) VALUES ('m1', 'Advento', '2026-11-29', ?, ?)`).bind(now, now),
      db.prepare(`INSERT INTO mass_sections (id, mass_id, kind, position) VALUES ('m1-s', 'm1', 'gloria', 0)`),
      db.prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES ('m1-i', 'm1-s', 's1', 0)`),
    ]);
    await applyD1Migrations(db, [m1!, m2!]);
    expect(await db.prepare(`SELECT owner_id FROM sheets WHERE id = 's1'`).first('owner_id')).toBe('legacy');
    expect(await db.prepare(`SELECT owner_id FROM masses WHERE id = 'm1'`).first('owner_id')).toBe('legacy');
    expect(await db.prepare(`SELECT COUNT(*) AS n FROM mass_items`).first('n')).toBe(1);
    expect(await db.prepare(`SELECT COUNT(*) AS n FROM mass_sections`).first('n')).toBe(1);
  });
});
