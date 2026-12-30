// Cloudflare Pages middleware — runs before static assets, so unlike _redirects it
// CAN stop internal files from being served. Cloudflare Pages serves the whole repo
// root; this blocks source, SQL, docs, configs, tests, dotfiles from the public.
// App assets (.html/.css/.js/.png + manifest.json) pass through to next().
const STAFF_ORIGIN = 'https://staff.micromobility.sa';
// The site's public address and the hosts it has had (2026-11-09: micromobilityrentals.pages.dev
// moved to experiences.micromobility.sa). Both lines are written by scripts/build-html.mjs from
// site.config.json: change the address there.
const SITE_ORIGIN = 'https://experiences.micromobility.sa';
const FORMER_HOSTS = ['micromobilityrentals.pages.dev'];
const SITE_HOST = new URL(SITE_ORIGIN).hostname;
// The app's own addresses (2026-09-27): one per section and sub-view - the same list as the
// router in app.src.html (STAFF_PATHS, CUST_PATHS, SUB_PATHS) and service-worker.js (APP_ROUTE);
// tests/paths.spec.ts checks the three agree. Pages has no file for /bookings/waitlist, so its
// 404 is answered with the app itself, for a GET navigation only: the app then opens on that
// section. Files always win, and anything else stays a 404.
const APP_ROUTE = /^\/(?:leaderboard|results|survey|reset|reserve|my-bookings|account|members|signup|bookings|saturday-ride|waitlist|sessions|dashboard|sales|inventory|workshop|customers|community|people|badge-requests|ask|testimonials|surveys|race-results|chat|safety|forgot-password|care|marketplace|reports|lockers|store|payments|custom-bikes|merch-orders|ambassadors|volunteers|vendors|website|messages|analytics|history|team|settings)(?:\/[a-z0-9-]+){0,2}\/?$/;
const STAFF_ROUTE = /^\/(?:bookings|saturday-ride|waitlist|sessions|dashboard|sales|inventory|workshop|customers|community|people|badge-requests|ask|testimonials|surveys|race-results|chat|safety|forgot-password|care|marketplace|reports|lockers|store|payments|custom-bikes|merch-orders|ambassadors|volunteers|vendors|website|messages|analytics|history|team|settings)(?:\/|$)/;
const isNavigation = (req) => {
  const mode = req.headers.get('sec-fetch-mode');
  return mode ? mode === 'navigate' : /text\/html/.test(req.headers.get('accept') || '');
};
// Who gets the app shell on an app address Pages has no file for: a navigation, or a client that says nothing
// about itself. Link-preview fetchers (WhatsApp, Facebook) send Accept: */* and no Sec-Fetch-* headers, and got
// the 404 with no link card (full review 2026-12-22). A browser always sends Sec-Fetch-Mode, so a script's or a
// fetch()'s request (cors, no-cors) and one that asks for JSON still get their 404.
const wantsShell = (req) => {
  const mode = req.headers.get('sec-fetch-mode');
  if (mode) return mode === 'navigate';
  const dest = req.headers.get('sec-fetch-dest');
  if (dest && dest !== 'document') return false;
  const accept = req.headers.get('accept') || '';
  return !accept || /text\/html|\*\/\*/.test(accept);
};

