
const CACHE = 'mmcq-62ae1c5671';
// The build this worker came with (25 December 2026): the hash in the cache's name is also the mark its page carries,
// <meta name="mm-build" content="...">. scripts/build-html.mjs makes it from every file a phone can hold, so two pages
// with one mark are one release. The live site sends / with no ETag and no two answers of it are the same bytes
// (Cloudflare writes into the page), so the mark in the page is the only thing to compare.
const MARK = CACHE.slice(5);
const markOf = (html) => (String(html).match(/<meta name="mm-build" content="([a-f0-9]{10})"/) || [])[1] || '';
// "Must take now" (30 December 2026). A rider's open app keeps the version it runs until its next opening or the next time
// it is hidden. A release that changes what the server expects raises the number in the page's <meta name="mm-take">
// (app.src.html) by one; every shell-updated carries the number of the page it announces, and an open page that runs a
// lower one takes the release at once. takeOf reads it from a page, shellTake from the page this worker holds.
const takeOf = (html) => Number((String(html).match(/<meta name="mm-take" content="(\d{1,6})"/) || [])[1]) || 0;

// The one key the app shell lives under. './index.html' is deliberately NOT precached and
// never used as a key: Cloudflare Pages answers /index.html with a 308 to /, so caching it
// stored a response that carries redirect history — and such a response cannot back a
// navigation. Safari refuses it by name ("Response served by service worker has
// redirections"), Chrome fails the load with ERR_FAILED. Because the entry was written at
// install time, every visit after the worker installed died on it, for good. './' is the
// canonical shell URL and does not redirect.
const SHELL_KEY = './';
const shellTake = () => caches.open(CACHE).then((c) => c.match(SHELL_KEY)).then((r) => (r ? r.text() : '')).then(takeOf, () => 0);
// The app's own addresses (2026-09-27): every section and sub-view has one (/bookings/waitlist,
// /community/applications, /my-bookings...). They are answered with the shell like the root, so
// a deep link opens offline too; the same list is in functions/_middleware.js (APP_ROUTE) and
// app.src.html (STAFF_PATHS, CUST_PATHS, SUB_PATHS), and tests/paths.spec.ts checks they agree.
// On the live customer host a staff address is not the shell's: the server sends it on to the
// staff address, and the worker lets it through to the network so that it can.
const APP_ROUTE = /^\/(?:leaderboard|results|survey|reset|reserve|my-bookings|account|members|signup|bookings|saturday-ride|waitlist|sessions|dashboard|sales|inventory|workshop|customers|community|people|badge-requests|ask|testimonials|surveys|race-results|chat|safety|forgot-password|care|marketplace|reports|lockers|store|payments|custom-bikes|merch-orders|ambassadors|volunteers|vendors|website|messages|analytics|history|team|settings)(?:\/[a-z0-9-]+){0,2}\/?$/;
const STAFF_ROUTE = /^\/(?:bookings|saturday-ride|waitlist|sessions|dashboard|sales|inventory|workshop|customers|community|people|badge-requests|ask|testimonials|surveys|race-results|chat|safety|forgot-password|care|marketplace|reports|lockers|store|payments|custom-bikes|merch-orders|ambassadors|volunteers|vendors|website|messages|analytics|history|team|settings)(?:\/|$)/;
const LIVE_CUSTOMER_HOST = self.location.hostname === 'experiences.micromobility.sa';
const shellPage = (p) => p === '/' || p === '/index.html' || (APP_ROUTE.test(p) && !(LIVE_CUSTOMER_HOST && STAFF_ROUTE.test(p)));
// The staff half of the app rides in the shell on every host but the live customer one, so the
// desk opens offline and after a deploy the new file is already on the device; its own hash is in
// the name (the build stamps it), so a new build is a new entry and the old one just ages out.
const STAFF_JS = './staff.js?v=2eb80059ee';
// The page's own script and stylesheet (2026-10-01: out of the page into files named by their hash).
// The shell cannot open offline without them. styles.css is the whole stylesheet the staff loader
// adds over app.css, so it rides with staff.js.
// The staff half's parts (staff-parts/, 2026-10-01): the build stamps the list, each by its hash.
const STAFF_PARTS = ["./staff-parts/analytics.js?v=4ef6e2cbc3","./staff-parts/community.js?v=b67a10f29d","./staff-parts/bikes.js?v=102715d5ba","./staff-parts/cashier.js?v=e5c27c600f","./staff-parts/catalog.js?v=b6571b5d20","./staff-parts/inventory.js?v=c607aeb226","./staff-parts/website.js?v=6085392508","./staff-parts/history.js?v=3db4e42e4f","./staff-parts/wallet.js?v=d587de02e6","./staff-parts/workshop.js?v=7309215539","./staff-parts/ambassadors.js?v=8797953a99","./staff-parts/messages.js?v=891d57df92","./staff-parts/volunteers.js?v=a890743af3","./staff-parts/vendors.js?v=2ec5871215","./staff-parts/sessions.js?v=705d519c91","./staff-parts/lockers.js?v=d54628d6cd","./staff-parts/ask.js?v=93a6ec5e48","./staff-parts/chat.js?v=78821945db","./staff-parts/ridecodes.js?v=5b99d2c6df","./staff-parts/codeacc.js?v=b8fea3fecd","./staff-parts/bikeprice.js?v=9918f1d9b6","./staff-parts/satride.js?v=6f31ce6324","./staff-parts/surveys.js?v=bb0a6192e8","./staff-parts/merch.js?v=b643d9663e","./staff-parts/custombike.js?v=92f91eae64","./staff-parts/care.js?v=112845bf94","./staff-parts/cx.js?v=6073fab065","./staff-parts/forgotpw.js?v=419b1754c4","./staff-parts/safety.js?v=5794a9c7ea","./staff-parts/testimonials.js?v=89bff717ef","./staff-parts/market.js?v=cce873c58c","./staff-parts/store.js?v=1fc6f22b06","./staff-parts/sela.js?v=9437a872ea","./staff-parts/events.js?v=b813d8ace1","./staff-parts/mcard.js?v=7e05a937fc","./staff-parts/water.js?v=6395e81abf","./staff-parts/bkdet.js?v=0a180f3990","./staff-parts/vlap.js?v=02c56d48ff","./staff-parts/imports.js?v=16844da5df","./staff-parts/practice.js?v=2dd557d38f","./staff-parts/ops.js?v=d38414c5f2","./staff-parts/access.js?v=c12ec173dc","./staff-parts/team.js?v=7d42373148","./staff-parts/settings.js?v=a1e7c7fa7f","./staff-parts/nights.js?v=43acc61024","./staff-parts/fleet.js?v=ee6cc9aabf","./staff-parts/money.js?v=03bdf420d7","./staff-parts/desk.js?v=67de2e437f","./staff-parts/deskq.js?v=bb15d47dad","./staff-parts/kiosk.js?v=abf8028ff2","./staff-parts/deposits.js?v=51976298f5","./staff-parts/remind.js?v=8779c0480f","./staff-parts/announce.js?v=458991a49d","./staff-parts/peopleapps.js?v=f8dedee69d","./staff-parts/peoplemore.js?v=e84799db94","./staff-parts/sessreport.js?v=cef43a217e","./staff-parts/reports.js?v=0d2ee2e13b","./staff-parts/door.js?v=9c61fee4f3","./staff-parts/bikecrew.js?v=047321ff71","./staff-parts/measure.js?v=a60acc3f50"];
// The rider parts (rider-parts/, 2026-12-08): each one-off event's booking step, ticket block and skin, out of
// app.js and app.css into files of their own. They ride in the shell on every host, so an event's flow or
// ticket opens with no signal as it did when it was inside app.js; the build stamps the list, each by its hash.
const RIDER_PARTS = ["./rider-parts/blood.js?v=477f3a9147","./rider-parts/blood.css?v=9172f2234b","./rider-parts/runher.js?v=ded7fe05e3","./rider-parts/race.js?v=a7ac4e6a01","./rider-parts/race.css?v=f1da8ae80f","./rider-parts/ktri.js?v=af10487ae5","./rider-parts/ktri.css?v=17cd4fa826","./rider-parts/ktbus.js?v=25a6cfbaac","./rider-parts/more.js?v=ac0953f105","./rider-parts/more.css?v=3715e43168","./rider-parts/alula.js?v=17f04824ea","./rider-parts/alula.css?v=b95d7b28e7","./rider-parts/snd.css?v=4128077d28","./rider-parts/selfci.js?v=f4d4f8d91d","./rider-parts/place.js?v=554489ee98","./rider-parts/place.css?v=3e91366763","./rider-parts/riders.js?v=759ea2512f","./rider-parts/ride.js?v=14b96db9af","./rider-parts/ride.css?v=b5d7d12be9","./rider-parts/locked.js?v=48626a8866","./rider-parts/locked.css?v=4b7f70541c","./rider-parts/signin.js?v=45ff558043","./rider-parts/waits.js?v=cd14f4c5fb","./rider-parts/attend.js?v=1a62e4c486","./rider-parts/arrive.js?v=72d70747b1","./rider-parts/arrive.css?v=35ad1b0d80","./rider-parts/mates.js?v=e1fd3df0c3","./rider-parts/mates.css?v=7940c7ab44","./rider-parts/company.js?v=d2948a11f0","./rider-parts/company.css?v=5f08292004","./rider-parts/info.js?v=d958c4b710","./rider-parts/badges.js?v=c7327f4af6","./rider-parts/appfix.js?v=1f1ccc46ec","./rider-parts/wide.js?v=31eba90678","./rider-parts/pops.js?v=b80d5470e0","./rider-parts/rain.js?v=0fadb5088e","./rider-parts/volun.js?v=1aa5ad1211","./rider-parts/volun.css?v=a2a6e2bfab","./rider-parts/mcard.js?v=3adba0325f","./rider-parts/mcard.css?v=459ef54052","./rider-parts/qrbig.js?v=1a1e2518a4","./rider-parts/goal.js?v=65ad864c1f","./rider-parts/goal.css?v=074e9d0f77","./rider-parts/privacy.js?v=31c37cf9fd"];
// Every language's words by their hash (the build stamps the list). A phone keeps the one its reader uses (25 December
// 2026): the Arabic ones used to go to every phone, 54 KB on a first visit, and four riders in five read English. The
// page says which (_swLang in app.src.html, on every open and every change); it is kept under LANG_KEY, a key that is no
// file of the site, so the next version is installed with that language's new words and opens in it with no signal.
const LANG_V = {"ar":"ae2e9dd5da","bn":"b1b0512b3c","de":"87d0ddddaa","es":"08f24341be","fr":"add714d88c","hi":"4e87382578","id":"499029a0bd","ja":"17e4e5e17a","ms":"6b0810c01c","ne":"0d0f4bcf88","pt":"117975a026","ru":"a284b4e71c","tl":"e5c9364014","ur":"06803607e2","zh":"25815bd418"};
const LANG_KEY = '/__mm-lang';
const APP_JS = './app.js?v=0cc2d452ba';
const APP_CSS = './app.css?v=16e497fbdd';
const SHELL = [
  SHELL_KEY,
  APP_JS,
  APP_CSS,
  ...RIDER_PARTS,
  ...(LIVE_CUSTOMER_HOST ? [] : [STAFF_JS, ...STAFF_PARTS, './styles.css?v=ea2182c459']),
  // The staff scanner's QR reader (2026-12-22): an iPhone has no BarcodeDetector, so every scan there needs jsQR, and a
  // booth with a bad signal could not load it for the first scan of the night. Staff hosts only, as the staff half is.
  ...(LIVE_CUSTOMER_HOST ? [] : ['./vendor/jsqr-1.4.0.min.js', './vendor/jsqr-worker-1.js', './manifest-staff.json']),
  './manifest.json',
  './logo.webp?v=2', // the page's logos are lossless WebP since 2026-10-01 (the PNGs still ship, for links from elsewhere)
  './logo-dark.webp?v=2',
  './logo-mark-dark.webp?v=2',
  './jcc.webp',
  './jcc-white.webp',
  './brand.png',
  './assets/logo-stack.svg', './assets/logo-stack-white.svg', './assets/tag-mm.svg', // the member card's logo and mark (2027-01-01): it opens with no signal
  './assets/brand-mark-white.svg', // the loading state's mask - the boot screen needs it offline
  './assets/snd96-logo.svg', // the National Day lockup - on the event picker, the first screen in
  './assets/mm-pattern.svg?v=2', // the brand pattern behind the MicroMobility Experiences card - same screen
  './assets/runher-partners.webp', // the partners' marks on the Run for Her card - same screen
  './assets/victory-lap-dark.webp', // Victory Lap's logo on its card and tickets - same screen (2026-10-17)
  './assets/defe-logo.svg', // the Defe run's logo on its date card, flow and ticket (2026-10-18)
  './assets/arena-heros-logo.webp', // the Arena Heros logo on its card, flow and ticket (2026-10-29)
  './assets/arena-heros-hall.webp', // the hall behind it on the card - same screen
  ...(LIVE_CUSTOMER_HOST ? [] : ['./hero.webp']), // the open landing's picture: a rider's phone never shows it (30 December 2026)
  './icon-192.png?v=2',
  './icon-512.png?v=2',
  // What a ticket needs to open with no signal (2026-10-10): the database library (the boot waits for it), the
  // QR library (loaded when a ticket draws; without it the code was an empty tile), the stylesheet of the fonts
  // and the faces a ticket is set in. A rider offline at the Corniche after a deploy had none of them.
  './vendor/supabase-js-2.117.2.min.js',
  './vendor/qrcode-generator-2.0.4.js',
  './fonts/fonts.css?v=89da844af5',
  './fonts/SpaceGrotesk-var-latin.woff2',
  './fonts/ChakraPetch-700-latin.woff2',
  './fonts/Riyal-400.woff2',
  './fonts/Riyal-700.woff2',
];

