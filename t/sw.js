// The worker of a rider's own ticket page (/t/, t/index.html), so the page opens at a venue with no signal after one visit.
// It keeps the page's own files and nothing else: never the code (a visit's address is filed as /t/, without what follows
// the #), never an answer of the database (another origin, not touched here). The app's worker leaves these caches alone.
const CACHE = 'mm-t-1', PAGE = '/t/';
const MINE = /^\/(?:t\/[\w-]+\.(?:js|css)|vendor\/qrcode-generator-[\w.-]+\.js|fonts\/[\w-]+\.woff2|logo\.webp|favicon\.png)$/;
const named = (html) => [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]).filter((u) => MINE.test(u.split('?')[0]));

// The page is kept only once every file it names is, so a copy is never half of one deploy and half of the next.
async function keep(res) {
  if (!res.ok || res.redirected || res.headers.has('x-mm-hold')) return; // the hold page is not the ticket's
  const html = await res.clone().text(), c = await caches.open(CACHE), want = [...named(html), '/fonts/SpaceGrotesk-var-latin.woff2', '/fonts/IBMPlexArabic-400-arabic.woff2', '/fonts/IBMPlexArabic-600-arabic.woff2'];
  // The words of the five languages few read (t/words-more.js) only where this phone already has them.
  const more = (html.match(/data-more="(\/t\/words-more\.js[^"]*)"/) || [])[1];
  if (more && (await c.keys()).some((r) => new URL(r.url).pathname === '/t/words-more.js')) want.push(more);
  for (const u of want) if (!(await c.match(u))) { const r = await fetch(u); if (!r.ok) return; await c.put(u, r); }
  await c.put(PAGE, res);
  for (const r of await c.keys()) { const u = new URL(r.url), k = u.pathname + u.search; if (/^\/t\/./.test(u.pathname) && !want.includes(k)) await c.delete(r); }
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(fetch(PAGE, { cache: 'no-cache' }).then(keep)); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('mm-t-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    if (u.pathname !== PAGE) return;
    // The network's page, else the kept one: with no signal, with a server's error, and after four seconds of a weak signal
    // (a full venue), when a rider at the desk would otherwise look at a white page.
    const net = fetch(PAGE, { cache: 'no-cache' }), saved = () => caches.open(CACHE).then((c) => c.match(PAGE));
    e.waitUntil(net.then((res) => keep(res.clone())).catch(() => {}));
    const first = net.then((res) => (res.ok ? res : saved().then((r) => r || res)), () => saved().then((r) => r || Response.error()));
    e.respondWith(Promise.race([first, new Promise((go) => setTimeout(go, 4000)).then(saved).then((r) => r || first, () => first)]));
    return;
  }
  if (MINE.test(u.pathname)) e.respondWith(caches.open(CACHE).then((c) => c.match(u.pathname + u.search)).then((r) => r || fetch(e.request)));
});
