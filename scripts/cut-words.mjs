// The words of the lazy modules, one file per language (25 December 2026).
//
// The pages a rider opens now and then (member-hub.js, rider-results.js, rider-merch.js ...) are hand-written files beside
// the app, and every text in them is a row of eleven strings, one per language, so a translation sits beside its English.
// Shipped like that, each phone fetched all eleven: the nine languages besides English and Arabic were 117 of 267 KB.
//
// The source keeps its rows; nothing is translated or typed anywhere else. What SHIPS is cut here: a row keeps its English
// (the fallback every reader of a row has already: row[i] || row[0]), and each other language goes to
// /lang/m-<module>-<code>.js, one call of _mWords. The page puts the reader's file in front of the module (_mAdd in
// app.src.html), and the last line of a cut module hands over its tables (_mTables), where the words go back into the
// rows. A file that does not come leaves English on the page, and it is asked for again as the main packs are.
//
// scripts/build-html.mjs and scripts/assemble-dist.mjs both call shipModule(): the first for the hash the page asks for
// a module and its words by, the second for the files of dist/. A repo root served as it is (scripts/serve.mjs, the
// tests) keeps the whole modules, whose rows need nothing put back.
//
// The five languages the rider pages took from the website (26 December 2026: German, Indonesian, Japanese, Russian, Chinese)
// are not in the rows, which stay eleven long. Their words are in i18n/rows/<code>.json, by the row's English:
// { "Try again": "Erneut versuchen" }, or by "<module>|<English>" where one English text needs two translations. They go
// into the shipped files of words as places 11 to 15 of a row. A text a file lacks stays English on the page, and
// scripts/check-i18n.mjs names it. wholeModule() gives scripts/serve.mjs the same for the repo root.
import { parse } from 'acorn';
import { minify } from 'terser';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// The order of a row's strings, the same in every module's own list (HUB_LANGS, RSF_LANGS ...).
export const ROW_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms'];
// The rider-only languages, in the order they follow the eleven in every module's own list.
export const MORE_LANGS = ['de', 'id', 'ja', 'ru', 'zh'];
// A module of the staff pages has the eleven alone.
export const STAFF_MODULES = new Set(['staff-results']);
let _more = null;
export function moreWords() {
  return _more ||= Object.fromEntries(MORE_LANGS.map((l) => [l, JSON.parse(readFileSync(new URL(`../i18n/rows/${l}.json`, import.meta.url), 'utf8'))]));
}
/** A row's text in a rider-only language, '' when it has none. */
export const moreWord = (words, name, english) => words[`${name}|${english}`] ?? words[english] ?? '';
// As app.js and staff.js are minified: no compress, no top-level renames (classic scripts that share the page's globals).
export const MIN_OPTS = { compress: false, mangle: { toplevel: false }, format: { comments: false } };

// A row read by number somewhere in its module keeps its Arabic beside the English. The race search looks for a sport by
// both names whatever the reader's language (_rsrHay). Any other numbered read stops the build: it would find nothing.
const READ_AR = { 'rider-results': { read: 'RSF_T[sp][1]', rows: /^RSF_T\.sp[A-Z]/ } };

// Every module the page asks for by its hash: s.src='/<file>.js?v='+<NAME>_V; in app.src.html, and the Ask pages' one,
// which member-hub.js asks for by the hash the page hands it (_hubDeps.askV).
export function lazyModules(appSrc) {
  const names = new Map([['member-ask', 'ASK_HUB_V']]);
  for (const m of appSrc.matchAll(/\bs\.src='\/([a-z-]+)\.js\?v='\+([A-Z_]+_V);/g)) names.set(m[1], m[2]);
  return [...names].map(([name, v]) => ({ name, file: `${name}.js`, v }));
}

export const wordsPath = (name, lang) => `lang/m-${name}-${lang}.js`;

const isRow = (n) => !!n && n.type === 'ArrayExpression' && n.elements.length === ROW_LANGS.length
  && n.elements.every((e) => e && e.type === 'Literal' && typeof e.value === 'string');
const SCRIPT = { ar: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/, hi: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/ };
// Eleven strings are languages when one of them is written in the script its place asks for, or when all are the same text.
const isWords = (cells) => cells.every((c) => c === cells[0]) || ROW_LANGS.some((l, i) => SCRIPT[l] && SCRIPT[l].test(cells[i]));
const keyOf = (p) => (p.type !== 'Property' || p.computed ? null : p.key.type === 'Identifier' ? p.key.name : String(p.key.value));

function walk(n, see) {
  if (!n || typeof n !== 'object') return;
  if (Array.isArray(n)) { for (const x of n) walk(x, see); return; }
  if (typeof n.type === 'string') see(n);
  for (const k of Object.keys(n)) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], see);
}

