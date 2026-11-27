/** Landing page motion helpers (spec 0002, §4). Pure where possible, for tests. */

export interface Floater {
  kind: 'note' | 'notes' | 'petal';
  left: number; // % of width
  size: number; // px
  duration: number; // s
  delay: number; // s (negative: already mid-flight on load)
  drift: number; // px of horizontal sway
}

/** Deterministic pseudo-random sequence (same layout on every render/SSR). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function makeFloaters(count = 12, seed = 22): Floater[] {
  const rand = seeded(seed);
  const kinds: Floater['kind'][] = ['note', 'petal', 'notes', 'petal'];
  return Array.from({ length: count }, (_, i) => ({
    kind: kinds[i % kinds.length]!,
    left: Math.round((i + rand() * 0.8 + 0.1) * (100 / count) * 10) / 10,
    size: Math.round(20 + rand() * 14),
    duration: Math.round(16 + rand() * 14),
    delay: -Math.round(rand() * 28),
    drift: Math.round((rand() - 0.5) * 80),
  }));
}

export function prefersReducedMotion(win: Pick<Window, 'matchMedia'> | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  return !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Parallax offset for the background art: slow, capped, zero when motion is reduced. */
export function parallaxOffset(scrollY: number, reduced: boolean, factor = 0.18, max = 240): number {
  if (reduced) return 0;
  return Math.min(Math.max(scrollY, 0) * factor, max);
}
