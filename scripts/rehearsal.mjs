// A rehearsal before a big opening (31 December 2026): made-up riders book one made-up session on the STAGING database in the
// same moment, and one page says how long each step took and what gave way first. Started by hand, never by a workflow.
//
//   REHEARSAL_DB_URL=<staging's database address> STAGING_SUPABASE_ANON_KEY=<staging's public key> \
//     node scripts/rehearsal.mjs --riders 500 [--places 300] [--within 2] [--out rehearsal.html] --go
//   node scripts/rehearsal.mjs --clear rhs0a1b2c --go     what a rehearsal that was cut off left behind
//
// Without --go it says what it would do and touches nothing. It knows one address, staging's, and refuses every other
// database and site; a copy on this same machine is allowed for trying the tool itself (REHEARSAL_API=http://127.0.0.1:<port>).
// Everything it makes carries its mark (rhs and six characters) at the start of its id, and only that is deleted, at the end
// or when it is stopped. The riders are called Rehearsal Rider, have no phone, and an address that cannot exist
// (@example.invalid): nothing can be sent to anybody. The page holds times and counts alone.
// Needs psql (Postgres 17). STAGING.md, "A rehearsal", has the steps.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STAGING = 'jkfhiszcnuvoftvkzaye';
const HERE = new Set(['127.0.0.1', 'localhost']);
const no = (m) => { throw new Error(m); };

// Where it may go: staging's own database and site, or both on this machine. Compared whole, never by a part of the text.
export function target(env) {
  let u; try { u = new URL(String(env.REHEARSAL_DB_URL || '')); } catch { no('REHEARSAL_DB_URL is not an address'); }
  if (!['postgres:', 'postgresql:'].includes(u.protocol)) no('REHEARSAL_DB_URL is not a Postgres address');
  const user = decodeURIComponent(u.username), host = u.hostname.toLowerCase(), here = HERE.has(host), socket = here ? u.searchParams.get('host') : null;
  // a second host in the address would win over the one checked: only a socket's folder, which is always this machine's
  for (const [k, v] of u.searchParams) if (!(k === 'sslmode' && /^[a-z-]+$/.test(v)) && !(k === 'host' && here && /^\/[\w/.-]+$/.test(v) && u.searchParams.getAll('host').length === 1)) no('REHEARSAL_DB_URL may carry nothing after the database name but sslmode');
  const staging = (host === `db.${STAGING}.supabase.co`) || (/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) && user === `postgres.${STAGING}`);
  if (!here && !staging) no('that database is not staging: refused');
  const api = here ? String(env.REHEARSAL_API || '') : `https://${STAGING}.supabase.co/rest/v1`;
  if (here && !/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(api)) no('a database on this machine needs REHEARSAL_API=http://127.0.0.1:<port>');
  if (!here && env.REHEARSAL_API) no('REHEARSAL_API is only for a copy on this machine');
  const key = here ? '' : String(env.STAGING_SUPABASE_ANON_KEY || '').trim();
  if (!here) {
    if (!key) no('STAGING_SUPABASE_ANON_KEY is not set');
    let c = {}; try { c = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString() || '{}'); } catch { /* below */ }
    if (!/^sb_publishable_[\w-]+$/.test(key) && !(c.ref === STAGING && c.role === 'anon')) no('STAGING_SUPABASE_ANON_KEY is not staging’s public key');
  }
  return { here, api, key, pg: { PGHOST: socket || host, PGPORT: u.port || '5432', PGUSER: user, PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)) || 'postgres', PGSSLMODE: here ? 'prefer' : 'require', PGCONNECT_TIMEOUT: '15' } };
}
export const MARK = /^rhs[0-9a-f]{6}$/;

function sql(t, text, vars = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('PG'))); // no other address may slip in
  const r = spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]), '-f', '-'], { input: text, env: { ...env, ...t.pg }, encoding: 'utf8' });
  if (r.error) no(`psql: ${r.error.code}`);
  if (r.status) no(`the database refused: ${String(r.stderr).split('\n').find((l) => /ERROR|FATAL|error:/.test(l)) || r.status}`);
  return r.stdout.trim();
}

