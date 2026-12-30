// Is the booking app up? Run by .github/workflows/uptime.yml every half hour: the page and its script, the Functions, and the
// database read the queue board starts with; and does the website answer (2026-12-31). A paused or over-quota database leaves the page itself looking fine (2026-12-25).
// Prints status codes only, never an answer. Three tries for each before it says so. Exit 1: something is down.
//   UPTIME_SITE / UPTIME_DB / UPTIME_WEB stand in for the live addresses in tests/uptime.spec.ts; UPTIME_WAIT is the seconds between tries.
import { appendFileSync, readFileSync } from 'node:fs';

// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const root = new URL('../', import.meta.url);
const src = readFileSync(new URL('app.src.html', root), 'utf8');
const one = (re) => (re.exec(src) || [])[1] || '';
const site = process.env.UPTIME_SITE || JSON.parse(readFileSync(new URL('site.config.json', root), 'utf8')).origin;
const db = process.env.UPTIME_DB || one(/const SUPABASE_URL\s*=\s*'([^']+)'/), key = one(/const SUPABASE_KEY\s*=\s*'([^']+)'/); // the public key every page carries
if (!db || !key) { console.error('uptime: app.src.html does not name the database and its public key'); process.exit(2); }
const web = process.env.UPTIME_WEB || 'https://micromobility.sa';
const wait = Number(process.env.UPTIME_WAIT || 20) * 1000;

async function get(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  return { status: r.status, text: await r.text() };
}
const CHECKS = [
  ['the page', async () => {
    const p = await get(`${site}/`), app = /\/app\.js\?v=[a-z0-9]+/.exec(p.text);
    if (p.status !== 200 || !p.text.includes('MicroMobility') || !app) return `${p.status}${p.status === 200 ? ', not the app\'s page' : ''}`;
    const s = await get(site + app[0]);
    return s.status === 200 && s.text.length > 100000 ? '' : `app.js ${s.status}, ${s.text.length} bytes`;
  }],
  ['the Functions', async () => { // an empty report: answered, never forwarded
    const r = await get(`${site}/api/log-error`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return /"ok"\s*:/.test(r.text) ? '' : `${r.status}, not its answer`;
  }],
  ['the database', async () => {
    const r = await get(`${db}/rest/v1/queue_public?select=id&limit=1`, { headers: { apikey: key, ...keyAuth(key) } });
    return r.status === 200 ? '' : String(r.status);
  }],
  ['the website', async () => {
    const r = await get(`${web}/`);
    return r.status === 200 && r.text.includes('MicroMobility') ? '' : `${r.status}${r.status === 200 ? ', not its page' : ''}`;
  }],
];
const down = [], names = [];
for (const [name, check] of CHECKS) {
  let why = '';
  for (let i = 1; i <= 3; i++) {
    why = await check().catch((e) => `no answer (${e.name})`);
    console.log(`${name}: ${why || 'up'}`);
    if (!why || i === 3) break;
    await new Promise((r) => setTimeout(r, wait));
  }
  if (why) { down.push(`${name}: ${why}`); names.push(name.slice(4).toLowerCase()); }
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `data=${JSON.stringify({ down: names })}\n`); // for scripts/ops-report.mjs
if (down.length) { console.log(`::error::Down: ${down.join('; ')}`); process.exit(1); }
