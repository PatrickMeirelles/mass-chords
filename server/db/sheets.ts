import { buildSearchText, likePattern } from '../../shared/search';
import type { MassRef, Sheet, TagCount } from '../../shared/sheets';

interface SheetRow {
  id: string;
  title: string;
  r2_key: string;
  file_version: number;
  size_bytes: number;
  created_at: string;
  updated_at: string;
  tags: string; // JSON array from json_group_array
}

export interface StoredSheet extends Sheet {
  r2Key: string;
}

const SELECT_SHEET = `
  SELECT s.id, s.title, s.r2_key, s.file_version, s.size_bytes, s.created_at, s.updated_at,
         COALESCE((SELECT json_group_array(t.tag) FROM (SELECT tag FROM sheet_tags WHERE sheet_id = s.id ORDER BY tag) t), '[]') AS tags
  FROM sheets s`;

function toSheet(row: SheetRow): StoredSheet {
  return {
    id: row.id,
    title: row.title,
    tags: JSON.parse(row.tags) as string[],
    fileVersion: row.file_version,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    r2Key: row.r2_key,
  };
}

export function publicSheet({ r2Key: _r2Key, ...sheet }: StoredSheet): Sheet {
  return sheet;
}

export function r2KeyFor(ownerId: string, id: string, fileVersion: number): string {
  return `users/${ownerId}/sheets/${id}/${fileVersion}.pdf`;
}

export async function listSheets(db: D1Database, ownerId: string, filter: { q?: string; tag?: string } = {}): Promise<StoredSheet[]> {
  const pattern = likePattern(filter.q);
  const tag = filter.tag?.trim() || null;
  const { results } = await db
    .prepare(
      `${SELECT_SHEET}
       WHERE s.owner_id = ?3
         AND (?1 IS NULL OR s.search_text LIKE ?1 ESCAPE '\\')
         AND (?2 IS NULL OR EXISTS (SELECT 1 FROM sheet_tags x WHERE x.sheet_id = s.id AND x.tag = ?2))
       ORDER BY s.title`,
    )
    .bind(pattern, tag, ownerId)
    .all<SheetRow>();
  return results.map(toSheet);
}

/** Only the owner's sheets: someone else's id behaves as if it did not exist. */
export async function getSheet(db: D1Database, ownerId: string, id: string): Promise<StoredSheet | null> {
  const row = await db.prepare(`${SELECT_SHEET} WHERE s.id = ? AND s.owner_id = ?`).bind(id, ownerId).first<SheetRow>();
  return row ? toSheet(row) : null;
}

function tagInserts(db: D1Database, id: string, tags: readonly string[]) {
  return tags.map((tag) => db.prepare(`INSERT INTO sheet_tags (sheet_id, tag) VALUES (?, ?)`).bind(id, tag));
}

export async function insertSheet(
  db: D1Database,
  sheet: { id: string; ownerId: string; title: string; tags: string[]; r2Key: string; sizeBytes: number; now: string },
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO sheets (id, owner_id, title, search_text, r2_key, file_version, size_bytes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .bind(sheet.id, sheet.ownerId, sheet.title, buildSearchText(sheet.title, sheet.tags), sheet.r2Key, sheet.sizeBytes, sheet.now, sheet.now),
    ...tagInserts(db, sheet.id, sheet.tags),
  ]);
}

/** Updates title and/or tags; always recomputes `search_text`. */
export async function updateSheet(
  db: D1Database,
  current: StoredSheet,
  patch: { title?: string; tags?: string[] },
  now: string,
): Promise<void> {
  const title = patch.title ?? current.title;
  const tags = patch.tags ?? current.tags;
  await db.batch([
    db
      .prepare(`UPDATE sheets SET title = ?, search_text = ?, updated_at = ? WHERE id = ?`)
      .bind(title, buildSearchText(title, tags), now, current.id),
    ...(patch.tags
      ? [db.prepare(`DELETE FROM sheet_tags WHERE sheet_id = ?`).bind(current.id), ...tagInserts(db, current.id, tags)]
      : []),
  ]);
}

export async function massesUsingSheet(db: D1Database, sheetId: string): Promise<MassRef[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT m.id, m.name, m.date
       FROM mass_items i
       JOIN mass_sections s ON s.id = i.section_id
       JOIN masses m ON m.id = s.mass_id
       WHERE i.sheet_id = ?
       ORDER BY m.date DESC, m.name`,
    )
    .bind(sheetId)
    .all<MassRef>();
  return results;
}

export async function deleteSheetRow(db: D1Database, id: string): Promise<void> {
  await db.prepare(`DELETE FROM sheets WHERE id = ?`).bind(id).run();
}

export async function listTags(db: D1Database, ownerId: string): Promise<TagCount[]> {
  const { results } = await db
    .prepare(
      `SELECT t.tag, COUNT(*) AS count FROM sheet_tags t JOIN sheets s ON s.id = t.sheet_id
       WHERE s.owner_id = ? GROUP BY t.tag ORDER BY count DESC, t.tag`,
    )
    .bind(ownerId)
    .all<TagCount>();
  return results;
}
