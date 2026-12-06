// Reads a race's published results from raceresult.com for staff (People > Results > Results and links > Import; the
// user, 2026-12-06: "load a whole race by pasting a raceresult link"). The organiser's results page is a script that
// asks two addresses: /<event>/results/config (the contests, the lists and the server that holds them) and, per list,
// /<event>/results/list (the rows). This function asks the same two and hands the lists back as they are; the staff
// app turns them into contests and finishers (staff-results.js _rxFromLists), staff check them and save.
//
// Staff-only: the call carries a staff Supabase access token, checked with is_staff(). Nothing is written here.
// Only raceresult.com is ever fetched: the event is digits, and the server name the config gives is used only when it
// is a raceresult.com host.
//
// Body: { staffToken, event: "437828" }
// Answer: { ok, name, lists: [{ contest, contestName, url, fields, labels, groups: [{ name, rows }] }] }
//
// Cloudflare's free plan allows 50 subrequests per call: one staff check, the config, and a list each (12 at most).
const MAX_LISTS = 12, MAX_ROWS = 4000;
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
  const who = await fetch(`${SUPA}/rest/v1/rpc/is_staff`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' }, body: '{}' });
  if (!who.ok || (await who.json()) !== true) return json({ ok: false, error: 'not staff' }, 403);

  let cfg;
  try {
    const r = await fetch(`https://my.raceresult.com/${event}/results/config?lang=en`, { headers: UA });
    if (!r.ok) return json({ ok: false, error: 'no event' });
    cfg = await r.json();
  } catch { return json({ ok: false, error: 'unreachable' }); }
  const key = String((cfg && cfg.key) || ''), server = HOST.test(String((cfg && cfg.server) || '')) ? cfg.server : 'my.raceresult.com';
  const all = cfg && cfg.TabConfig && Array.isArray(cfg.TabConfig.Lists) ? cfg.TabConfig.Lists : [];
  const lists = all.filter((l) => l && l.Name && String(l.Mode || '') !== 'hidden').slice(0, MAX_LISTS);
  if (!/^[A-Za-z0-9]{8,64}$/.test(key) || !lists.length) return json({ ok: false, error: 'no lists' });

  const out = [];
  let rows = 0;
  for (const L of lists) {
    let j;
    try {
      const u = `https://${server}/${event}/results/list?key=${key}&listname=${encodeURIComponent(L.Name)}&page=results&contest=${encodeURIComponent(String(L.Contest || 0))}&r=all&l=0`;
      const r = await fetch(u, { headers: UA });
      if (!r.ok) continue;
      j = await r.json();
    } catch { continue; }
    const fields = Array.isArray(j && j.DataFields) ? j.DataFields.map((x) => String(x || '').slice(0, 80)) : [];
    const defs = j && j.list && Array.isArray(j.list.Fields) ? j.list.Fields : [];
    const labels = fields.map((f) => { const d = defs.find((x) => x && x.Expression === f); return String((d && d.Label) || '').slice(0, 40); });
    const groups = [];
    walk(j && j.data, '', groups);
    for (const g of groups) { g.rows = g.rows.slice(0, Math.max(0, MAX_ROWS - rows)); rows += g.rows.length; }
    out.push({ contest: String(L.Contest || ''), contestName: String((cfg.contests && cfg.contests[L.Contest]) || '').slice(0, 80),
      url: `https://my.raceresult.com/${event}/results#${encodeURIComponent(String(L.Contest || 0))}_${encodeURIComponent(String(L.ID || ''))}`, fields, labels, groups });
  }
  return json({ ok: true, name: String((cfg && cfg.eventname) || '').slice(0, 120), lists: out });
}

// The list's rows sit under one or two levels of groups ("#1_Individual Sprint" > "#1_F16-44"): each leaf is a group
// named by its own key, without the "#n_" the organiser's page sorts by.
function walk(d, name, into) {
  if (Array.isArray(d)) {
    const rows = d.filter((r) => Array.isArray(r)).map((r) => r.slice(0, 40).map((v) => (v == null ? '' : String(v).slice(0, 120))));
    if (rows.length) into.push({ name, rows });
  } else if (d && typeof d === 'object') {
    for (const k of Object.keys(d)) walk(d[k], String(k).replace(/^#\d+_/, '').slice(0, 60), into);
  }
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
