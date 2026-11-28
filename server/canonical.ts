/** The one public address of the app. */
export const CANONICAL_HOST = 'musicascecilia.com.br';

/** Hosts that only exist to send people to the canonical address. Preview deploys
 * (`<hash>.mass-chords.pages.dev`) are left alone so they stay testable. */
const ALIASES = new Set(['www.musicascecilia.com.br', 'mass-chords.pages.dev']);

/** 301 to the same path and query on the canonical host, or null to serve as usual. */
export function canonicalRedirect(url: string): Response | null {
  const u = new URL(url);
  if (!ALIASES.has(u.hostname)) return null;
  return new Response(null, {
    status: 301,
    headers: { Location: `https://${CANONICAL_HOST}${u.pathname}${u.search}` },
  });
}
