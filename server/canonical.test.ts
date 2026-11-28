import { describe, expect, it } from 'vitest';
import { canonicalRedirect } from './canonical';

describe('canonicalRedirect', () => {
  it.each(['https://www.musicascecilia.com.br', 'https://mass-chords.pages.dev'])('sends %s to the canonical host', (origin) => {
    const res = canonicalRedirect(`${origin}/missas/abc?volta=%2Fbiblioteca`);
    expect(res?.status).toBe(301);
    expect(res?.headers.get('Location')).toBe('https://musicascecilia.com.br/missas/abc?volta=%2Fbiblioteca');
  });

  it.each([
    'https://musicascecilia.com.br/entrar',
    'https://196e1a30.mass-chords.pages.dev/', // preview deploys stay testable
    'http://localhost:5173/',
    'http://127.0.0.1:8788/api/me',
  ])('serves %s as usual', (url) => {
    expect(canonicalRedirect(url)).toBeNull();
  });
});
