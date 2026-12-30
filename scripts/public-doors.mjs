// What a stranger can reach with the public key every page carries, asked from outside once a night (31 December 2026).
//   node scripts/public-doors.mjs               the live database; PROBE_DB stands in for its address (a local copy, a test)
// Every table, view and function the repository's SQL names is asked for by name. The ones meant to answer are in
// scripts/public-doors-allow.json (tables, views, and functions older than the migrations) and scripts/anon-functions-allow.json.
//
// It cannot change anything, for two reasons each enough alone:
//   - a table or view: HEAD ...?select=*&limit=1. No row is sent back; the answer's Content-Range says whether there was one.
//     One that is open in part refuses that, so it is asked for its id alone;
//   - a function: GET /rpc/<name>?...&limit=0. PostgREST answers a GET in a read-only transaction, whatever the function
//     is, and with limit=0 the database checks who may call it and then does not start it: no row is asked of it. (What it
//     may work out beforehand are IMMUTABLE functions, sums and spellings that read no table and cannot write.) The
//     arguments are placeholders. A POST could run one for good: this file never sends one, ask() has no body.
//     tests/public-doors.spec.ts holds this file to those two requests.
//
// The log is public: it says how many were asked and whether anything answered that should not have, never what. The names
// go to the admins' "Behind the site" card (scripts/ops-report.mjs doors, with the OPS_REPORT_KEY secret).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS, functionEvents, statements } from './sql-functions.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const json = (f) => JSON.parse(readFileSync(join(HERE, f), 'utf8'));

// The arguments a call has to name (null for a function that takes a table's whole row: only another function can call it), each with a value of its kind: "p_id text, p_n integer default 1" -> ['p_id=x'].
const VALUES = [[/\[\]$/, '{}'], [/^(?:text|varchar|char|citext)$/, 'x'], [/^(?:int|integer|bigint|smallint|numeric|real|double|decimal|float)/, '1'], [/^bool/, 'true'], [/^json/, '{}'], [/^uuid$/, '00000000-0000-0000-0000-000000000000'],
  [/^time$/, '00:00'], [/^interval$/, '1 day'], [/^(?:date|timestamp|timestamptz)$/, '2000-01-01']];
