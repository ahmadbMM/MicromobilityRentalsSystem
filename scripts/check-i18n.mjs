// Checks that every language the site speaks carries every string, and nothing else - and that
// the code and the English pack agree on which strings exist.
// English and Arabic live inline in app.src.html (const LANG={...}); the other packs are
// i18n/<code>.json. The set of languages is read from LANGS in app.src.html, so adding a
// language there without a pack fails here, in CI, rather than falling back to English
// silently at runtime.
//
// Per language: no missing key, no extra key, no empty value, and the same {n}
// placeholders as English (a translation that drops {0} would print nothing where the
// number goes).
//
// Code vs `en` (2026-09-28):
//   - FAIL when a key the code asks for, t('key') / t("key"), is not defined in `en` (t() falls
//     back to printing the key itself, so the page would show "tabQeue" to a rider).
//   - WARN with the sorted list of `en` keys nothing references, so they can be pruned. A key is
//     referenced when a t('key') call names it, when any string literal in the code equals it
//     (the SECTION_KEY / NS_EV_NAME-style maps, {k:'tabQueue'}, are read through t(map[k])), or
//     when it starts with a prefix the code builds keys from: t('rateTag'+k), t(`frame${f}`) -
//     those prefixes are read off the t() calls themselves, plus DYNAMIC_KEYS (scripts/split-staff.mjs) for the few
//     built away from the call.
//
// Counts, copies and the modules (2026-12-26). What parity cannot see, each a FAIL:
//   - a count in one form: an English "{0} days" outside a plural base (key_one, key_two ... read by _tn() or _tnk()), which gives
//     Arabic, Urdu and Russian one form for every number. The keys that were so already are in scripts/i18n-allow.json
//     ("oneForm"): take a key off it when it becomes a base, never add one without a reason.
//   - a plural base short of a form one of the languages counts in (Intl.PluralRules), or a _tn('base') with no base.
//   - a text that is another language's, word for word (Hindi in the Nepali pack), or in another language's script.
//   - the lazy modules' own rows (member-hub.js, rider-results.js ...): one string per language, none empty, the same
//     fill-ins as the English.
// The rider-only languages (rider:true in LANGS, 26 December 2026: German, Indonesian, Japanese, Russian, Chinese) carry the
// rider pages' strings alone: the keys of lang/ar.json, which the last build cut out for the rider pages. Their words for the
// lazy modules' rows are in i18n/rows/<code>.json (scripts/cut-words.mjs), and every row must have one there.
// An entry of i18n-allow.json that no longer applies fails too, so the lists only shrink.
//
// Usage: node scripts/check-i18n.mjs   (exit 1 on any problem)
import { readFileSync, existsSync } from 'node:fs';
import * as acorn from 'acorn';
import { resolveIncludes, mainScript, EMOJI_RE, DYNAMIC_KEYS } from './split-staff.mjs';
import { ROW_LANGS, MORE_LANGS, moreWords, moreWord, cutWords, lazyModules, STAFF_MODULES } from './cut-words.mjs';

const SRC = new URL('../app.src.html', import.meta.url);
const html = readFileSync(SRC, 'utf8');

/** The object or array literal at `marker` in `text`: its value and the span of its text. */
function objectAt(text, marker) {
  const start = text.indexOf(marker);
  if (start === -1) {
    console.error(`check-i18n: could not find \`${marker}\` in app.src.html`);
    process.exit(1);
  }
  // Scan from the opening bracket to its match, ignoring brackets inside string literals
  // (placeholders like '{0}' appear in values).
  const open = text[start + marker.length - 1];
  const close = open === '[' ? ']' : '}';
  let i = start + marker.length - 1;
  const objStart = i;
  let depth = 0;
  let quote = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) break;
    }
  }
  if (depth !== 0) {
    console.error(`check-i18n: unbalanced brackets while scanning ${marker}`);
    process.exit(1);
  }
  try {
    return { value: new Function(`return (${text.slice(objStart, i + 1)});`)(), start: objStart, end: i + 1 };
  } catch (e) {
    console.error(`check-i18n: failed to evaluate ${marker}:`, e.message);
    process.exit(1);
  }
}