// ── The big files, tightly packed (25 December 2026) ─────────────────────────
// Cloudflare packs a static file loosely as it sends it. scripts/assemble-dist.mjs writes a copy of each of these packed as
// tight as brotli goes (<name>.br, about a quarter smaller), and a browser that reads brotli is given that copy, marked as
// packed already so nothing packs it again. Anything else - another method, a range, a browser that does not say br, no
// copy, an answer that is not the copy, an error - gets the plain file, as before. The copy keeps its own ETag, so "has it
// changed?" is still answered 304. MM_PLAIN=on among the Pages variables turns it off with the next deploy.
// On the site's own address Cloudflare's cache stands in front: it keeps the first answer of each ?v= address and unpacks it
// itself for a browser that does not read brotli (so never "no-transform" here). After MM_PLAIN, purge that cache too.
const PACKED = { '/app.js': 'text/javascript; charset=utf-8', '/app.css': 'text/css; charset=utf-8', '/staff.js': 'text/javascript; charset=utf-8' };
// What the browser itself accepts: Cloudflare rewrites the header on its way here and keeps the real one in cf.
function readsBrotli(req) {
  const real = req.cf && typeof req.cf.clientAcceptEncoding === 'string' ? req.cf.clientAcceptEncoding : req.headers.get('accept-encoding');
  return String(real || '').toLowerCase().split(',').some((x) => {
    const [name, ...params] = x.split(';').map((y) => y.trim());
    const q = params.find((y) => y.startsWith('q='));
    return name === 'br' && (!q || Number(q.slice(2)) > 0);
  });
}
const sameTag = (a, b) => a.trim().replace(/^W\//, '') === b.trim().replace(/^W\//, '');
async function packed(context, path) {
  const { request: req, env } = context;
  try {
    if ((req.method === 'GET' || req.method === 'HEAD') && !req.headers.has('range') && readsBrotli(req) && env && env.ASSETS && env.MM_PLAIN !== 'on') {
      const asked = req.headers.get('if-none-match');
      const res = await env.ASSETS.fetch(new Request(new URL(`${path}.br`, req.url), { headers: asked ? { 'if-none-match': asked } : {} }));
      const tag = res.headers.get('etag');
      const whole = res.status === 200 && !res.headers.has('content-encoding') && !/text\/html/i.test(res.headers.get('content-type') || '');
      if (whole || res.status === 304) {
        const headers = new Headers(res.headers);
        headers.set('content-type', PACKED[path]);
        headers.set('cache-control', 'public, max-age=31536000, immutable'); // as _headers has it for the plain file
        headers.set('vary', 'Accept-Encoding');
        if (res.status === 304 || (asked && tag && asked.split(',').some((x) => sameTag(x, tag)))) {
          headers.delete('content-length');
          return new Response(null, { status: 304, headers });
        }
        headers.set('content-encoding', 'br');
        return new Response(req.method === 'HEAD' ? null : res.body, { status: 200, headers, encodeBody: 'manual' });
      }
    }
  } catch { /* the plain file */ }
  return context.next();
}

const WEB_ORIGIN = 'https://micromobility.sa';
const PREVIEW_BOT = /facebookexternalhit|Facebot|WhatsApp\/|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Snap URL Preview|Pinterestbot/i;
// The rides the main website shows to everyone and books itself, by the event and the mark in the session's id: the same
// list as mmRide in app.src.html (tests/ride-links.spec.ts checks they agree).
const RIDE_MARK = { ev: 'event', nd: 'snd96', tw: 'workshop', rh: 'runher', df: 'community', yg: 'community', kt: 'community' };
export function rideOnWeb(ev, id) {
  const m = /^\d{4}-\d\d-\d\d(?:-(ev|nd|tw|rh|df|yg|kt))?(?:-\d{1,2})?$/.exec(id || '');
  return !!m && (m[1] ? ev === RIDE_MARK[m[1]] : ev === 'jcc' || ev === 'community');
}

export async function onRequest(context) {
  const raw = new URL(context.request.url).pathname;

  // Match on the DECODED path: Cloudflare decodes percent-encoding before serving a
  // static file, so a raw regex would miss "security-migration%2Esql" (%2E = '.').
  // Decode fully (handle double-encoding), lowercase, and normalise backslashes.
  let path = raw;
  try {
    let prev;
    do { prev = path; path = decodeURIComponent(path); } while (path !== prev && path.length < 4096);
  } catch {
    return notFound(); // malformed encoding — refuse
  }
  path = path.replace(/\\/g, '/').toLowerCase();
  // A control character (CR, LF, NUL...) has no place in any of our addresses. Decoded, one reached
  // the Location header of the staff redirect below, where a CR/LF made the Response constructor
  // throw: an uncaught exception, answered as a 500.
  if ([...path].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f)) return notFound();

  const blocked =
    /\.(sql|md|ts|mjs|lock|yml|yaml|toml|map|cjs|env|sh)$/.test(path) || // source / config / docs / data
    // Local databases: wrangler's dev state (.wrangler/state/**.sqlite plus its -wal/-shm
    // journals) was tracked in git until 2026-10-05 (now .gitignore'd), and a repo-root deploy
    // from a checkout that has it would otherwise serve it.
    /\.(sqlite3?|db)(-wal|-shm|-journal)?$/.test(path) ||
    // configs stay blocked; the PWA manifest, the translation packs, the city lists and the
    // phone-number rules the staff "Looks off" check reads are app assets. The rules file was
    // blocked with the configs, so production answered it 404 and every phone passed the check.
    (/\.json$/.test(path) && path !== '/manifest.json' && path !== '/manifest-staff.json' && path !== '/assets/phone-rules.json' && path !== '/assets/blood-info.json' &&
      !/^\/lang\/[a-z-]{2,24}\.json$/.test(path) && !/^\/cities\/[a-z]{2}\.json$/.test(path)) ||
    path === '/app.src' || /\/app\.src\.html$/.test(path) ||            // the readable app source
    path.startsWith('/tests/') ||
    path.startsWith('/visual/') ||                                     // the local screenshot harness (playwright.visual.config.ts)
    path.startsWith('/scripts/') ||
    path.startsWith('/functions/') ||
    // The ERP design bundle is 1.8 MB of internal reference, and one of its files carried a
    // real staff mobile number (replaced with invented ones 2026-10-05). It is a .html prototype,
    // so the extension allow-list let it through — block the whole directory by path instead.
    path.startsWith('/design_handoff_erp_reskin/') ||
    // The volunteer certificate's design source: its template, stylesheet, brand vectors and the
    // approved render. What the apps serve is built from it (assets/certificate.html and
    // certificate.css); the folder itself is internal, and .svg would otherwise pass.
    path.startsWith('/certificate/') ||
    path.startsWith('/.github/') ||
    path.startsWith('/.claude/') ||
    path.startsWith('/.wrangler/') ||
    // Anything inside a hidden directory, at any depth. The dotfile rule below only looks at the
    // last segment, so /.wrangler/state/v3/… walked straight past it. /.well-known/ stays open
    // for the files browsers and platforms fetch from there.
    /(^|\/)\.(?!well-known\/)[^/]+\//.test(path) ||
    /(^|\/)\.[^/]+$/.test(path);                                        // dotfiles (.gitignore, .prettierrc, …)

  if (blocked || /^\/(?:app\.js|app\.css|staff\.js)\.br$/.test(path)) return notFound();
  if (Object.hasOwn(PACKED, raw)) return packed(context, raw); // on every host, and on hold: files still load

  // The hold (2026-10-02, for the database move): with MM_HOLD=on among the Pages variables,
  // every page answers a short "back soon" page and every /api call a 503, so nobody books into a
  // database that is being copied. Files still load. A variable reaches the site with its next
  // deploy, so the hold goes up with one deploy and comes down with the next one without it.
  if (context.env && context.env.MM_HOLD === 'on') {
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ ok: false, error: 'hold' }), {
        status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '900', 'x-mm-hold': '1' },
      });
    }
    if (isNavigation(context.request)) return holdPage();
    // The app's shell, however it is asked for. The service worker answers an installed device's
    // navigations from its cache and refreshes the shell with a plain fetch of / (sec-fetch-mode
    // cors, not navigate), so the check above never saw it: every returning rider and every staff
    // device kept the app, writing straight to the database being copied. That fetch now gets the
    // hold page too, marked x-mm-hold, which the worker reads as "serve the hold page from now on"
    // (service-worker.js), and an open page's own probe of /api/hold gets the 503 above.
    if ((context.request.method === 'GET' || context.request.method === 'HEAD') &&
        (path === '/' || path === '/index.html' || APP_ROUTE.test(path))) return holdPage();
  }

  // A rider's own ticket page (/t/#<code>, 2026-12-27) is answered here, before the staff and former-address rules: the
  // code sits after the #, and the hand-over page below would carry it along in the address it builds. Another host of
  // ours sends the browser on with a bare redirect, which keeps what follows the # and shows it to no server.
  if (path === '/t' || path.startsWith('/t/')) return ticketPage(context, path);

  // The live customer address keeps no way into staff: the /staff/ stub, /?staff and an NFC
  // tag's /?bike= all go on to the staff address. A former address sends them there in one hop,
  // not by way of the new one. Previews and other hosts are untouched.
  const reqUrl = new URL(context.request.url);
  const host = reqUrl.hostname.toLowerCase();
  const former = FORMER_HOSTS.includes(host);
  // A copy whose staff address is its own (the staging copy, scripts/staging-build.mjs) sends nothing on to itself.
  if ((host === SITE_HOST || former) && new URL(STAFF_ORIGIN).hostname !== SITE_HOST) {
    const bike = (reqUrl.searchParams.get('bike') || '').trim();
    // A bike's own tag on a phone a rider is signed in on (mm_in has a b) and that staff never marked (mm_staff_tap): the
    // rider's "Problem with the bike" (2026-12-30; app.src.html _btgLink). Every other phone goes to staff, as below.
    const ck = context.request.headers.get('cookie') || '';
    if (/^\d{1,6}$/.test(bike) && /(?:^|; *)mm_in=w*b/.test(ck) && !/(?:^|; *)mm_staff_tap=1/.test(ck)) {
      return new Response(null, { status: 302, headers: { location: `${reqUrl.origin}/my-bookings?bikeproblem=${bike}`, 'cache-control': 'no-store' } });
    }
    if (path === '/staff' || path.startsWith('/staff/') || STAFF_ROUTE.test(path) || reqUrl.searchParams.has('staff') || reqUrl.searchParams.has('bike')) {
      // A staff section's own address keeps its path and query on the way over. The path is the
      // decoded one, so it is encoded again: a header value holds no character past U+00FF, and an
      // Arabic letter in the address made the Response constructor throw - a 500 (2026-10-07).
      const to = STAFF_ROUTE.test(path) && !reqUrl.searchParams.has('bike')
        ? STAFF_ORIGIN + encodeURI(path.replace(/\/+$/, '')) + reqUrl.search
        : STAFF_ORIGIN + '/' + (/^[0-9A-Za-z-]{1,40}$/.test(bike) ? '?bike=' + bike : '');
      return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } });
    }
  }

  if (former) return moved(context, reqUrl, path);

  // A chat's preview of a ride's link (2026-12-27): the ride's own page on the main website, which has its name, its day
  // and its picture. Only these fetchers, by the names they give themselves (a person's browser inside Snapchat or
  // Pinterest gives others): a person is sent on by the page itself, which alone knows whether they are signed in (mmGo
  // in app.src.html). Any other link keeps the app's own card, so a hidden or members' kind is never named.
  if (host === SITE_HOST && (path === '/' || /^\/reserve\/?$/.test(path)) && PREVIEW_BOT.test(context.request.headers.get('user-agent') || '')) {
    const ev = reqUrl.searchParams.get('ev') || '', id = reqUrl.searchParams.get('session') || '', lang = reqUrl.searchParams.get('lang') || '';
    if (rideOnWeb(ev, id)) {
      return new Response(null, { status: 302, headers: { location: `${WEB_ORIGIN}/experiences?ev=${ev}&session=${id}${/^[a-z]{2}$/.test(lang) ? '&lang=' + lang : ''}`, 'cache-control': 'no-store', vary: 'User-Agent' } });
    }
  }

  // Where a browser or a password manager opens "Change password" (the well-known address for it): the app's own page of it,
  // over the account. On the staff address, the account's Settings. Never cached.
  if (path === '/.well-known/change-password') {
    const to = /^staff\./i.test(host) ? '/settings' : '/account/password';
    return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store' } });
  }

  // staff.micromobility.sa serves the same app, and nothing on it is for search engines: its
  // robots.txt shuts every crawler out and every answer carries noindex.
  const staffHost = /^staff\./i.test(new URL(context.request.url).hostname);
  if (staffHost && path === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  let res = await context.next();
  const getOrHead = context.request.method === 'GET' || context.request.method === 'HEAD';
  if (res.status === 404 && getOrHead && APP_ROUTE.test(path) && wantsShell(context.request) && context.env && context.env.ASSETS) {
    // The app shell, asked for as / (never /index.html, which Pages answers with a 308). A HEAD gets its headers only.
    res = await context.env.ASSETS.fetch(new URL('/', context.request.url));
    if (context.request.method === 'HEAD') res = new Response(null, res);
  }
  if (context.request.method === 'GET' && (path === '/' || APP_ROUTE.test(path))) res = await ttSample(context.env, res);
  if (!staffHost) return res;
  const out = new Response(res.body, res);
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}