export function neededArgs(args) {
  const parts = [];
  let depth = 0, at = 0, quoted = false;
  for (let i = 0; i <= args.length; i++) {
    const c = args[i];
    if (c === "'") quoted = !quoted;
    if (quoted) continue;
    if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
    if (i === args.length || (c === ',' && !depth)) { parts.push(args.slice(at, i).trim()); at = i + 1; }
  }
  const out = parts.filter((p) => p && !/\bdefault\b|:?=/i.test(p) && !/^out /i.test(p)).map((p) => p.replace(/^(?:in|inout|variadic) /i, '').replace(/"/g, '').toLowerCase().split(/[ (]/))
    .map(([name, type = '']) => { const v = VALUES.find(([re]) => re.test(type)); return v && `${name}=${encodeURIComponent(v[1])}`; });
  return out.every(Boolean) ? out : null;
}

// Everything the SQL names: { relations: ['bikes', ...], functions: [['staff_people', []], ...] }.
export function doors() {
  const relations = new Set(), fns = new Map();
  const older = join(ROOT, 'sql'), files = [...[join(older, 'supabase_schema.sql')], ...readdirSync(join(older, 'applied')).sort().map((f) => join(older, 'applied', f)), ...readdirSync(MIGRATIONS).sort().map((f) => join(MIGRATIONS, f))]
    .filter((f) => f.endsWith('.sql') && existsSync(f));
  const texts = new Map(files.map((f) => [f, readFileSync(f, 'utf8')])), good = [];
  for (const [f, sql] of texts) {
    let list; try { list = statements(sql); } catch { continue; } // an old file kept as it was run by hand
    good.push(f);
    for (const { code, bodies } of list) for (const s of [code, ...bodies]) {
      for (const m of s.matchAll(/\bcreate (?:or replace )?(?:unlogged )?(?:table|(?:materialized )?view) (?:if not exists )?(?:"?public"?\.)?"?([a-z]\w*)"?(?=[\s(])/gi)) relations.add(m[1].toLowerCase());
    }
  }
  // a function's last form is what a call must fit; the ones dropped since stay on the list (gone is as good as shut)
  for (const e of functionEvents(good, (f) => texts.get(f))) if (e.kind === 'create') fns.set(e.name, neededArgs(e.args));
  for (const name of [...json('public-doors-allow.json').tables, ...appTables()]) relations.add(name);
  return { relations: [...relations].sort(), functions: [...fns].filter(([, a]) => a).sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
}
// The tables the page reads: some are older than the files kept here.
const appTables = () => [...readFileSync(join(ROOT, 'app.src.html'), 'utf8').matchAll(/\bsb\.from\('(\w+)'\)/g)].map((m) => m[1]);

// 'open' it answered, 'shut' it did not, 'gone' no such name, 'none' no verdict (no answer, a server's own fault).
export function verdict(kind, status, range, code) {
  if (status === 401 || status === 403) return 'shut';
  if (status === 404) return 'gone';
  if (kind === 'relation') return status >= 200 && status < 300 ? (/^\d+-\d+\//.test(range || '') ? 'open' : 'shut') : 'none';
  if (code === '0A000') return 'gone'; // a trigger's function: nobody can call one
  return status >= 200 && status < 300 ? 'open' : code === '42501' ? 'shut' : 'none';
}

export async function probe(base, key, list, fetcher = fetch) {
  const headers = { ...(key ? { apikey: key } : {}), ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
  const ask = async (kind, name, args) => {
    const url = kind === 'relation' ? `${base}/${name}?select=${args || '*'}&limit=1` : `${base}/rpc/${name}?${args.map((a) => `${a}&`).join('')}limit=0`;
    for (let i = 0; ; i++) {
      try {
        const r = await fetcher(url, { method: kind === 'relation' ? 'HEAD' : 'GET', headers, signal: AbortSignal.timeout(15000), redirect: 'error' });
        const code = kind === 'relation' || r.ok ? '' : ((await r.json().catch(() => null)) || {}).code, v = verdict(kind, r.status, r.headers.get('content-range'), code);
        if (kind === 'relation' && args && r.status === 400) return 'shut'; // it has no id
        if (kind === 'relation' && !args && v === 'shut' && !r.ok) return ask(kind, name, 'id');
        if (v !== 'none' || i === 2 || r.status < 429) return v;
      } catch { if (i === 2) return 'none'; }
      await new Promise((k) => setTimeout(k, 1000 * (i + 1)));
    }
  };
  const jobs = [...list.relations.map((n) => ['relation', n]), ...list.functions.map(([n, a]) => ['function', n, a])], out = [];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) {
    out.push([j[0], j[1], await ask(...j)]);
    if (out.length === 30 && out.every((x) => x[2] === 'none')) jobs.length = 0; // the database is away
  } }));
  return out;
}

// What answered and is on neither list.
export const strangers = (out, tables, fns) => {
  const known = { relation: new Set(tables), function: new Set(fns) };
  return out.filter(([kind, name, v]) => v === 'open' && !known[kind].has(name)).map(([, name]) => name).sort();
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = readFileSync(join(ROOT, 'app.src.html'), 'utf8');
  const base = process.env.PROBE_DB || /const SUPABASE_URL\s*=\s*'([^']+)'/.exec(src)[1] + '/rest/v1', key = process.env.PROBE_DB ? '' : /const SUPABASE_KEY\s*=\s*'([^']+)'/.exec(src)[1]; // the live key goes nowhere else
  const list = doors(), out = await probe(base, key, list);
  const n = (v) => out.filter((x) => x[2] === v).length, ok = json('public-doors-allow.json'), bad = strangers(out, ok.tables, [...ok.functions, ...json('anon-functions-allow.json')]);
  // Not a night's look: the database was away, or the known open ones did not answer either.
  const blind = n('none') > out.length / 20 || n('open') < 20;
  if (process.env.DOORS_OUT) writeFileSync(process.env.DOORS_OUT, JSON.stringify({ open: bad.slice(0, 20), n: bad.length }), { mode: 0o600 });
  console.log(`public-doors: ${out.length} asked`);
  if (blind) { console.log('::error::public-doors: too few answers to tell'); process.exit(2); }
  if (bad.length) { console.log('::error::public-doors: something answered that should not have. An admin sees what in the app: Dashboard, Behind the site'); process.exit(1); }
  console.log('public-doors: only what is meant to answers');
}
