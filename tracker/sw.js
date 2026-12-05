/*
  Tracker offline support (service worker), Tracker 6.6.0
  - Saves the app on the device the first time it opens, so it keeps
    working with no internet (or when a network filter blocks the site).
  - The page is served from the device right away; a fresh copy is fetched
    in the background and used on the next launch.
  - A downloaded copy is only kept if it is really Tracker (not a filter's
    block page or a login redirect).
  Scores and history are not touched here; they stay in the browser's storage.
*/
const CACHE = 'tracker-6.6.0';
const PAGE = './';
const ASSETS = ['./icon.svg', './favicon-32.png', './apple-touch-icon.png', './icon-192.png',
                './icon-512.png', './manifest.webmanifest', './Tracker-How-To.pdf'];
const MARKER = 'data-tracker-app';

async function isGenuinePage(response) {
  if (!response || !response.ok || response.redirected || response.type !== 'basic') return false;
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) return false;
  const text = await response.clone().text();
  return text.includes(MARKER);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(PAGE, { cache: 'no-cache' });
    if (!(await isGenuinePage(page))) throw new Error('Tracker page not available to save offline');
    await cache.put(PAGE, page);
    // Extras are nice to have; a missing one should not stop offline use
    await Promise.all(ASSETS.map(async (url) => {
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (r.ok && !r.redirected) await cache.put(url, r);
      } catch (e) { /* skip */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('tracker-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // analytics, tip page, etc.
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;

  const isPage = req.mode === 'navigate' || url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html';

  if (isPage) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(PAGE);
      const refresh = (async () => {
        try {
          const fresh = await fetch(req.url.split('#')[0], { cache: 'no-cache' });
          if (await isGenuinePage(fresh)) {
            await cache.put(PAGE, fresh.clone());
            return fresh;
          }
          return cached ? null : fresh;   // nothing saved yet: show whatever the network gave
        } catch (e) {
          return null;
        }
      })();
      if (cached) {
        event.waitUntil(refresh);
        return cached;
      }
      const fromNetwork = await refresh;
      return fromNetwork || new Response(
        '<!doctype html><meta name="viewport" content="width=device-width"><p style="font-family:sans-serif;padding:24px">Tracker needs one visit with internet before it can work offline.</p>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    })());
    return;
  }

  // Icons, manifest, guide: device copy first, then network (and save it)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const r = await fetch(req);
      if (r.ok && !r.redirected && r.type === 'basic') cache.put(req, r.clone());
      return r;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
