// Who can call the database's functions without signing in, read from the migrations alone (no database, no secret).
// A function in public that anon or PUBLIC may run is on the internet: PostgREST serves it to anybody with the public key.
// Until 20261226140000 every new function was, unless its file said otherwise; since then none is until it is granted.
//   - a function anon can call that is not in scripts/anon-functions-allow.json fails: revoke it, or add its name there on
//     purpose, in the same change;
//   - a function made since then must say who calls it, in its own file: a grant, or "revoke all ... from public, anon" when
//     only other functions and triggers do. Without either, staff and riders get "permission denied" the day it is applied.
// It sees plain statements. A grant or a revoke inside a DO block is not seen, so the list holds some names that are closed
// in the live database; supabase/checks/anon-functions.sql reads the live answer.
// Run: node scripts/check-anon-functions.mjs (part of npm run lint); --write rewrites the list from the files.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { functionEvents } from './sql-functions.mjs';

const LIST = new URL('./anon-functions-allow.json', import.meta.url);

// What the events leave: open = the names anon can call; unsaid = made after new functions were closed, with no grant or revoke.
export function anonState(events) {
  const fns = new Map(), byDefault = new Set(['public', 'anon', 'authenticated']);
  let closed = false;
  for (const e of events) {
    if (e.kind === 'default') {
      for (const r of e.roles) { if (e.grant) byDefault.add(r); else byDefault.delete(r); }
      closed = !byDefault.has('public') && !byDefault.has('anon');
    } else if (e.kind === 'create') {
      if (!fns.has(e.name)) fns.set(e.name, { file: e.file, roles: new Set(byDefault), said: !closed });
    } else if (e.kind === 'drop') fns.delete(e.name);
    else if (e.kind === 'grant' || e.kind === 'revoke') {
      const f = fns.get(e.name);
      if (!f) continue;
      for (const r of e.roles) { if (e.kind === 'grant') f.roles.add(r); else f.roles.delete(r); }
      f.said = true;
    }
  }
  const open = [...fns].filter(([, f]) => f.roles.has('public') || f.roles.has('anon'));
  return { open, unsaid: [...fns].filter(([, f]) => !f.said) };
}

export function anonProblems(events, allow) {
  const { open, unsaid } = anonState(events), known = new Set(allow);
  return [
    ...open.filter(([n]) => !known.has(n)).map(([n, f]) => `${n} (${f.file}) can be called by anybody with the public key: revoke it from public and anon, or add it to scripts/anon-functions-allow.json on purpose`),
    ...unsaid.map(([n, f]) => `${n} (${f.file}) says nowhere who may call it, and new functions are closed: grant execute to who calls it, or revoke all from public, anon, authenticated`),
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const events = functionEvents();
  if (process.argv.includes('--write')) {
    writeFileSync(LIST, JSON.stringify(anonState(events).open.map(([n]) => n).sort(), null, 1) + '\n');
  }
  const allow = JSON.parse(readFileSync(LIST, 'utf8')), bad = anonProblems(events, allow);
  if (bad.length) { console.error(`check-anon-functions: ${bad.length} problem(s)\n  ` + bad.join('\n  ')); process.exit(1); }
  const open = new Set(anonState(events).open.map(([n]) => n)), stale = allow.filter((n) => !open.has(n));
  if (stale.length) console.log(`check-anon-functions: no longer open, take them off the list (--write): ${stale.join(', ')}`);
  console.log(`check-anon-functions: ${allow.length} functions can be called without signing in, all on the list`);
}