// Trusted Types, report only (web-security-4 step 1, 2026-12-26). Off unless MM_TT_REPORT among the Pages variables is a
// number: the share of page loads, in percent, 5 at most, that get the policy and tt-probe.js, which says once per load
// where the page writes markup (never what) to /api/csp-report. Nothing is ever refused. The copy keeps the page's ETag, so
// the service worker does not take it for a new release, and is not stored by the browser, so the next refresh is a plain one.
async function ttSample(env, res) {
  const share = Math.min(5, Number(env && env.MM_TT_REPORT) || 0);
  if (!(Math.random() * 100 < share) || res.status !== 200 || !/text\/html/.test(res.headers.get('content-type') || '')) return res;
  const out = new Response((await res.text()).replace(/<head>/i, '<head><script src="/tt-probe.js"></script>'), res);
  out.headers.delete('content-length');
  out.headers.set('cache-control', 'no-store');
  out.headers.set('Content-Security-Policy-Report-Only', "require-trusted-types-for 'script'");
  return out;
}

// ── A former address (2026-11-09) ─────────────────────────────────────────────
// Everything on it goes to the same path and query on SITE_ORIGIN, with three exceptions:
// - /api/* is still answered here. Pages opened before the move call it by a relative path, and
//   the database's push drain (_push_drain_call) posts to it; a redirect would break both (a
//   cross-origin redirect of a fetch fails CORS, and a POST would arrive as a GET).
// - /service-worker.js is a worker that retires the old one. A phone that opened the app here has
//   its worker answer every visit from the cache without asking the server, so a redirect alone
//   would never reach it; and a browser refuses a worker script that redirects, keeping the old
//   worker for good. This one replaces it, empties the caches, unregisters itself and tells the
//   open pages to reload, which then come to the server and are handed over.
// - A browser's visit gets the hand-over page instead of the 301. What the app keeps on the device
//   (the rider's sign-in, language, bookings waiting to be sent) is stored per address, so a bare
//   redirect would sign every rider out. The page carries it to SITE_ORIGIN in the address's
//   fragment, which no server sees, and the app there takes it in (app.src.html, the first script).
//   So does the old worker's own refresh of the shell (a same-origin fetch of /): it stores the
//   page, and the next visit it answers from the cache is handed over too.
// Crawlers, link previews and anything else send no Sec-Fetch-* headers and get the 301 itself.
const SHELL_PATH = (p) => p === '/' || p === '/index.html' || APP_ROUTE.test(p);
function moved(context, url, path) {
  const req = context.request;
  if (path.startsWith('/api/')) return context.next();
  if (path === '/service-worker.js') return retiredWorker();
  // The raw path and query, as the URL parser keeps them: percent-encoded, so always a valid header.
  const to = SITE_ORIGIN + (path === '/index.html' ? '/' : url.pathname) + url.search;
  const h = req.headers;
  const page = (h.get('sec-fetch-mode') === 'navigate' && h.get('sec-fetch-dest') === 'document') ||
    (h.get('sec-fetch-site') === 'same-origin' && h.get('sec-fetch-dest') === 'empty' && SHELL_PATH(path));
  if (req.method === 'GET' && page) return handOverPage(to);
  const keep = req.method === 'GET' || req.method === 'HEAD';
  return new Response(null, { status: keep ? 301 : 308, headers: { location: to, 'cache-control': 'public, max-age=3600' } });
}

