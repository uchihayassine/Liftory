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
  `const CACHE = 'liftory-${version}';
const URLS = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(URLS.map((u) => new Request(u, { cache: 'reload' })))));
});

// A new version waits until every Liftory window is closed, so it never swaps files mid-workout.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('liftory-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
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
