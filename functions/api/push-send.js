// Sends a Web Push notification to a rider's registered browsers.
//
// Activates only when VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY + SUPABASE_SERVICE_KEY are set
// as Cloudflare Pages env vars; until then it is a no-op, so calling it is always safe —
// the same dormant-until-configured pattern as booking-confirm.js.
//
// This implements RFC 8291 (aes128gcm payload encryption) and RFC 8292 (VAPID) directly
// against WebCrypto, because Workers cannot use the Node web-push library. The parts worth
// knowing when reading it:
//   • VAPID is an ES256 JWT proving WE sent this, signed with the private key whose public
//     half the browser saw at subscribe() time.
//   • The payload is encrypted to the SUBSCRIPTION's key, not ours: we generate a throwaway
//     ECDH pair per message, derive a shared secret with the browser's p256dh key, mix in
//     its auth secret and a random salt via HKDF, and AES-GCM the padded plaintext.
//   • The push service never sees the plaintext. It only routes the ciphertext.
//
// Only staff may call it: the body carries a staff Supabase access token, which is verified
// against the staff table before anything is sent. Otherwise anyone could push arbitrary
// text to every rider who ever enabled notifications.

// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
// A staff account may send this many notifications in this many minutes (counted in staff_actions).
const PUSH_LIMIT = 30;
// The rider app's address: every tap leads there, whichever host made the call. It was the caller's own, so a push sent
// from the staff panel (staff.micromobility.sa, the same Pages project) or a drain asked for there led to the staff host,
// and a waitlist offer's ?claim= was lost (bug hunt 2026-11-18). Written by scripts/build-html.mjs from site.config.json,
// as functions/_middleware.js's SITE_ORIGIN is: change the address there.
const SITE_ORIGIN = 'https://experiences.micromobility.sa';
const PUSH_WINDOW_MIN = 10;
// A store order's status (2026-11-18, the website's N04): the customer turned it on for that order on its page on the
// website (store_after_push), so the tap opens that page there, never the booking app. The staging database's orders open
// on the staging website.
const STORE_URL = /^\/store\/order\/(\d{1,9})\?k=([0-9a-f]{32})$/;
const webOrigin = (supa) => (/jkfhiszcnuvoftvkzaye/.test(String(supa || '')) ? 'https://staging.micromobility.sa' : 'https://micromobility.sa');

// Every upstream ask has a time limit (full review 2026-12-22): a slow service ends as an error answer, not a hang.
const fetchT = (url, init) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(8000) });

