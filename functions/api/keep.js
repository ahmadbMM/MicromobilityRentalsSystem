// The sign-in this site's own server keeps (2026-12-27), so a rider stays signed in when Safari empties what the page
// stored (seven days without a tap there), and so the main website knows who signed in here.
//
// Three cookies, all set here, never by a script (Safari cuts a script's own cookies to seven days):
//   __Host-mm_keep  the key. HttpOnly, Secure, this host alone, 400 days. Random, and changed by every use; the database
//                   holds only its SHA-256, tied to the account's present session token (customer_keeps, migration
//                   20261227110000), so a new password, "Sign out of all devices", a staff sign-out or a deletion ends it.
//   mm_in           no secret: which of our two sites hold a key in this browser, one letter each: b this one, w the main
//                   website. Both sites and their scripts read it, to know whether there is anything to ask for.
//   __Host-mm_off   "the rider logged out on the main website": the page here ends its own copy of the sign-in (_kpOff in
//                   app.src.html). This host alone; the page takes it away at the next sign-in, never an answer here.
//
// POST /api/keep, JSON {do}:
//   save {id, token}  own page, after a sign-in                   {ok:true}
//   open              own page, nobody signed in there            {ok:true, id, name, token}
//   code              the main website's page                     {ok:true, code}  one use, two minutes (customer_handoff_create)
//   drop              own page or the main website's: Log out     {ok:true}
// or {ok:false, error}: gone (no key, or it opens nothing any more: both cookies say so too), denied (save: not this
// account's token), busy (the database did not answer: nothing changed, ask later), origin, bad.
//
// Who may ask is the Origin header, exactly: this site's own page, and for code and drop the main website's. No other
// address of micromobility.sa is trusted, and a page anywhere else cannot forge the header. The key and the token are
// never logged and never put in an address.
const WEB = 'https://micromobility.sa'; // the main website (the staging copy's build writes its own here)
const KEY = '__Host-mm_keep', IN = 'mm_in', OFF = '__Host-mm_off';
const AGE = 400 * 86400; // the longest a browser keeps a cookie
const MAX_BODY = 2048;
const isKey = (v) => /^[0-9a-f]{64}$/.test(String(v || ''));

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url), host = url.hostname.toLowerCase();
  const origin = request.headers.get('origin') || '';
  const web = origin === WEB, own = origin === url.origin;
  // The staff address keeps no rider's sign-in.
  if (/^staff\./.test(host) || !(web || own)) return answer({ ok: false, error: 'origin' }, 403);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...cors(web), 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
  }
  if (request.method !== 'POST') return answer({ ok: false, error: 'bad' }, 405, web, [], { allow: 'POST, OPTIONS' });
  // JSON alone: a form or a plain text post, which a browser sends without asking first, is refused.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return answer({ ok: false, error: 'bad' }, 415, web);
  let b = null;
  try { b = JSON.parse(await readCapped(request, MAX_BODY)); } catch { /* not JSON, or too long */ }
  const act = b && typeof b === 'object' ? b.do : '';
  if (!['save', 'open', 'code', 'drop'].includes(act)) return answer({ ok: false, error: 'bad' }, 400, web);
  if (act === 'code' ? !web : act !== 'drop' && !own) return answer({ ok: false, error: 'origin' }, 403, web);

  const jar = request.headers.get('cookie'), key = cookies(jar, KEY)[0] || '';
  const later = (p) => { try { context.waitUntil(p); } catch { p.catch(() => {}); } };
  // What this browser holds after the answer: the letters of the main website stay as they are.
  const set = (k, off) => [
    `${KEY}=${k}; Path=/; Max-Age=${k ? AGE : 0}; HttpOnly; Secure; SameSite=Lax`,
    letters(jar, host, !!k),
    ...(off ? [`${OFF}=1; Path=/; Max-Age=${AGE}; Secure; SameSite=Lax`] : []),
  ];

  if (act === 'save') {
    if (typeof b.id !== 'string' || !b.id || b.id.length > 100 || !/^[A-Za-z0-9_-]{16,200}$/.test(String(b.token || ''))) return answer({ ok: false, error: 'bad' }, 400);
    const r = await rpc(env, 'customer_keep_create', { p_id: b.id, p_token: b.token, p_site: 'b' });
    if (!r) return answer({ ok: false, error: 'busy' }, 503);
    if (!r.ok || !isKey(r.key)) return answer({ ok: false, error: 'denied' });
    if (isKey(key)) later(rpc(env, 'customer_keep_drop', { p_key: key })); // the one this browser had
    return answer({ ok: true }, 200, false, set(r.key));
  }

  if (act === 'drop') {
    // The cookies go whatever the database says: from here on this browser opens nothing. A row that could not be deleted
    // is tried once more behind the answer.
    if (isKey(key) && !(await rpc(env, 'customer_keep_drop', { p_key: key }))) {
      later(new Promise((r) => globalThis.setTimeout(r, 1500)).then(() => rpc(env, 'customer_keep_drop', { p_key: key })));
    }
    return answer({ ok: true }, 200, web, set('', web));
  }

  const r = isKey(key) ? await rpc(env, 'customer_keep_open', { p_key: key }) : { ok: false };
  if (!r) return answer({ ok: false, error: 'busy' }, 503, web);
  if (!r.ok || !isKey(r.key) || !r.id || !r.token) return answer({ ok: false, error: 'gone' }, 200, web, set(''));
  if (act === 'open') return answer({ ok: true, id: r.id, name: r.name || '', token: r.token }, 200, false, set(r.key));
  const code = await rpc(env, 'customer_handoff_create', { p_id: r.id, p_token: r.token });
  return /^[0-9a-f]{48}$/.test(String(code || ''))
    ? answer({ ok: true, code }, 200, web, set(r.key))
    : answer({ ok: false, error: 'busy' }, 503, web, set(r.key)); // the key changed all the same
}

