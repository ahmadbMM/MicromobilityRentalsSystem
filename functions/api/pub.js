// The reads every rider's page asks and every rider gets the same answer to, answered from Cloudflare's cache
// (2026-12-11; the user: "on peak hours the system is crashing and lagging so much, find me solutions").
//
// On 5, 6 and 8 December the database stalled when 100 to 160 riders opened the booking app within the hour. About a
// quarter of what their pages asked was the same for all of them: the bikes, the prices, the site's texts, the stock,
// the places taken, the sessions open to all, the merch drop, the survey. Each of those now reaches the database once per few seconds however
// many phones ask: the page (_pubTry in app.src.html) sends them here, and this function keeps the database's answer
// in the cache of the data centre for a short time.
//
//   GET /api/pub?p=<table>?<PostgREST query>      one of TABLES, read with the public key
//   GET /api/pub?p=rpc/<function>                 one of RPCS, called with no arguments
//   &o=1                                          the page asked for one object, not a list
//
// It reads with the public (anon) key and nothing else, whatever the caller sent: it can hand out only what anybody
// can already read from the database with the key in the page, and the lists below keep it to the reads the page
// makes. Anything but a clean answer from the database (and any request this does not know) is answered without the
// x-pub header, and the page then asks the database itself, so a refusal or an error reaches the rider as before.
//
// Seconds each answer is kept. The page does not come here for the first three and the sessions for a few seconds after it saved
// something or heard of a change (PUB_HOLD_MS there is the longest of them), counted again from the moment the save is
// answered, so an answer cached while the save was on its way has run out before the hold does, and a rider never reads
// an answer older than their own booking.
const TABLES = { bikes: 8, inventory: 8, queue_public: 8, ride_prices: 60, site_content: 60 };
// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const RPCS = {
  sessions_public: 8, // the nights every visitor may see; the ones behind a tag are my_gated_sessions, which never comes here
  merch_public: 60, survey_public: 60, saturday_link_only: 30, xp_kind_ratings: 60, public_rider_score: 60,
  badge_weeks: 60, badge_catalog: 60,
};
const QUERY_OK = /^[A-Za-z0-9_.,:*()=&%!"'+\- ]{0,1500}$/;

// Every upstream ask has a time limit (full review 2026-12-22): a slow service ends as an error answer, not a hang.
const fetchT = (url, init) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(8000) });

export async function onRequestGet(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  const p = u.searchParams.get('p') || '';
  const one = u.searchParams.get('o') === '1';
  const m = /^(rpc\/)?([a-z_]{1,40})(?:\?(.*))?$/.exec(p);
  if (!m) return no(400);
  const isRpc = !!m[1], name = m[2], query = m[3] || '';
  const ttl = isRpc ? RPCS[name] : TABLES[name];
  if (!ttl || (isRpc && query) || !QUERY_OK.test(query)) return no(400);

  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return no(501);

  let cache;
  const key = new Request(`${u.origin}/__pub/${one ? 'o' : 'a'}/${encodeURIComponent(p)}`);
  try { cache = caches.default; } catch { cache = null; }
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return out(await hit.arrayBuffer(), hit.headers, 'hit');
    } catch { /* a cache that does not answer is a miss */ }
  }

  let r;
  try {
    const headers = {
      apikey: ANON, ...keyAuth(ANON),
      Accept: one ? 'application/vnd.pgrst.object+json' : 'application/json',
    };
    r = isRpc
      ? await fetchT(`${SUPA}/rest/v1/rpc/${name}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' })
      : await fetchT(`${SUPA}/rest/v1/${name}${query ? '?' + query : ''}`, { headers });
  } catch { return no(502); }
  if (r.status !== 200) return no(502);
  const body = await r.arrayBuffer();
  if (cache) {
    const keep = { 'Content-Type': r.headers.get('Content-Type') || 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${ttl}` };
    const range = r.headers.get('Content-Range');
    if (range) keep['Content-Range'] = range;
    try { context.waitUntil(cache.put(key, new Response(body.slice(0), { status: 200, headers: keep }))); } catch { /* not kept: the next one asks again */ }
  }
  return out(body, r.headers, 'miss');
}

// What the page gets: never kept by a browser or by anything between, and marked as this function's own answer.
function out(body, from, how) {
  const headers = {
    'Content-Type': from.get('Content-Type') || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Pub': how,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin', // the page's own reads: no other site loads them
  };
  const range = from.get('Content-Range');
  if (range) headers['Content-Range'] = range;
  return new Response(body, { status: 200, headers });
}

function no(status) {
  return new Response(JSON.stringify({ ok: false }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin' } });
}
