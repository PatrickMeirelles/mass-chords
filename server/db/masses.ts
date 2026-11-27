import type { MassDoc, MassSection, MassSummary, PutMassBody } from '../../shared/masses';
import { isSectionKind } from '../../shared/sections';

interface MassRow {
  id: string;
  name: string;
  date: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export async function listMasses(db: D1Database, ownerId: string): Promise<MassSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT m.id, m.name, m.date, m.version, m.updated_at AS updatedAt,
              (SELECT COUNT(*) FROM mass_items i JOIN mass_sections s ON s.id = i.section_id WHERE s.mass_id = m.id) AS itemCount
       FROM masses m
       WHERE m.owner_id = ?
       ORDER BY m.date DESC, m.name`,
    )
    .bind(ownerId)
    .all<MassSummary>();
  return results;
}

/** Only the owner's Masses: someone else's id behaves as if it did not exist. */
export async function getMassDoc(db: D1Database, ownerId: string, id: string): Promise<MassDoc | null> {
  const [massRes, sectionRes, itemRes] = await db.batch([
    db.prepare(`SELECT id, name, date, version, created_at, updated_at FROM masses WHERE id = ? AND owner_id = ?`).bind(id, ownerId),
    db.prepare(`SELECT id, kind, hidden FROM mass_sections WHERE mass_id = ? ORDER BY position`).bind(id),
    db
      .prepare(
        `SELECT i.id, i.section_id, i.sheet_id, i.song_key, i.notes, sh.title, sh.file_version
         FROM mass_items i
         JOIN mass_sections s ON s.id = i.section_id
         JOIN sheets sh ON sh.id = i.sheet_id
         WHERE s.mass_id = ?
         ORDER BY i.position`,
      )
      .bind(id),
  ]);
  const mass = (massRes!.results as MassRow[])[0];
  if (!mass) return null;

  const sections = new Map<string, MassSection>();
  for (const row of sectionRes!.results as { id: string; kind: string; hidden: number }[]) {
    if (!isSectionKind(row.kind)) continue; // unknown kinds from a future schema are skipped
    sections.set(row.id, { id: row.id, kind: row.kind, hidden: row.hidden === 1, items: [] });
  }
  type ItemRow = { id: string; section_id: string; sheet_id: string; song_key: string | null; notes: string | null; title: string; file_version: number };
  for (const row of itemRes!.results as ItemRow[]) {
    sections.get(row.section_id)?.items.push({
      id: row.id,
      sheetId: row.sheet_id,
      title: row.title,
      fileVersion: row.file_version,
      key: row.song_key,
      notes: row.notes,
    });
  }

  return {
    id: mass.id,
    name: mass.name,
    date: mass.date,
    version: mass.version,
    createdAt: mass.created_at,
    updatedAt: mass.updated_at,
    sections: [...sections.values()],
  };
}

export interface NewMass {
  id: string;
  ownerId: string;
  name: string;
  date: string;
  now: string;
  sections: { id: string; kind: string; hidden: boolean; items: { id: string; sheetId: string; key: string | null; notes: string | null }[] }[];
}

function sectionAndItemInserts(db: D1Database, massId: string, sections: NewMass['sections'], guard?: { version: number }) {
  // With a guard, every insert only runs if the Mass is at the expected (new) version,
  // so a concurrent writer that lost the version race changes nothing.
  const cond = guard ? ` WHERE (SELECT version FROM masses WHERE id = ?) = ?` : '';
  const guardArgs = guard ? [massId, guard.version] : [];
  const stmts: D1PreparedStatement[] = [];
  sections.forEach((s, sIdx) => {
    stmts.push(
      db
        .prepare(`INSERT INTO mass_sections (id, mass_id, kind, position, hidden) SELECT ?, ?, ?, ?, ?${cond}`)
        .bind(s.id, massId, s.kind, sIdx, s.hidden ? 1 : 0, ...guardArgs),
    );
    s.items.forEach((i, iIdx) => {
      stmts.push(
        db
          .prepare(`INSERT INTO mass_items (id, section_id, sheet_id, position, song_key, notes) SELECT ?, ?, ?, ?, ?, ?${cond}`)
          .bind(i.id, s.id, i.sheetId, iIdx, i.key, i.notes, ...guardArgs),
      );
    });
  });
  return stmts;
}

export async function insertMass(db: D1Database, mass: NewMass): Promise<void> {
  await db.batch([
    db
      .prepare(`INSERT INTO masses (id, owner_id, name, date, version, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)`)
      .bind(mass.id, mass.ownerId, mass.name, mass.date, mass.now, mass.now),
    ...sectionAndItemInserts(db, mass.id, mass.sections),
  ]);
}

/**
 * Replaces the whole document in one transaction (spec 0001, §7).
 * Returns false when `baseVersion` is stale (nothing is written).
 */
export async function replaceMass(db: D1Database, ownerId: string, id: string, body: PutMassBody, newId: () => string, now: string): Promise<boolean> {
  const newVersion = body.baseVersion + 1;
  const sections: NewMass['sections'] = body.sections.map((s) => ({
    id: s.id ?? newId(),
    kind: s.kind,
    hidden: s.hidden,
    items: s.items.map((i) => ({ id: i.id ?? newId(), sheetId: i.sheetId, key: i.key ?? null, notes: i.notes ?? null })),
  }));

  const [update] = await db.batch([
    db
      .prepare(`UPDATE masses SET name = ?, date = ?, version = ?, updated_at = ? WHERE id = ? AND owner_id = ? AND version = ?`)
      .bind(body.name, body.date, newVersion, now, id, ownerId, body.baseVersion),
    db
      .prepare(`DELETE FROM mass_sections WHERE mass_id = ? AND (SELECT version FROM masses WHERE id = ?) = ?`)
      .bind(id, id, newVersion),
    ...sectionAndItemInserts(db, id, sections, { version: newVersion }),
  ]);
  return (update!.meta.changes ?? 0) > 0;
}

export async function deleteMass(db: D1Database, ownerId: string, id: string): Promise<boolean> {
  const res = await db.prepare(`DELETE FROM masses WHERE id = ? AND owner_id = ?`).bind(id, ownerId).run();
  return (res.meta.changes ?? 0) > 0;
}

/** Which of `ids` are sheets owned by `ownerId`. */
export async function existingSheetIds(db: D1Database, ownerId: string, ids: readonly string[]): Promise<Set<string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Set();
  // json_each keeps this a single bound parameter regardless of list size.
  const { results } = await db
    .prepare(`SELECT id FROM sheets WHERE owner_id = ? AND id IN (SELECT value FROM json_each(?))`)
    .bind(ownerId, JSON.stringify(unique))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** Ids among `ids` already used by rows that do not belong to Mass `massId`. */
export async function foreignIds(db: D1Database, massId: string, ids: readonly string[]): Promise<string[]> {
  if (!ids.length) return [];
  const { results } = await db
    .prepare(
      `SELECT id FROM mass_sections WHERE id IN (SELECT value FROM json_each(?1)) AND mass_id != ?2
       UNION
       SELECT i.id FROM mass_items i JOIN mass_sections s ON s.id = i.section_id
       WHERE i.id IN (SELECT value FROM json_each(?1)) AND s.mass_id != ?2`,
    )
    .bind(JSON.stringify(ids), massId)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}