const LANG = objectAt(html, 'const LANG={').value;
const LANGS = objectAt(html, 'const LANGS=[').value;
const codes = LANGS.map((l) => l.code);

for (const code of codes) {
  if (LANG[code]) continue;
  const file = new URL(`../i18n/${code}.json`, import.meta.url);
  if (!existsSync(file)) {
    console.error(`check-i18n: language "${code}" is in LANGS but has neither an inline block nor i18n/${code}.json`);
    process.exit(1);
  }
  LANG[code] = JSON.parse(readFileSync(file, 'utf8'));
}

const en = LANG.en;
const enKeys = Object.keys(en);
const riderOnly = new Set(LANGS.filter((l) => l.rider).map((l) => l.code));
const riderKeys = Object.keys(JSON.parse(readFileSync(new URL('../lang/ar.json', import.meta.url), 'utf8'))).filter((k) => k in en);
const keysOf = (code) => (riderOnly.has(code) ? riderKeys : enKeys);
// The fill-ins a string carries: numbered ({0}) and named ({name}, {ref}, {n}...) alike - a translation
// that drops {name} prints the greeting without the rider's name, one that renames it prints "{nom}".
const holes = (v) => (String(v).match(/\{(?:\d+|[A-Za-z_]\w*)\}/g) || []).sort().join(' ');
// Keys whose braces are prose, not fill-ins: tplSub tells staff that "words in {braces}" are filled in,
// and each language names the braces in its own words.
const PROSE_BRACES = new Set(['tplSub']);

let failed = false, rowsRead = 0;
for (const code of codes) {
  if (code === 'en') continue;
  const pack = LANG[code];
  const missing = keysOf(code).filter((k) => !(k in pack));
  const extra = Object.keys(pack).filter((k) => !(k in en));
  const empty = enKeys.filter((k) => k in pack && String(pack[k]).trim() === '' && String(en[k]).trim() !== '');
  // A plural form may leave out the count where the language says it in the word instead
  // (Arabic "رحلتان", two rides): for base_one/_two/... only a hole English lacks is an error.
  const plural = (k) => /_(zero|one|two|few|many|other)$/.test(k);
  const subset = (a, b) => { const B = String(b).split(' '); return !a || String(a).split(' ').every((h) => B.includes(h)); };
  const badHoles = enKeys.filter((k) => k in pack && !PROSE_BRACES.has(k) && (plural(k) ? !subset(holes(pack[k]), holes(en[k])) : holes(pack[k]) !== holes(en[k])));
  const report = (label, list) => {
    if (!list.length) return;
    failed = true;
    console.error(`check-i18n: ${code} ${label} ${list.length} key(s): ${list.slice(0, 40).join(', ')}${list.length > 40 ? ', …' : ''}`);
  };
  report('is missing', missing);
  report('has extra', extra);
  report('has empty values for', empty);
  report('has different {n}/{name} placeholders from English in', badHoles);
  // A line break typed as the two characters backslash and n (a doubly escaped "\\n" in the JSON) reaches
  // the rider's WhatsApp as text: waRateRunMsg carried it in eight languages (2026-10-18).
  report('has a literal backslash-n (write a real line break) in', enKeys.filter((k) => k in pack && /\\n/.test(String(pack[k])) && !/\\n/.test(String(en[k]))));
  // no emoji in any string (the owner, 2026-09-30): icons are drawn, messages are plain text. The
  // build's own list (EMOJI_RE): this one lacked the star and the circle (U+2B50, U+2B55), and the
  // build reads app.src.html only, so a pack carrying either passed both (2026-10-07).
  const emoji = Object.keys(pack).filter((k) => EMOJI_RE.test(String(pack[k]).replace(/[\u2713\u2715\u270E\u2605]/g, '')));
  report('has an emoji in', emoji);
}