export async function onRequestPost(context) {
  const { request, env } = context;
  const PUB = env.VAPID_PUBLIC_KEY, PRIV = env.VAPID_PRIVATE_KEY;
  const SERVICE = env.SUPABASE_SERVICE_KEY;
  if (!PUB || !PRIV || !SERVICE) return json({ ok: false, skipped: 'not configured' });

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad body' }, 400); }
  // The database's own notifications (push_outbox, rentals 20261108180000: a referral's free ride and its last week),
  // asked for by its pg_cron job. No token: a caller can only make what is already queued go out sooner. With
  // PUSH_DRAIN_KEY among the Pages variables, a drain must carry it in x-drain-key, so a stranger cannot spend this
  // function's requests and the database's reads by asking in a loop (full review 2026-12-22); without the variable it is
  // as before. The database's _push_drain_call sends the value site_keys holds under 'push-drain' (20261225200000), and no
  // header while there is none: store it there first, then set the variable to that same value.
  if (body && body.drain === true) {
    if (env.PUSH_DRAIN_KEY && !sameText(request.headers.get('x-drain-key') || '', String(env.PUSH_DRAIN_KEY))) return json({ ok: false, error: 'forbidden' }, 403);
    return drain(request, env, PUB, PRIV, SERVICE);
  }
  const { staffToken, customerId, title, message, url, tag, lang } = body || {};
  if (!staffToken || !customerId || !title) return json({ ok: false, error: 'missing fields' }, 400);
  const store = body.store === true, so = store ? STORE_URL.exec(String(url || '')) : null;
  if (store && !so) return json({ ok: false, error: 'bad url' }, 400);

  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: 'no anon key' }, 500);

  // Staff who may change bookings only. A valid Supabase Auth session is not enough, nor is any staff row: is_staff()
  // also lets in the view-only Owner role and the scan-only Door role, and a push is a write to a rider (bug hunt
  // 2026-11-18). The staff pushes are the Bookings ones (a place moved up, a freed place offered), so the test is
  // _staff_mod('queue', true), the one the database holds those writes to.
  const who = await fetchT(`${SUPA}/rest/v1/rpc/_staff_mod`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_mod: store ? 'store' : 'queue', p_edit: true }), // a store order's status: the staff who may work the Store
  });
  if (!who.ok || (await who.json().catch(() => null)) !== true) return json({ ok: false, error: 'not staff' }, 403);

  // Who is sending: the staff account behind the token. Every send is written to staff_actions
  // (the audit trail staff read in History > Log) with the service key, and the same rows are
  // the rate limit: a staff account may send PUSH_LIMIT notifications per PUSH_WINDOW_MIN
  // minutes. A counter in this isolate would not do: Workers run many isolates and drop them at
  // will, so the count lives in the database the sends are recorded in.
  const meRes = await fetchT(`${SUPA}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${staffToken}` } });
  const me = meRes.ok ? await meRes.json().catch(() => null) : null;
  const uid = me && typeof me.id === 'string' ? me.id : '';
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return json({ ok: false, error: 'not staff' }, 403);
  const countUsed = async () => {
    const since = new Date(Date.now() - PUSH_WINDOW_MIN * 60000).toISOString();
    const countRes = await fetchT(
      `${SUPA}/rest/v1/staff_actions?user_id=eq.${uid}&action=like.${encodeURIComponent('push:*')}&at_server=gte.${encodeURIComponent(since)}&select=id`,
      { method: 'HEAD', headers: { apikey: SERVICE, ...keyAuth(SERVICE), Prefer: 'count=exact' } },
    );
    const range = countRes.ok ? countRes.headers.get('content-range') || '' : '';
    return Number((range.split('/')[1]) || 'NaN');
  };
  const used = await countUsed();
  if (!Number.isFinite(used)) return json({ ok: false, error: 'rate check failed' }, 503); // refused rather than unmetered
  if (used >= PUSH_LIMIT) return json({ ok: false, error: 'rate limited', limit: PUSH_LIMIT, minutes: PUSH_WINDOW_MIN }, 429);

  // A store order's status goes only to the account that asked for it on that order's page (store_after_push), and only
  // while that order is the one the address names (its number and key): the customer's own choice, for that order alone.
  if (store) {
    const ok = await storeAsked(SUPA, SERVICE, customerId, so[1], so[2]);
    if (ok === null) return json({ ok: false, error: 'lookup failed' }, 502);
    if (!ok) return json({ ok: true, sent: 0, reason: 'not asked' });
  }
  // The rider's own choice first: a staff push is about their rides, and a rider who switched "My rides" off (and kept
  // Community on, so the browser stays subscribed) is not sent one - the hold _push_outbox_gate puts on the database's
  // own 'rides' pushes (20261114000200_push_consent). Service-role reads: neither table is readable with the anon key.
  // A store order's notification is not about rides: the order's own switch above decides it.
  const prefsRes = await fetchT(
    `${SUPA}/rest/v1/push_prefs?customer_id=eq.${encodeURIComponent(customerId)}&select=rides`,
    { headers: { apikey: SERVICE, ...keyAuth(SERVICE) } },
  );
  if (!prefsRes.ok) return json({ ok: false, error: 'lookup failed' }, 502);
  const prefs = await prefsRes.json().catch(() => null);
  if (!Array.isArray(prefs)) return json({ ok: false, error: 'lookup failed' }, 502);
  if (!store && prefs[0] && prefs[0].rides === false) return json({ ok: true, sent: 0, reason: 'rides off' });
  // A browser that failed three times is skipped, as the gate skips it.
  const subsRes = await fetchT(
    `${SUPA}/rest/v1/push_subscriptions?customer_id=eq.${encodeURIComponent(customerId)}&fail_count=lt.3&select=*`,
    { headers: { apikey: SERVICE, ...keyAuth(SERVICE) } },
  );
  if (!subsRes.ok) return json({ ok: false, error: 'lookup failed' }, 502);
  const subs = await subsRes.json();
  if (!Array.isArray(subs) || !subs.length) return json({ ok: true, sent: 0, reason: 'no subscriptions' });

  const origin = store ? webOrigin(SUPA) : SITE_ORIGIN;
  // The record first: a send that is not on record is not sent.
  const logRes = await fetchT(`${SUPA}/rest/v1/staff_actions?select=id`, {
    method: 'POST',
    headers: { apikey: SERVICE, ...keyAuth(SERVICE), 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({
      at: new Date().toISOString(), user_id: uid, view: 'push',
      action: `push: ${String(title).slice(0, 120)} -> ${String(customerId).slice(0, 64)}`.slice(0, 300),
    }),
  });
  if (!logRes.ok) return json({ ok: false, error: 'audit failed' }, 502);
  // Counted again with this send's own row in: the count above and the record are two steps, so parallel calls
  // all read the same count and all sent, past PUSH_LIMIT (bug hunt 2026-10-28). Every call is on record before
  // it counts, so only the first PUSH_LIMIT can see a count within it; the rest take their row back and stop.
  const usedNow = await countUsed();
  if (!Number.isFinite(usedNow) || usedNow > PUSH_LIMIT) {
    const mine = await logRes.json().catch(() => null);
    const id = Array.isArray(mine) && mine[0] && mine[0].id != null ? mine[0].id : null;
    if (id != null) await fetchT(`${SUPA}/rest/v1/staff_actions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { apikey: SERVICE, ...keyAuth(SERVICE) } }).catch(() => {}); // fire-and-forget: a row left behind only counts against this account
    return Number.isFinite(usedNow) ? json({ ok: false, error: 'rate limited', limit: PUSH_LIMIT, minutes: PUSH_WINDOW_MIN }, 429) : json({ ok: false, error: 'rate check failed' }, 503);
  }
  const payload = payloadFor({ title, body: message, url, tag, lang }, origin);

  const results = await Promise.all(subs.map((s) => sendOne(s, payload, PUB, PRIV, env)));
  const sent = results.filter((r) => r.ok).length;

  // Clean up endpoints the push service says are gone. Leaving them behind means every
  // future send does pointless work and the failure count is meaningless.
  const dead = results.filter((r) => r.gone).map((r) => r.endpoint);
  if (dead.length) {
    await Promise.all(dead.map((ep) => fetchT(
      `${SUPA}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}`,
      { method: 'DELETE', headers: { apikey: SERVICE, ...keyAuth(SERVICE) } },
    ).catch(() => {})));
  }
  // Each browser's outcome, within what is left of the 50 subrequests (the calls above, a send and at most a removal each).
  const room = 48 - (store ? 9 : 7) - subs.length - dead.length;
  await Promise.all(subResultWrites(SUPA, SERVICE, customerId, subs, results).slice(0, Math.max(0, room)).map((w) => fetch(w.url, w.init).catch(() => {})));

  return json({ ok: true, sent, total: subs.length, removed: dead.length });
}

// Sends what push_outbox holds, oldest first, a batch per call. Each row is claimed (sent_at set while still empty)
// before it goes, so two drains at once send it once; one older than three days is marked stale and not sent; the
// outcome is written back. Gone endpoints are dropped as in a staff send.
// Cloudflare's free plan allows 50 subrequests per call (ig-followers.js): the list is one, a row costs its claim,
// its browsers' read and its outcome, plus a send and at most a removal per browser. A row cut off half way kept
// sent_at and 'sending' for good and was never sent (bug hunt 2026-11-10), so a row is only claimed while there is
// room for it, and one that cannot go after all is given back (sent_at empty again) for the next drain.
// The rows are read whole (select=*): the queue's own columns (cat, lang) arrive without this file naming them, and a
// database without them still answers.
const DRAIN_MAX = 15;          // 1 + 15 x 3 = 46: a batch of riders without browsers fits one call
const DRAIN_SUBREQ_MAX = 48;
const STALE_MS = 3 * 864e5;
async function drain(request, env, PUB, PRIV, SERVICE) {
  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const H = { apikey: SERVICE, ...keyAuth(SERVICE) };
  let sub = 0; // the subrequests this call has made (DRAIN_SUBREQ_MAX)
  const call = (url, init) => { sub++; return fetchT(url, init); };
  const listRes = await call(`${SUPA}/rest/v1/push_outbox?sent_at=is.null&order=id.asc&limit=${DRAIN_MAX}&select=*`, { headers: H });
  if (!listRes.ok) return json({ ok: false, error: 'lookup failed' }, 502);
  const rows = await listRes.json().catch(() => []);
  const origin = SITE_ORIGIN; // never the host the drain was asked for on
  const mark = (id, patch, only) => call(`${SUPA}/rest/v1/push_outbox?id=eq.${encodeURIComponent(id)}${only ? '&sent_at=is.null' : ''}`, {
    method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(patch),
  });
  const release = (id) => mark(id, { sent_at: null, result: null }).catch(() => {});
  let sent = 0, done = 0;
  for (const m of Array.isArray(rows) ? rows : []) {
    if (sub + 3 > DRAIN_SUBREQ_MAX) break; // no room for its claim, read and outcome: it waits for the next drain
    const claim = await mark(m.id, { sent_at: new Date().toISOString(), result: 'sending' }, true).catch(() => null);
    const got = claim && claim.ok ? await claim.json().catch(() => []) : [];
    if (!Array.isArray(got) || !got.length) continue; // another drain has it
    let result = 'stale';
    if (Date.now() - Date.parse(m.created_at) <= STALE_MS) {
      // A read that fails or throws (the network, or Cloudflare refusing one more) ends the pass: the row goes back.
      let subs = null;
      try {
        // A browser that failed three times is skipped, as the staff send and the database's gate skip it.
        const subsRes = await call(`${SUPA}/rest/v1/push_subscriptions?customer_id=eq.${encodeURIComponent(m.customer_id)}&fail_count=lt.3&select=*`, { headers: H });
        if (subsRes.ok) subs = await subsRes.json().catch(() => null);
      } catch { subs = null; }
      if (!Array.isArray(subs)) { await release(m.id); break; }
      // What is left once the outcome is written, two each: a browser's send, then its removal or its outcome
      // (fail_count, last_ok_at).
      const room = Math.floor((DRAIN_SUBREQ_MAX - sub - 1) / 2);
      // Too little room for a row that is not the first of this call (which has spent 3 by here): back it goes. Asked of what
      // was spent, not of `done`, which a row handed back or taken by another drain does not raise (review 2026-12-25).
      if (subs.length > room && sub > 3) { await release(m.id); break; }
      if (!subs.length) result = 'no subscriptions';
      else {
        const to = subs.slice(0, room); // first in a call it always fits: customer_push_subscribe keeps 21 browsers at most
        const payload = payloadFor(m, origin); // m.lang: the member's language, where the queue keeps it
        sub += to.length; // sendOne makes at most one request per browser
        const results = await Promise.all(to.map((s) => sendOne(s, payload, PUB, PRIV, env)));
        const ok = results.filter((r) => r.ok).length;
        sent += ok;
        result = `sent ${ok}/${to.length}`;
        // Gone endpoints beyond what is left are dropped by a later send.
        const dead = results.filter((r) => r.gone).map((r) => r.endpoint).slice(0, Math.max(0, DRAIN_SUBREQ_MAX - sub - 1));
        await Promise.all(dead.map((ep) => call(`${SUPA}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}`, { method: 'DELETE', headers: H }).catch(() => {})));
        const writes = subResultWrites(SUPA, SERVICE, m.customer_id, to, results).slice(0, Math.max(0, DRAIN_SUBREQ_MAX - sub - 1));
        await Promise.all(writes.map((w) => call(w.url, w.init).catch(() => {})));
        // Not one browser took it and a push service was busy or out of reach (429, 5xx, the network): the row goes back
        // for the next drain, not stamped 'sent 0/N' for good (full review 2026-12-22); the three-day stale rule ends the
        // retries. 'sent 0/N' stays for browsers that are gone or refused it outright.
        if (!ok && results.some(transientFail)) { await release(m.id); continue; }
      }
    }
    await mark(m.id, { result }).catch(() => {});
    done++;
  }
  return json({ ok: true, drained: done, sent });
}

// A push service that was busy or out of reach: the same send later may well go through.
function transientFail(r) { return !r.ok && !r.gone && (r.status === 429 || r.status >= 500 || r.thrown === true); }
// The writes that keep push_subscriptions' three strikes true (full review 2026-12-22: fail_count was read by the staff
// send, the drain and the database's gate, and raised by nothing): a browser that took the push is back to 0 and its
// last_ok_at is now (written only when that changes something, at most once a day); one that refused it outright (a 4xx
// other than gone, a bad endpoint) counts one more, written only over the count that was read, so two sends at once
// count once. A busy push service counts nothing; a gone browser is removed instead. The service key, as every write here.
function subResultWrites(supa, service, customerId, subs, results) {
  const H = { apikey: service, ...keyAuth(service), 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  const out = [];
  results.forEach((r, i) => {
    const s = subs[i];
    if (!s || !s.endpoint || r.gone || transientFail(r) || r.error === 'payload too large') return; // the payload's fault, not the browser's
    const n = Number(s.fail_count) || 0;
    const base = `${supa}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(s.endpoint)}&customer_id=eq.${encodeURIComponent(customerId)}`;
    if (r.ok) {
      const last = Date.parse(s.last_ok_at || '');
      if (n === 0 && Number.isFinite(last) && Date.now() - last < 864e5) return;
      out.push({ url: base, init: { method: 'PATCH', headers: H, body: JSON.stringify({ fail_count: 0, last_ok_at: new Date().toISOString() }) } });
    } else {
      out.push({ url: `${base}&fail_count=eq.${n}`, init: { method: 'PATCH', headers: H, body: JSON.stringify({ fail_count: n + 1 }) } });
    }
  });
  return out;
}
// Equal texts, compared in a time that does not depend on where they first differ.
function sameText(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}

// Did this customer ask for this order's status (the order named by its number and its track key)? null: not known.
async function storeAsked(supa, service, customerId, no, key) {
  const h = { headers: { apikey: service, ...keyAuth(service) } };
  try {
    const o = await fetchT(`${supa}/rest/v1/store_orders?no=eq.${encodeURIComponent(no)}&track_key=eq.${encodeURIComponent(key)}&select=id`, h);
    if (!o.ok) return null;
    const rows = await o.json().catch(() => null);
    if (!Array.isArray(rows)) return null;
    if (!rows[0] || !rows[0].id) return false;
    const a = await fetchT(`${supa}/rest/v1/store_after_push?order_id=eq.${encodeURIComponent(rows[0].id)}&customer_id=eq.${encodeURIComponent(customerId)}&select=order_id`, h);
    if (!a.ok) return null;
    const got = await a.json().catch(() => null);
    return Array.isArray(got) ? got.length > 0 : null;
  } catch { return null; }
}

// One payload for every browser (R18, 2026-11-13), in the Declarative Web Push shape: {"web_push": 8030, "notification":
// {title, body, navigate, lang, dir, tag}}. Safari from 18.4 (iOS and macOS) shows it itself, so a push the service worker
// failed to show never costs the site its permission there, and a tap opens `navigate`, which must be an absolute address.
// Every other browser, and an older Safari, hands the same JSON to service-worker.js, which reads it as well as the old
// {title, body, url, tag}. lang comes with the row or the staff call; without one, Arabic or Urdu script says so, and
// anything else is left to the browser (dir auto).
const PUSH_LANGS = new Set(['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh']);
function pushLang(lang, text) {
  const l = String(lang || '').toLowerCase().slice(0, 2);
  if (PUSH_LANGS.has(l)) return l;
  const s = String(text || '');
  if (/[\u0600-\u06FF]/.test(s)) return /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(s) ? 'ur' : 'ar';
  if (/[\u0980-\u09FF]/.test(s)) return 'bn';
  return '';
}
function payloadFor(m, origin) {
  const title = String((m && m.title) || '').slice(0, 120) || 'MicroMobility';
  const body = String((m && m.body) || '').slice(0, 300);
  const lang = pushLang(m && m.lang, `${title} ${body}`);
  let navigate;
  try { navigate = new URL(safeUrl(m && m.url, origin), origin + '/').href; } catch { navigate = String(origin) + '/'; }
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title, body, navigate,
      tag: String((m && m.tag) || 'mm-general').replace(/[^\w.:-]/g, '').slice(0, 64) || 'mm-general',
      ...lang ? { lang } : {},
      dir: lang ? (lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr') : 'auto',
    },
  });
}

// Where a notification may lead: an address on this site only, at most 500 characters - the
// payload has to fit one 4 KB record, and a tap must never open someone else's page. The value is
// resolved against this origin and must stay on it over https; what is sent is the path, query and
// hash alone (the service worker resolves it against its own origin), else './'. A path that starts
// with two slashes ('/.//evil.example', 'https://<site>//evil.example') is one slash again: resolved
// as it was, it was another host's address (bug hunt 2026-11-18).
function safeUrl(u, origin) {
  const s = String(u || '').trim();
  if (!s || s.length > 500) return './';
  let base;
  try { base = new URL(origin); } catch { return './'; }
  if (base.protocol !== 'https:' && base.hostname !== 'localhost' && base.hostname !== '127.0.0.1') return './';
  try {
    const x = new URL(s, base.origin + '/');
    if (x.origin !== base.origin) return './';
    if (x.protocol !== base.protocol) return './';
    return (x.pathname.replace(/^\/{2,}/, '/') + x.search + x.hash) || './';
  } catch { return './'; }
}

// The push services browsers subscribe with. The endpoint is whatever a rider's browser registered
// (customer_push_subscribe), so it is a URL from outside: anything else is never POSTed to - this
// function would otherwise send a signed request wherever a rider pointed it.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
function pushEndpointOk(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch { return false; }
}

async function sendOne(sub, payload, vapidPub, vapidPriv, env) {
  try {
    const endpoint = sub.endpoint;
    if (!pushEndpointOk(endpoint)) return { ok: false, endpoint, error: 'endpoint not a known push service' };
    if (new TextEncoder().encode(payload).length > 3800) return { ok: false, endpoint, error: 'payload too large' };
    const audience = new URL(endpoint).origin;
    const jwt = await vapidJwt(audience, vapidPriv, env.VAPID_SUBJECT || 'mailto:info@micromobility.sa');
    // Keys that are no valid P-256 point or no base64 never will be: a refusal that counts a strike, not a send to try again.
    let encrypted;
    try { encrypted = await encryptPayload(payload, sub.p256dh, sub.auth); } catch { return { ok: false, endpoint, error: 'bad subscription keys' }; }

    const res = await fetchT(endpoint, {
      method: 'POST',
      headers: {
        TTL: '86400', // a day: a waitlist promotion is worth delivering to a phone that was off
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        Authorization: `vapid t=${jwt}, k=${vapidPub}`,
        Urgency: 'high',
      },
      body: encrypted,
    });
    // 404/410 mean the browser dropped the subscription — it will never work again.
    if (res.status === 404 || res.status === 410) return { ok: false, gone: true, endpoint };
    return { ok: res.ok, endpoint, status: res.status };
  } catch (e) {
    return { ok: false, endpoint: sub.endpoint, error: String(e && e.message), thrown: true };
  }
}

// ── RFC 8292: the VAPID JWT ──────────────────────────────────────────────────
async function vapidJwt(audience, privB64, subject) {
  const header = b64url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(new TextEncoder().encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600, // spec caps this at 24h
    sub: subject,
  })));
  const signingInput = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    'pkcs8', fromB64url(privB64),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${b64url(new Uint8Array(sig))}`;
}

