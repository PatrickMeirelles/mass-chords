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

  it('keeps the email allowlist out of git (it is a secret)', () => {
    expect(assignments.some((l) => l.trim().startsWith('ALLOWED_EMAILS'))).toBe(false);
    expect(toml).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
  });

  it('declares the Access vars and the D1/R2 bindings the API expects', () => {
    expect(toml).toMatch(/^ACCESS_TEAM_DOMAIN\s*=/m);
    expect(toml).toMatch(/^ACCESS_AUD\s*=/m);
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