const fail = (what, list, sep = ', ') => {
  if (!list.length) return;
  failed = true;
  console.error(`check-i18n: ${what} (${list.length}): ${list.slice(0, 40).join(sep)}${list.length > 40 ? ', …' : ''}`);
};
const ALLOW = JSON.parse(readFileSync(new URL('./i18n-allow.json', import.meta.url), 'utf8'));

// ── Counts ───────────────────────────────────────────────────────────────────────────────────
const FORM = /_(zero|one|two|few|many|other)$/;
// Names that only end like a form: a referral's or a survey's "other", an outcome (_t('mrs'+...) and the like).
const NOT_PLURAL = new Set(['emRel', 'rcxC', 'heard', 'mrs']);
{
  // "{0} is", "{0} has": a sentence about {0}, not a count of it.
  const COUNT = /\{(?:\d+|n)\}\s+(?!(?:is|has|was|does|its|this|as|us|plus|needs|wants|says|asks|gets|goes|starts|ends|opens|closes|comes|leaves|joins|leads|keeps|takes|reads|shows)\b)[a-z]+s\b/i;
  const oneForm = enKeys.filter((k) => !FORM.test(k) && COUNT.test(en[k]));
  const known = new Set(ALLOW.oneForm);
  fail('a count written in one form for every number; make it a plural base (key_zero, _one, _two, _few, _many, _other) read by _tn() or _tnk()', oneForm.filter((k) => !known.has(k)));
  fail('scripts/i18n-allow.json lists as "oneForm" what is no longer one: take it off', ALLOW.oneForm.filter((k) => !oneForm.includes(k)));
  const need = new Set(LANGS.flatMap((l) => new Intl.PluralRules(l.locale).resolvedOptions().pluralCategories));
  const bases = enKeys.filter((k) => k.endsWith('_other')).map((k) => k.slice(0, -6)).filter((b) => !NOT_PLURAL.has(b));
  fail('a plural base short of a form some language counts in', bases.flatMap((b) => [...need].filter((f) => !(`${b}_${f}` in en)).map((f) => `${b}_${f}`)));
}

// ── Copies ───────────────────────────────────────────────────────────────────────────────────
// Short words are often the same in two languages (Hindi and Nepali share hundreds); a sentence is not. Three words are
// enough between languages of one script, four between the others.
{
  const words = (v) => (String(v).match(/[\p{L}\p{M}]+/gu) || []).length;
  const near = new Set(['ar/ur', 'hi/ne']);
  const others = codes.filter((c) => c !== 'en');
  if ([...riderOnly].sort().join() !== [...MORE_LANGS].sort().join()) fail('LANGS and MORE_LANGS (scripts/cut-words.mjs) name different rider-only languages', [...riderOnly]);
  const same = [];
  for (const k of enKeys) for (let a = 0; a < others.length; a++) for (let b = a + 1; b < others.length; b++) {
    const x = LANG[others[a]][k], pair = `${others[a]}/${others[b]}`;
    if (x != null && x === LANG[others[b]][k] && x !== en[k] && words(x) >= (near.has(pair) ? 3 : 4)) same.push(`${pair}:${k}`);
  }
  const known = new Set(ALLOW.same);
  fail('one text in two languages; translate it, or list it under "same" in scripts/i18n-allow.json when both really say it so', same.filter((x) => !known.has(x)));
  fail('scripts/i18n-allow.json lists as "same" what is no longer: take it off', ALLOW.same.filter((x) => !same.includes(x)));
  // The danda (U+0964) is Hindi's, Nepali's and Bengali's full stop.
  const SCRIPTS = [[/[\u0600-\u06FF]/, ['ar', 'ur']], [/[\u0900-\u0963\u0966-\u097F]/, ['hi', 'ne']], [/[\u0980-\u09FF]/, ['bn']], [/[\u3040-\u30FF]/, ['ja']], [/[\u4E00-\u9FFF]/, ['ja', 'zh']], [/[\u0400-\u04FF]/, ['ru']]];
  for (const code of others) fail(`${code} has letters of another language's script in`, enKeys.filter((k) => k in LANG[code] && SCRIPTS.some(([re, of]) => !of.includes(code) && re.test(LANG[code][k]) && !re.test(en[k]))));
}