// Runs on the former address, in the visitor's browser. It reads what the app stored there, takes
// it off that address (so a later visit to an old link hands over nothing a second time, and never
// overwrites a sign-in made since), retires any worker and cache left there, and goes on to the
// same path and query on SITE_ORIGIN. The original fragment rides along as mm-hash (a sign-in
// return carries #access_token=...). A fragment that is itself a hand-over is dropped: only this
// page writes one, from this device's own storage. Kept to what the app stores (cq_*, mm_*, and
// supabase-js's sb-*), per value and in all, so the address stays short enough for every browser.
// What it takes off is kept a week under mmho:<key> (bug hunt 2026-11-18): a browser that sends no
// referrer at all had the hand-over refused on SITE_ORIGIN, and the sign-in and waiting bookings were
// then on neither address. They go over again only to the app's own trip here (?mm-n=, the nonce it
// stored there), marked 'b:' so the app takes them from that trip alone, never from a crafted link.
const HAND_OVER_JS = `(function(){
var TO=${JSON.stringify(SITE_ORIGIN)},KEEP=/^(cq_|mm_|sb-)/,SKIP=/^(cq_snapshot|cq_staff|cq_role|cq_team|cq_access|cq_op_|cq_kiosk|cq_booth|cq_desk_|cq_sales_|cq_ct_|cq_ho$|cq_weather|cq_errors|cq_full_log)/,FIRST=/^(cq_session|sb-|cq_lang|mm_lang|cq_book_outbox|cq_ref|cq_device_id)/;
var BK='mmho:',now=Date.now(),ask=/[?&]mm-n=[0-9a-f]{16,64}(?:&|$)/.test(location.search),back=false;
var hash=location.hash.replace(/^#/,'');if(/^mm-move=/.test(hash))hash='';
var path=location.pathname==='/index.html'?'/':location.pathname,dest=TO+path+location.search,list=[],data={},size=0,taken=[];
function keys(st){var ks=[];try{for(var i=0;i<st.length;i++)ks.push(st.key(i));}catch(e){}return ks;}
function read(st,tag,bk){try{keys(st).forEach(function(k){var b=!!k&&k.indexOf(BK)===0,n=b?k.slice(BK.length):k,v;if(!k||b!==bk)return;v=st.getItem(k);if(v!=null&&KEEP.test(n)&&!SKIP.test(n)&&v.length<=16384)list.push([tag,n,v,st,b]);});}catch(e){}}
try{var at=+localStorage.getItem('mmho@')||0;if(at&&now-at>6048e5){[localStorage,sessionStorage].forEach(function(st){keys(st).forEach(function(k){if(k&&k.indexOf(BK)===0)st.removeItem(k);});});localStorage.removeItem('mmho@');}}catch(e){}
read(window.localStorage,'l',false);read(window.sessionStorage,'s',false);
if(ask){var live={},m0=list.length;for(var x=0;x<m0;x++)live[list[x][0]+':'+list[x][1]]=1;read(window.localStorage,'l',true);read(window.sessionStorage,'s',true);list=list.filter(function(e,i){return i<m0||!live[e[0]+':'+e[1]];});}
list.sort(function(a,b){return (FIRST.test(b[1])?1:0)-(FIRST.test(a[1])?1:0);});
for(var i=0;i<list.length;i++){var e=list[i];if(size+e[1].length+e[2].length>24000)continue;data[e[0]+':'+e[1]]=e[2];size+=e[1].length+e[2].length;taken.push(e);if(e[4])back=true;}
var frag=hash;
if(taken.length){try{
if(back)data['b:']='1';
var b=btoa(unescape(encodeURIComponent(JSON.stringify(data)))).split('+').join('-').split('/').join('_').replace(/=+$/,'');
frag='mm-move='+b+(hash?'&mm-hash='+encodeURIComponent(hash):'');
var kept=false;for(var j=0;j<taken.length;j++)if(!taken[j][4])try{taken[j][3].setItem(BK+taken[j][1],taken[j][2]);taken[j][3].removeItem(taken[j][1]);kept=true;}catch(e){}
if(kept)try{localStorage.setItem('mmho@',String(now));}catch(e){}
}catch(e){frag=hash;}}
var gone=false;function go(){if(gone)return;gone=true;location.replace(dest+(frag?'#'+frag:''));}
setTimeout(go,700);
var jobs=[];
try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister();}));}));}catch(e){}
try{if(window.caches)jobs.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k);}));}));}catch(e){}
if(jobs.length&&window.Promise)Promise.all(jobs).then(go,go);else go();
})();`;

