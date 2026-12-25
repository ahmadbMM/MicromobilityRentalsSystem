// The code riders and staff run, under the rules that catch a name nobody defines: a renamed or misspelt helper used to show
// up only when somebody opened that screen ("_remTargets is not defined" in every bell paint, 2026-10-14). app.src.html's main
// script (includes and all) and every hand-written module beside it, which runs on the page's globals: no-undef,
// no-redeclare, no-dupe-keys, no-dupe-args, no-const-assign, no-func-assign, no-unreachable, no-dupe-else-if. Every finding fails.
// A browser global not in the list below is added there; a name the build itself writes goes in BUILT.
// Run: node scripts/check-globals.mjs (part of npm run lint; about 15 seconds).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Linter } from 'eslint';
import * as acorn from 'acorn';
import { mainScript, resolveIncludes } from './split-staff.mjs';
import { FILES } from './assemble-dist.mjs';

const BROWSER = `document window self globalThis navigator location history screen localStorage sessionStorage indexedDB caches crypto performance console
  setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback queueMicrotask structuredClone
  fetch Request Response Headers FormData URL URLSearchParams AbortController AbortSignal XMLHttpRequest Blob File FileReader TextEncoder TextDecoder atob btoa
  CSS CSSStyleSheet DOMParser XMLSerializer Node Element HTMLElement DocumentFragment NodeFilter getComputedStyle getSelection matchMedia innerWidth innerHeight devicePixelRatio
  scrollTo scrollBy scrollX scrollY Image Audio Path2D OffscreenCanvas createImageBitmap ImageData ClipboardItem DataTransfer Worker BroadcastChannel Notification BarcodeDetector
  Event CustomEvent MouseEvent PointerEvent KeyboardEvent InputEvent MutationObserver ResizeObserver IntersectionObserver PerformanceObserver confirm alert open`.split(/\s+/);
// Written by the build (scripts/split-staff.mjs: the loaders of the staff half and the rider parts; build-html.mjs) or by a vendor file;
// mmIn and mmRide are the page's first script (the head of app.src.html), which this check does not read.
const BUILT = `LANG_STAFF _riderPartsSync _loadRiderPart _loadRiderParts _rpGot _loadStaffLang _staffPartsReady _loadStaffParts _staffLoadFailed _staffP _staffLangReady _staffPartsIdle
  _loadStaffPartsWanted _loadStaffPart _staffWanted _loadStaff __SITE_FORMER_ORIGINS__ mmIn mmRide qrcode jsQR supabase`.split(/\s+/);
const RULES = { 'no-undef': 'error', 'no-redeclare': ['error', { builtinGlobals: false }], 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-const-assign': 'error', 'no-func-assign': 'error', 'no-unreachable': 'error', 'no-dupe-else-if': 'error' };
const GENERATED = new Set(['app.js', 'staff.js', 'service-worker.js', 'display.js']); // the last two are eslint's own, or stand alone

/** The names a classic script puts on the page: its top-level functions, classes and variables. */
export function topLevelNames(code) {
  const out = [];
  const pat = (p) => {
    if (!p) return;
    if (p.type === 'Identifier') out.push(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach((x) => pat(x.type === 'RestElement' ? x.argument : x.value));
    else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
    else if (p.type === 'AssignmentPattern') pat(p.left);
    else if (p.type === 'RestElement') pat(p.argument);
  };
  for (const n of acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }).body) {
    if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') out.push(n.id.name);
    else if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => pat(d.id));
  }
  return out;
}

/** What the rules say about one script: [{ line, rule, message }]. */
export function findings(code, known = []) {
  const globals = Object.fromEntries([...BROWSER, ...BUILT, ...known].map((n) => [n, 'writable']));
  return new Linter().verify(code, [{ files: ['**/*.js'], linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals }, rules: RULES }], 'page.js')
    .filter((m) => m.ruleId || m.fatal) // not eslint's own remark that a module's /* global */ list is not used here
    .map((m) => ({ line: m.line, rule: m.ruleId || 'syntax', message: m.message }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const html = await resolveIncludes(readFileSync(new URL('app.src.html', root), 'utf8'));
  const { code, open } = mainScript(html);
  const names = topLevelNames(code), bad = [];
  const page = html.split('\n'), first = html.slice(0, open).split('\n').length - 1;
  // The line is shown with its text: an include (src/js/) moves the lines after it, so the number alone would be off.
  for (const f of findings(code)) bad.push(`app.src.html, near line ${f.line + first}: ${f.message}  ${(page[f.line + first - 1] || '').trim().slice(0, 140)}`);
  const modules = FILES.filter((f) => f.endsWith('.js') && !GENERATED.has(f));
  const text = Object.fromEntries(modules.map((m) => [m, readFileSync(new URL(m, root), 'utf8')]));
  const all = names.concat(...modules.map((m) => topLevelNames(text[m]))); // a module may use another's names (member-ask.js on member-hub.js)
  for (const m of modules) for (const f of findings(text[m], all)) bad.push(`${m}:${f.line} ${f.message}`);
  if (bad.length) { console.error(`check-globals: ${bad.length} problem(s)\n  ${bad.slice(0, 60).join('\n  ')}`); process.exit(1); }
  console.log(`check-globals: app.src.html (${names.length} names of its own) and ${modules.length} modules use no name that nobody defines`);
}