// The database's functions, with the service key where the Pages project has one, else the public key. null = no answer
// (unreachable, too slow, or a database without the functions yet).
async function rpc(env, fn, args) {
  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  for (const k of [env.SUPABASE_SERVICE_KEY, env.SUPABASE_ANON_KEY]) {
    if (!k) continue;
    try {
      const r = await fetch(`${SUPA}/rest/v1/rpc/${fn}`, {
        method: 'POST', signal: globalThis.AbortSignal.timeout(8000),
        headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      if (r.ok) return await r.json();
      if (r.status !== 401 && r.status !== 403) return null; // a service key that is refused: the public one is asked
    } catch { return null; }
  }
  return null;
}

function cookies(header, name) {
  return String(header || '').split(';').map((p) => p.trim()).filter((p) => p.startsWith(name + '=')).map((p) => p.slice(name.length + 1));
}

// The letters as this browser sent them, with this site's own put in or taken out, for both sites to read.
function letters(jar, host, on) {
  const now = new Set(cookies(jar, IN).join('').replace(/[^bw]/g, ''));
  if (on) now.add('b'); else now.delete('b');
  const domain = host.endsWith('.micromobility.sa') ? '; Domain=.micromobility.sa' : '';
  return `${IN}=${[...now].sort().join('')}${domain}; Path=/; Max-Age=${now.size ? AGE : 0}; Secure; SameSite=Lax`;
}

const cors = (web) => ({ vary: 'Origin, Cookie', ...(web ? { 'access-control-allow-origin': WEB, 'access-control-allow-credentials': 'true' } : {}) });
function answer(obj, status = 200, web = false, set = [], more = {}) {
  const h = new globalThis.Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', ...cors(web), ...more });
  for (const c of set) h.append('set-cookie', c);
  return new Response(JSON.stringify(obj), { status, headers: h });
}

// The body, up to a limit: one that says it is longer, or turns out longer, is not read on.
async function readCapped(request, max) {
  if (Number(request.headers.get('content-length')) > max) throw new Error('too long');
  if (!request.body) return '';
  const reader = request.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { reader.cancel().catch(() => {}); throw new Error('too long'); }
    parts.push(value);
  }
  return new TextDecoder().decode(await new globalThis.Blob(parts).arrayBuffer());
}