function handOverPage(to) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const where = esc(SITE_HOST);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="origin"><meta name="color-scheme" content="light dark">
<link rel="canonical" href="${esc(to)}"><title>MicroMobility Experiences</title>
<noscript><meta http-equiv="refresh" content="0;url=${esc(to)}"></noscript>
<script nonce="${nonce}">${HAND_OVER_JS}</script>
</head><body><noscript>
<p>MicroMobility Experiences has moved to <a href="${esc(to)}">${where}</a>.</p>
<p dir="rtl" lang="ar">انتقلت تجارب مايكروموبيليتي إلى <a href="${esc(to)}">${where}</a>.</p>
</noscript></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex',
      // The app on SITE_ORIGIN takes a hand-over only from a page whose origin the browser names as
      // a former address, or on its own trip here with the nonce it stored (mm-n): no third party can
      // plant a sign-in on a rider's phone with a crafted link.
      'referrer-policy': 'origin', 'link': `<${to}>; rel="canonical"`, 'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

// The worker a phone that used the former address finds on its next update check (any visit, and
// the open app's hourly reg.update()). It answers nothing (no fetch handler), so from the moment
// it takes over every request goes to the network. Activating, it empties every cache the old
// worker kept, unregisters, and says 'shell-updated': the app's own update path then reloads the
// page (at once if it only just opened, else from its Refresh bar or when it is next hidden), and
// that load is handed over. Never cached, so the browser always sees this exact script.
const RETIRED_WORKER = `// ${FORMER_HOSTS.join(', ')} moved to ${SITE_ORIGIN} (2026-11-09). This worker retires the old one.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim().catch(function () {})
    .then(function () { return caches.keys(); })
    .then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })
    .catch(function () {})
    .then(function () { return self.registration.unregister(); })
    .catch(function () {})
    .then(function () { return self.clients.matchAll({ type: 'window' }); })
    .then(function (cs) { cs.forEach(function (c) { c.postMessage({ type: 'shell-updated', take: 1e6 }); }); })
    .catch(function () {}));
});
`;
function retiredWorker() {
  return new Response(RETIRED_WORKER, {
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

// ── A rider's own ticket page (/t/, 2026-12-27) ──────────────────────────────
// Opened by somebody with no account, by a link that is itself the key: nothing of it is kept, indexed, framed or named to
// another site. Its policy is the page's own, tighter than the site's (_headers): its own files and the database, no
// analytics, no reports. scripts/serve.mjs answers with the same headers, so the suite runs under them.
export function ticketHeaders(h, path) {
  const db = /https:\/\/[a-z0-9]+\.supabase\.co/.exec(h.get('content-security-policy') || '');
  h.set('Content-Security-Policy', `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'${db ? ' ' + db[0] : ''}; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`);
  h.set('Referrer-Policy', 'no-referrer');
  h.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  h.delete('Reporting-Endpoints');
  if (!/\.(?:css|js)$/.test(path) || path === '/t/sw.js') h.set('Cache-Control', 'no-store');
  return h;
}
async function ticketPage(context, path) {
  const host = new URL(context.request.url).hostname.toLowerCase();
  if ((FORMER_HOSTS.includes(host) || host === new URL(STAFF_ORIGIN).hostname) && host !== SITE_HOST) {
    return new Response(null, { status: 302, headers: { location: SITE_ORIGIN + '/t/', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }
  if (path === '/t') return new Response(null, { status: 302, headers: { location: '/t/', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  const res = await context.next(), out = new Response(res.body, res);
  ticketHeaders(out.headers, path);
  return out;
}

function notFound() {
  return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

function holdPage() {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="60">
<title>MicroMobility - back soon</title>
<style>
:root{color-scheme:light dark;--bg:#f6f5f2;--fg:#16181d;--mute:#5d6470;--card:#fff;--line:#e3e1dc}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#eef0f3;--mute:#a3aab5;--card:#1b1e23;--line:#2c3038}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);
font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif;padding:16px;box-sizing:border-box}
main{box-sizing:border-box;max-width:440px;width:100%;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:28px 24px}
h1{font-size:20px;margin:0 0 8px}p{margin:0;color:var(--mute)}
section+section{margin-top:22px;padding-top:22px;border-top:1px solid var(--line)}
</style></head><body><main>
<section><h1>We'll be back in a few minutes</h1>
<p>We're moving MicroMobility to a new home, so booking is paused for a short while. Your bookings are safe. This page opens the site again by itself when it's ready.</p></section>
<section dir="rtl" lang="ar"><h1>سنعود خلال دقائق</h1>
<p>ننقل مايكروموبيليتي إلى مكان جديد، لذا توقّف الحجز لفترة قصيرة. حجوزاتك محفوظة، وستفتح هذه الصفحة الموقع من جديد تلقائياً حين يجهز.</p></section>
</main></body></html>`;
  return new Response(html, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '900', 'x-mm-hold': '1',
      'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