// Checked against the server, never taken from the browser's HTTP cache as it is: the images here
// are cached for a week without a version in their names, so a new version's cache could be
// filled with the image the last deploy replaced, and keep it until the next version. 'no-cache'
// asks the server with the copy's ETag and takes the copy only when the server says it is still
// right. It used to be 'reload', which ignored the copy the page had just downloaded and fetched
// index.html, styles.css and every image a second time on every first visit - about 690 KB - and
// again after every deploy that changed this file (2026-09-27 review).
// A file named by its own hash (?v=) is the same file whichever deploy names it (2026-10-09): one the last
// version's cache already holds is copied over instead of downloaded again. A deploy that changed one part
// of the staff half used to send every device the whole half, the stylesheet and app.js once more.
// Named by version (vendor/, fonts/, lang/, a ?v= hash): whatever the HTTP cache holds is right.
const PINNED = /^\/(?:vendor|fonts|lang)\//;
const versioned = (u) => /[?&]v=[a-f0-9]{10}\b/.test(u) || PINNED.test(new URL(u, self.location.href).pathname);
function precache(c, u) {
  const fresh = () => c.add(new Request(u, { cache: 'no-cache' }));
  if (!versioned(u)) return fresh();
  return caches.match(u).then((hit) => (hit && hit.ok ? c.put(u, hit) : fresh())).catch(fresh);
}
// The words of the language kept under LANG_KEY, read from whichever cache holds it (the version before this one's, while
// this one installs or takes over). English is in app.js. A file that does not come never fails an install or holds back
// a release: the page fetches it, and until then the last version's copy answers with no signal (the fetch handler).
function keepLang(c) {
  return caches.match(LANG_KEY).then((r) => (r ? r.text() : '')).then((l) => {
    if (!/^[a-f0-9]{10}$/.test(LANG_V[l])) return null;
    const u = `./lang/${l}.json?v=${LANG_V[l]}`;
    return c.put(LANG_KEY, new Response(l)).then(() => c.match(u)).then((hit) => hit || precache(c, u));
  }).catch(() => {});
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([...SHELL.map((u) => precache(c, u)), keepLang(c)])).then(() => self.skipWaiting()));
});
self.addEventListener('message', (e) => {
  const d = e.data;
  // A page this worker has just taken over asks which build it came with (app.src.html, controllerchange).
  if (d && d.type === 'mark' && e.source) { const to = e.source; e.waitUntil(shellTake().then((take) => to.postMessage({ type: 'shell-updated', mark: MARK, take }))); return; }
  if (!d || d.type !== 'lang' || typeof d.lang !== 'string') return;
  e.waitUntil(caches.open(CACHE).then((c) => (/^[a-f0-9]{10}$/.test(LANG_V[d.lang])
    ? c.put(LANG_KEY, new Response(d.lang)).then(() => keepLang(c))
    : c.delete(LANG_KEY))).catch(() => {}));
});

