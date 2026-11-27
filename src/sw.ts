/// <reference lib="webworker" />
/**
 * Service worker (spec 0001, §9): precached app shell, network-first Mass data,
 * cache-first versioned PDFs. Updates wait until the page asks (no swap mid-Mass).
 */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { cacheKey, MASS_DATA_CACHE, matchRoute, SHEET_FILES_CACHE } from './offline/policy';
import { cacheFirst, networkFirst } from './offline/strategies';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// App navigations get the cached shell, except API calls and `?reauth=` (Access login).
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//, /[?&]reauth=/],
  }),
);

const origin = self.location.origin;

registerRoute(
  ({ url, request }) => matchRoute(url, request.method, origin) === 'sheet-file',
  async ({ url, request }) => cacheFirst(cacheKey(url), await caches.open(SHEET_FILES_CACHE), () => fetch(request), 'sheet-file', origin),
);

registerRoute(
  ({ url, request }) => matchRoute(url, request.method, origin) === 'mass-data',
  async ({ url, request }) => networkFirst(cacheKey(url), await caches.open(MASS_DATA_CACHE), () => fetch(request), 'mass-data', origin),
);

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