// Two strings are used with their first character stripped by a regex, because the same key
// serves a button with a leading decoration and a plain label elsewhere. If a translation
// drops that decoration the strip silently does nothing and the badge keeps the symbol, which
// no placeholder rule would catch. Pin the prefixes here instead.
const DECORATED = [
  ['addWalkin', /^\+ /, '"+ " (stripped by /^\\+ / at the walk-in badge)'],
  ['showOtherTypes', /^[↓↑]\s*/, 'an arrow (stripped by /^[↓↑]\\s*/ )'],
];
for (const [key, re, what] of DECORATED) {
  for (const code of codes) {
    const v = LANG[code] && LANG[code][key];
    if (v == null) continue;
    if (!re.test(String(v))) {
      failed = true;
      console.error(`check-i18n: ${code} ${key} must start with ${what} — got ${JSON.stringify(String(v).slice(0, 24))}`);
    }
  }
}

// ── The code and `en` agree on which keys exist ──────────────────────────────────────────────
// The main script with includes inlined and the LANG object blanked (its own keys must not count
// as references), parsed so comments are out of the way: a commented-out t('oldKey') is not a use.
const resolved = await resolveIncludes(html);
const { code } = mainScript(resolved);
const langInCode = objectAt(code, 'const LANG={');
const codeNoLang = code.slice(0, langInCode.start) + '{}' + code.slice(langInCode.end);
let ast;
try {
  ast = acorn.parse(codeNoLang, { ecmaVersion: 'latest', sourceType: 'script' });
} catch (e) {
  console.error(`check-i18n: the main script does not parse: ${e.message}`);
  process.exit(1);
}

// DYNAMIC_KEYS (keys built away from the t() call) live in split-staff.mjs since 2026-10-09: the build keeps
// every key they match in the desk's core, never in a lazily loaded staff part.

const used = new Map(); // key -> number of t('key') calls
const prefixes = new Map(); // prefix -> how it was built, for the report
const literals = new Set(); // every string literal in the code
const counted = new Set(); // every base a _tn('base', n) call names
let dynamicCalls = 0;
const useKey = (k) => used.set(k, (used.get(k) || 0) + 1);
/** Classifies t()'s first argument; false when nothing about the key can be read from it. */
function readKeyArg(node) {
  switch (node.type) {
    case 'Literal':
      if (typeof node.value !== 'string') return false;
      if (node.value) useKey(node.value); // t(x||'') falls back to nothing: not a key
      return true;
    case 'TemplateLiteral': {
      const head = node.quasis[0].value.cooked || '';
      if (!node.expressions.length) { useKey(head); return true; }
      if (!head) return false;
      prefixes.set(head, 't(`' + head + '${…}`)'); return true;
    }
    case 'BinaryExpression': {
      if (node.operator !== '+') return false;
      let l = node;
      while (l.type === 'BinaryExpression' && l.operator === '+') l = l.left;
      if (l.type !== 'Literal' || typeof l.value !== 'string' || !l.value) return false;
      prefixes.set(l.value, `t('${l.value}'+…)`); return true;
    }
    case 'ConditionalExpression': {
      const a = readKeyArg(node.consequent), b = readKeyArg(node.alternate);
      return a && b;
    }
    case 'LogicalExpression': {
      const a = readKeyArg(node.left), b = readKeyArg(node.right);
      return a || b;
    }
    default:
      return false;
  }
}
(function walk(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') literals.add(node.value);
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 't' && node.arguments.length) {
    if (!readKeyArg(node.arguments[0])) dynamicCalls++;
  }
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === '_tn' && node.arguments[0] && typeof node.arguments[0].value === 'string') counted.add(node.arguments[0].value);
  // _tnk picks the same forms and leaves the holes to its caller; it may choose between two bases, and says a key with no forms as it is.
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === '_tnk' && node.arguments.length) {
    const bases = (x) => (x.type === 'Literal' ? [x.value] : x.type === 'ConditionalExpression' ? [...bases(x.consequent), ...bases(x.alternate)] : []);
    for (const b of bases(node.arguments[0])) if (typeof b === 'string' && !(b in en)) counted.add(b);
  }
  for (const k of Object.keys(node)) {
    if (k === 'type' || k === 'start' || k === 'end') continue;
    const v = node[k];
    if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); }
    else if (v && typeof v.type === 'string') walk(v);
  }
})(ast);