// The module's code with its rows cut to English, and the other languages' words: words[code] = [the language's place in
// a row, the tables with that language's text where the row was]. A text that is the English one is left out.
export function cutWords(name, code, more = moreWords()) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  const rows = new Map(), cuts = [], tables = new Set(), keep = READ_AR[name];
  const dig = (n, path) => {
    if (n.type === 'ArrayExpression') { n.elements.forEach((e, i) => { if (e) dig(e, [...path, String(i)]); }); return; }
    if (n.type !== 'ObjectExpression') return;
    for (const p of n.properties) {
      const k = keyOf(p);
      if (k === null) continue; // a spread or a computed key: left as it is
      if (!isRow(p.value)) { dig(p.value, [...path, k]); continue; }
      const cells = p.value.elements.map((e) => e.value), at = [...path, k].join('.');
      if (!isWords(cells)) continue;
      const both = !!keep && keep.rows.test(at);
      rows.set(at, { path: [...path, k], cells, both }); // a key written twice: the later one is the one the page reads
      cuts.push([p.value.elements[both ? 1 : 0].end, p.value.end - 1]);
      tables.add(path[0]);
    }
  };
  // Only the tables at the top of a module: const X_T = {...} and Object.assign(X_T, {...}).
  for (const st of ast.body) {
    if (st.type === 'VariableDeclaration') for (const d of st.declarations) { if (d.id.type === 'Identifier' && d.init) dig(d.init, [d.id.name]); }
    const c = st.type === 'ExpressionStatement' && st.expression.type === 'CallExpression' ? st.expression : null;
    if (c && code.slice(c.callee.start, c.callee.end) === 'Object.assign' && c.arguments[0] && c.arguments[0].type === 'Identifier') c.arguments.slice(1).forEach((a) => dig(a, [c.arguments[0].name]));
  }
  if (!rows.size) return { code, words: {}, rows: 0, tables: [], texts: [] };
  // Read by number: HUB_T.x[3], RSF_T[k][1]. Only the first text is still there.
  const root = (n) => { while (n && n.type === 'MemberExpression') n = n.object; return n && n.type === 'Identifier' ? n.name : ''; };
  walk(ast, (n) => {
    if (n.type !== 'MemberExpression' || !n.computed || n.property.type !== 'Literal' || !(n.property.value > 0) || n.object.type !== 'MemberExpression' || !tables.has(root(n))) return;
    const text = code.slice(n.start, n.end);
    if (!keep || keep.read !== text) throw new Error(`cut-words: ${name}.js reads ${text}, but only a row's English ships in the module: read the row in the reader's language, or list the rows in READ_AR (scripts/cut-words.mjs)`);
  });
  if (keep && ![...rows.values()].some((r) => r.both)) throw new Error(`cut-words: no row of ${name}.js matches its READ_AR entry any more (scripts/cut-words.mjs)`);
  const words = {};
  [...ROW_LANGS, ...(STAFF_MODULES.has(name) ? [] : MORE_LANGS)].forEach((lang, i) => {
    if (!i) return;
    const all = {};
    for (const r of rows.values()) {
      const text = i < ROW_LANGS.length ? r.cells[i] : moreWord(more[lang] || {}, name, r.cells[0]);
      if (!text || text === r.cells[0] || (r.both && lang === 'ar')) continue;
      let o = all;
      for (const k of r.path.slice(0, -1)) o = o[k] ||= {};
      o[r.path[r.path.length - 1]] = text;
    }
    words[lang] = [i, all];
  });
  let out = code;
  for (const [a, b] of cuts.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + out.slice(b);
  return { code: `${out.replace(/\s*$/, '')}\n${handOver(name, tables)}`, words, rows: rows.size, tables: [...tables], texts: [...rows.values()].map((r) => r.cells[0]) };
}
const handOver = (name, tables) => `window._mTables&&_mTables('${name}',{${[...tables].join(',')}});\n`;
const wordsFile = (name, l, i, w) => `window._mWords&&_mWords('${name}','${l}',${i},${JSON.stringify(w)});\n`;

// The module as the repo root serves it: whole, handing its tables over all the same, so the rider-only languages' words
// go into its rows. The eleven's files are empty: their words are in the module.
export function wholeModule(name, source) {
  const { words, tables, rows } = cutWords(name, source);
  if (!rows) return { code: source, files: {} };
  const files = Object.fromEntries(Object.entries(words).map(([l, [i, w]]) => [l, wordsFile(name, l, i, MORE_LANGS.includes(l) ? w : {})]));
  return { code: `${source.replace(/\s*$/, '')}\n${handOver(name, tables)}`, files };
}

// The module as it ships: cut, minified, its words as the files' own text, and one hash of all of it, so a change to a
// word, to the code or to this script is a new address for both.
export async function shipModule(name, source) {
  const { code: cut, words, rows } = cutWords(name, source);
  const min = await minify(cut, MIN_OPTS);
  if (!min.code) throw new Error(`cut-words: ${name}.js did not minify`);
  const files = Object.fromEntries(Object.entries(words).map(([l, [i, w]]) => [l, wordsFile(name, l, i, w)]));
  const hash = createHash('sha256').update(min.code).update('\0').update(JSON.stringify(files)).digest('hex').slice(0, 10);
  return { code: min.code, cut, files, hash, rows };
}