// Before the old version's caches go, whatever they hold that is named by its version (a font, a library, a
// translation pack, a file with its ?v= hash) moves into this one (2026-10-10). Every deploy used to delete the
// QR library, the fonts and the packs a phone had stored, so an offline rider after a deploy met a blank code,
// system fonts and a 7-second wait. A file this version already holds is left as it is.
// One copy per file (2026-10-14): every older ?v= of a file came along too, so app.js, staff.js, the staff
// parts and the packs of every deploy piled up in the cache for good (megabytes a deploy on a staff device).
// A file this version precached under its own ?v= (the halves, the stylesheets) takes nothing from the old
// caches, and of anything else only the newest copy (its Date) comes over.
function carryOver() {
  const pathOf = (u) => new URL(u, self.location.href).pathname;
  return caches.keys().then((keys) => caches.open(CACHE).then((c) => c.keys().then((own) => {
    const have = new Set(own.map((r) => pathOf(r.url)));
    const best = new Map();
    return Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('mmcq-') && k !== 'mmcq-img').map((k) =>
      caches.open(k).then((old) => old.keys().then((reqs) => Promise.all(reqs.filter((r) => versioned(r.url) && !have.has(pathOf(r.url))).map((r) =>
        old.match(r).then((res) => {
          if (!res || !res.ok) return;
          const p = pathOf(r.url), at = Date.parse(res.headers.get('date') || '') || 0, cur = best.get(p);
          if (!cur || at >= cur.at) best.set(p, { r, res, at });
        })))))))
      .then(() => Promise.all([...best.values()].map(({ r, res }) => c.put(r, res))));
  }))).catch(() => {});
}

