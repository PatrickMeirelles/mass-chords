// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_NAME, APP_SHORT_NAME } from '../../../shared/app';
import { setRobots } from '../../lib/robots';
import { ABOUT } from '../../../shared/about';
import { LandingPage } from '../../routes/LandingPage';
import { makeFloaters, parallaxOffset, prefersReducedMotion } from './motion';

afterEach(cleanup);

describe('brand', () => {
  it('is named after Saint Cecilia', () => {
    expect(APP_NAME).toBe('Cecília — Cifras da Missa');
    expect(APP_SHORT_NAME).toBe('Cecília');
  });
});

describe('motion helpers', () => {
  it('makes a deterministic, bounded set of floaters', () => {
    const a = makeFloaters();
    expect(a).toEqual(makeFloaters());
    expect(a).toHaveLength(12);
    for (const f of a) {
      expect(f.left).toBeGreaterThanOrEqual(0);
      expect(f.left).toBeLessThanOrEqual(100);
      expect(f.delay).toBeLessThanOrEqual(0);
      expect(f.duration).toBeGreaterThanOrEqual(16);
    }
    expect(new Set(a.map((f) => f.kind))).toEqual(new Set(['note', 'notes', 'petal']));
  });

  it('parallax is slow, capped and off with reduced motion', () => {
    expect(parallaxOffset(100, false)).toBeCloseTo(18);
    expect(parallaxOffset(10_000, false)).toBe(240);
    expect(parallaxOffset(-50, false)).toBe(0);
    expect(parallaxOffset(500, true)).toBe(0);
  });

  it('reads prefers-reduced-motion', () => {
    const win = (matches: boolean) => ({ matchMedia: () => ({ matches }) as MediaQueryList });
    expect(prefersReducedMotion(win(true))).toBe(true);
    expect(prefersReducedMotion(win(false))).toBe(false);
    expect(prefersReducedMotion(undefined)).toBe(false);
  });
});

describe('robots meta', () => {
  it('switches between index and noindex', () => {
    setRobots(true);
    expect(document.querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('index, follow');
    setRobots(false);
    expect(document.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(document.querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('noindex, nofollow');
  });
});

describe('LandingPage', () => {
  function renderLanding() {
    const router = createMemoryRouter([{ path: '/', element: <LandingPage /> }], { initialEntries: ['/'] });
    return render(<RouterProvider router={router} />);
  }

  it('tells what the app does and links to sign-up and login', () => {
    renderLanding();
    expect(screen.getByRole('heading', { level: 1, name: 'Cecília' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Como o Cecília ajuda' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Quem foi Santa Cecília' })).toBeTruthy();
    for (const t of ['Sua pasta de cifras, no bolso', 'A Missa, parte por parte', 'Modo Missa', 'Sem sinal? Sem problema']) {
      expect(screen.getByRole('heading', { name: t })).toBeTruthy();
    }
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/cadastro');
    expect(hrefs).toContain('/entrar');
  });

  it("tells how the project started, in the author's words", () => {
    renderLanding();
    expect(screen.getByRole('heading', { name: 'Como o Cecília nasceu' })).toBeTruthy();
    for (const paragraph of ABOUT.story) expect(screen.getByText(paragraph)).toBeTruthy();
    expect(screen.getByText(ABOUT.intro)).toBeTruthy();
    expect(screen.getByText(ABOUT.prayer)).toBeTruthy();
    expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual(
      expect.arrayContaining(['/landing/guitar.svg', '/landing/laptop-rosary.svg', '/landing/phone-lily.svg']),
    );
  });

  it('is indexable and keeps the decorative art out of the accessibility tree', () => {
    const { container } = renderLanding();
    expect(document.querySelector('meta[name="robots"]')!.getAttribute('content')).toBe('index, follow');
    expect(container.querySelector('.landing__art')!.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.landing__floaters')!.getAttribute('aria-hidden')).toBe('true');
    // jsdom has no IntersectionObserver → content is revealed immediately.
    expect([...container.querySelectorAll('[data-reveal]')].every((el) => el.classList.contains('is-visible'))).toBe(true);
  });
});
