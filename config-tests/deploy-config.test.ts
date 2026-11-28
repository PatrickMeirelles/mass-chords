/** Guards the deploy configuration documented in the README (spec 0001, §5–6). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const toml = read('wrangler.toml');
const assignments = toml.split('\n').filter((l) => /^\s*[A-Z_]+\s*=/.test(l));

describe('wrangler.toml', () => {
  it('never enables dev auth in production', () => {
    expect(assignments.some((l) => l.trim().startsWith('AUTH_MODE'))).toBe(false);
  });

  it('keeps secrets and emails out of git', () => {
    for (const name of ['TURNSTILE_SECRET', 'ALLOWED_EMAILS', 'RESEND_API_KEY', 'RESEND_FROM']) {
      expect(assignments.some((l) => l.trim().startsWith(name)), name).toBe(false);
    }
    expect(toml).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
  });

  it('declares the D1/R2 bindings the API expects (no Access config any more)', () => {
    expect(toml).not.toMatch(/^ACCESS_/m);
    expect(toml).toMatch(/binding\s*=\s*"DB"/);
    expect(toml).toMatch(/binding\s*=\s*"SHEETS"/);
    expect(toml).toMatch(/migrations_dir\s*=\s*"migrations"/);
  });
});

describe('local secrets', () => {
  it('.dev.vars is ignored by git and only the example is committed', () => {
    expect(read('.gitignore').split('\n')).toContain('.dev.vars');
    expect(read('.dev.vars.example')).toMatch(/^AUTH_MODE=dev$/m);
  });
});

describe('static headers', () => {
  it('never lets the service worker be cached stale', () => {
    expect(read('public/_headers')).toMatch(/\/sw\.js\n\s+Cache-Control: no-cache/);
  });
});

describe('Functions routes', () => {
  const routes = JSON.parse(read('public/_routes.json')) as { include: string[]; exclude: string[] };

  it('sends page navigations and the API through Functions (canonical-host redirect)', () => {
    expect(routes.include).toEqual(['/*']);
    expect(routes.exclude).not.toContain('/api/*');
  });

  it('keeps hashed assets and the service worker static (no Function invocations)', () => {
    for (const p of ['/assets/*', '/sw.js', '/manifest.webmanifest']) expect(routes.exclude).toContain(p);
  });
});
