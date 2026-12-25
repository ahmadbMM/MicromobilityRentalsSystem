// Reads a race's published results from raceresult.com for staff (People > Results > Results and links > Import; the
// user, 2026-12-06: "load a whole race by pasting a raceresult link"). The organiser's results page is a script that
// asks two addresses: /<event>/results/config (the contests, the lists and the server that holds them) and, per list,
// /<event>/results/list (the rows). This function asks the same two and hands the lists back as they are; the staff
// app turns them into contests and finishers (staff-results.js _rxFromLists), staff check them and save.
//
// Staff who may change results only: the call carries a staff Supabase access token, checked with
// _staff_mod('community', true), the gate staff_result_save holds the save to (is_staff() also let in the view-only
// Owner and scan-only Door roles; full review 2026-12-22). Where the service key is set, each import is put on record
// in staff_actions and an account may import IMPORT_LIMIT races per IMPORT_WINDOW_MIN minutes, as push-send meters
// its sends. Nothing else is written here.
// Only raceresult.com is ever fetched: the event is digits, and the server name the config gives is used only when it
// is a raceresult.com host.
//
// Body: { staffToken, event: "437828" }
// Answer: { ok, name, truncated, lists: [{ contest, contestName, url, fields, labels, groups: [{ name, parent, rows }] }] }
// truncated: a cap below left rows, lists or contests out, or a list or contest could not be read (an error answer, a
// timeout); staff are told and are not offered the cut copy (bug hunt 2026-12-09: a race saved without its later
// finishers placed everyone else wrong; full review 2026-12-22: a failed list was dropped without a word).
// Every upstream ask has a time limit (TIMEOUT_MS), so a slow raceresult.com or database ends as an answer, not a hang.
//
// Cloudflare's free plan allows 50 subrequests per call: one staff check, three for the meter, the config, and a list
// each (12 at most), plus one per contest when a list shows its contests behind a dropdown (24 list asks in all).
const MAX_LISTS = 12, MAX_ROWS = 4000, MAX_COLS = 40;
// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const TIMEOUT_MS = 10000, IMPORT_LIMIT = 20, IMPORT_WINDOW_MIN = 10;
const fetchT = (url, init) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(TIMEOUT_MS) });
const HOST = /^my[\w-]*\.raceresult\.com$/;
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; results-import)', Accept: 'application/json' };

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad body' }, 400); }
  const { staffToken } = body || {}, event = String((body && body.event) || '');
  if (!staffToken || !/^\d{3,9}$/.test(event)) return json({ ok: false, error: 'missing fields' }, 400);

  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: 'no anon key' }, 500);
  let ok;
  try {
    const who = await fetchT(`${SUPA}/rest/v1/rpc/_staff_mod`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_mod: 'community', p_edit: true }) });
    ok = who.ok && (await who.json().catch(() => null)) === true;
  } catch { return json({ ok: false, error: 'unreachable' }, 503); }
  if (!ok) return json({ ok: false, error: 'not staff' }, 403);
  const SERVICE = env.SUPABASE_SERVICE_KEY;
  if (SERVICE) {
    const meter = await meterImport(SUPA, ANON, SERVICE, staffToken, event);
    if (meter) return meter;
  }

  let cfg;
  try {
    const r = await fetchT(`https://my.raceresult.com/${event}/results/config?lang=en`, { headers: UA });
    if (!r.ok) return json({ ok: false, error: 'no event' });
    cfg = await r.json();
  } catch { return json({ ok: false, error: 'unreachable' }); }
  const key = String((cfg && cfg.key) || ''), server = HOST.test(String((cfg && cfg.server) || '')) ? cfg.server : 'my.raceresult.com';
  const all = cfg && cfg.TabConfig && Array.isArray(cfg.TabConfig.Lists) ? cfg.TabConfig.Lists : [];
  const shown = all.filter((l) => l && l.Name && String(l.Mode || '') !== 'hidden'), lists = shown.slice(0, MAX_LISTS);
  let cut = shown.length > MAX_LISTS;
  if (!/^[A-Za-z0-9]{8,64}$/.test(key) || !lists.length) return json({ ok: false, error: 'no lists' });

  const out = [];
  let rows = 0, asks = 0;
  const get = async (L, f) => {
    if (++asks > MAX_LISTS + 12) { cut = true; return null; }
    try {
      const u = `https://${server}/${event}/results/list?key=${key}&listname=${encodeURIComponent(L.Name)}&page=results&contest=${encodeURIComponent(String(L.Contest || 0))}&r=all&l=0${f ? '&f=' + encodeURIComponent(f + '\f<Ignore>') : ''}`;
      const r = await fetchT(u, { headers: UA });
      const j = r.ok ? await r.json() : null;
      if (!j) cut = true; // an error answer: that list's rows are missing, so the copy is not whole
      return j;
    } catch { cut = true; return null; } // unreachable or timed out: the same
  };
  const cName = (id) => String((cfg.contests && cfg.contests[id]) || '').slice(0, 80);
  const fold = (v) => String(v).toLowerCase().replace(/\s+/g, '');
  const idOf = (name) => Object.keys(cfg.contests || {}).find((id) => String(cfg.contests[id]).trim() === String(name).trim())
    || Object.keys(cfg.contests || {}).find((id) => fold(cfg.contests[id]) === fold(name)) || '';
  for (const L of lists) {
    const j0 = await get(L, '');
    if (!j0) continue;
    // A list of every contest (2026-12-08, Summer Splash Jeddah 413324 and the 3rd Open cycling race 395519): the
    // organiser's page shows one contest at a time behind a dropdown (groupFilters, Type 1), so each is asked on its own;
    // or the contests are the list's top groups, each then a list of its own.
    const drop = String(L.Contest || '0') === '0' && Array.isArray(j0.groupFilters) ? j0.groupFilters.find((g) => g && g.Type === 1 && Array.isArray(g.Values) && g.Values.length > 1) : null;
    const parts = [];
    if (drop && drop.Values.length > 12) cut = true;
    if (drop) { for (const v of drop.Values.slice(0, 12)) { const j = String(v) === String(drop.Value) ? j0 : await get(L, String(v)); if (j) parts.push({ j, contest: idOf(v), contestName: String(v).slice(0, 80) }); } }
    else if (String(L.Contest || '0') === '0' && j0.data && typeof j0.data === 'object' && !Array.isArray(j0.data)) {
      const tops = Object.keys(j0.data), names = tops.map((k) => k.replace(/^#\d+_/, ''));
      if (tops.length > 1 && names.every((n) => idOf(n))) tops.forEach((k, i) => parts.push({ j: { ...j0, data: { [k]: j0.data[k] } }, contest: idOf(names[i]), contestName: names[i].slice(0, 80) }));
    }
    if (!parts.length) parts.push({ j: j0, contest: String(L.Contest || ''), contestName: cName(L.Contest) });
    for (const P of parts) {
    const j = P.j;
    // as many columns as walk() keeps of each row: a column past them is not offered at all, never read as empty
    const fields = Array.isArray(j && j.DataFields) ? j.DataFields.slice(0, MAX_COLS).map((x) => String(x || '').slice(0, 80)) : [];
    const defs = j && j.list && Array.isArray(j.list.Fields) ? j.list.Fields : [];
    const labels = fields.map((f) => { const d = defs.find((x) => x && x.Expression === f); return String((d && d.Label) || '').slice(0, 40); });
    const groups = [];
    walk(j && j.data, '', groups);
    for (const g of groups) { const keep = Math.max(0, MAX_ROWS - rows); if (g.rows.length > keep) cut = true; g.rows = g.rows.slice(0, keep); rows += g.rows.length; }
    out.push({ contest: P.contest, contestName: P.contestName,
      url: `https://my.raceresult.com/${event}/results#${encodeURIComponent(String(L.Contest || 0))}_${encodeURIComponent(String(L.ID || ''))}`, fields, labels, groups });
    }
  }
  return json({ ok: true, name: String((cfg && cfg.eventname) || '').slice(0, 120), truncated: cut, lists: out });
}

// The list's rows sit under one or two levels of groups ("#1_Individual Sprint" > "#1_F16-44"): each leaf is a group
// named by its own key, without the "#n_" the organiser's page sorts by, and carries the group above it (parent: a
// "Female" > "18-29" list says its gender only there).
function walk(d, name, into, parent = '') {
  if (Array.isArray(d)) {
    const rows = d.filter((r) => Array.isArray(r)).map((r) => r.slice(0, MAX_COLS).map((v) => (v == null ? '' : String(v).slice(0, 120))));
    if (rows.length) into.push({ name, parent, rows });
  } else if (d && typeof d === 'object') {
    for (const k of Object.keys(d)) walk(d[k], String(k).replace(/^#\d+_/, '').slice(0, 60), into, name);
  }
}

// The per-account meter (push-send's pattern): the import is put on record first and then counted with its own row
// in, so parallel calls cannot all pass under the limit. An answer here refuses the import; null lets it go on.
async function meterImport(SUPA, ANON, SERVICE, staffToken, event) {
  const H = { apikey: SERVICE, ...keyAuth(SERVICE) };
  try {
    const meRes = await fetchT(`${SUPA}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${staffToken}` } });
    const me = meRes.ok ? await meRes.json().catch(() => null) : null;
    const uid = me && typeof me.id === 'string' ? me.id : '';
    if (!/^[0-9a-f-]{36}$/i.test(uid)) return json({ ok: false, error: 'not staff' }, 403);
    const logRes = await fetchT(`${SUPA}/rest/v1/staff_actions?select=id`, {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ at: new Date().toISOString(), user_id: uid, view: 'results', action: `results-import: ${event}` }),
    });
    if (!logRes.ok) return json({ ok: false, error: 'audit failed' }, 502);
    const since = new Date(Date.now() - IMPORT_WINDOW_MIN * 60000).toISOString();
    const countRes = await fetchT(
      `${SUPA}/rest/v1/staff_actions?user_id=eq.${uid}&action=like.${encodeURIComponent('results-import:*')}&at_server=gte.${encodeURIComponent(since)}&select=id`,
      { method: 'HEAD', headers: { ...H, Prefer: 'count=exact' } },
    );
    const used = Number(((countRes.ok ? countRes.headers.get('content-range') || '' : '').split('/')[1]) || 'NaN');
    if (!Number.isFinite(used)) return json({ ok: false, error: 'rate check failed' }, 503); // refused rather than unmetered
    if (used > IMPORT_LIMIT) return json({ ok: false, error: 'rate limited', limit: IMPORT_LIMIT, minutes: IMPORT_WINDOW_MIN }, 429);
    return null;
  } catch { return json({ ok: false, error: 'rate check failed' }, 503); }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin' } });
}
