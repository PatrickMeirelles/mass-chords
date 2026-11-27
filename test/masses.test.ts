import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MassDoc, MassSummary } from '../shared/masses';
import { SECTION_KINDS } from '../shared/sections';
import { addItem, moveItem, moveSection, setSectionHidden, toEditable, toPutBody, updateItem } from '../shared/setlist';
import type { Sheet } from '../shared/sheets';
import { caller, createUser, resetDb, uploadForm, type TestUser } from './helpers';

let owner: TestUser;
const call = (path: string, init?: RequestInit) => caller(owner)(path, init);
const send = (path: string, method: string, body: unknown) =>
  call(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;
const uuid = () => crypto.randomUUID();

async function createSheet(title: string): Promise<Sheet> {
  const res = await call('/api/sheets', { method: 'POST', body: uploadForm({ title }) });
  return (await res.json()) as Sheet;
}

async function createMass(name = 'Advento I', date = '2026-11-29'): Promise<MassDoc> {
  const res = await send('/api/masses', 'POST', { name, date });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json()) as MassDoc;
}

async function put(doc: MassDoc, edit: (m: ReturnType<typeof toEditable>) => ReturnType<typeof toEditable>) {
  return send(`/api/masses/${doc.id}`, 'PUT', toPutBody(edit(toEditable(doc)), doc.version));
}

beforeEach(async () => {
  await resetDb();
  owner = await createUser('owner@example.com');
});

describe('POST /api/masses', () => {
  it('creates a Mass with the 11 default sections', async () => {
    const doc = await createMass('  1º Domingo   do Advento ');
    expect(doc).toMatchObject({ name: '1º Domingo do Advento', date: '2026-11-29', version: 1 });
    expect(doc.sections.map((s) => s.kind)).toEqual(SECTION_KINDS);
    expect(doc.sections.every((s) => !s.hidden && s.items.length === 0)).toBe(true);
  });

  it('validates name and date', async () => {
    expect((await send('/api/masses', 'POST', { name: '', date: '2026-11-29' })).status).toBe(422);
    expect((await send('/api/masses', 'POST', { name: 'X', date: '29/11/2026' })).status).toBe(422);
    expect((await send('/api/masses', 'POST', { name: 'X', date: '2026-13-01' })).status).toBe(422);
  });
});

describe('GET /api/masses', () => {
  it('lists by date desc with item counts', async () => {
    const s = await createSheet('Santo');
    const a = await createMass('A', '2026-11-29');
    await createMass('B', '2026-12-25');
    await put(a, (m) => addItem(addItem(m, 'sanctus', s, uuid), 'final', s, uuid));

    const res = await call('/api/masses');
    const { masses } = (await res.json()) as { masses: MassSummary[] };
    expect(masses.map((m) => [m.name, m.itemCount, m.version])).toEqual([
      ['B', 0, 1],
      ['A', 2, 2],
    ]);
  });
});

describe('GET /api/masses/:id', () => {
  it('returns the document or 404', async () => {
    const doc = await createMass();
    expect(await (await call(`/api/masses/${doc.id}`)).json()).toEqual(doc);
    expect((await call(`/api/masses/${uuid()}`)).status).toBe(404);
  });
});

