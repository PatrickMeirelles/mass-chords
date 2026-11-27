import { Hono } from 'hono';
import { ERROR_CODES } from '../../shared/api';
import { QUOTA_BYTES, QUOTA_SHEETS } from '../../shared/auth';
import { usageOf } from '../db/users';
import { MAX_PDF_BYTES, sheetPatchSchema, tagsSchema, titleFromFileName, titleSchema } from '../../shared/sheets';
import {
  deleteSheetRow,
  getSheet,
  insertSheet,
  listSheets,
  listTags,
  massesUsingSheet,
  publicSheet,
  r2KeyFor,
  updateSheet,
} from '../db/sheets';
import type { AppEnv } from '../env';
import { HttpError } from '../errors';
import { checkPdf } from '../pdf';
import { parseOr422, readJson } from '../validate';

const nowIso = () => new Date().toISOString();

async function requireSheet(db: D1Database, ownerId: string, id: string) {
  const sheet = await getSheet(db, ownerId, id);
  if (!sheet) throw new HttpError(404, ERROR_CODES.NOT_FOUND, 'Cifra não encontrada.');
  return sheet;
}

export const sheetRoutes = new Hono<AppEnv>()
  .get('/sheets', async (c) => {
    const sheets = await listSheets(c.env.DB, c.get('user').id, { q: c.req.query('q'), tag: c.req.query('tag') });
    return c.json({ sheets: sheets.map(publicSheet) });
  })

  .post('/sheets', async (c) => {
    // Reject obviously oversized bodies before buffering them.
    const declared = Number(c.req.header('Content-Length') ?? 0);
    if (declared > MAX_PDF_BYTES + 64 * 1024) {
      throw new HttpError(413, ERROR_CODES.FILE_TOO_LARGE, 'O PDF passa de 10 MB.');
    }

    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      throw new HttpError(400, ERROR_CODES.VALIDATION, 'Envie o formulário como multipart/form-data.');
    }

    const file = form.get('file');
    if (!(file instanceof File)) throw new HttpError(422, ERROR_CODES.VALIDATION, 'Selecione um arquivo PDF.');

    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = checkPdf(file, bytes.subarray(0, 5));
    if (!check.ok) {
      if (check.reason === 'too_large') throw new HttpError(413, ERROR_CODES.FILE_TOO_LARGE, 'O PDF passa de 10 MB.');
      if (check.reason === 'empty') throw new HttpError(422, ERROR_CODES.VALIDATION, 'O arquivo está vazio.');
      throw new HttpError(415, ERROR_CODES.NOT_A_PDF, 'O arquivo não é um PDF.');
    }

    const rawTitle = form.get('title');
    const title = parseOr422(titleSchema, typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle : titleFromFileName(file.name));
    const tags = parseOr422(
      tagsSchema,
      form.getAll('tags').filter((t): t is string => typeof t === 'string'),
    );

    const ownerId = c.get('user').id;
    const usage = await usageOf(c.env.DB, ownerId);
    if (usage.sheets >= QUOTA_SHEETS || usage.bytes + bytes.byteLength > QUOTA_BYTES) {
      throw new HttpError(413, ERROR_CODES.QUOTA_EXCEEDED, 'Seu espaço de cifras está cheio.');
    }

    const id = crypto.randomUUID();
    const r2Key = r2KeyFor(ownerId, id, 1);
    await c.env.SHEETS.put(r2Key, bytes, {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: { sheetId: id, ownerId, originalName: file.name.slice(0, 200) },
    });
    try {
      await insertSheet(c.env.DB, { id, ownerId, title, tags, r2Key, sizeBytes: bytes.byteLength, now: nowIso() });
    } catch (err) {
      await c.env.SHEETS.delete(r2Key); // don't leave orphaned bytes behind
      throw err;
    }

    return c.json(publicSheet(await requireSheet(c.env.DB, ownerId, id)), 201);
  })

  .get('/sheets/:id', async (c) => c.json(publicSheet(await requireSheet(c.env.DB, c.get('user').id, c.req.param('id')))))

  .patch('/sheets/:id', async (c) => {
    const patch = parseOr422(sheetPatchSchema, await readJson(c.req));
    const current = await requireSheet(c.env.DB, c.get('user').id, c.req.param('id'));
    await updateSheet(c.env.DB, current, patch, nowIso());
    return c.json(publicSheet(await requireSheet(c.env.DB, c.get('user').id, current.id)));
  })

  .delete('/sheets/:id', async (c) => {
    const sheet = await requireSheet(c.env.DB, c.get('user').id, c.req.param('id'));
    const inUse = () => massesUsingSheet(c.env.DB, sheet.id);
    const sheetInUse = async (masses: Awaited<ReturnType<typeof inUse>>) =>
      c.json(
        {
          error: { code: ERROR_CODES.SHEET_IN_USE, message: 'Esta cifra está em uma ou mais Missas.' },
          masses,
        },
        409,
      );

    const masses = await inUse();
    if (masses.length) return sheetInUse(masses);
    try {
      await deleteSheetRow(c.env.DB, sheet.id);
    } catch (err) {
      // Added to a Mass between the check and the delete: the FK (RESTRICT) refused it.
      if (/FOREIGN KEY/i.test(String(err))) return sheetInUse(await inUse());
      throw err;
    }
    await c.env.SHEETS.delete(sheet.r2Key);
    return c.body(null, 204);
  })

  .get('/sheets/:id/file', async (c) => {
    const sheet = await requireSheet(c.env.DB, c.get('user').id, c.req.param('id'));
    const v = c.req.query('v');
    const versioned = v !== undefined;
    if (versioned && v !== String(sheet.fileVersion)) {
      // Never serve other bytes under an immutable, versioned URL.
      throw new HttpError(404, ERROR_CODES.NOT_FOUND, 'Versão do arquivo não encontrada.');
    }

    const etag = `"${sheet.id}-${sheet.fileVersion}"`;
    const headers = new Headers({
      'Content-Type': 'application/pdf',
      ETag: etag,
      'Cache-Control': versioned ? 'private, max-age=31536000, immutable' : 'private, no-cache',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(sheet.title)}.pdf`,
      'X-Content-Type-Options': 'nosniff',
    });

    if (c.req.header('If-None-Match') === etag) return new Response(null, { status: 304, headers });

    const object = await c.env.SHEETS.get(sheet.r2Key);
    if (!object) throw new HttpError(404, ERROR_CODES.NOT_FOUND, 'Arquivo não encontrado.');
    headers.set('Content-Length', String(object.size));
    return new Response(object.body, { status: 200, headers });
  })

  .get('/tags', async (c) => c.json({ tags: await listTags(c.env.DB, c.get('user').id) }));
