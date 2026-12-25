// Fixed sleeps in the specs, waitForTimeout(...), may only become fewer: each one is too short on a slow runner (a red
// deploy) and pure waiting everywhere else. scripts/spec-sleeps-baseline.json holds how many each spec has; a spec with more,
// or a new spec with any, fails npm run lint. Wait for what the page shows instead: expect(locator).toBeVisible(),
// expect.poll(...), page.waitForFunction(...).
// Run: node scripts/check-spec-sleeps.mjs, and with --write after taking some out (it never writes a higher number unless
// --allow-more is there too: for a merge of work begun before this check).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)), tests = join(here, '..', 'tests'), file = join(here, 'spec-sleeps-baseline.json');
const now = {};
for (const f of readdirSync(tests, { recursive: true }).map(String).sort()) {
  if (!f.endsWith('.ts')) continue;
  const n = (readFileSync(join(tests, f), 'utf8').match(/\.waitForTimeout\(/g) || []).length;
  if (n) now[f.replace(/\\/g, '/')] = n;
}
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const was = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const more = Object.entries(now).filter(([f, n]) => n > (was[f] || 0));
if (more.length && !process.argv.includes('--allow-more')) {
  console.error(`check-spec-sleeps: more fixed sleeps than before in ${more.length} spec(s)\n  ${more.map(([f, n]) => `tests/${f}: ${n}, was ${was[f] || 0}`).join('\n  ')}\nWait for what the page shows instead of a time: expect(locator).toBeVisible(), expect.poll(...), page.waitForFunction(...).`);
  process.exit(1);
}
if (process.argv.includes('--write')) writeFileSync(file, JSON.stringify(now, null, 2) + '\n');
console.log(`check-spec-sleeps: ${total(now)} fixed sleeps in ${Object.keys(now).length} files, ${total(was)} allowed${total(now) < total(was) ? '; fewer now: run it with --write' : ''}`);