self.addEventListener('activate', (e) => {
  // An older version's cache means this activation is an UPDATE, not a first install (2026-10-05).
  // The hourly reg.update() of a tab left open installs, activates and claims a new worker, but
  // only the navigation refresh below ever said 'shell-updated', and an open tab never navigates:
  // it ran the old build until someone reloaded it. So the open windows are told here as well.
  let updated = false;
  e.waitUntil(
    // Everything but this version's cache goes, including the old 'mmcq-img' photo cache (see the
    // note at the end of the fetch handler), once what is named by its version has been carried over,
    // and the reader's language with its words (a language picked since this version was installed).
    // The Community tab's report photo (member-hub.js _hubImgDisk) is the app's own, one picture: it stays. So do the
    // files of a rider's own ticket page (mm-t-*), which its own worker keeps (t/sw.js).
    carryOver().then(() => caches.open(CACHE)).then(keepLang).then(() => caches.keys()).then((keys) => {
      updated = keys.some((k) => k !== CACHE && k !== 'mmcq-img' && k.startsWith('mmcq-'));
      return Promise.all(keys.filter((k) => k !== CACHE && k !== 'cq-hub-img' && !k.startsWith('mm-t-')).map((k) => caches.delete(k)));
    })
      // Evict the poisoned shell entry left by earlier versions. The cache NAME is a hash of
      // the files the site ships (scripts/build-html.mjs), so a worker-only fix does not
      // rotate it — without this delete, a device already broken by the redirected
      // './index.html' entry would stay broken even after installing this worker.
      .then(() => caches.open(CACHE).then((c) => c.delete('./index.html')).catch(() => {}))
      .then(() => self.clients.claim())
      // With this build's mark: a page that runs it already (the refresh below stored it and the page reloaded into it
      // before this worker had finished its download) ignores the message.
      .then(() => updated && Promise.all([shellTake(), self.clients.matchAll({ type: 'window' })]).then(([take, cs]) => cs.forEach((c) => c.postMessage({ type: 'shell-updated', mark: MARK, take }))))
  );
});