// Markup can name a key too: <span data-group="snavRides"> is read through t(el.dataset.group). Every
// attribute value outside the inline scripts counts as a literal.
{
  const markup = resolved.replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/g, '');
  for (const m of markup.matchAll(/=\s*(?:"([^"]*)"|'([^']*)')/g)) for (const w of (m[1] ?? m[2]).split(/\s+/)) if (w) literals.add(w);
}

// The accessible names written in the page's own markup (outside the scripts) are English: each carries data-al, the key
// _pageNames() reads it again from in the language on screen (2026-12-25). Named elsewhere, in every language: the loading
// screen (its own inline script), the language picker (setLang), the chat's button (_chtFabPaint) and the footer's links.
{
  const shell = resolved.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|noscript)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const OWN = /\bid="(?:loading-screen|lang-btn|cht-fab)"|\(opens in a new tab\)"/;
  const bare = [];
  for (const m of shell.matchAll(/<[a-z][^\s>]*(?:\s+[^\s=>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]*))?)*\s*\/?>/g)) {
    if (!/\saria-label="[^"]*[A-Za-z]/.test(m[0]) || OWN.test(m[0])) continue;
    const key = (m[0].match(/\sdata-al="([^"]+)"/) || [])[1];
    if (!key || !(key in en)) bare.push(m[0].slice(0, 120));
  }
  if (bare.length) {
    failed = true;
    console.error(`check-i18n: ${bare.length} element(s) of the page's own markup carry an English aria-label with no data-al="<key>" to say it in the other languages:\n  ${bare.join('\n  ')}`);
  }
}

// ── The other message dictionaries ─────────────────────────────────────────────────────────────
// Outside LANG, the messages staff copy and send (birthday wishes, the workshop's and the shop's
// messages, the Saturday ride's...) live in objects keyed by language: {en:'...', ar:'...'} or
// {en:{hi:'...', ready:'...'}, ar:{...}}. The same rule holds there: every language's string carries
// the fill-ins English does, or the message goes out with "{name}" in it or without the name.
{
  const LANG_CODES = new Set(codes);
  const textOf = (n) => (n.type === 'Literal' && typeof n.value === 'string' ? n.value
    : n.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.cooked).join('') : null);
  const keyOf = (p) => (p.key.type === 'Identifier' ? p.key.name : p.key.value);
  const flat = (obj, pre, out) => {
    for (const p of obj.properties) {
      if (p.type !== 'Property' || p.computed) continue;
      if (p.value.type === 'ObjectExpression') flat(p.value, `${pre}${keyOf(p)}.`, out);
      else { const v = textOf(p.value); if (v != null) out[pre + keyOf(p)] = v; }
    }
    return out;
  };
  const bad = [];
  let dicts = 0;
  (function walk(node) {
    if (node.type === 'ObjectExpression') {
      const byLang = {};
      for (const p of node.properties) if (p.type === 'Property' && !p.computed && LANG_CODES.has(keyOf(p))) byLang[keyOf(p)] = p.value;
      if (byLang.en && Object.keys(byLang).length > 1) {
        dicts++;
        const en = byLang.en.type === 'ObjectExpression' ? flat(byLang.en, '', {}) : { '': textOf(byLang.en) };
        for (const [code, v] of Object.entries(byLang)) {
          if (code === 'en') continue;
          const tr = v.type === 'ObjectExpression' ? flat(v, '', {}) : { '': textOf(v) };
          for (const k of Object.keys(en)) {
            if (en[k] == null || tr[k] == null) continue;
            if (holes(tr[k]) !== holes(en[k])) bad.push(`${code}${k ? '.' + k : ''} [${holes(tr[k])}] vs en [${holes(en[k])}] in "${en[k].slice(0, 40).replace(/\n/g, ' ')}"`);
          }
        }
      }
    }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = node[k];
      if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); }
      else if (v && typeof v.type === 'string') walk(v);
    }
  })(ast);
  if (bad.length) {
    failed = true;
    console.error(`check-i18n: ${bad.length} message(s) in the per-language dictionaries outside LANG carry different {n}/{name} placeholders from English (${dicts} dictionaries read):\n  ${bad.slice(0, 40).join('\n  ')}`);
  }
}

