// CREATE OR REPLACE FUNCTION replaces the attributes with the body: one rebuilt from its body alone loses SECURITY DEFINER and
// its search_path, and every rider or staff call through it is refused (2026-09-04: staff could not add riders). Read from
// supabase/migrations with no database (scripts/sql-functions.mjs), for every function as its last file leaves it:
//   - it was SECURITY DEFINER in an earlier file and is not any more;
//   - it is SECURITY DEFINER with no search_path of its own;
//   - it was dropped and made again, its execute right had been taken back before and is not taken back again.
// A deliberate change goes in scripts/migration-checks-allow.json with its reason. supabase/checks/security-attributes.sql
// asks a live database the same.
// Run: node scripts/check-function-attributes.mjs (part of npm run lint).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { functionEvents } from './sql-functions.mjs';

export function attributeProblems(events, allow = {}) {
  const by = new Map(), bad = [];
  for (const e of events) by.set(e.name, [...(by.get(e.name) || []), e]);
  let count = 0;
  for (const [name, l] of by) {
    const i = l.findLastIndex((e) => e.kind === 'create');
    if (i < 0 || l.slice(i + 1).some((e) => e.kind === 'drop')) continue;
    count++;
    const last = l[i], after = l.slice(i + 1).filter((e) => e.kind === 'alter'), before = l.slice(0, i);
    let definer = last.definer, path = last.path;
    for (const e of after) { if (e.definer) definer = true; if (e.invoker) definer = false; if (e.path) path = true; }
    if (!definer && before.some((e) => e.definer) && !allow[name]) bad.push(`${name}: ${last.file} leaves it without SECURITY DEFINER, which ${before.findLast((e) => e.definer).file} gave it`);
    if (definer && !path) bad.push(`${name}: ${last.file} leaves it SECURITY DEFINER with no "set search_path"`);
    const drop = before.findLastIndex((e) => e.kind === 'drop');
    if (drop >= 0 && before.slice(0, drop).some((e) => e.kind === 'revoke') && !l.slice(drop).some((e) => e.kind === 'revoke'))
      bad.push(`${name}: ${last.file} makes it again after a drop, which opens it to everyone, and does not revoke that`);
  }
  return { bad, count };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const allow = JSON.parse(readFileSync(new URL('./migration-checks-allow.json', import.meta.url), 'utf8')).invoker;
  const { bad, count } = attributeProblems(functionEvents(), allow);
  if (bad.length) { console.error(`check-function-attributes: ${bad.length} problem(s)\n  ${bad.join('\n  ')}\nOn purpose? Name it in scripts/migration-checks-allow.json with the reason.`); process.exit(1); }
  console.log(`check-function-attributes: ${count} functions keep SECURITY DEFINER, their search_path and their revokes`);
}
