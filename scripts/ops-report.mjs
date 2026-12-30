// A nightly job says how it went (31 December 2026): one line to the database for the admins' "Behind the site" card.
//   node scripts/ops-report.mjs <backup|nightly|uptime|pages|deploy|doors> <ok|fail> ['{"down":["website"]}']
// ops_report() takes it only with the key an admin makes on that card and puts here as the repository secret OPS_REPORT_KEY;
// without the secret nothing is sent and the card says "Not reported yet". It keeps only what the card shows.
// It never fails the job it reports on: whatever happens, exit code 0. The log says that it was sent, never what with.
//   OPS_FILES: Playwright's JSON reports (space separated), counted into passed and failed.
//   OPS_DIST:  a built folder to read the address, the public key and the build's mark from, where there is no checkout.
//   OPS_DATA:  a file with the JSON instead, for what a public log must not hold (a step's own words are printed there).
//   OPS_DB:    stands in for the database's address in tests/ops-report.spec.ts.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  const [kind, how, more] = process.argv.slice(2), key = String(process.env.OPS_REPORT_KEY || '').trim();
  if (!['backup', 'nightly', 'uptime', 'pages', 'deploy', 'doors'].includes(kind) || !['ok', 'fail'].includes(how)) throw new Error('ops-report <kind> <ok|fail> [json]');
  if (!key) { console.log('ops-report: no OPS_REPORT_KEY secret, nothing sent'); process.exit(0); }
  const dist = process.env.OPS_DIST, read = (f) => readFileSync(join(dist || join(dirname(fileURLToPath(import.meta.url)), '..'), f), 'utf8');
  const src = read(dist ? 'app.js' : 'app.src.html');
  const db = process.env.OPS_DB || (dist ? /https:\/\/[a-z0-9]{20}\.supabase\.co/.exec(read('_headers')) : /const SUPABASE_URL\s*=\s*'([^']+)'/.exec(src)).at(-1);
  const pub = (dist ? /(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_publishable_[\w-]+)/ : /const SUPABASE_KEY\s*=\s*'([^']+)'/).exec(src)[1]; // the public key every page carries
  const data = { ...JSON.parse(process.env.OPS_DATA && existsSync(process.env.OPS_DATA) ? readFileSync(process.env.OPS_DATA, 'utf8') : more || '{}') };
  if (/^\d+$/.test(process.env.GITHUB_RUN_ID || '')) data.run = process.env.GITHUB_RUN_ID;
  if (dist) data.build = (/<meta name="mm-build" content="([a-f0-9]{10})"/.exec(read('index.html')) || [])[1];
  const files = String(process.env.OPS_FILES || '').split(/\s+/).filter(Boolean);
  if (files.length) {
    data.passed = 0; data.failed = 0;
    for (const f of files) { const s = JSON.parse(readFileSync(f, 'utf8')).stats; data.passed += s.expected + s.flaky; data.failed += s.unexpected; }
  }
  const r = await fetch(`${db}/rest/v1/rpc/ops_report`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', apikey: pub, ...(pub.startsWith('eyJ') ? { Authorization: `Bearer ${pub}` } : {}) },
    body: JSON.stringify({ p_key: key, p_kind: kind, p_ok: how === 'ok', p_data: data }),
  });
  const a = await r.json().catch(() => null);
  console.log(a && a.ok === true ? `ops-report: ${kind} sent` : `::warning::ops-report: ${kind} was not taken (${r.status}${a && /^[a-z]+$/.test(a.error) ? `, ${a.error}` : ''})`);
} catch (e) { console.log(`::warning::ops-report: not sent (${e.name})`); }
