// The files in supabase/migrations, with no database. Every file has its own 14-digit version (the ledger,
// supabase_migrations.schema_migrations, is keyed by it: two files on one number leave one of them unrecorded). Full review
// 2026-12-22, enh-platform-3. Since 2026-12-25 also:
//   - a file main does not have yet is numbered after the newest one main has (or says why: a line
//     "-- number below main: <reason>"). It fails here and in a pull request; on main itself it only warns, since a file that
//     is applied keeps its number and a deploy must not wait on it;
//   - a function that takes p_token checks it: _cust_token_ok, or the vendors', partners' and volunteers' own gates, itself
//     or through a function it calls. Exceptions, with why: scripts/migration-checks-allow.json.
// Run: node scripts/check-migrations.mjs (part of npm run lint). MIGRATIONS_BASE names the commit to compare with instead of
// origin/main.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS, functionEvents } from './sql-functions.mjs';

export function nameProblems(files) {
  const seen = new Map(), bad = [];
  for (const f of files) {
    const m = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(f);
    if (!m) { bad.push(`${f}: the name is not <14 digits>_<lower_case_name>.sql`); continue; }
    if (seen.has(m[1])) bad.push(`${f}: version ${m[1]} is already ${seen.get(m[1])}`);
    else seen.set(m[1], f);
  }
  return bad;
}

export function orderProblems(files, onMain, read) {
  const newest = [...onMain].filter((f) => /^\d{14}_/.test(f)).sort().at(-1), known = new Set(onMain);
  return newest ? files.filter((f) => !known.has(f) && f.slice(0, 14) < newest.slice(0, 14) && !/^-- number below main: \S/m.test(read(f)))
    .map((f) => `${f}: main already has ${newest}; give it a later number, or if it is applied somewhere already say so in it: "-- number below main: <reason>"`) : [];
}

const GATES = ['_cust_token_ok', '_vendor_user', '_vendor_auth', '_fnb_user', '_vol_gate'];
export function tokenProblems(events, allow = {}) {
  const last = new Map(), ok = new Set(GATES);
  for (const e of events) if (e.kind === 'create') last.set(e.name, e); else if (e.kind === 'drop') last.delete(e.name);
  for (let grew = true; grew;) {
    grew = false;
    for (const [n, e] of last) if (!ok.has(n) && [...e.body.matchAll(/\b([a-z_]\w*)\s*\(/gi)].some((m) => ok.has(m[1].toLowerCase()))) { ok.add(n); grew = true; }
  }
  return [...last].filter(([n, e]) => /\bp_token\b/.test(e.args) && !ok.has(n) && !allow[n])
    .map(([n, e]) => `${n} (${e.file}) takes p_token and never checks it: _cust_token_ok(p_id, p_token)`);
}

// The migrations of a commit, or null when git cannot say (no such commit here).
function filesAt(ref) {
  const r = spawnSync('git', ['-C', MIGRATIONS, 'ls-tree', '--name-only', ref, './'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n').filter((f) => f.endsWith('.sql')) : null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
  const allow = JSON.parse(readFileSync(new URL('./migration-checks-allow.json', import.meta.url), 'utf8')).token;
  const bad = nameProblems(files);
  if (!bad.length) bad.push(...tokenProblems(functionEvents(files), allow));
  const main = filesAt(process.env.MIGRATIONS_BASE || 'origin/main');
  const late = main ? orderProblems(files, main, (f) => readFileSync(join(MIGRATIONS, f), 'utf8')) : [];
  if (process.env.GITHUB_REF === 'refs/heads/main') for (const l of late) console.log(`::warning::${l}`);
  else bad.push(...late);
  if (bad.length) {
    console.error('check-migrations: ' + bad.length + ' problem(s)\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`check-migrations: ${files.length} files, every version is its own${main ? ' and later than main\'s' : ''}, every p_token is checked`);
}
