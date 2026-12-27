/* sw.js — offline support for EO Multiversion Bible.
 *
 * Two caches with different rules:
 *   shell      — app code and fonts. Network-first so updates land promptly,
 *                cache fallback so the app always opens.
 *   scripture  — Bible book files. Cache-first and never revalidated: the text
 *                is immutable, so once a book is saved it is simply kept.
 */
const VERSION = 'v1';
const SHELL = 'eo-shell-v33'; // bumped: new type system (Manrope, Playfair Display, Source Serif 4); Scripture cache is kept
const SCRIPTURE = `eo-scripture-${VERSION}`;
const KEEP = new Set([SHELL, SCRIPTURE]);

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/app.css',
  'js/app.js',
  'js/bible-engine.js',
  'js/storage.js',
  'js/settings.js',
  'js/study.js',
  'js/ui.js',
  'js/home.js',
  'js/affirmations.js',
  'js/affirmation-study.js',
  'js/affirmation-image.js',
  'js/share-sheet.js',
  'js/back-stack.js',
  'js/library.js',
  'js/visual-slot.js',
  'js/daily-verse.js',
  'js/daily-view.js',
  'js/audio-view.js',
  'js/compare-view.js',
  'js/listen-session.js',
  'js/mini-player.js',
  'data/visual-assets.json',
  'assets/art/dawn.svg',
  'assets/art/gate-ot.svg',
  'assets/art/gate-nt.svg',
  'js/reader.js',
  'js/search.js',
  'js/compare.js',
  'js/study-view.js',
  'js/settings-view.js',
  'js/version-picker.js',
  'js/goto-picker.js',
  'js/speed-control.js',
  'js/cross-refs.js',
  'js/cross-refs-view.js',
  'js/plans.js',
  'js/plans-view.js',
  'js/audio.js',
  'js/reminders.js',
  'js/ads-config.js',
  'js/ads.js',
  'js/consent.js',
  'assets/fonts/source-serif-4.woff2',
  'assets/fonts/source-serif-4-italic.woff2',
  'assets/fonts/manrope.woff2',
  'assets/fonts/playfair-display.woff2',
  'assets/fonts/playfair-display-italic.woff2',
  'assets/icon.svg',
  'data/canon.json',
  'data/affirmations.json',
  'data/daily-affirmations.json',
  'legal/privacy.html',
  'legal/terms.html',
  'legal/licences.html',
  'legal/faq.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // Individually, so one missing optional file cannot fail the whole install.
    await Promise.all(PRECACHE.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((n) => (KEEP.has(n) ? null : caches.delete(n))));
    await self.clients.claim();
  })());
});

const isScripture = (url) => url.pathname.includes('/data/translations/');

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Scripture: cache-first, permanent.
  if (isScripture(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(SCRIPTURE);
      const hit = await cache.match(request);
      if (hit) return hit;
      try {
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      } catch {
        return new Response(
          JSON.stringify({ error: 'offline' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }
    })());
    return;
  }

  // Navigations: network-first, fall back to the cached shell. Only the app's own
  // front page is remembered as the shell; the reading pages and legal pages
  // (/bible/…, /legal/…) must never replace it, or going offline would open them
  // instead of the app.
  if (request.mode === 'navigate') {
    const isShell = url.pathname === '/' || url.pathname === '/index.html';
    event.respondWith((async () => {
      try {
        const res = await fetch(request);
        if (isShell && res.ok) {
          const cache = await caches.open(SHELL);
          cache.put('index.html', res.clone());
        }
        return res;
      } catch {
        const cache = await caches.open(SHELL);
        return (await cache.match(request)) || (await cache.match('index.html')) || (await cache.match('./')) ||
          new Response('EO Multiversion Bible is offline and has not been installed yet.', {
            status: 503, headers: { 'Content-Type': 'text/plain' },
          });
      }
    })());
    return;
  }

  // Fonts never change under the same name: cache-first.
  if (url.pathname.includes('/assets/fonts/')) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) cache.put(request, res.clone());
      return res;
    })());
    return;
  }

  // Everything else (scripts, styles, pages, manifest, images): network-first.
  // Online, people always get the newest code, so an upload can never leave a
  // phone running a half-old, half-new mix. Offline, the saved copy is used.
  event.respondWith((async () => {
    const cache = await caches.open(SHELL);
    try {
      const res = await fetch(request, { cache: 'no-cache' });
      if (res.ok) cache.put(request, res.clone());
      return res;
    } catch {
      return (await cache.match(request)) || new Response('', { status: 504 });
    }
  })());
});
