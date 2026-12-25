// Supabase's own security and performance advisors (github.com/supabase/splinter, one read-only query) over a database, from
// the command line: a table that went out without row level security, a view that reads past it. ERROR findings nobody has
// accepted fail; the rest are counted. Accepted ones, with why: scripts/db-advisors-allow.json.
// Run: DB_URL=postgres://... node scripts/db-advisors.mjs [splinter.sql]
// Without the file the query is fetched at the commit below and held to its sha256. Run by .github/workflows/database.yml.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const COMMIT = 'cc529aa9d3eeffd2e64576c7591e60b22abd205c', SHA256 = 'e652eb2be316eaf44ad523e8b0e6e76bb4952942be86692811064d0b72402b46';
const url = process.env.DB_URL;
if (!url) { console.error('db-advisors: DB_URL is not set'); process.exit(2); }

let sql;
if (process.argv[2]) sql = readFileSync(process.argv[2], 'utf8');
else {
  const r = await fetch(`https://raw.githubusercontent.com/supabase/splinter/${COMMIT}/splinter.sql`, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`splinter.sql: ${r.status}`);
  sql = await r.text();
}
if (createHash('sha256').update(sql).digest('hex') !== SHA256) { console.error('db-advisors: splinter.sql is not the text this script was written for'); process.exit(2); }

// The query is the last statement; the ones before it only set things for this transaction, which is never kept.
const at = sql.indexOf('\n(\nwith foreign_keys');
if (at < 0) throw new Error('db-advisors: the query was not found in splinter.sql');
const text = `begin;\n${sql.slice(0, at)}\nselect coalesce(json_agg(x), '[]'::json) from (${sql.slice(at)}) x;\nrollback;\n`;
const r = spawnSync('psql', ['-d', url, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: text, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, PGOPTIONS: '-c statement_timeout=120000' } });
if (r.status !== 0) {
  // psql's own words can hold the address: the last line, without it
  console.error(`db-advisors: psql failed: ${(r.stderr || String(r.error || '')).trim().split('\n').pop().replace(/postgres(ql)?:\/\/\S+/g, '<address>').slice(0, 300)}`);
  process.exit(2);
}
const found = JSON.parse(r.stdout.trim());
const allow = JSON.parse(readFileSync(new URL('./db-advisors-allow.json', import.meta.url), 'utf8')).accepted;
const errors = found.filter((f) => f.level === 'ERROR' && !allow[f.cache_key]);
const counts = {};
for (const f of found) if (!errors.includes(f)) counts[`${f.level} ${f.name}`] = (counts[`${f.level} ${f.name}`] || 0) + 1;
for (const [k, n] of Object.entries(counts).sort()) console.log(`${String(n).padStart(5)}  ${k}${k.startsWith('ERROR') ? ' (accepted)' : ''}`);
for (const f of errors) console.log(`::error::${f.name}: ${String(f.detail).slice(0, 200)} [${f.cache_key}]`);
console.log(`db-advisors: ${found.length} findings, ${errors.length} error(s) nobody has accepted`);
if (errors.length) process.exit(1);
