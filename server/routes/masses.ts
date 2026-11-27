import { Hono } from 'hono';
import { ERROR_CODES } from '../../shared/api';
import { createMassSchema, duplicateMassSchema, putMassSchema } from '../../shared/masses';
import { SECTIONS } from '../../shared/sections';
import { duplicateName } from '../../shared/setlist';
import { deleteMass, existingSheetIds, foreignIds, getMassDoc, insertMass, listMasses, replaceMass } from '../db/masses';
import type { AppEnv } from '../env';
import { HttpError } from '../errors';
import { parseOr422, readJson } from '../validate';

const nowIso = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

async function requireMass(db: D1Database, ownerId: string, id: string) {
  const mass = await getMassDoc(db, ownerId, id);
  if (!mass) throw new HttpError(404, ERROR_CODES.NOT_FOUND, 'Missa não encontrada.');
  return mass;
}

export const massRoutes = new Hono<AppEnv>()
  .get('/masses', async (c) => c.json({ masses: await listMasses(c.env.DB, c.get('user').id) }))

  .post('/masses', async (c) => {
    const { name, date } = parseOr422(createMassSchema, await readJson(c.req));
    const id = newId();
    const ownerId = c.get('user').id;
    await insertMass(c.env.DB, {
      id,
      ownerId,
      name,
      date,
      now: nowIso(),
      sections: SECTIONS.map((s) => ({ id: newId(), kind: s.kind, hidden: false, items: [] })),
    });
    return c.json(await requireMass(c.env.DB, ownerId, id), 201);
  })

  .get('/masses/:id', async (c) => c.json(await requireMass(c.env.DB, c.get('user').id, c.req.param('id'))))

  .put('/masses/:id', async (c) => {
    const body = parseOr422(putMassSchema, await readJson(c.req));
    const id = c.req.param('id');
    const ownerId = c.get('user').id;
    const current = await requireMass(c.env.DB, ownerId, id);

    const conflict = async () =>
      c.json(
        {
          error: { code: ERROR_CODES.VERSION_CONFLICT, message: 'Esta Missa foi alterada em outro aparelho.' },
          mass: await requireMass(c.env.DB, ownerId, id),
        },
        409,
      );
    if (body.baseVersion !== current.version) return conflict();

    const sheetIds = body.sections.flatMap((s) => s.items.map((i) => i.sheetId));
    const known = await existingSheetIds(c.env.DB, ownerId, sheetIds);
    if (sheetIds.some((sid) => !known.has(sid))) {
      throw new HttpError(422, ERROR_CODES.UNKNOWN_SHEET, 'Uma das cifras não existe mais na biblioteca.');
    }

    const clientIds = body.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]).filter((x): x is string => !!x);
    if ((await foreignIds(c.env.DB, id, clientIds)).length) {
      throw new HttpError(422, ERROR_CODES.VALIDATION, 'Id pertence a outra Missa.');
    }

    let saved: boolean;
    try {
      saved = await replaceMass(c.env.DB, ownerId, id, body, newId, nowIso());
    } catch (err) {
      // A sheet deleted between the check and the write trips the FK.
      if (/FOREIGN KEY|OWNER_MISMATCH/i.test(String(err))) {
        throw new HttpError(422, ERROR_CODES.UNKNOWN_SHEET, 'Uma das cifras não existe mais na biblioteca.');
      }
      throw err;
    }
    if (!saved) return conflict();
    return c.json(await requireMass(c.env.DB, ownerId, id));
  })

  .post('/masses/:id/duplicate', async (c) => {
    const raw = c.req.header('Content-Length') === '0' ? {} : await readJson(c.req).catch(() => ({}));
    const input = parseOr422(duplicateMassSchema, raw ?? {});
    const ownerId = c.get('user').id;
    const source = await requireMass(c.env.DB, ownerId, c.req.param('id'));
    const id = newId();
    await insertMass(c.env.DB, {
      id,
      ownerId,
      name: input.name ?? duplicateName(source.name),
      date: input.date ?? source.date,
      now: nowIso(),
      sections: source.sections.map((s) => ({
        id: newId(),
        kind: s.kind,
        hidden: s.hidden,
        items: s.items.map((i) => ({ id: newId(), sheetId: i.sheetId, key: i.key, notes: i.notes })),
      })),
    });
    return c.json(await requireMass(c.env.DB, ownerId, id), 201);
  })

  .delete('/masses/:id', async (c) => {
    if (!(await deleteMass(c.env.DB, c.get('user').id, c.req.param('id')))) {
      throw new HttpError(404, ERROR_CODES.NOT_FOUND, 'Missa não encontrada.');
    }
    return c.body(null, 204);
  });