const MAKE = `begin;
insert into public.sessions (id, title, day, session_date, capacity, status, created_at, bike_slots, event_kind, open_to_all, paid_ride)
  select :'mark' || '-s', 'Rehearsal', to_char(d, 'FMDay'), to_char(d, 'YYYY-MM-DD'), :places, 'open', now()::text, json_build_object('_time', '20:00-22:00', '_total', :places)::text, 'regular', true, true
    from (select (now() at time zone 'Asia/Riyadh')::date + 2 as d) x;
insert into public.customers (id, name, email, phone, password_hash, created_at, session_token, height, type_preference, gender, birth_date, nationality, country, city, emergency_name, emergency_phone, emergency_relation, privacy_version, privacy_at)
  select :'mark' || '-' || i, 'Rehearsal Rider', :'mark' || '-' || i || '@example.invalid', '', 'none', now()::text, :'mark' || '-' || i || '-' || :'secret', 170, 'Hybrid',
         case i % 2 when 0 then 'male' else 'female' end, '1990-01-01', 'SA', 'Saudi Arabia', 'Jeddah', 'Rehearsal Rider', '00000000', 'friend', '2026-01-01', now()
    from generate_series(1, :riders) i;
commit;
`;
// Only ids that begin with the mark. What stays is each deleted row's line in sync_deletions, for 45 days: the staff devices of
// staging read there that the row is gone.
export const CLEAR = `begin;
set local lock_timeout = '20s';
delete from public.queue_entries where session_id = :'mark' || '-s' and customer_id like :'mark' || '-%';
delete from public.customers where id like :'mark' || '-%';
delete from public.sessions where id = :'mark' || '-s';
delete from public.audit_log where row_id like :'mark' || '-%';
delete from public.customer_activity where ref like :'mark' || '-%';
commit;
select (select count(*) from public.customers where id like :'mark' || '-%') + (select count(*) from public.queue_entries where session_id = :'mark' || '-s') + (select count(*) from public.sessions where id = :'mark' || '-s');
`;

const STEPS = [
  ['dates', 'Opens the dates', (r) => ['GET', `/sessions?select=id,title,session_date,capacity,status,bike_slots&id=eq.${r.sid}`]],
  ['places', 'Sees the places left', (r) => ['GET', `/queue_public?select=id,status,type_preference&session_id=eq.${r.sid}`]],
  ['mine', 'Is recognised', (r) => ['POST', '/rpc/my_bookings', { p_id: r.id, p_token: r.token }]],
  ['book', 'Books', (r) => ['POST', '/rpc/customer_create_booking', { p_id: r.id, p_token: r.token, p_entries: [{ id: `${r.id}-q`, session_id: r.sid, name: 'Rehearsal Rider', type_preference: 'Hybrid', size: 'M', height: 170, waiver_version: '2099-01-v1' }] }]],
  ['ticket', 'Sees the ticket', (r) => ['POST', '/rpc/my_bookings', { p_id: r.id, p_token: r.token }]],
];