fail("_tn() or _tnk() counts with a base that has no key_other in en", [...counted].filter((b) => !(`${b}_other` in en)));

// The hand-written lazy modules shipped beside app.js (member-hub.js, rider-updates.js, ...) call the same global t()
// (full review 2026-12-22: rider-updates.js asked for 'tabReserve', which exists nowhere, and the Updates page printed
// it). Their literal t('key') calls, and the values of a key map read through t(map[k]) (INB_TO), must name an `en`
// key too. They do not count towards the unused-key report. A module that binds its own `t` anywhere is not read.
{
  const { FILES } = await import('./assemble-dist.mjs');
  const GEN = new Set(['app.js', 'staff.js', 'service-worker.js']);
  const sideMissing = [], badRows = [];
  // A row of words: an array holding text in two or more of the scripts below (nothing else in a module does).
  const ROW_SCRIPTS = [/[\u0600-\u06FF]/, /[\u0900-\u0963\u0966-\u097F]/, /[\u0980-\u09FF]/];
  const readRow = (f, node) => {
    const cells = node.elements.map((e) => (e && e.type === 'Literal' && typeof e.value === 'string' ? e.value : null));
    if (ROW_SCRIPTS.filter((re) => cells.some((c) => c && re.test(c))).length < 2) return;
    rowsRead++;
    const at = `${f}:${node.loc.start.line} "${String(cells[0]).slice(0, 40)}"`;
    if (cells.length !== ROW_LANGS.length) { badRows.push(`${at} has ${cells.length} texts, not ${ROW_LANGS.length} (${ROW_LANGS.join(' ')})`); return; }
    cells.forEach((c, i) => {
      if (c === null) badRows.push(`${at} ${ROW_LANGS[i]} is not a plain string`);
      else if (!c.trim()) badRows.push(`${at} ${ROW_LANGS[i]} is empty`);
      else if (cells[0] !== null && holes(c) !== holes(cells[0])) badRows.push(`${at} ${ROW_LANGS[i]} has [${holes(c)}], English [${holes(cells[0])}]`);
    });
  };
  for (const f of FILES.filter((x) => x.endsWith('.js') && !GEN.has(x))) {
    const file = new URL(`../${f}`, import.meta.url);
    if (!existsSync(file)) continue;
    let tree;
    try { tree = acorn.parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'script', locations: true }); } catch (e) {
      failed = true; console.error(`check-i18n: ${f} does not parse: ${e.message}`); continue;
    }
    let ownT = false;
    const calls = [], maps = new Map(), mapUses = new Set();
    (function walk(node) {
      if (node.type === 'ArrayExpression' && node.elements.length > 5) readRow(f, node);
      if ((node.type === 'VariableDeclarator' || node.type === 'FunctionDeclaration') && node.id && node.id.type === 'Identifier' && node.id.name === 't') ownT = true;
      if (/Function/.test(node.type) && (node.params || []).some((q) => q.type === 'Identifier' && q.name === 't')) ownT = true;
      if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init && node.init.type === 'ObjectExpression') {
        maps.set(node.id.name, node.init.properties.filter((q) => q.type === 'Property' && q.value.type === 'Literal' && typeof q.value.value === 'string').map((q) => q.value.value));
      }
      if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 't' && node.arguments.length) {
        const a = node.arguments[0];
        if (a.type === 'Literal' && typeof a.value === 'string' && a.value) calls.push(a.value);
        else if (a.type === 'MemberExpression' && a.computed && a.object.type === 'Identifier') mapUses.add(a.object.name);
      }
      for (const k of Object.keys(node)) {
        if (k === 'type' || k === 'start' || k === 'end') continue;
        const v = node[k];
        if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); }
        else if (v && typeof v.type === 'string') walk(v);
      }
    })(tree);
    if (ownT) continue;
    for (const m of mapUses) for (const k of maps.get(m) || []) calls.push(k);
    for (const k of calls) if (!(k in en)) sideMissing.push(`${k} (${f})`);
  }
  fail('rows of words in the hand-written modules', badRows, '\n  ');
  // The rider-only languages' words for the same rows; staff-results.js is a staff page's.
  const more = moreWords(), english = new Map();
  for (const m of lazyModules(html)) if (!STAFF_MODULES.has(m.name)) for (const x of cutWords(m.name, readFileSync(new URL(`../${m.file}`, import.meta.url), 'utf8'), more).texts) english.set(`${m.name}|${x}`, [m.name, x]);
  for (const l of MORE_LANGS) {
    const all = [...english.values()], used = new Set(all.flatMap(([n, x]) => [x, `${n}|${x}`]));
    fail(`i18n/rows/${l}.json is missing`, all.filter(([n, x]) => !moreWord(more[l], n, x).trim()).map(([n, x]) => `${n}: ${JSON.stringify(x)}`), '\n  ');
    fail(`i18n/rows/${l}.json has words for no row (the English changed, or the row is gone)`, Object.keys(more[l]).filter((x) => !used.has(x)).map((x) => JSON.stringify(x)), '\n  ');
    fail(`i18n/rows/${l}.json has different {n}/{name} placeholders from English in`, Object.entries(more[l]).filter(([x, v]) => holes(v) !== holes(x)).map(([x]) => JSON.stringify(x)), '\n  ');
    fail(`i18n/rows/${l}.json has an emoji in`, Object.entries(more[l]).filter(([, v]) => EMOJI_RE.test(String(v).replace(/[\u2713\u2715\u270E\u2605]/g, ''))).map(([x]) => JSON.stringify(x)));
  }
  if (sideMissing.length) {
    failed = true;
    console.error(`check-i18n: ${sideMissing.length} key(s) the hand-written modules ask t() for are not defined in en (t() would print the key itself): ${[...new Set(sideMissing)].sort().join(', ')}`);
  }
}