// A response that followed a redirect cannot be handed to a navigation — the browser rejects
// the whole load rather than the response. Rebuilding it drops the redirect history while
// keeping the body, status and headers.
// The hold page (functions/_middleware.js) is a 503 marked x-mm-hold. Its mark is kept in this cache
// under a key that is no file of the site (the build checks every './' entry here ships).
const HOLD_KEY = '/__mm-hold';
const isHold = (res) => !!res && res.status === 503 && res.headers.get('x-mm-hold') === '1';

function navSafe(res) {
  if (!res || !res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// The page names its script and stylesheet by hash, and the server answers any ?v= with today's file.
// A page stored here by the refresh below, under a worker that has not yet updated, would ask for
// files this cache never held, and a deploy later the network would hand it NEWER ones than it was
// built with. So the refresh stores the files the new page names alongside it, fetched while they
// are still the ones it was built with.
// On a staff device that holds the staff half too: the shell's styles.css, the staff.js its app.js names and
// the parts staff.js names (STAFF_PARTS_V). Only app.js/app.css were kept, so a later deploy handed the stored
// app.js NEWER staff code, and offline the staff half did not load (bug hunt 2026-10-28). A rider's phone,
// which never loaded staff.js, is not made to download it.
// It answers whether every file was kept (full review 2026-12-22): a new shell is stored only then, so a phone that lost
// signal halfway keeps the old shell, whose files it holds, and the next navigation tries again. The new page's words in
// the reader's language come with it but are not counted: the page fetches them itself, and English stands meanwhile.
function pageFiles(cache, html) {
  let whole = true;
  const keep = (u) => {
    const req = new Request('.' + u);
    return cache.match(req).then((hit) => hit || fetch(req).then((r) => (r.ok ? cache.put(req, r.clone()).then(() => r) : null)))
      .then((r) => { if (!r) whole = false; return r; }, () => { whole = false; return null; });
  };
  const words = () => cache.match(LANG_KEY).then((r) => (r ? r.text() : '')).then((l) => {
    const v = /^[a-z]{2,3}$/.test(l) && ((html.match(/__LANG_V=(\{[^}]*\})/) || [])[1] || '').match(new RegExp(`[{,]"?${l}"?:"([a-f0-9]{10})"`));
    if (!v) return null;
    const req = new Request(`./lang/${l}.json?v=${v[1]}`);
    return cache.match(req).then((hit) => hit || fetch(req).then((r) => (r.ok ? cache.put(req, r) : null)));
  }).catch(() => {});
  const parts = (r) => r.clone().text().then((sj) => {
    const m = sj.match(/STAFF_PARTS_V=(\{[^}]*\})/);
    let v = {};
    try { v = m ? JSON.parse(m[1]) : {}; } catch (_) { v = {}; }
    return Promise.all(Object.keys(v).filter((n) => /^[a-z-]+$/.test(n) && /^[a-f0-9]{10}$/.test(String(v[n]))).map((n) => keep(`/staff-parts/${n}.js?v=${v[n]}`)));
  });
  // The rider parts the stored app.js names (RIDER_PARTS_V: {name:[hash of the .js, hash of the .css]}), kept on every device.
  // app.js is read as text once and handed to both (full review 2026-12-22)
  const riderParts = (js) => {
    const m = js.match(/RIDER_PARTS_V=(\{[^}]*\})/);
    let v = {};
    try { v = m ? JSON.parse(m[1]) : {}; } catch (_) { v = {}; }
    const ok = (h) => /^[a-f0-9]{10}$/.test(String(h));
    return Promise.all(Object.keys(v).filter((n) => /^[a-z-]+$/.test(n) && Array.isArray(v[n])).flatMap((n) => [ok(v[n][0]) ? keep(`/rider-parts/${n}.js?v=${v[n][0]}`) : null, ok(v[n][1]) ? keep(`/rider-parts/${n}.css?v=${v[n][1]}`) : null]));
  };
  const staffJs = (js) => {
    const m = js.match(/\/staff\.js\?v=[a-f0-9]{10}/);
    return m ? keep(m[0]).then((sr) => (sr ? parts(sr) : null)) : null;
  };
  const staffDevice = /^staff\./i.test(self.location.hostname) ? Promise.resolve(true)
    : cache.keys().then((ks) => ks.some((k) => /\/staff\.js\?v=/.test(k.url)), () => false);
  return staffDevice.then((staff) => Promise.all([words(),
    ...[...new Set(html.match(staff ? /\/(?:app\.js|app\.css|styles\.css)\?v=[a-f0-9]{10}/g : /\/(?:app\.js|app\.css)\?v=[a-f0-9]{10}/g) || [])].map((u) =>
      keep(u).then((r) => (r && /^\/app\.js\?/.test(u) ? r.clone().text().then((js) => Promise.all([riderParts(js), staff ? staffJs(js) : null])) : null)))]
  )).then(() => whole, () => false);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return; 
  const url = new URL(req.url);

  // Auth callbacks (Google OAuth PKCE "?code=", magic-link / recovery, "?error=") come back
  // as a navigation to our origin carrying auth params. Safari refuses a service-worker
  // response that has redirect history for a navigation ("Response served by service worker
  // has redirections"), which breaks Google sign-in. Don't intercept these — let the browser
  // navigate natively so supabase-js can read the params.
  if (req.mode === 'navigate' &&
      /[?&](code|state|error|error_description|error_code|access_token|refresh_token|provider_token|token_hash)=/.test(url.search)) {
    return;
  }


  // A rider's own ticket page (/t/) and its files are its own worker's (t/sw.js), never this one's.
  if (url.origin === self.location.origin && /^\/t(?:\/|$)/.test(url.pathname)) return;

  // The page shell: serve the cached index.html INSTANTLY (no network wait), and refresh
  // it in the background for next time (stale-while-revalidate). A new deploy therefore
  // applies on the next load rather than blocking this one. First-ever visit (nothing
  // cached) falls back to the network.
  // ...but ONLY for the root and the app's own addresses (shellPage). Every in-scope navigation
  // used to be answered from this one cache entry and written back to it, so /staff/ - a real
  // page whose whole job is to set the staff-entry flag and bounce to / - was served the
  // customer app instead and never ran, and the background refresh then stored that stub UNDER
  // the root key, handing the next visitor to / a page that bounces them into the staff entry.
  // Anything else goes to the network and is never cached as the shell; and what IS stored
  // under the shell key is always a fetch of the root itself, never of the page asked for.
  if (req.mode === 'navigate' && url.origin === self.location.origin && !shellPage(url.pathname)) {
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(
      Promise.all([caches.match(SHELL_KEY), caches.match(HOLD_KEY)]).then(([cached, held]) => {
        // The mark of the page this navigation is answered with, read before its body goes out.
        const was = cached ? cached.clone().text().then(markOf, () => '') : Promise.resolve('');
        let stored = Promise.resolve(); // the refresh's write to the cache, for waitUntil below
        let mark = Promise.resolve(); // the hold mark's write or removal, kept alive the same way (bug hunt 2026-10-28)
        const refresh = fetch(new Request(SHELL_KEY, { cache: 'no-cache' })).then((res) => {
          const safe = navSafe(res); // never store redirect history under the shell key
          if (isHold(safe)) {
            // The site is on hold (functions/_middleware.js, MM_HOLD): remember it, so the next
            // navigation shows the hold page instead of the cached app, and tell open pages to
            // reload into it - an open app would otherwise go on writing to the database.
            mark = caches.open(CACHE).then((c) => c.put(HOLD_KEY, new Response('1'))).catch(() => {});
            if (!held) self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage({ type: 'mm-hold' })));
            return safe;
          }
          if (safe && safe.ok && held) mark = caches.open(CACHE).then((c) => c.delete(HOLD_KEY)).catch(() => {});
          if (safe && safe.ok) {
            const copy = safe.clone(), page = safe.clone();
            // If the shell actually changed (new deploy), tell open pages so they can refresh themselves - otherwise a
            // stale (possibly buggy) build keeps running for a full visit. What says so is the build's mark in the two
            // pages (25 December 2026): it was their ETag, which the live site does not send, so every return visit
            // was taken for a new deploy and opened twice. The same mark: the fresh copy is kept and nothing is said.
            // Another one, or none on either side: a new shell, announced. The files a page names are fetched only for
            // a new shell, and it is stored, and announced, only once all of them are kept (full review 2026-12-22);
            // a first one is stored whatever happens, as there is no older one to keep.
            stored = Promise.all([was, page.text(), caches.open(CACHE)]).then(([old, html, c]) => {
              const mark = markOf(html);
              if (!cached) return c.put(SHELL_KEY, copy).then(() => pageFiles(c, html));
              if (mark && mark === old) return c.put(SHELL_KEY, copy);
              return pageFiles(c, html).then((whole) => whole && c.put(SHELL_KEY, copy).then(() => self.clients.matchAll({ type: 'window' }))
                .then((cs) => { if (cs) cs.forEach((w) => w.postMessage({ type: 'shell-updated', mark, take: takeOf(html) })); }));
            });
          }
          return safe;
        });
        // The cached shell answers instantly; the refresh keeps running for next time. With
        // nothing cached yet, the navigation waits on the network as any first visit does.
        // On hold, the network answers first: the hold page while it lasts, the app once it is over
        // (the hold page reloads itself every minute). Offline, the cached app is all there is.
        // A 5xx or a 522 while the mark is set (the hold lifted by a deploy that is still landing) is not the
        // page: the cached app answers it, as it does a network failure (bug hunt 2026-10-28).
        if (held) {
          try { e.waitUntil(refresh.then(() => Promise.all([stored, mark])).catch(() => {})); } catch (_) { /* the refresh still runs */ }
          return refresh.then((r) => (isHold(r) || (r && r.ok) || !cached ? r : navSafe(cached)), () => (cached ? navSafe(cached) : Response.error()));
        }
        // The refresh outlives the answer, so the worker is kept alive until it is stored: once the
        // cached shell has answered, nothing else held the worker, and the browser may stop an idle
        // one before the new shell was written (2026-10-07).
        if (cached) {
          const kept = refresh.then(() => Promise.all([stored, mark])).catch(() => {});
          try { e.waitUntil(kept); } catch (_) { /* the event is over: the refresh still runs */ }
          return navSafe(cached);
        }
        return refresh;
      })
    );
    return;
  }

  
  // Same-origin (incl. the self-hosted vendor/ libraries): cache-first, then network.
  // Nothing here is revalidated, so a cached copy has to be right for as long as this cache
  // lives: the cache NAME hashes every file the site ships (scripts/build-html.mjs), and the
  // translation packs and city lists are asked for by their own content hash.
  // The Pages Functions are never cached: an answer from /api is about now, not about this version.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  // The collection-area TVs' page (display.html) reads its own script again to see whether a new one is out (display.js):
  // never kept here, or a browser that also opened the app would be told of today's copy for as long as this cache lives.
  if (url.origin === self.location.origin && (url.pathname === '/display.js' || url.pathname === '/display.css')) return;
  if (url.origin === self.location.origin) {
    // Anything else is asked of the server again (a 304 when it has not changed), for the same
    // reason as at install: this copy is kept for the life of the cache.
    const pinned = PINNED.test(url.pathname) || url.searchParams.has('v');
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req, pinned ? undefined : { cache: 'no-cache' }).then((res) => {
        // Only cache successes: caching a 404 (e.g. an image that ships in a later deploy)
        // would pin the failure until the next cache-version bump.
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
        // No signal: a file of words as an older version had it (carryOver keeps the newest one) says more than English does.
      }).catch(() => (/^\/lang\//.test(url.pathname) ? caches.match(req, { ignoreSearch: true }).then((old) => old || Response.error()) : hit)))
    );
    return;
  }

  // Supabase Storage photos are left to the browser. The worker used to keep them in a cache of
  // its own, but an <img> fetches cross-origin in no-cors mode, so every answer was opaque
  // (res.ok false) and nothing was ever stored - it only added a hop. Storing opaque answers is
  // no fix (each one counts megabytes against the origin's quota), and none is needed: photos
  // are uploaded with a one-year Cache-Control and content-addressed names, so the HTTP cache
  // already serves repeat views.
});