// ── RFC 8291: aes128gcm payload encryption ───────────────────────────────────
async function encryptPayload(plaintext, p256dhB64, authB64) {
  const clientPub = fromB64url(p256dhB64);   // the browser's public key, uncompressed P-256
  const authSecret = fromB64url(authB64);    // 16 random bytes the browser chose
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // A throwaway keypair for THIS message. Reusing one across messages would let the push
  // service correlate them, and is explicitly discouraged by the spec.
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ephPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));

  const clientKey = await crypto.subtle.importKey(
    'raw', clientPub, { name: 'ECDH', namedCurve: 'P-256' }, false, [],
  );
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: clientKey }, eph.privateKey, 256,
  ));

  // PRK: the shared secret, keyed by the auth secret, with the two public keys bound in so
  // the key cannot be reused against a different pair.
  const keyInfo = concat(
    new TextEncoder().encode('WebPush: info\0'),
    clientPub,
    ephPubRaw,
  );
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);
  const cek = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);

  // The record is padded with a single 0x02 delimiter (last-record marker).
  const data = concat(new TextEncoder().encode(plaintext), new Uint8Array([0x02]));
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, data,
  ));

  // aes128gcm header: salt(16) ‖ record size(4, big-endian) ‖ key id length(1) ‖ key id
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([ephPubRaw.length]), ephPubRaw, ct);
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8,
  );
  return new Uint8Array(bits);
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s) {
  const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'Cross-Origin-Resource-Policy': 'same-origin' },
  });
}