const undefinedKeys = [...used.keys()].filter((k) => !(k in en)).sort();
if (undefinedKeys.length) {
  failed = true;
  console.error(`check-i18n: ${undefinedKeys.length} key(s) the code asks t() for are not defined in en (t() would print the key itself): ${undefinedKeys.map((k) => `${k} (${used.get(k)}×)`).join(', ')}`);
}

const prefixList = [...prefixes.keys()].sort();
const referenced = (k) => used.has(k) || literals.has(k) || prefixList.some((p) => k.startsWith(p)) || DYNAMIC_KEYS.some((re) => re.test(k));
const unused = enKeys.filter((k) => !referenced(k)).sort();
if (unused.length) {
  const rows = [];
  for (let i = 0; i < unused.length; i += 6) rows.push('  ' + unused.slice(i, i + 6).join(', '));
  console.warn(`check-i18n: WARNING - ${unused.length} en key(s) are defined but nothing in the code references them: no t('key'), no string literal equal to the key, and no dynamic prefix (${prefixList.join(', ')}). Prune them (from en, ar and every i18n/*.json) when sure, or add the prefix to DYNAMIC_KEYS in scripts/split-staff.mjs if the code builds them:\n${rows.join('\n')}`);
}

if (failed) process.exit(1);
console.log(`check-i18n: OK — ${enKeys.length} keys, parity across ${codes.filter((c) => !riderOnly.has(c)).join('/')}, ${riderKeys.length} rider keys in ${[...riderOnly].join('/')}; ${used.size} keys named by t() calls, ${prefixList.length} dynamic prefixes (${prefixList.join(', ')}), ${dynamicCalls} t() calls with a computed key, ${rowsRead} rows of words in the modules, ${unused.length} unreferenced`);