// ── Web Push ────────────────────────────────────────────────────────────────
// Waitlist promotion used to depend on a 25-second banner appearing on whichever staff
// phone happened to be awake. This is the other end of that: the rider's own device gets
// told, whether or not the site is open.
//
// The payload is JSON: { title, body, url, tag }, or since 2026-11-13 the Declarative Web Push shape
// { web_push: 8030, notification: { title, body, navigate, tag, lang, dir } } that functions/api/push-send.js
// sends every browser (Safari from 18.4 shows that one itself; here it is read as the other). A push that
// arrives without a decodable payload still shows something rather than nothing — a silent push that shows no
// notification gets the site's push permission revoked by the browser.
// Background Sync (25 December 2026; the page's _bsync): the signal is back and something waits to be sent. An open page that
// answers sends it, as it always has. With none open the signed-in rider's own bookings are sent from the copy the page left in
// IndexedDB, one call per party. Landed or refused, a booking leaves the copy: a refused one is still in the page's own list,
// which says why when it is opened next. No signal or a server error rejects, and the browser tries again later.
self.addEventListener('sync', (e) => { if (e.tag === 'mm-outbox') e.waitUntil(sendWaiting()); });

function askPages() {
  return self.clients.matchAll({ type: 'window' }).then((wins) => Promise.all(wins.map((w) => new Promise((done) => {
    const ch = new MessageChannel();
    const late = setTimeout(() => done(false), 4000); // a page the phone has frozen does not answer
    ch.port1.onmessage = () => { clearTimeout(late); done(true); };
    w.postMessage({ type: 'outbox-sync' }, [ch.port2]);
  })))).then((a) => a.some(Boolean));
}

