import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../server/app';
import { MAX_PDF_BYTES, type Sheet } from '../shared/sheets';
import { apiRequest, fakePdf, testEnv, uploadForm } from './helpers';

// Dev auth mode: the Access middleware has its own test file.
const devEnv = () => testEnv({ AUTH_MODE: 'dev' });
const call = (path: string, init?: RequestInit) => app.fetch(apiRequest(path, init), devEnv());
const json = (body: unknown, method = 'PATCH') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

async function upload(opts: Parameters<typeof uploadForm>[0] = {}) {
  const res = await call('/api/sheets', { method: 'POST', body: uploadForm(opts) });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json()) as Sheet;
}

async function list(query = '') {
  const res = await call(`/api/sheets${query}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { sheets: Sheet[] }).sheets;
}

const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

beforeEach(async () => {
  // Storage persists within a file; start every test from an empty library.
  await env.DB.batch([env.DB.prepare('DELETE FROM mass_items'), env.DB.prepare('DELETE FROM mass_sections'), env.DB.prepare('DELETE FROM masses'), env.DB.prepare('DELETE FROM sheets')]);
  const objects = await env.SHEETS.list();
  if (objects.objects.length) await env.SHEETS.delete(objects.objects.map((o) => o.key));
});

describe('POST /api/sheets', () => {
  it('stores the PDF in R2 and metadata in D1', async () => {
    const sheet = await upload({ title: '  Glória a Deus ', tags: ['Glória', 'glória', ' Natal '] });
    expect(sheet).toMatchObject({ title: 'Glória a Deus', tags: ['glória', 'natal'], fileVersion: 1, sizeBytes: fakePdf().byteLength });

    const row = await env.DB.prepare('SELECT r2_key, search_text FROM sheets WHERE id = ?').bind(sheet.id).first();
    expect(row).toEqual({ r2_key: `sheets/${sheet.id}/1.pdf`, search_text: 'gloria a deus gloria natal' });

    const object = await env.SHEETS.get(`sheets/${sheet.id}/1.pdf`);
    expect(object?.httpMetadata?.contentType).toBe('application/pdf');
    expect(new Uint8Array(await object!.arrayBuffer())).toEqual(fakePdf());
  });

  it('falls back to the file name when the title is blank', async () => {
    expect((await upload({ title: ' ', name: 'Santo_Missa-Popular.pdf' })).title).toBe('Santo Missa Popular');
  });

  it('rejects files that are not PDFs with 415', async () => {
    const res = await call('/api/sheets', {
      method: 'POST',
      body: uploadForm({ file: new Blob(['<html>hi</html>'], { type: 'application/pdf' }) }),
    });
    expect(res.status).toBe(415);
    expect(await errorCode(res)).toBe('NOT_A_PDF');

    const png = await call('/api/sheets', {
      method: 'POST',
      body: uploadForm({ file: new Blob([fakePdf()], { type: 'image/png' }) }),
    });
    expect(png.status).toBe(415);
    expect((await env.SHEETS.list()).objects).toHaveLength(0);
  });

  it('rejects files over 10 MB with 413', async () => {
    const big = new Uint8Array(MAX_PDF_BYTES + 1);
    big.set(fakePdf());
    const res = await call('/api/sheets', { method: 'POST', body: uploadForm({ file: new Blob([big], { type: 'application/pdf' }) }) });
    expect(res.status).toBe(413);
    expect(await errorCode(res)).toBe('FILE_TOO_LARGE');
  });

  it('requires a file and valid tags', async () => {
    const noFile = new FormData();
    noFile.set('title', 'x');
    expect((await call('/api/sheets', { method: 'POST', body: noFile })).status).toBe(422);

    const res = await call('/api/sheets', { method: 'POST', body: uploadForm({ tags: ['x'.repeat(41)] }) });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('VALIDATION');
    expect((await env.SHEETS.list()).objects).toHaveLength(0);
  });
});

describe('GET /api/sheets', () => {
  it('searches accent- and case-insensitively in title and tags', async () => {
    await upload({ title: 'Ação de Graças', tags: ['final'] });
    await upload({ title: 'Cordeiro de Deus', tags: ['cordeiro de deus'] });
    await upload({ title: 'Vem, Espírito Santo', tags: ['pentecostes'] });

    expect((await list('?q=ACAO')).map((s) => s.title)).toEqual(['Ação de Graças']);
    expect((await list('?q=graças')).map((s) => s.title)).toEqual(['Ação de Graças']);
    expect((await list('?q=espirito')).map((s) => s.title)).toEqual(['Vem, Espírito Santo']);
    expect((await list('?q=PENTECOSTES')).map((s) => s.title)).toEqual(['Vem, Espírito Santo']);
    expect((await list('?q=de%20deus')).map((s) => s.title)).toEqual(['Cordeiro de Deus']);
    expect(await list('?q=')).toHaveLength(3);
  });

  it('treats LIKE wildcards literally', async () => {
    await upload({ title: 'Salmo 100%' });
    await upload({ title: 'Salmo 23' });
    expect((await list('?q=%25')).map((s) => s.title)).toEqual(['Salmo 100%']);
    expect(await list('?q=_')).toHaveLength(0);
  });

  it('filters by exact tag and combines with q', async () => {
    await upload({ title: 'Santo A', tags: ['santo', 'natal'] });
    await upload({ title: 'Santo B', tags: ['santo'] });
    await upload({ title: 'Noite Feliz', tags: ['natal'] });

    expect((await list('?tag=natal')).map((s) => s.title).sort()).toEqual(['Noite Feliz', 'Santo A']);
    expect((await list('?tag=natal&q=santo')).map((s) => s.title)).toEqual(['Santo A']);
    expect(await list('?tag=nat')).toHaveLength(0);
  });

  it('never exposes the R2 key', async () => {
    await upload();
    const [sheet] = await list();
    expect(sheet).not.toHaveProperty('r2Key');
    expect(JSON.stringify(sheet)).not.toContain('sheets/');
  });
});

describe('GET/PATCH /api/sheets/:id', () => {
  it('returns one sheet or 404', async () => {
    const sheet = await upload({ title: 'Santo' });
    expect(await (await call(`/api/sheets/${sheet.id}`)).json()).toEqual(sheet);
    expect((await call('/api/sheets/nope')).status).toBe(404);
  });

  it('renames and updates search_text', async () => {
    const sheet = await upload({ title: 'Antigo', tags: ['natal'] });
    const res = await call(`/api/sheets/${sheet.id}`, json({ title: 'Ó Vinde, Adoremos' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ title: 'Ó Vinde, Adoremos', tags: ['natal'] });
    expect((await list('?q=adoremos')).map((s) => s.id)).toEqual([sheet.id]);
    expect(await list('?q=antigo')).toHaveLength(0);
  });

  it('replaces tags', async () => {
    const sheet = await upload({ title: 'Hino', tags: ['natal', 'final'] });
    const res = await call(`/api/sheets/${sheet.id}`, json({ tags: ['Páscoa'] }));
    expect(((await res.json()) as Sheet).tags).toEqual(['páscoa']);
    expect(await list('?tag=natal')).toHaveLength(0);
    expect((await list('?q=pascoa')).map((s) => s.id)).toEqual([sheet.id]);
  });

  it('validates the patch', async () => {
    const sheet = await upload();
    expect((await call(`/api/sheets/${sheet.id}`, json({}))).status).toBe(422);
    expect((await call(`/api/sheets/${sheet.id}`, json({ title: '  ' }))).status).toBe(422);
    expect((await call(`/api/sheets/${sheet.id}`, { method: 'PATCH', body: 'not json' })).status).toBe(400);
    expect((await call('/api/sheets/nope', json({ title: 'x' }))).status).toBe(404);
  });
});

describe('DELETE /api/sheets/:id', () => {
  it('deletes the row, its tags and the R2 object', async () => {
    const sheet = await upload({ tags: ['natal'] });
    const res = await call(`/api/sheets/${sheet.id}`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect((await call(`/api/sheets/${sheet.id}`)).status).toBe(404);
    expect(await env.SHEETS.get(`sheets/${sheet.id}/1.pdf`)).toBeNull();
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sheet_tags').first('n')).toBe(0);
  });

  it('refuses with 409 and lists the Masses using it', async () => {
    const sheet = await upload();
    const now = new Date().toISOString();
    const mass = (id: string, name: string, date: string) => [
      env.DB.prepare('INSERT INTO masses (id, name, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, name, date, now, now),
      env.DB.prepare('INSERT INTO mass_sections (id, mass_id, kind, position) VALUES (?, ?, ?, 0)').bind(`${id}-s`, id, 'entrance'),
      env.DB.prepare('INSERT INTO mass_items (id, section_id, sheet_id, position) VALUES (?, ?, ?, 0)').bind(`${id}-i`, `${id}-s`, sheet.id),
    ];
    await env.DB.batch([...mass('m1', 'Natal', '2026-12-25'), ...mass('m2', 'Advento', '2026-11-29')]);

    const res = await call(`/api/sheets/${sheet.id}`, { method: 'DELETE' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: { code: 'SHEET_IN_USE', message: expect.any(String) },
      masses: [
        { id: 'm1', name: 'Natal', date: '2026-12-25' },
        { id: 'm2', name: 'Advento', date: '2026-11-29' },
      ],
    });
    expect(await env.SHEETS.get(`sheets/${sheet.id}/1.pdf`)).not.toBeNull();
  });

  it('returns 404 for unknown sheets', async () => {
    expect((await call('/api/sheets/nope', { method: 'DELETE' })).status).toBe(404);
  });
});

describe('GET /api/sheets/:id/file', () => {
  it('serves the bytes with immutable caching for the versioned URL', async () => {
    const sheet = await upload({ title: 'Glória' });
    const res = await call(`/api/sheets/${sheet.id}/file?v=1`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=31536000, immutable');
    expect(res.headers.get('ETag')).toBe(`"${sheet.id}-1"`);
    expect(res.headers.get('Content-Length')).toBe(String(fakePdf().byteLength));
    expect(res.headers.get('Content-Disposition')).toBe("inline; filename*=UTF-8''Gl%C3%B3ria.pdf");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(fakePdf());
  });

  it('revalidates the unversioned URL and supports If-None-Match', async () => {
    const sheet = await upload();
    const res = await call(`/api/sheets/${sheet.id}/file`);
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache');
    await res.arrayBuffer();

    const cached = await call(`/api/sheets/${sheet.id}/file?v=1`, { headers: { 'If-None-Match': `"${sheet.id}-1"` } });
    expect(cached.status).toBe(304);
  });

  it('404s for unknown sheets and stale versions', async () => {
    const sheet = await upload();
    expect((await call(`/api/sheets/${sheet.id}/file?v=2`)).status).toBe(404);
    expect((await call('/api/sheets/nope/file?v=1')).status).toBe(404);
  });
});

describe('GET /api/tags', () => {
  it('counts tags, most used first', async () => {
    await upload({ tags: ['natal', 'santo'] });
    await upload({ tags: ['natal'] });
    await upload({ tags: ['advento'] });
    const res = await call('/api/tags');
    expect(await res.json()).toEqual({
      tags: [
        { tag: 'natal', count: 2 },
        { tag: 'advento', count: 1 },
        { tag: 'santo', count: 1 },
      ],
    });
  });
});
