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

describe('migration 0001', () => {
  it('creates all tables and indexes', async () => {
    const { results } = await env.DB.prepare(
      `SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name`,
    ).all<{ type: string; name: string }>();
    expect(results.map((r) => r.name)).toEqual([
      'idx_mass_items_sheet',
      'idx_masses_date',
      'idx_sheet_tags_tag',
      'mass_items',
      'mass_sections',
      'masses',
      'sheet_tags',
      'sheets',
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
    ).rejects.toThrow(/FOREIGN KEY/);
  });

  it('records the applied migration', async () => {
    expect(await count('d1_migrations')).toBe(1);
  });
});
