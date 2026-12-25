// Reads a place in a shipped file (minified: "app.js:812:4031") back to the function and the line it was written on.
// An error_log row carries such places after " at " (the stack's first three), and the build as "b=<tag>".
//   node scripts/trace-error.mjs app.js:812:4031                 the build in this checkout
//   node scripts/trace-error.mjs staff-parts/zone.js:3:77 ab12cd34ef     the commit whose page carried that tag, or any git ref
// No source map is shipped or kept: the build renames locals and drops spaces only (scripts/build-html.mjs), so the
// function keeps its name and its property names (.foo) their order, and the nth one there is the nth one in the source.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { minify } from 'terser';
import { includedFiles, mainScript } from './split-staff.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const parse = (code) => acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
const nodesOf = (n) => Object.keys(n).flatMap((k) => (Array.isArray(n[k]) ? n[k] : [n[k]])).filter((x) => x && typeof x.type === 'string');
function offsetOf(code, line, col) {
  let at = 0;
  for (let i = 1; i < line; i++) { at = code.indexOf('\n', at) + 1; if (!at) throw new Error(`the file has no line ${line}`); }
  return at + col - 1;
}
/** The named functions of a script, each with where its .property names stand, in order. */
function functions(code) {
  const out = [];
  (function walk(n, fn) {
    let me = fn;
    const name = n.type === 'FunctionDeclaration' ? n.id.name : null;
    if (name && !fn) { me = { name, start: n.start, end: n.end, dots: [] }; out.push(me); } // the outermost named one: only its name is kept by the build
    if (me && n.type === 'MemberExpression' && !n.computed) me.dots.push(n.property.start);
    for (const c of nodesOf(n)) walk(c, me);
  })(parse(code), null);
  for (const f of out) f.dots.sort((a, b) => a - b);
  return out;
}

/** @returns {{ fn: string, line: number, exact: boolean } | null} line: 1-based, in `source` */
export function trace(shipped, line, col, source) {
  const at = offsetOf(shipped, line, col);
  const f = functions(shipped).find((x) => at >= x.start && at < x.end);
  if (!f) return null;
  const s = functions(source).find((x) => x.name === f.name);
  if (!s) return null;
  // the property at the place or the last one before it, counted from the function's start
  const k = f.dots.filter((d) => d <= at).length - 1;
  const pos = k < 0 ? s.start : s.dots[Math.min(k, s.dots.length - 1)];
  return { fn: f.name, line: source.slice(0, pos).split('\n').length, exact: f.dots.length === s.dots.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const m = /^(?:https?:\/\/[^/]+)?\/?([\w./-]+\.js)(?:\?[^:]*)?:(\d+):(\d+)$/.exec(process.argv[2] || '');
  if (!m) { console.error('usage: node scripts/trace-error.mjs <file>.js:<line>:<column> [build tag | git ref]'); process.exit(2); }
  const [, file, line, col] = m;
  let ref = process.argv[3] || '';
  if (/^[0-9a-f]{10}$/.test(ref)) { // the tag is app.css's stamp in the page; the oldest commit that brought it in
    const hits = git('log', '--format=%H', `-Sapp.css?v=${ref}`, '--', 'index.html').trim().split('\n').filter(Boolean);
    let hit = hits.reverse().find((h) => git('show', `${h}:index.html`).includes(`app.css?v=${ref}`));
    if (!hit) try { hit = git('rev-parse', '--verify', '-q', `${ref}^{commit}`).trim(); } catch { /* not a commit either */ }
    if (!hit) { console.error(`trace-error: no commit's page carries the build tag ${ref}`); process.exit(1); }
    ref = hit;
  }
  const read = (f) => (ref ? git('show', `${ref}:${f}`) : readFileSync(resolve(root, f), 'utf8'));
  const built = /^(app|staff)\.js$|^(staff|rider)-parts\//.test(file);
  const shipped = built ? read(file) : (await minify(read(file), { compress: false, mangle: { toplevel: false }, format: { comments: false } })).code; // assemble-dist's own
  let found = null, where = file, before = 0;
  if (built) {
    const page = read('app.src.html'), main = mainScript(page);
    // the includes' own functions are looked for in their files, so that both keep their line numbers
    const code = main.code.replace(/<!--include:[^>]*-->/g, (x) => ' '.repeat(x.length));
    found = trace(shipped, +line, +col, code); where = 'app.src.html'; before = page.slice(0, main.open).split('\n').length - 1;
    if (!found) for (const inc of includedFiles(page)) { found = trace(shipped, +line, +col, read(inc)); if (found) { where = inc; before = 0; break; } }
  } else found = trace(shipped, +line, +col, read(file));
  if (!found) { console.error(`trace-error: ${process.argv[2]} is in no named function${ref ? ` at ${ref.slice(0, 9)}` : ''} (top-level code, or another build: pass the row's b= tag)`); process.exit(1); }
  const l = found.line + before;
  console.log(`${where}:${l}  ${found.fn}()${found.exact ? '' : '  (about: the two copies differ)'}${ref ? `  at ${ref.slice(0, 9)}` : ''}\n  ${read(where).split('\n')[l - 1].trim().slice(0, 300)}`);
}
