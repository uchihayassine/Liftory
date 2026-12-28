// Writes out/sw.js: a service worker that stores every file of the exported app on the first visit,
// so all screens open without a connection afterwards.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const OUT = 'out';
const files = readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.relative(OUT, path.join(f.parentPath, f.name)).split(path.sep).join('/'))
  .filter((f) => f !== 'sw.js')
  .sort();

const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(path.join(OUT, f)));
const version = hash.digest('hex').slice(0, 12);

// Pages are requested by folder: /history/ rather than /history/index.html.
const urls = files.map((f) => '/' + f.replace(/(^|\/)index\.html$/, '$1'));

writeFileSync(
  path.join(OUT, 'sw.js'),
  `const CACHE = 'liftory-app-${version}';
const URLS = ${JSON.stringify(urls)};

// Versions before 2026-12-28 named their cache like this. Their pages cannot ask for an update, and an open
// or restored window kept them on the old version for good, so for them the update takes over by itself.
const isOld = (key) => /^liftory-[0-9a-f]{12}$/.test(key);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(URLS.map((u) => new Request(u, { cache: 'reload' })));
    if ((await caches.keys()).some(isOld)) await self.skipWaiting();
  })());
});

// Otherwise a new version waits until the page says it is a good moment (src/lib/updates.ts).
self.addEventListener('message', (event) => {
  if (event.data === 'take-over') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('liftory-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    if (!keys.some(isOld)) return;
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      // Not awaited: the reload itself waits for this event to end. Without its #part, or it would only scroll.
      client.navigate(client.url.split('#')[0]).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const isPage = request.mode === 'navigate';
    const key = isPage && !url.pathname.endsWith('/') ? url.pathname + '/' : url.pathname;
    const hit = await cache.match(key);
    if (hit) return hit;
    try {
      return await fetch(request);
    } catch (error) {
      const home = isPage && (await cache.match('/'));
      if (home) return home;
      throw error;
    }
  })());
});
`,
);
console.log(`Service worker ${version}: ${urls.length} files stored for offline use`);