async function call(t, [method, path, body]) {
  const headers = { ...(t.key ? { apikey: t.key } : {}), ...(t.key.startsWith('eyJ') ? { Authorization: `Bearer ${t.key}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) };
  try {
    const r = await fetch(t.api + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000), redirect: 'error' });
    const a = await r.json().catch(() => null);
    return r.ok ? { ok: true, a } : { ok: false, why: `${r.status}${a && /^[A-Z0-9]{5,8}$/.test(a.code) ? ` ${a.code}` : ''}${a && /^[A-Z_]{4,30}/.test(a.message) ? ` ${/^[A-Z_]+/.exec(a.message)[0]}` : ''}` };
  } catch (e) { return { ok: false, why: e.name === 'TimeoutError' ? 'no answer in 30 seconds' : 'the connection was lost' }; }
}
const at = (list, p) => (list.length ? list[Math.min(list.length - 1, Math.ceil(list.length * p) - 1)] : 0);
const s = (ms) => (ms / 1000).toFixed(ms < 9950 ? 2 : 1);

// What gave way first: the first refusal or silence if there was one, else the step whose slowest riders waited longest.
export function summary(log) {
  const steps = STEPS.map(([k, name]) => {
    const rows = log.filter((x) => x.step === k), good = rows.filter((x) => x.ok).map((x) => x.ms).sort((a, b) => a - b), why = {};
    for (const x of rows) if (!x.ok) why[x.why] = (why[x.why] || 0) + 1;
    return { k, name, asked: rows.length, failed: rows.length - good.length, half: at(good, 0.5), most: at(good, 0.95), worst: good.at(-1) || 0, why };
  });
  const bad = log.filter((x) => !x.ok).sort((a, b) => a.end - b.end)[0], slow = [...steps].sort((a, b) => b.most - a.most)[0];
  const first = bad ? `${steps.find((x) => x.k === bad.step).name}: ${bad.why}, ${s(bad.end)} seconds after the opening` : slow && slow.most > 2000
    ? `Nothing failed. The slowest step was "${slow.name}": one rider in twenty waited ${s(slow.most)} seconds or more` : 'Nothing: every step answered, and nineteen riders in twenty waited two seconds or less for each';
  return { steps, first };
}
export function page(d) {
  const e = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Rehearsal</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:820px;margin:24px auto;padding:0 16px;color:#14221b}h1{font-size:24px}table{border-collapse:collapse;width:100%}th,td{text-align:start;padding:8px 6px;border-bottom:1px solid #dfe5df;font-variant-numeric:tabular-nums}.w{overflow-x:auto}p.f{border:1px solid #cfd8cf;border-radius:12px;padding:12px 14px}</style>
<h1>Rehearsal, ${e(d.when)}</h1><p>${d.riders} made-up riders, ${d.places} places, all arriving within ${d.within} seconds, on ${e(d.where)}.</p>
<h2>What gave way first</h2><p class="f">${e(d.first)}</p>
<h2>How long each step took</h2><div class="w"><table><tr><th>Step</th><th>Half the riders</th><th>19 in 20</th><th>The slowest</th><th>Failed</th></tr>
${d.steps.map((x) => `<tr><td>${e(x.name)}</td><td>${s(x.half)} s</td><td>${s(x.most)} s</td><td>${s(x.worst)} s</td><td>${x.failed} of ${x.asked}${x.failed ? `<br><small>${e(Object.entries(x.why).map(([k, n]) => `${k} (${n})`).join(', '))}</small>` : ''}</td></tr>`).join('\n')}</table></div>
<h2>The bookings</h2><p>${d.booked} with a place, ${d.waiting} on the waitlist, ${d.riders - d.booked - d.waiting} without a booking. ${d.booked > d.places ? `<strong>More places were given than there are.</strong>` : 'No more places were given than there are.'} ${d.twice ? `<strong>${d.twice} queue numbers were given twice.</strong>` : 'No queue number was given twice.'} The last booking was in ${s(d.last)} seconds after the opening.</p></html>
`;
}

async function main(argv) {
  const o = { riders: 500, places: 0, within: 2, out: 'rehearsal.html', clear: '', go: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''); if (!Object.hasOwn(o, k) || !argv[i].startsWith('--')) no(`unknown: ${argv[i]}`);
    o[k] = k === 'go' ? true : typeof o[k] === 'number' ? Number(argv[++i]) : String(argv[++i] || '');
  }
  if (!Number.isInteger(o.riders) || o.riders < 1 || o.riders > 1000) no('--riders is 1 to 1000');
  if (!o.places) o.places = Math.max(1, Math.round(o.riders * 0.6));
  if (!Number.isInteger(o.places) || o.places < 1 || o.places > 1000 || !(o.within >= 0 && o.within <= 600)) no('--places is 1 to 1000, --within 0 to 600 seconds');
  if (o.clear && !MARK.test(o.clear)) no('--clear takes the mark a rehearsal printed, like rhs0a1b2c');
  const t = target(process.env), mark = o.clear || `rhs${randomBytes(3).toString('hex')}`, where = t.here ? 'a copy on this machine' : 'the staging copy';
  const clear = () => sql(t, CLEAR, { mark });
  if (!o.go) { console.log(o.clear ? `It would delete what ${mark} left on ${where}. Add --go.` : `${o.riders} made-up riders would book ${o.places} places on ${where} within ${o.within} seconds, and everything they made would be deleted again. Add --go.`); return; }
  if (o.clear) { console.log(`left of ${mark}: ${clear()}`); return; }
  const sid = `${mark}-s`, secret = randomBytes(16).toString('hex'), log = [], riders = Array.from({ length: o.riders }, (_, i) => ({ id: `${mark}-${i + 1}`, token: `${mark}-${i + 1}-${secret}`, sid }));
  console.log(`mark ${mark}, on ${where}`);
  let gone = false;
  const tidy = () => { if (gone) return; gone = true; const left = clear(); console.log(left === '0' ? 'everything it made is deleted' : `still there: ${left}. Run it again with --clear ${mark} --go`); };
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { tidy(); } finally { process.exit(130); } });
  try {
    sql(t, MAKE, { mark, places: o.places, riders: o.riders, secret });
    if (!t.here) await new Promise((r) => setTimeout(r, 3000));
    const t0 = performance.now();
    await Promise.all(riders.map(async (r) => {
      await new Promise((f) => setTimeout(f, Math.random() * o.within * 1000));
      for (const [step, , make] of STEPS) {
        const from = performance.now(), a = await call(t, make(r)), now = performance.now();
        log.push({ step, ok: a.ok, why: a.why, ms: now - from, end: now - t0 });
        if (!a.ok && step !== 'dates' && step !== 'places') break;
      }
    }));
    const [booked, waiting, twice] = sql(t, `select count(*) filter (where status = 'waiting'), count(*) filter (where status = 'waitlist'), count(queue_num) - count(distinct queue_num) from public.queue_entries where session_id = :'mark' || '-s';`, { mark }).split('|').map(Number);
    const d = { ...summary(log), when: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', riders: o.riders, places: o.places, within: o.within, where, booked, waiting, twice, last: Math.max(0, ...log.filter((x) => x.step === 'book' && x.ok).map((x) => x.end)) };
    writeFileSync(o.out, page(d));
    for (const x of d.steps) console.log(`${x.name.padEnd(22)} half ${s(x.half)} s, 19 in 20 ${s(x.most)} s, slowest ${s(x.worst)} s, failed ${x.failed} of ${x.asked}`);
    console.log(`first to give way: ${d.first}\n${booked} with a place, ${waiting} on the waitlist, ${twice} numbers given twice\n${resolve(o.out)}`);
  } finally { tidy(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(`rehearsal: ${e.message}`); process.exit(1); });
