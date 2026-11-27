/**
 * Re-login through Cloudflare Access. The service worker serves the cached app shell
 * for normal navigations, so a plain reload would never reach Access; `?reauth=`
 * makes the service worker let the navigation through to the network.
 */
export function reauthenticate(loc: Pick<Location, 'pathname' | 'search' | 'assign'> = window.location) {
  const params = new URLSearchParams(loc.search);
  params.set('reauth', String(Date.now()));
  loc.assign(`${loc.pathname}?${params}`);
}

/** Removes `?reauth=` from the address bar after the round trip. */
export function stripReauthParam(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location, history: Pick<History, 'replaceState'> = window.history) {
  const params = new URLSearchParams(loc.search);
  if (!params.has('reauth')) return;
  params.delete('reauth');
  const qs = params.toString();
  history.replaceState(null, '', `${loc.pathname}${qs ? `?${qs}` : ''}${loc.hash}`);
}