// The copy: read, or rewritten without the bookings in `gone` (the page may have added one meanwhile).
function waiting(gone) {
  return new Promise((ok, no) => {
    const q = indexedDB.open('mm-bsync', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('k');
    q.onerror = () => no(q.error);
    q.onsuccess = () => {
      const db = q.result;
      const tx = db.transaction('k', gone ? 'readwrite' : 'readonly');
      const k = tx.objectStore('k');
      let job = null;
      k.get('job').onsuccess = (ev) => {
        job = ev.target.result || null;
        if (!job || !gone) return;
        job.rows = job.rows.filter((r) => !gone.has(r.id));
        if (job.rows.length) k.put(job, 'job'); else k.delete('job');
      };
      tx.oncomplete = () => { db.close(); ok(job); };
      tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
    };
  });
}

async function sendWaiting() {
  if (await askPages()) return;
  if (await caches.match(HOLD_KEY)) return; // the site is on hold: nothing is written
  const run = async () => {
    const job = await waiting();
    if (!job || !Array.isArray(job.rows) || !/^https:\/\/[a-z0-9.-]+$/i.test(job.url || '')) return;
    const parties = new Map();
    job.rows.forEach((r) => {
      const k = [r.session_id, r.group_id || r.id].join('|');
      parties.set(k, (parties.get(k) || []).concat(r));
    });
    for (const rows of parties.values()) {
      const res = await fetch(job.url + '/rest/v1/rpc/customer_create_booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: job.key, Authorization: 'Bearer ' + job.key },
        body: JSON.stringify({ p_id: job.id, p_token: job.token, p_entries: rows }),
      });
      if (res.status >= 500 || res.status === 408 || res.status === 429) throw new Error('outbox: ' + res.status);
      await waiting(new Set(rows.map((r) => r.id)));
    }
  };
  // one sender at a time, the pages' own lock
  await (self.navigator.locks ? self.navigator.locks.request('mm-outbox', run) : run());
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { /* keep the fallback */ }
  if (d && d.web_push === 8030 && d.notification && typeof d.notification === 'object') {
    const n = d.notification;
    d = { title: n.title, body: n.body, url: n.navigate, tag: n.tag, lang: n.lang, dir: n.dir };
  }
  if (!d || typeof d !== 'object') d = {};
  const title = d.title || 'MicroMobility';
  const opts = {
    body: d.body || '',
    icon: './icon-192.png?v=2',
    badge: './icon-192.png?v=2',
    // Same tag replaces an earlier notification for the same booking instead of stacking.
    tag: d.tag || 'mm-general',
    renotify: true,
    data: { url: d.url || './' },
    dir: d.dir || 'auto',
    lang: d.lang || 'en',
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

// Tapping the notification focuses an open tab if there is one — opening a second copy of
// an installed PWA is disorienting — and otherwise opens the app at the given URL.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Only an address on this site is opened; anything else (another origin, javascript:, a
  // malformed value) opens the app's start page instead.
  let target = new URL('./', self.location.origin + '/').href;
  try {
    const u = new URL((e.notification.data && e.notification.data.url) || './', self.location.origin + '/');
    if (u.origin === self.location.origin) target = u.href;
  } catch (_) { /* keep the start page */ }
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        // navigate() answers a promise, and rejects for a window this worker does not control
        // (includeUncontrolled above); a rejection there must not go unhandled. Such a window is
        // left alone and the target opened in a window of its own instead.
        if ('focus' in w) {
          const href = target;
          let nav = null;
          try { nav = w.navigate ? w.navigate(href) : null; } catch (_) { nav = null; }
          return Promise.resolve(nav).then((r) => (r || w).focus(), () => self.clients.openWindow(href));
        }
      }
      return self.clients.openWindow(target);
    })
  );
});

// The push service can rotate a subscription out from under us. Tell any open tab so it
// re-subscribes and re-registers; if none is open, the next visit's subscribe() call does it.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((wins) => wins.forEach((w) => w.postMessage({ type: 'push-resubscribe' })))
  );
});
