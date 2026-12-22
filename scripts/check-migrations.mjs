// Every file in supabase/migrations has its own 14-digit version (the ledger, supabase_migrations.schema_migrations, is
// keyed by it: two files on one number leave one of them unrecorded). Full review 2026-12-22, enh-platform-3.
// Run: node scripts/check-migrations.mjs (part of npm run lint).
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');
const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
const seen = new Map();
const bad = [];
for (const f of files) {
  const m = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(f);
  if (!m) { bad.push(`${f}: the name is not <14 digits>_<lower_case_name>.sql`); continue; }
  if (seen.has(m[1])) bad.push(`${f}: version ${m[1]} is already ${seen.get(m[1])}`);
  else seen.set(m[1], f);
}
if (bad.length) {
  console.error('check-migrations: ' + bad.length + ' problem(s)\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log(`check-migrations: ${files.length} files, every version is its own`);
