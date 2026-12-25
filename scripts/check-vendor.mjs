// The browser libraries in vendor/ are copies made by hand, so npm audit and Dependabot never see them. scripts/vendor-versions.json
// says what each file is; this fails (npm run lint) when a file is missing from it, changed since, named for another version,
// or no longer loaded by the app under that name.
// With --advisories (the nightly run) it also asks GitHub's advisory list about each version and npm for the newest one, and
// fails on an advisory nobody has looked at. One that was looked at and does not touch the app goes in "reviewed" with why.
// Run: node scripts/check-vendor.mjs [--advisories]
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { appSource } from './split-staff.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, 'vendor');
const list = JSON.parse(readFileSync(join(root, 'scripts', 'vendor-versions.json'), 'utf8')).files;
const app = appSource();
const onDisk = readdirSync(dir, { recursive: true }).map(String).filter((f) => !/(^|[\\/])\./.test(f) && statSync(join(dir, f)).isFile());
const bad = [];
for (const f of onDisk) if (!list[f]) bad.push(`vendor/${f} is not in scripts/vendor-versions.json`);
for (const [f, v] of Object.entries(list)) {
  if (!onDisk.includes(f)) { bad.push(`vendor/${f} is in scripts/vendor-versions.json and not on disk`); continue; }
  const hash = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex');
  if (hash !== v.sha256) bad.push(`vendor/${f} is not the file scripts/vendor-versions.json describes (sha256 ${hash}): a changed library takes a new name and version, as browsers keep it by name`);
  if (v.version && !f.includes(`-${v.version}.`)) bad.push(`vendor/${f}: the name does not say version ${v.version}`);
  if (/\.(js|ttf)$/.test(f) && !app.includes(`/vendor/${f}`)) bad.push(`vendor/${f} is not loaded by app.src.html any more: remove it`);
}
if (bad.length) { console.error(`check-vendor: ${bad.length} problem(s)\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log(`check-vendor: ${onDisk.length} files, each as scripts/vendor-versions.json describes it`);

if (process.argv.includes('--advisories')) {
  const get = async (url, headers = {}) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
    return r.json();
  };
  const token = process.env.GITHUB_TOKEN;
  let open = 0;
  for (const [f, v] of Object.entries(list)) {
    if (!v.npm) continue;
    const latest = (await get(`https://registry.npmjs.org/${v.npm}/latest`)).version;
    const adv = await get(`https://api.github.com/advisories?ecosystem=npm&per_page=100&affects=${encodeURIComponent(`${v.npm}@${v.version}`)}`,
      { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) });
    const fresh = adv.filter((a) => !(v.reviewed || {})[a.ghsa_id]);
    open += fresh.length;
    console.log(`${f}: ${v.version}, newest ${latest}, ${adv.length} advisories, ${fresh.length} not looked at`);
    for (const a of fresh) console.log(`::error::vendor/${f}: ${a.ghsa_id} (${a.severity}) ${String(a.summary).slice(0, 160)}`);
  }
  if (open) process.exit(1);
}