describe('PUT /api/masses/:id', () => {
  it('persists section order, hidden flags, item order, keys and notes exactly', async () => {
    const [a, b, c] = [await createSheet('A'), await createSheet('B'), await createSheet('C')];
    const doc = await createMass();
    const res = await put(doc, (m) => {
      m = addItem(m, 'communion', a, uuid);
      m = addItem(m, 'communion', b, uuid);
      m = addItem(m, 'communion', c, uuid);
      m = moveItem(m, 'communion', m.sections.find((s) => s.kind === 'communion')!.items[2]!.id, -1); // A C B
      m = updateItem(m, 'communion', m.sections.find((s) => s.kind === 'communion')!.items[0]!.id, { key: 'Am', notes: 'Capo 2' });
      m = moveSection(m, 'gloria', -1);
      m = setSectionHidden(m, 'penitential_act', true);
      return { ...m, name: 'Renomeada', date: '2026-12-06' };
    });
    expect(res.status, await res.clone().text()).toBe(200);
    const saved = (await res.json()) as MassDoc;

    expect(saved).toMatchObject({ name: 'Renomeada', date: '2026-12-06', version: 2 });
    expect(saved.sections.map((s) => s.kind).slice(0, 3)).toEqual(['entrance', 'gloria', 'penitential_act']);
    expect(saved.sections.find((s) => s.kind === 'penitential_act')!.hidden).toBe(true);
    const communion = saved.sections.find((s) => s.kind === 'communion')!;
    expect(communion.items.map((i) => [i.title, i.key, i.notes])).toEqual([
      ['A', 'Am', 'Capo 2'],
      ['C', null, null],
      ['B', null, null],
    ]);
    expect(communion.items.every((i) => i.fileVersion === 1)).toBe(true);

    // Round-trip: GET returns the same document.
    expect(await (await call(`/api/masses/${doc.id}`)).json()).toEqual(saved);
  });

  it('keeps client-provided ids stable across saves', async () => {
    const s = await createSheet('S');
    const doc = await createMass();
    const itemId = uuid();
    const first = (await (await put(doc, (m) => addItem(m, 'entrance', s, () => itemId))).json()) as MassDoc;
    expect(first.sections[0]!.items[0]!.id).toBe(itemId);
    expect(first.sections.map((x) => x.id)).toEqual(doc.sections.map((x) => x.id));

    const second = (await (await put(first, (m) => updateItem(m, 'entrance', itemId, { key: 'D' }))).json()) as MassDoc;
    expect(second.sections[0]!.items[0]).toMatchObject({ id: itemId, key: 'D' });
  });

  it('generates ids when omitted', async () => {
    const s = await createSheet('S');
    const doc = await createMass();
    const res = await send(`/api/masses/${doc.id}`, 'PUT', {
      baseVersion: 1,
      name: doc.name,
      date: doc.date,
      sections: [{ kind: 'final', hidden: false, items: [{ sheetId: s.id }] }],
    });
    const saved = (await res.json()) as MassDoc;
    expect(saved.sections).toHaveLength(1);
    expect(saved.sections[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.sections[0]!.items[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns 409 with the current document when baseVersion is stale', async () => {
    const s = await createSheet('S');
    const doc = await createMass();
    expect((await put(doc, (m) => addItem(m, 'entrance', s, uuid))).status).toBe(200);

    const stale = await put(doc, (m) => ({ ...m, name: 'Outro aparelho' }));
    expect(stale.status).toBe(409);
    const body = (await stale.json()) as { error: { code: string }; mass: MassDoc };
    expect(body.error.code).toBe('VERSION_CONFLICT');
    expect(body.mass.version).toBe(2);
    expect(body.mass.sections[0]!.items).toHaveLength(1);
    expect(body.mass.name).toBe('Advento I');
  });

  it('writes nothing when the version check fails at write time', async () => {
    const doc = await createMass();
    // Simulate another writer bumping the version after our read.
    await env.DB.prepare('UPDATE masses SET version = 5 WHERE id = ?').bind(doc.id).run();
    const { replaceMass } = await import('../server/db/masses');
    const ok = await replaceMass(env.DB, owner.id, doc.id, { baseVersion: 1, name: 'X', date: doc.date, sections: [] }, uuid, new Date().toISOString());
    expect(ok).toBe(false);
    const after = (await (await call(`/api/masses/${doc.id}`)).json()) as MassDoc;
    expect(after.sections).toHaveLength(11);
    expect(after.name).toBe('Advento I');
  });

  it('rejects unknown sheets, duplicate kinds and unknown kinds with 422', async () => {
    const doc = await createMass();
    const unknownSheet = await put(doc, (m) => addItem(m, 'entrance', { id: 'missing', title: '?', fileVersion: 1 }, uuid));
    expect(unknownSheet.status).toBe(422);
    expect(await errorCode(unknownSheet)).toBe('UNKNOWN_SHEET');

    const body = toPutBody(toEditable(doc), 1);
    body.sections[1] = { ...body.sections[1]!, kind: 'entrance' };
    expect((await send(`/api/masses/${doc.id}`, 'PUT', body)).status).toBe(422);

    const unknownKind = { ...toPutBody(toEditable(doc), 1) } as { sections: { kind: string }[] };
    unknownKind.sections[0]!.kind = 'homily';
    expect((await send(`/api/masses/${doc.id}`, 'PUT', unknownKind)).status).toBe(422);
  });

  it('rejects ids that belong to another Mass', async () => {
    const a = await createMass('A');
    const b = await createMass('B');
    const body = toPutBody(toEditable(b), 1);
    body.sections[0]!.id = a.sections[0]!.id;
    const res = await send(`/api/masses/${b.id}`, 'PUT', body);
    expect(res.status).toBe(422);
    expect((await (await call(`/api/masses/${a.id}`)).json()) as MassDoc).toEqual(a);
  });

  it('404s for unknown Masses and 400s for bad JSON', async () => {
    const doc = await createMass();
    expect((await send(`/api/masses/${uuid()}`, 'PUT', toPutBody(toEditable(doc), 1))).status).toBe(404);
    expect((await call(`/api/masses/${doc.id}`, { method: 'PUT', body: '{' })).status).toBe(400);
  });

  it('makes the sheet undeletable while used, and deletable after removal', async () => {
    const s = await createSheet('S');
    const doc = await createMass();
    const saved = (await (await put(doc, (m) => addItem(m, 'entrance', s, uuid))).json()) as MassDoc;
    expect((await call(`/api/sheets/${s.id}`, { method: 'DELETE' })).status).toBe(409);

    await put(saved, (m) => ({ ...m, sections: m.sections.map((x) => ({ ...x, items: [] })) }));
    expect((await call(`/api/sheets/${s.id}`, { method: 'DELETE' })).status).toBe(204);
  });
});

describe('POST /api/masses/:id/duplicate', () => {
  it('copies order, hidden flags, items, keys and notes with new ids', async () => {
    const s = await createSheet('S');
    const doc = await createMass('Natal', '2026-12-25');
    const saved = (await (
      await put(doc, (m) => {
        m = addItem(m, 'communion', s, uuid);
        m = updateItem(m, 'communion', m.sections.find((x) => x.kind === 'communion')!.items[0]!.id, { key: 'C', notes: 'lento' });
        m = moveSection(m, 'final', -1);
        return setSectionHidden(m, 'gloria', true);
      })
    ).json()) as MassDoc;

    const res = await call(`/api/masses/${doc.id}/duplicate`, { method: 'POST' });
    expect(res.status).toBe(201);
    const copy = (await res.json()) as MassDoc;
    expect(copy).toMatchObject({ name: 'Cópia de Natal', date: '2026-12-25', version: 1 });
    expect(copy.id).not.toBe(doc.id);

    const shape = (d: MassDoc) => d.sections.map((x) => [x.kind, x.hidden, x.items.map((i) => [i.sheetId, i.key, i.notes])]);
    expect(shape(copy)).toEqual(shape(saved));
    const ids = (d: MassDoc) => d.sections.flatMap((x) => [x.id, ...x.items.map((i) => i.id)]);
    expect(ids(copy).some((id) => ids(saved).includes(id))).toBe(false);
  });

  it('accepts a new name and date', async () => {
    const doc = await createMass();
    const res = await send(`/api/masses/${doc.id}/duplicate`, 'POST', { name: '2º Domingo', date: '2026-12-06' });
    expect(await res.json()).toMatchObject({ name: '2º Domingo', date: '2026-12-06' });
    expect((await send(`/api/masses/${doc.id}/duplicate`, 'POST', { date: 'amanhã' })).status).toBe(422);
    expect((await call(`/api/masses/${uuid()}/duplicate`, { method: 'POST' })).status).toBe(404);
  });
});

describe('DELETE /api/masses/:id', () => {
  it('deletes the Mass and cascades to sections and items', async () => {
    const s = await createSheet('S');
    const doc = await createMass();
    await put(doc, (m) => addItem(m, 'entrance', s, uuid));
    expect((await call(`/api/masses/${doc.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await call(`/api/masses/${doc.id}`)).status).toBe(404);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM mass_sections').first('n')).toBe(0);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM mass_items').first('n')).toBe(0);
    expect((await call(`/api/masses/${doc.id}`, { method: 'DELETE' })).status).toBe(404);
  });
});
