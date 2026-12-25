// Reads the function statements out of the migration files, in order, with no database: what check-function-attributes.mjs
// and check-migrations.mjs look at. A function made or changed inside a DO block (execute format(...)) is not seen: such a
// patch starts from the live text and keeps its attributes.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');

const OPEN = '/' + '*', CLOSE = '*' + '/';

// The file's statements, comments out, each dollar-quoted text as one piece: [{ code, bodies }], where code has $n$ in
// place of the nth body.
export function statements(sql) {
  const out = [];
  let code = '', bodies = [], i = 0;
  const end = () => { if (code.trim()) out.push({ code: code.replace(/\s+/g, ' ').trim(), bodies }); code = ''; bodies = []; };
  while (i < sql.length) {
    const c = sql[i];
    if (c === '-' && sql[i + 1] === '-') { const n = sql.indexOf('\n', i); i = n < 0 ? sql.length : n; continue; }
    if (sql.startsWith(OPEN, i)) {
      let depth = 1; i += 2;
      while (i < sql.length && depth) {
        if (sql.startsWith(OPEN, i)) { depth++; i += 2; } else if (sql.startsWith(CLOSE, i)) { depth--; i += 2; } else i++;
      }
      code += ' ';
      continue;
    }
    if (c === "'") {
      const esc = /(?:^|[^\w$])[eE]$/.test(code.slice(-3));
      let j = i + 1;
      for (; j < sql.length; j++) {
        if (esc && sql[j] === '\\') { j++; continue; }
        if (sql[j] === "'") { if (sql[j + 1] === "'") j++; else break; }
      }
      code += sql.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '$' && !/[\w$]$/.test(code.slice(-1))) {
      const tag = /^\$(?:[A-Za-z_]\w*)?\$/.exec(sql.slice(i, i + 80));
      if (tag) {
        const stop = sql.indexOf(tag[0], i + tag[0].length);
        if (stop < 0) throw new Error(`a ${tag[0]} text never ends`);
        bodies.push(sql.slice(i + tag[0].length, stop));
        code += `$${bodies.length - 1}$`; i = stop + tag[0].length; continue;
      }
    }
    if (c === ';') { end(); i++; continue; }
    code += c; i++;
  }
  end();
  return out;
}

const FN = /^create (?:or replace )?function (?:"?public"?\.)?"?(\w+)"? ?\(/i;
const NAMES = /(?:^|, ?)(?:"?public"?\.)?"?(\w+)"? ?(?=\()/gi;

// Where the bracket at `from` closes.
function matching(s, from) {
  for (let i = from, d = 0; i < s.length; i++) {
    if (s[i] === "'") { i = s.indexOf("'", i + 1); if (i < 0) break; continue; }
    if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i;
  }
  return s.length;
}

// Every create, alter, drop, grant and revoke of a public function, in order.
export function functionEvents(files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort(), read = (f) => readFileSync(join(MIGRATIONS, f), 'utf8')) {
  const events = [];
  for (const file of files) {
    let list;
    try { list = statements(read(file)); } catch (e) { throw new Error(`${file}: ${e.message}`); }
    for (const { code, bodies } of list) {
      let m = FN.exec(code);
      if (m) {
        const at = matching(code, m[0].length - 1), rest = code.slice(at + 1);
        events.push({ file, name: m[1].toLowerCase(), kind: 'create', args: code.slice(m[0].length, at),
          definer: /\bsecurity definer\b/i.test(rest), path: /\bset "?search_path\b/i.test(rest), body: bodies.join('\n') || rest });
        continue;
      }
      m = /^alter function (?:"?public"?\.)?"?(\w+)"?\b(.*)$/i.exec(code);
      if (m) {
        events.push({ file, name: m[1].toLowerCase(), kind: 'alter', definer: /\bsecurity definer\b/i.test(m[2]), invoker: /\bsecurity invoker\b/i.test(m[2]), path: /\bset "?search_path\b/i.test(m[2]) });
        continue;
      }
      m = /^drop function (?:if exists )?(.*)$/i.exec(code);
      if (m) { for (const n of (m[1].includes('(') ? m[1] : m[1].replace(/ cascade$/i, '') + '(').matchAll(NAMES)) events.push({ file, name: n[1].toLowerCase(), kind: 'drop' }); continue; }
      m = /^(revoke|grant) (?:all|execute)\b.*? on function (.*) (?:from|to) (.*)$/i.exec(code);
      if (m) for (const n of m[2].matchAll(NAMES)) events.push({ file, name: n[1].toLowerCase(), kind: m[1].toLowerCase(), roles: m[3].toLowerCase().match(/\w+/g) });
      // What a new function may be called by from here on (20261226140000 closed it): name is '' for these.
      m = /^alter default privileges\b.*?\b(grant|revoke) (?:all|execute)\b on functions (?:from|to) (.*)$/i.exec(code);
      if (m) events.push({ file, name: '', kind: 'default', grant: m[1].toLowerCase() === 'grant', roles: m[2].toLowerCase().match(/\w+/g) });
    }
  }
  return events;
}
