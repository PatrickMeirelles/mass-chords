/** Two users must never see or touch each other's data (spec 0002, §5.5). */
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MassDoc, MassSummary } from '../shared/masses';
import { toEditable, toPutBody, addItem } from '../shared/setlist';
import type { Sheet } from '../shared/sheets';
import { caller, createUser, errorCode, jsonInit, resetDb, uploadForm, type TestUser } from './helpers';

let alice: TestUser;
let bob: TestUser;
let aliceSheet: Sheet;
let aliceMass: MassDoc;

const as = (u: TestUser) => caller(u);

beforeEach(async () => {
  await resetDb();
  alice = await createUser('alice@example.com');
  bob = await createUser('bob@example.com');
  aliceSheet = (await (await as(alice)('/api/sheets', { method: 'POST', body: uploadForm({ title: 'Glória da Alice', tags: ['glória'] }) })).json()) as Sheet;
  const created = (await (await as(alice)('/api/masses', jsonInit({ name: 'Missa da Alice', date: '2026-11-29' }))).json()) as MassDoc;
  const editable = addItem(toEditable(created), created.sections[0]!.kind, { id: aliceSheet.id, title: aliceSheet.title, fileVersion: 1 }, () => crypto.randomUUID());
  const put = await as(alice)(`/api/masses/${created.id}`, jsonInit(toPutBody(editable, created.version), 'PUT'));
  expect(put.status, await put.clone().text()).toBe(200);
  aliceMass = (await put.json()) as MassDoc;
  expect(aliceMass.sections[0]!.items).toHaveLength(1);
});

describe('lists only show your own data', () => {
  it('sheets, tags and Masses', async () => {
    const sheets = ((await (await as(bob)('/api/sheets')).json()) as { sheets: Sheet[] }).sheets;
    const tags = ((await (await as(bob)('/api/tags')).json()) as { tags: unknown[] }).tags;
    const masses = ((await (await as(bob)('/api/masses')).json()) as { masses: MassSummary[] }).masses;
    expect(sheets).toEqual([]);
    expect(tags).toEqual([]);
    expect(masses).toEqual([]);

    expect(((await (await as(alice)('/api/sheets')).json()) as { sheets: Sheet[] }).sheets).toHaveLength(1);
    expect(((await (await as(bob)('/api/sheets?q=gloria')).json()) as { sheets: Sheet[] }).sheets).toEqual([]);
  });

  it('usage counts only your files', async () => {
    const me = async (u: TestUser) => (await (await as(u)('/api/me')).json()) as { usage: { sheets: number; bytes: number } };
    expect((await me(alice)).usage.sheets).toBe(1);
    expect((await me(bob)).usage).toEqual({ sheets: 0, bytes: 0 });
  });
});

describe("someone else's ids answer 404, and nothing changes", () => {
  it('sheet routes', async () => {
    const id = aliceSheet.id;
    const attempts: [string, RequestInit][] = [
      [`/api/sheets/${id}`, {}],
      [`/api/sheets/${id}/file`, {}],
      [`/api/sheets/${id}/file?v=1`, {}],
      [`/api/sheets/${id}`, jsonInit({ title: 'Roubada' }, 'PATCH')],
      [`/api/sheets/${id}`, { method: 'DELETE' }],
    ];
    for (const [path, init] of attempts) {
      const res = await as(bob)(path, init);
      expect(res.status, `${init.method ?? 'GET'} ${path}`).toBe(404);
      expect(await errorCode(res)).toBe('NOT_FOUND');
    }
    const still = (await (await as(alice)(`/api/sheets/${id}`)).json()) as Sheet;
    expect(still.title).toBe('Glória da Alice');
    expect((await as(alice)(`/api/sheets/${id}/file?v=1`)).status).toBe(200);
  });

  it('Mass routes', async () => {
    const id = aliceMass.id;
    const attempts: [string, RequestInit][] = [
      [`/api/masses/${id}`, {}],
      [`/api/masses/${id}`, jsonInit({ ...toPutBody(toEditable(aliceMass), aliceMass.version), name: 'Roubada' }, 'PUT')],
      [`/api/masses/${id}/duplicate`, { method: 'POST' }],
      [`/api/masses/${id}`, { method: 'DELETE' }],
    ];
    for (const [path, init] of attempts) {
      const res = await as(bob)(path, init);
      expect(res.status, `${init.method ?? 'GET'} ${path}`).toBe(404);
    }
    const still = (await (await as(alice)(`/api/masses/${id}`)).json()) as MassDoc;
    expect(still).toMatchObject({ name: 'Missa da Alice', version: aliceMass.version });
    expect(((await (await as(bob)('/api/masses')).json()) as { masses: unknown[] }).masses).toEqual([]);
  });
});

describe('cross-user references are refused', () => {
  it("Bob cannot put Alice's sheet in his Mass", async () => {
    const created = (await (await as(bob)('/api/masses', jsonInit({ name: 'Missa do Bob', date: '2026-11-29' }))).json()) as MassDoc;
    const editable = addItem(toEditable(created), created.sections[0]!.kind, { id: aliceSheet.id, title: 'x', fileVersion: 1 }, () => crypto.randomUUID());
    const res = await as(bob)(`/api/masses/${created.id}`, jsonInit(toPutBody(editable, created.version), 'PUT'));
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('UNKNOWN_SHEET');
  });

  it("Bob cannot reuse Alice's section or item ids", async () => {
    const created = (await (await as(bob)('/api/masses', jsonInit({ name: 'Missa do Bob', date: '2026-11-29' }))).json()) as MassDoc;
    const body = toPutBody(toEditable(created), created.version);
    body.sections[0]!.id = aliceMass.sections[0]!.id;
    const res = await as(bob)(`/api/masses/${created.id}`, jsonInit(body, 'PUT'));
    expect(res.status).toBe(422);
    expect(await env.DB.prepare('SELECT mass_id FROM mass_sections WHERE id = ?').bind(aliceMass.sections[0]!.id).first('mass_id')).toBe(aliceMass.id);
  });

  it('PDFs are stored under the owner prefix in R2', async () => {
    const keys = (await env.SHEETS.list()).objects.map((o) => o.key);
    expect(keys).toEqual([`users/${alice.id}/sheets/${aliceSheet.id}/1.pdf`]);
  });
});

describe('quota', () => {
  it('refuses uploads past the per-user limit', async () => {
    const now = new Date().toISOString();
    // Pretend Bob already uses almost 500 MB.
    await env.DB.prepare(
      `INSERT INTO sheets (id, owner_id, title, search_text, r2_key, size_bytes, created_at, updated_at) VALUES ('big', ?, 'Grande', 'grande', 'k-big', ?, ?, ?)`,
    )
      .bind(bob.id, 500 * 1024 * 1024 - 10, now, now)
      .run();
    const res = await as(bob)('/api/sheets', { method: 'POST', body: uploadForm() });
    expect(res.status).toBe(413);
    expect(await errorCode(res)).toBe('QUOTA_EXCEEDED');
    expect((await env.SHEETS.list()).objects.filter((o) => o.key.includes(bob.id))).toEqual([]);
    // Alice is unaffected.
    expect((await as(alice)('/api/sheets', { method: 'POST', body: uploadForm() })).status).toBe(201);
  });
});
