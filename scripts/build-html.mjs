// Build the served index.html from the readable source app.src.html.
// Safe minification: removes comments + whitespace from the inline JS/CSS but does
// NOT mangle or compress — the app references global function names as strings
// inside onclick="fn()" template literals, so renaming identifiers would break it.
import { minify } from 'html-minifier-terser';
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FILES as DIST_FILES, DIRS as DIST_DIRS } from './assemble-dist.mjs';
import { minify as terserMinify } from 'terser';
import CleanCSS from 'clean-css';
import { lazyModules, shipModule } from './cut-words.mjs';
import {
  splitStaff, freeNames, resolveIncludes, ownLines, mainScript, staffOnlyLangKeys, partLangKeys, customerCss, gateHover, splitSections,
  RIDER_PARTS, riderLoader, riderEntries, riderSkinCss, riderPartLangKeys, langKeyParts, namesKey,
  checkHandlerNames, formatHandlerOffenders, checkBareWrites, formatBareWrites, checkSizeBudget, gzipBytes,
  checkCustomerColors, checkKindContrast, checkNoEmoji, includedFiles, checkPhoneRulesVersion, checkFieldNames, formatFieldNames,
} from './split-staff.mjs';
import { checkConfirmClass } from './check-confirm-class.mjs';
import { checkStaffCss, loadAllow } from './check-staff-css.mjs';
import { checkRiderCss, loadRiderAllow } from './check-rider-css.mjs';
import { checkDesign } from './check-design.mjs';
import { arabicReport } from './check-arabic.mjs';

// Modularization foundation: logic can live in separate src/ files and be pulled in
// at build time via `<!--include:path/to/file.js-->` markers. Inlining (not ES-module
// importing) keeps the app's single global scope intact, so the onclick="fn()"
// name-by-string pattern in the templates keeps working — no runtime change, files
// just become editable in isolation. Extraction stays incremental and test-guarded
//. Only the built index.html is ever served, so the markers
// never reach a browser. (resolveIncludes lives in split-staff.mjs, shared with the checks.)

const raw = await readFile(new URL('../app.src.html', import.meta.url), 'utf8');
// Nothing is written until every check has passed (full review 2026-12-22): a check that threw late left new app.js,
// staff.js, parts, service worker and _headers beside the old index.html. put() holds a file's new bytes, readOut()
// reads a file as this build will leave it, later() holds a removal; flushOut() at the very end does them all, in
// order, and index.html is written after it.
const pending = new Map(), removals = [];
const put = async (url, data) => { pending.delete(url.href); pending.set(url.href, { url, data }); };
const readOut = async (url, enc) => { const p = pending.get(url.href); if (!p) return readFile(url, enc); return enc ? String(p.data) : Buffer.from(p.data); };
const later = (fn) => { removals.push(fn); };
async function flushOut() {
  for (const fn of removals) await fn();
  for (const { url, data } of pending.values()) { await mkdir(new URL('./', url), { recursive: true }); await writeFile(url, data); }
}
let src = await resolveIncludes(raw);
const whole = src; // the source as the checks below read it: every included file in its place; ownLines() gives a report its files' own lines

// ── Fail loudly on a JavaScript syntax error ────────────────────────────────
// html-minifier-terser does NOT throw when terser cannot parse an inline <script>; it
// leaves that block unminified and reports success. The only outward sign is the output
// barely shrinking, which is easy to miss — a broken build shipped this way twice. Parse
// every inline script first, so a syntax error stops the build with a real message.
for (const m of src.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/type\s*=\s*["']?application\/(ld\+json|json)/i.test(m[1])) continue; // data, not code
  try {
    new Function(m[2]);
  } catch (e) {
    const line = src.slice(0, m.index).split('\n').length;
    throw new Error(`build: inline <script> starting at app.src.html:${line} has a syntax error — ${e.message}`);
  }
}

// ── Every handler names a global function ────────────────────────────────────
// data-on-<event> attributes carry ["name", ...args] and _onDispatch looks the name up as
// window[name] when the event fires; a misspelt name is a console warning at tap time, not
// an error at load. Read every static attribute, every _on('name', ...) call and every list in
// _on([...],[...]) against the top-level function declarations (see checkHandlerNames).
{
  const h = checkHandlerNames(whole);
  if (h.offenders.length) {
    throw new Error(`build: ${h.offenders.length} handler(s) name something that is not a top-level function (the dispatcher reads window[name]):\n${ownLines(formatHandlerOffenders(h))}`);
  }
  console.log(`build: ${h.checked} handler names checked against ${h.declared} top-level functions (${h.dynamic} dynamic, left alone)`);
}

// ── Every confirm names its button's style (staff round s10, 2026-11-10) ─────
// confirmDialog/askConfirm calls pass confirmClass: 'btn-red' for a destructive ask only (see check-confirm-class.mjs).
{
  const c = checkConfirmClass(whole);
  if (c.offenders.length) throw new Error(`build: ${c.offenders.length} confirmDialog/askConfirm call(s) name no confirmClass ('btn-red' for a destructive ask, 'btn-primary' otherwise):\n${ownLines(c.offenders.map((o) => `  app.src.html:${o.line} ${o.name}`).join('\n'))}`);
  console.log(`build: ${c.calls} confirm dialogs each name their confirm button's class`);
}

// ── A refused write is said, never swallowed (an error since 2026-12-25) ─────
// Every sb.from('<table>').insert|update|delete|upsert(...) goes through _wr(...) or hands its
// result to _writeErr(...); a deliberately unchecked write carries `// fire-and-forget` on its
// line, and the logging tables are exempt. See checkBareWrites for the classification.
// The hand-written modules are read too: there a write whose refusal the module handles itself (`self`) is fine, a dropped one is not.
{
  const w = checkBareWrites(whole);
  if (w.bare.length + w.self.length) throw new Error(ownLines(formatBareWrites(w)));
  console.log(formatBareWrites(w));
  for (const f of DIST_FILES.filter((n) => /\.js$/.test(n) && !['app.js', 'staff.js'].includes(n))) {
    const m = checkBareWrites(await readFile(new URL(`../${f}`, import.meta.url), 'utf8'), { script: true });
    if (m.bare.length) throw new Error(formatBareWrites({ ...m, self: [] }, 20, f));
  }
}

// ── Translation packs: ship the language a visitor reads, not all three ──────
// LANG carries ~1,700 keys in two languages. Inline, that is ~190 KB gzipped of the
// ~300 KB page — and Arabic alone is 146 KB of it, because every glyph is multi-byte. A
// visitor reads ONE language, so English (the fallback t() falls through to) stays inline
// and the other packs become files fetched on demand.
//
// The extraction happens HERE rather than in the source: app.src.html keeps all three
// languages in one object, so translations stay editable side by side and check-i18n.mjs
// keeps parsing exactly what it always did.
const INLINE_LANG = 'en';
function langObjectText(text) {
  const at = text.indexOf('const LANG={');
  if (at === -1) throw new Error('build: could not find the LANG object');
  let i = text.indexOf('{', at), depth = 0, quote = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) break;
  }
  return { start: text.indexOf('{', at), end: i + 1 };
}
const langSpan = langObjectText(src);
const LANG_ALL = new Function(`return (${src.slice(langSpan.start, langSpan.end)});`)();
// English and Arabic live inline in app.src.html. The other languages are plain JSON files
// under i18n/ (one per code, pretty-printed, one key per line) so a 2,000-string pack can be
// reviewed in a diff instead of buried in a 20,000-line HTML file. Merged here, they become
// packs exactly like Arabic: fetched on demand, versioned by content.
const i18nDir = new URL('../i18n/', import.meta.url);
for (const f of (await readdir(i18nDir)).filter((n) => /^[a-z]{2}\.json$/.test(n)).sort()) {
  const code = f.slice(0, 2);
  if (LANG_ALL[code]) throw new Error(`build: language "${code}" is defined both inline and in i18n/${f}`);
  LANG_ALL[code] = JSON.parse(await readFile(new URL(f, i18nDir), 'utf8'));
}
const packCodes = Object.keys(LANG_ALL).filter((c) => c !== INLINE_LANG);
// Rebuild the object with the fetched languages emptied — the runtime fills them in. English stays
// whole for the split below, which reads the page as it will run; the staff half's strings leave it
// after the split (see "Staff-only strings" further down), when it is known which code names what.
const langText = (en) => `{${Object.keys(LANG_ALL)
  .map((c) => (c === INLINE_LANG ? `${c}:${JSON.stringify(en)}` : `${c}:{}`))
  .join(',')}}`;
src = src.slice(0, langSpan.start) + langText(LANG_ALL[INLINE_LANG]) + src.slice(langSpan.end);
// ── The sign-in form the page draws by itself (app.src.html, the script after #auth-modal; 30 December 2026) ──
// Its words in every language, in the order that script reads them (w[0] ... w[14]), and one mark written into the page
// and into the app's script: the script keeps the page's form only when both carry the same mark, that is when they
// come from the same build (_pfKeep). A word that holds < > & or " would be markup in the page and text in the app.
// (After the LANG object is rewritten above: its place in the page was measured before, and this moves what follows.)
const PF_KEYS = ['authLogin', 'authNewTitle', 'authSignup', 'authIdentifier', 'authIdMobile', 'authIdEmail', 'authIdMobilePh', 'authEmail', 'a11yDialCode', 'authPassword', 'forgotPwLink', 'accPwdShow', 'rememberMe', 'authLoginBtn', 'errConnection'];
{
  const words = Object.fromEntries(Object.keys(LANG_ALL).map((c) => [c, PF_KEYS.map((k) => {
    const v = LANG_ALL[c][k] || LANG_ALL[INLINE_LANG][k];
    if (typeof v !== 'string' || !v) throw new Error(`build: the sign-in form's word "${k}" is missing`);
    if (/[<>&"]/.test(v)) throw new Error(`build: the sign-in form's word "${k}" (${c}) holds < > & or ": the page's own form and renderAuthModal would differ`);
    return v;
  })]));
  const json = JSON.stringify(words);
  if (src.split('__PF_WORDS__').length !== 2) throw new Error("build: the page's own sign-in form (its word table) was not found exactly once");
  if (src.split("'__PF_V__'").length !== 3) throw new Error("build: the sign-in form's mark must stand twice, in the page's script and in _PF_V");
  const mark = createHash('sha256').update(src).update(json).digest('hex').slice(0, 10);
  src = src.replace('__PF_WORDS__', () => json).split("'__PF_V__'").join(`'${mark}'`);
}

// The city-of-residence files (cities/, from scripts/build-cities.mjs) are served cache-first
// by the service worker like the packs, so the app asks for them with one hash of the whole
// folder: a refresh of the data moves it and every country is fetched afresh.
const citiesDir = new URL('../cities/', import.meta.url);
const citiesHasher = createHash('sha256');
for (const f of (await readdir(citiesDir)).filter((n) => /^[a-z]{2}\.json$/.test(n)).sort()) {
  citiesHasher.update(f).update(await readFile(new URL(f, citiesDir)));
}
if (!src.includes("const CITIES_V=''")) throw new Error('build: CITIES_V placeholder missing');
src = src.replace("const CITIES_V=''", `const CITIES_V='${citiesHasher.digest('hex').slice(0, 10)}'`);

// The bike pictures behind the "i" beside a type pill (assets/bikes/<type>.webp) are served
// cache-first too, so the app asks for them with one hash of the folder: a replaced picture moves.
// No folder, or no picture yet, stamps nothing and the sheet draws the bike glyph.
const bikesDir = new URL('../assets/bikes/', import.meta.url);
const bikesHasher = createHash('sha256');
let bikeFiles = [];
try { bikeFiles = (await readdir(bikesDir)).filter((n) => /^[a-z-]+\.webp$/.test(n)).sort(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
for (const f of bikeFiles) bikesHasher.update(f).update(await readFile(new URL(f, bikesDir)));
// The Community page's own file: its address changes with it, past the cache-first worker.
if (!src.includes("const HUB_V=''")) throw new Error('build: HUB_V placeholder missing');
src = src.replace("const HUB_V=''", `const HUB_V='${createHash('sha256').update(await readFile(new URL('../member-hub.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// Its Ask pages' own file (member-ask.js, fetched when a member opens one), the same way.
if (!src.includes("const ASK_HUB_V=''")) throw new Error('build: ASK_HUB_V placeholder missing');
src = src.replace("const ASK_HUB_V=''", `const ASK_HUB_V='${createHash('sha256').update(await readFile(new URL('../member-ask.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The route's own page (route-page.js, F11): the same, for the file a rider fetches when a route is opened.
if (!src.includes("const RT_V=''")) throw new Error('build: RT_V placeholder missing');
src = src.replace("const RT_V=''", `const RT_V='${createHash('sha256').update(await readFile(new URL('../route-page.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The distance leaderboards' page (distance-board.js, 2026-11-27): the same, for the file fetched when a board is opened.
if (!src.includes("const DBD_V=''")) throw new Error('build: DBD_V placeholder missing');
src = src.replace("const DBD_V=''", `const DBD_V='${createHash('sha256').update(await readFile(new URL('../distance-board.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The rider's calendar address (calendar-feed.js, F27): the same, for the file a rider fetches when the Account row is opened.
if (!src.includes("const CALF_V=''")) throw new Error('build: CALF_V placeholder missing');
src = src.replace("const CALF_V=''", `const CALF_V='${createHash('sha256').update(await readFile(new URL('../calendar-feed.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The learn-to-ride ladder (learn-ladder.js, F21), stamped the same way: a rider with a lesson fetches it from Account.
if (!src.includes("const LL_V=''")) throw new Error('build: LL_V placeholder missing');
src = src.replace("const LL_V=''", `const LL_V='${createHash('sha256').update(await readFile(new URL('../learn-ladder.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The lap page's own file (F25), the same way.
if (!src.includes("const LAP_V=''")) throw new Error('build: LAP_V placeholder missing');
src = src.replace("const LAP_V=''", `const LAP_V='${createHash('sha256').update(await readFile(new URL('../lap-page.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The "Report a bike problem" pop-up's own file (F15), fetched on the first tap: its address changes with it too.
if (!src.includes("const BRP_V=''")) throw new Error('build: BRP_V placeholder missing');
src = src.replace("const BRP_V=''", `const BRP_V='${createHash('sha256').update(await readFile(new URL('../bike-report.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-testimonial.js, the testimonial page, the step after a high rating and the old comment's ask (2026-11-18), the same way.
if (!src.includes("const TST_V=''")) throw new Error('build: TST_V placeholder missing');
// rider-safety.js, the safety feedback page (2026-11-21), the same way.
if (!src.includes("const SFY_V=''")) throw new Error('build: SFY_V placeholder missing');
src = src.replace("const SFY_V=''", `const SFY_V='${createHash('sha256').update(await readFile(new URL('../rider-safety.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-merch.js, the MMC x KAUST collection page (2026-12-02), the same way.
if (!src.includes("const MCH_V=''")) throw new Error('build: MCH_V placeholder missing');
src = src.replace("const MCH_V=''", `const MCH_V='${createHash('sha256').update(await readFile(new URL('../rider-merch.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-survey.js, the survey page (2026-12-08), the same way.
if (!src.includes("const SVY_V=''")) throw new Error('build: SVY_V placeholder missing');
src = src.replace("const SVY_V=''", `const SVY_V='${createHash('sha256').update(await readFile(new URL('../rider-survey.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-results.js, the race results pop-up and page (2026-12-01), the same way.
if (!src.includes("const RSL_V=''")) throw new Error('build: RSL_V placeholder missing');
src = src.replace("const RSL_V=''", `const RSL_V='${createHash('sha256').update(await readFile(new URL('../rider-results.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// staff-results.js, a post's whole race and its accounts for staff (2026-12-06), the same way.
if (!src.includes("const RSXM_V=''")) throw new Error('build: RSXM_V placeholder missing');
src = src.replace("const RSXM_V=''", `const RSXM_V='${createHash('sha256').update(await readFile(new URL('../staff-results.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
src = src.replace("const TST_V=''", `const TST_V='${createHash('sha256').update(await readFile(new URL('../rider-testimonial.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-help.js, the Help page's own file (Account > Help, 2026-11-16), the same way.
if (!src.includes("const RH_V=''")) throw new Error('build: RH_V placeholder missing');
src = src.replace("const RH_V=''", `const RH_V='${createHash('sha256').update(await readFile(new URL('../rider-help.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// rider-updates.js, the Updates page's own file (new features build F3, 2026-11-13), the same way.
if (!src.includes("const INB_V=''")) throw new Error('build: INB_V placeholder missing');
src = src.replace("const INB_V=''", `const INB_V='${createHash('sha256').update(await readFile(new URL('../rider-updates.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// The share pop-up's own file (badge-share.js, new features build F12): the same, so a change to it reaches riders.
if (!src.includes("const SHR_V=''")) throw new Error('build: SHR_V placeholder missing');
src = src.replace("const SHR_V=''", `const SHR_V='${createHash('sha256').update(await readFile(new URL('../badge-share.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
if (!src.includes("const BIKE_IMG_V=''")) throw new Error('build: BIKE_IMG_V placeholder missing');
src = src.replace("const BIKE_IMG_V=''", `const BIKE_IMG_V='${bikeFiles.length ? bikesHasher.digest('hex').slice(0, 10) : ''}'`);
// The Helper path card's own file (helper-path.js, fetched by members on Account): its address changes with it too.
if (!src.includes("const HP_V=''")) throw new Error('build: HP_V placeholder missing');
src = src.replace("const HP_V=''", `const HP_V='${createHash('sha256').update(await readFile(new URL('../helper-path.js', import.meta.url))).digest('hex').slice(0, 10)}'`);
// Account > Company challenge's own file (new features build F26), stamped the way the Community page's is.
if (!src.includes("const COCH_V=''")) throw new Error('build: COCH_V placeholder missing');
src = src.replace("const COCH_V=''", `const COCH_V='${createHash('sha256').update(await readFile(new URL('../company-challenge.js', import.meta.url))).digest('hex').slice(0, 10)}'`);

// The hand-written modules ship with their English alone and each other language in a file of its own (scripts/cut-words.mjs,
// 25 December 2026). The page asks for both by one hash of what ships, so it takes the place of the hashes of the sources
// stamped above; M_WORDS names the modules that have words to fetch.
{
  const withWords = [];
  for (const m of lazyModules(whole)) {
    const at = new RegExp(`const ${m.v}='[a-f0-9]{10}'`);
    if (!at.test(src)) throw new Error(`build: ${m.v} was not stamped, so /${m.file} has no hash to replace`);
    const ship = await shipModule(m.name, await readFile(new URL(`../${m.file}`, import.meta.url), 'utf8'));
    src = src.replace(at, `const ${m.v}='${ship.hash}'`);
    if (ship.rows) withWords.push(m.name);
  }
  if (!src.includes('const M_WORDS=[]')) throw new Error('build: M_WORDS placeholder missing');
  src = src.replace('const M_WORDS=[]', `const M_WORDS=${JSON.stringify(withWords)}`);
}

// The print windows' stylesheets (report.css for every report _openReport writes, receipt.css for
// the till's receipt) are linked from windows written into about:blank, which run under the page's
// policy - no <style> there once style-src drops 'unsafe-inline'. They are asked for with their own
// content hash, so _headers can keep them a year and a change is a new URL. Stamped here, before
// the split, so whichever half a link lands in carries it (the receipt is in staff.js).
for (const [file, name] of [['report.css', 'REPORT_CSS_V'], ['receipt.css', 'RECEIPT_CSS_V'], ['certificate.css', 'CERT_CSS_V']]) {
  const ph = `const ${name}=''`;
  if (!src.includes(ph)) throw new Error(`build: ${name} placeholder missing`);
  if (!DIST_FILES.includes(file)) throw new Error(`build: ${file} is linked by the print windows but scripts/assemble-dist.mjs does not ship it`);
  src = src.replace(ph, `const ${name}='${createHash('sha256').update(await readFile(new URL(`../${file}`, import.meta.url))).digest('hex').slice(0, 10)}'`);
}

// The certificate's markup is fetched, not built into the page: one file, assets/certificate.html,
// that the volunteer portal fills from its own copy too (certificate/README.md). Same deal as the
// stylesheets above - its own content hash, so _headers may keep it and a change is a new URL.
// npm run build:cert writes it, and npm run build:html runs that first, so the hash is of the file
// this build is shipping.
{
  const ph = "const CERT_HTML_V=''";
  if (!src.includes(ph)) throw new Error('build: CERT_HTML_V placeholder missing');
  src = src.replace(ph, `const CERT_HTML_V='${createHash('sha256').update(await readFile(new URL('../assets/certificate.html', import.meta.url))).digest('hex').slice(0, 10)}'`);
}

// The public origin (site.config.json), read before the split: every half that ships carries it.
const site = JSON.parse(await readFile(new URL('../site.config.json', import.meta.url), 'utf8'));
const origin = String(site.origin || '').replace(/\/+$/, '');
if (!/^https?:\/\/[^/]+$/.test(origin)) {
  throw new Error(`build: site.config.json origin must be a bare origin, got ${JSON.stringify(site.origin)}`);
}
// The addresses the site has had (2026-11-09: micromobilityrentals.pages.dev, before
// experiences.micromobility.sa). functions/_middleware.js hands their visitors over to origin and
// redirects everything else there; the page takes what the hand-over carried only from one of them.
const formerOrigins = (Array.isArray(site.formerOrigins) ? site.formerOrigins : []).map((o) => String(o || '').replace(/\/+$/, ''));
for (const o of formerOrigins) {
  if (!/^https:\/\/[^/]+$/.test(o) || o === origin) throw new Error(`build: site.config.json formerOrigins must be bare https origins other than origin, got ${JSON.stringify(o)}`);
}
// Every half that ships names the site through these two placeholders; neither may survive.
const stampSite = (code) => code.split('__SITE_ORIGIN__').join(origin).split('__SITE_FORMER_ORIGINS__').join(JSON.stringify(formerOrigins));

// ── The staff half, split off into staff.js (scripts/split-staff.mjs) ──────────
// A customer's phone used to download the whole app, two thirds of it staff-only. The main
// script is cut by what a customer's page can reach; the rest becomes staff.js, minified the same
// way (no compression, no top-level renaming: onclick="fn()" strings name functions), named by
// its own hash in the URL so a change is a new file, fetched by the loader the split writes into
// the customer half when a staffer enters.
// styles.css's own tag: the hash of the bytes that SHIP (see "Cache busting" below for why). It is
// taken here because the staff loader the split writes asks for the whole stylesheet by it.
const cssUrl = new URL('../styles.css', import.meta.url);
const cssSource = await readFile(cssUrl, 'utf8');
// styles.css ships with its :hover rules gated to a real pointer, as app.css does (scripts/assemble-dist.mjs writes the same
// bytes): a staff phone or desk tablet kept a tapped row's hover tint until the next tap (full review 2026-12-22).
const cssHash = createHash('sha256').update(new CleanCSS({ level: 1 }).minify(gateHover(cssSource).css).styles).digest('hex').slice(0, 10);
// The hand-written modules that ship (member-hub.js, rider-results.js ...): a function, word or class only they name is the
// customer's. staff-results.js is the staff Results screen's and display.js the collection-area TV's, so not read as a rider's.
const SIDE_FILES = DIST_FILES.filter((f) => /\.js$/.test(f) && !['app.js', 'staff.js', 'service-worker.js'].includes(f));
const sideTexts = Object.fromEntries(await Promise.all(SIDE_FILES.map(async (f) => [f, await readFile(new URL(`../${f}`, import.meta.url), 'utf8')])));
const sideText = Object.values(sideTexts).join('\n');
const riderSide = SIDE_FILES.filter((f) => !['staff-results.js', 'display.js'].includes(f));
const custSideText = riderSide.map((f) => sideTexts[f]).join('\n');
const split = splitStaff(src, '/staff.js?v=__STAFF_V__', `/styles.css?v=${cssHash}`, riderSide.flatMap((f) => freeNames(sideTexts[f])));

// ── The rider parts: each one-off event's step, ticket block and skin leave app.js and app.css (2026-12-08) ──
// RIDER_PARTS in scripts/split-staff.mjs names the ways in. What the staff half, the page's own markup or a
// hand-written side file names stays in app.js (they call it without waiting for a part), as does whatever
// the core itself reaches.
const riderSplit = (() => {
  const m = mainScript(split.html);
  const outside = new Set((split.html.slice(0, m.open) + split.html.slice(m.close) + '\n' + split.staff + '\n' + sideText).match(/[A-Za-z_$][\w$]*/g) || []);
  const ent = riderEntries(outside);
  const r = splitSections(m.code, ent.parts, [...outside], {}, { loader: riderLoader(), what: 'customer half' });
  split.html = split.html.slice(0, m.open) + r.core + split.html.slice(m.close);
  if (ent.left.length) console.log(`build: rider parts - ${ent.left.join(', ')} named outside the customer's script, left in app.js`);
  return r;
})();
const riderPartsText = Object.values(riderSplit.parts).join('\n');
// The skins (every rule under a part's skin class) leave the customer's stylesheet with them; styles.css, which a
// staff device loads, keeps them.
const riderSkins = riderSkinCss(cssSource);

// ── Every form field has a name a screen reader can say (a WARNING, 2026-10-04) ──────────
// A field with no <label for>, wrapping <label>, aria-label or aria-labelledby is read out as "edit
// text". Each half is read and reported on its own (see checkFieldNames): the staff half's functions,
// then everything else, the customer half's functions and the page's markup (2026-10-05).
const staffFnNames = new Set([...split.staff.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
console.log(ownLines(formatFieldNames(checkFieldNames(whole, staffFnNames))));
console.log(ownLines(formatFieldNames(checkFieldNames(whole, { except: staffFnNames }))));

// ── Staff-only strings leave the customer's page (2026-10-01) ─────────────────
// About two thirds of LANG's keys are words only staff screens say. A key that staff code names and
// the customer's page cannot (staffOnlyLangKeys in scripts/split-staff.mjs) goes: in English to the
// head of staff.js, in every other language to lang/staff-<code>.json, which the staff loader fetches
// beside staff.js. Everything else stays where it was: English inline, the rest in lang/<code>.json.
let custHtml = split.html;
const custLangSpan = langObjectText(custHtml);
const allKeys = [...new Set(Object.values(LANG_ALL).flatMap((o) => Object.keys(o)))];
const custNoLang = custHtml.slice(0, custLangSpan.start) + custHtml.slice(custLangSpan.end);
// The side modules' own words: only the quoted names that are keys (t('mbTitle'), a map read through t(map[k])), not
// their whole text, whose prose and word tables would hold back ~17 KB of staff words for the customer's page.
const allKeySet = new Set(allKeys);
const riderSideKeys = [...new Set([...custSideText.matchAll(/['"`]([A-Za-z_]\w*)['"`]/g)].map((m) => m[1]).filter((k) => allKeySet.has(k)))].map((k) => `'${k}'`).join('\n');
const staffKeys = staffOnlyLangKeys(allKeys, custNoLang + '\n' + riderPartsText + '\n' + riderSideKeys, split.staff); // a rider part's words are the customer's
// A rider part's English rides in its own file when nothing else on a rider's page can ask for the key (riderPartLangKeys);
// the other languages keep it in lang/<code>.json, so a part never waits on a second file.
const riderKeyHome = riderPartLangKeys(allKeys.filter((k) => !staffKeys.has(k)), custNoLang + '\n' + sideText, riderSplit.parts);
const riderKeys = new Set(Object.values(riderKeyHome).flatMap((x) => [...x]));
const langPart = (o, staff) => Object.fromEntries(Object.entries(o).filter(([k]) => staffKeys.has(k) === staff));
custHtml = custHtml.slice(0, custLangSpan.start) + langText(Object.fromEntries(Object.entries(langPart(LANG_ALL[INLINE_LANG], false)).filter(([k]) => !riderKeys.has(k)))) + custHtml.slice(custLangSpan.end);
// Since 2026-10-09 the staff keys are cut once more, by the staff part that names them (partLangKeys in
// scripts/split-staff.mjs): the desk's core keeps what it can ask for, and each part carries the rest in
// its own file (English) and in lang/staff-<part>-<code>.json (the other languages, fetched with the part).
const sections = splitSections(split.staff);
const keyHome = partLangKeys(staffKeys, sections.core, sections.parts);
// A word a rider part took out of app.js that the staff half says too: its English goes to the staff file that says it as
// well (2026-12-25; it stayed in every rider's app.js before). The other languages have it in lang/<code>.json, which a staff device reads.
const staffNames = langKeyParts(split.staff);
const sharedKeys = partLangKeys(new Set([...riderKeys].filter((k) => namesKey(staffNames, k))), sections.core, sections.parts);
const both = (a, b) => new Set([...a, ...b]);
const pick = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.has(k)));
// A function, not a replacement string: a string there reads "$&", "$'" or "$$" in a staff string as a
// pattern, and would write that string into staff.js changed (2026-10-07).
const withEn = (code, keys, what) => {
  const out = code.replace(/^(\/\/[^\n]*\n)/, (m, head) => `${head}Object.assign(LANG.en,${JSON.stringify(pick(LANG_ALL[INLINE_LANG], keys))}); // ${what}'s English (scripts/build-html.mjs)\n`);
  if (!out.includes('Object.assign(LANG.en,')) throw new Error(`build: the staff English strings were not written into ${what}`);
  return out;
};
sections.core = withEn(sections.core, both(keyHome.core, sharedKeys.core), 'the desk core');
for (const n of Object.keys(sections.parts)) { const ks = both(keyHome.parts[n], sharedKeys.parts[n]); if (ks.size) sections.parts[n] = withEn(sections.parts[n], ks, `staff part ${n}`); }
for (const n of Object.keys(riderSplit.parts)) if (riderKeyHome[n].size) riderSplit.parts[n] = withEn(riderSplit.parts[n], riderKeyHome[n], `rider part ${n}`);
const langDir = new URL('../lang/', import.meta.url);
await mkdir(langDir, { recursive: true });
const oldPartPacks = (await readdir(langDir)).filter((f) => /^staff-[a-z]+-[a-z]{2,3}\.json$/.test(f));
later(async () => { for (const f of oldPartPacks) await rm(new URL(f, langDir)); }); // the parts' packs of the last build
const packHash = {}, staffPackHash = {}, partPackHash = {};
const writePack = async (name, obj) => {
  // functions/_middleware.js lets only /lang/[a-z-]{2,24}.json through: a pack named otherwise would be refused in
  // production and its section shown in English (full review 2026-12-22).
  if (!/^[a-z-]{2,24}$/.test(name)) throw new Error(`build: lang/${name}.json would be refused by functions/_middleware.js (only /lang/[a-z-]{2,24}.json passes): name the staff part with at most ${24 - 'staff--xx'.length} lowercase letters`);
  const json = JSON.stringify(obj);
  await put(new URL(`${name}.json`, langDir), json);
  return createHash('sha256').update(json).digest('hex').slice(0, 10);
};
for (const code of packCodes) {
  packHash[code] = await writePack(code, langPart(LANG_ALL[code], false));
  const st = pick(LANG_ALL[code], keyHome.core);
  if (Object.keys(st).length) staffPackHash[code] = await writePack(`staff-${code}`, st); // staff-<code>: the middleware lets /lang/[a-z-]{2,24}.json through
  for (const n of Object.keys(sections.parts)) {
    const pp = pick(LANG_ALL[code], keyHome.parts[n]);
    if (Object.keys(pp).length) (partPackHash[n] ||= {})[code] = await writePack(`staff-${n}-${code}`, pp);
  }
}
// Arabic a rider reads that speaks to a man, or names a thing by another name than the rest: said, never fatal.
for (const l of arabicReport(langPart(LANG_ALL.ar, false))) console.warn(`build: Arabic: ${l}`);
// Each pack is versioned by its own content, so a translation change busts exactly that
// file. Three places need it: the loader, the <head> prefetch that starts before the
// loader exists, and the staff loader (its own packs).
const packMap = JSON.stringify(packHash);
if (!custHtml.includes('const LANG_PACKS={}')) throw new Error('build: LANG_PACKS placeholder missing');
custHtml = custHtml.replace('const LANG_PACKS={}', `const LANG_PACKS=${packMap}`);
// Without the stamp the prefetch asks for lang/<code>.json with no version, which the service
// worker then serves cache-first for as long as its cache lives: a stale pack, silently.
if (!custHtml.includes('<script>try{var _ldL;')) throw new Error('build: the <head> language prefetch (__LANG_V) was not found');
custHtml = custHtml.replace('<script>try{var _ldL;', `<script>window.__LANG_V=${packMap};try{var _ldL;`); // the language itself is read in the <head>, by the stylesheet chooser
if (!custHtml.includes('var STAFF_LANG_V={};')) throw new Error('build: the staff loader\'s STAFF_LANG_V placeholder is missing (scripts/split-staff.mjs)');
custHtml = custHtml.replace('var STAFF_LANG_V={};', `var STAFF_LANG_V=${JSON.stringify(staffPackHash)};`);
split.html = custHtml;
console.log(`build: extracted ${packCodes.join(', ')} to lang/ (${packCodes.length} packs); ${staffKeys.size} of ${allKeys.length} keys are staff-only, ${keyHome.core.size} of them in the desk core (staff.js + lang/staff-<code>.json), the rest with the parts that say them (lang/staff-<part>-<code>.json)`);
// compress stays off (2026-10-01, measured): with it on, app.js and staff.js shrank by under 1% once
// gzipped - the compressor's rewrites are mostly what gzip and brotli already fold away - so it buys
// nothing for the risk of its transforms.
const TERSER_OPTS = { compress: false, mangle: { toplevel: false }, format: { comments: false } };
// The staff half in parts (splitSections in scripts/split-staff.mjs): the desk's core stays staff.js,
// each section goes to staff-parts/<name>.js under its own hash, stamped into the core before the
// core's own hash is taken.
const staffMin = await terserMinify(sections.core, TERSER_OPTS);
if (!staffMin.code) throw new Error('build: staff.js did not minify');
// fonts.css is asked for with its own hash (see below, for index.html); the print windows that link
// it (the reports and the till's receipt) are drawn by the staff half, so staff.js is stamped here,
// before its own hash is taken.
const fontsHash = createHash('sha256').update(await readFile(new URL('../fonts/fonts.css', import.meta.url))).digest('hex').slice(0, 10);
staffMin.code = staffMin.code.replace(/fonts\/fonts\.css(?:\?v=[a-z0-9]+)?(?=["'])/g, `fonts/fonts.css?v=${fontsHash}`);
staffMin.code = stampSite(staffMin.code); // the staff half names the site too (CA_SITE and the like): never the placeholder
if (/fonts\/fonts\.css(?!\?v=[a-f0-9]{10}["'])/.test(staffMin.code)) throw new Error('build: a fonts.css reference in staff.js was left without its hash');
const partsDir = new URL('../staff-parts/', import.meta.url);
later(async () => { await rm(partsDir, { recursive: true, force: true }); await mkdir(partsDir, { recursive: true }); });
const staffParts = {}, staffPartsV = {};
for (const [name, code] of Object.entries(sections.parts)) {
  const min = await terserMinify(code, TERSER_OPTS);
  if (!min.code) throw new Error(`build: staff-parts/${name}.js did not minify`);
  const c = stampSite(min.code.replace(/fonts\/fonts\.css(?:\?v=[a-z0-9]+)?(?=["'])/g, `fonts/fonts.css?v=${fontsHash}`));
  if (/fonts\/fonts\.css(?!\?v=[a-f0-9]{10}["'])/.test(c)) throw new Error(`build: a fonts.css reference in staff-parts/${name}.js was left without its hash`);
  staffParts[name] = c;
  staffPartsV[name] = createHash('sha256').update(c).digest('hex').slice(0, 10);
  await put(new URL(`${name}.js`, partsDir), c);
}
if (!staffMin.code.includes('var STAFF_PARTS_V={};')) throw new Error('build: the staff parts loader placeholder (STAFF_PARTS_V) is missing');
staffMin.code = staffMin.code.replace('var STAFF_PARTS_V={};', `var STAFF_PARTS_V=${JSON.stringify(staffPartsV)};`);
if (!staffMin.code.includes('var STAFF_PART_LANG_V={};')) throw new Error('build: the staff parts loader placeholder (STAFF_PART_LANG_V) is missing');
staffMin.code = staffMin.code.replace('var STAFF_PART_LANG_V={};', `var STAFF_PART_LANG_V=${JSON.stringify(partPackHash)};`);
// Everything a staff device runs, for the checks below that read the staff half's text.
const staffAll = staffMin.code + '\n' + Object.values(staffParts).join('\n');
const staffHash = createHash('sha256').update(staffMin.code).digest('hex').slice(0, 10);
src = split.html.replace('/staff.js?v=__STAFF_V__', `/staff.js?v=${staffHash}`);
await put(new URL('../staff.js', import.meta.url), staffMin.code);
console.log(`build: staff parts -> ${Object.entries(staffParts).map(([n, c]) => `${n} ${Math.round(gzipBytes(c) / 1000)}`).join(', ')} KB gzipped; staff.js (the desk's core) ${Math.round(gzipBytes(staffMin.code) / 1000)} KB`);
console.log(`build: staff half -> staff.js ${split.report.staffBytes} -> ${staffMin.code.length} bytes (${split.report.staffStmts} statements, ${split.report.stubs.length} entry points); customer half ${split.report.customerBytes} bytes (${split.report.customerStmts} statements)`);


// ── The customer half, out of the page into app.js (2026-10-01) ─────────────
// It was inline: ~190 KB gzipped inside index.html, which is served max-age=0, so every deploy (several
// a day) sent every phone the whole script again, and an inline script gets none of the browser's
// compiled-code cache. As its own file, named by its hash, it is kept a year like staff.js and the
// page shrinks to its markup. A plain <script src> in the same place runs at the same moment the
// inline one did: before the deferred supabase-js, with the markup above it parsed.
// The rider parts, minified and named by their own hash like the staff parts; app.js is stamped with the
// names before its own hash is taken. A part with no code (a skin alone) has no .js, one with no skin no .css.
const riderDir = new URL('../rider-parts/', import.meta.url);
later(async () => { await rm(riderDir, { recursive: true, force: true }); await mkdir(riderDir, { recursive: true }); });
const riderParts = {}, riderCss = {}, riderPartsV = {};
for (const name of Object.keys(RIDER_PARTS)) {
  riderPartsV[name] = ['', ''];
  if (riderSplit.report[name]) {
    const min = await terserMinify(riderSplit.parts[name], TERSER_OPTS);
    if (!min.code) throw new Error(`build: rider-parts/${name}.js did not minify`);
    const c = stampSite(min.code.replace(/fonts\/fonts\.css(?:\?v=[a-z0-9]+)?(?=["'])/g, `fonts/fonts.css?v=${fontsHash}`));
    if (/fonts\/fonts\.css(?!\?v=[a-f0-9]{10}["'])/.test(c)) throw new Error(`build: a fonts.css reference in rider-parts/${name}.js was left without its hash`);
    riderParts[name] = c;
    riderPartsV[name][0] = createHash('sha256').update(c).digest('hex').slice(0, 10);
    await put(new URL(`${name}.js`, riderDir), c);
  }
  if (riderSkins.parts[name].trim()) {
    const c = new CleanCSS({ level: 1 }).minify(gateHover(riderSkins.parts[name]).css);
    if (c.errors.length) throw new Error(`build: rider-parts/${name}.css did not minify: ${c.errors.join('; ')}`);
    riderCss[name] = c.styles;
    riderPartsV[name][1] = createHash('sha256').update(c.styles).digest('hex').slice(0, 10);
    await put(new URL(`${name}.css`, riderDir), c.styles);
  }
}
console.log(`build: rider parts -> ${Object.keys(RIDER_PARTS).map((n) => `${n} ${riderParts[n] ? (gzipBytes(riderParts[n]) / 1000).toFixed(1) : 0}${riderCss[n] ? ' + css ' + (gzipBytes(riderCss[n]) / 1000).toFixed(1) : ''}`).join(', ')} KB gzipped (${riderKeys.size} English strings and ${riderSkins.moved} skin rules with them)`);
const srcWithMain = src;
const main = mainScript(src);
const appMin = await terserMinify(main.code, TERSER_OPTS);
if (!appMin.code) throw new Error('build: app.js did not minify');
// Stamped after minifying, as STAFF_PARTS_V is in staff.js: the worker reads the value out of app.js as JSON.
if (!appMin.code.includes('var RIDER_PARTS_V={};')) throw new Error('build: the rider parts loader placeholder (RIDER_PARTS_V) is missing');
appMin.code = appMin.code.replace('var RIDER_PARTS_V={};', `var RIDER_PARTS_V=${JSON.stringify(riderPartsV)};`);
if (!/function _riderPartPaint\(/.test(appMin.code)) throw new Error('build: _riderPartPaint is not in the customer half (app.src.html must name it from customer code)');
let appCode = stampSite(appMin.code
  .replace(/fonts\/fonts\.css(?:\?v=[a-z0-9]+)?(?=["'])/g, `fonts/fonts.css?v=${fontsHash}`));
if (/fonts\/fonts\.css(?!\?v=[a-f0-9]{10}["'])/.test(appCode)) throw new Error('build: a fonts.css reference in app.js was left without its hash');
const appHash = createHash('sha256').update(appCode).digest('hex').slice(0, 10);
await put(new URL('../app.js', import.meta.url), appCode); // written here, as staff.js is: the service worker's precache list is checked against the tree below
const tagAt = main.open - '<script>'.length;
if (src.slice(tagAt, main.open) !== '<script>') throw new Error('build: the main script does not open with a bare <script>');
// defer (2026-12-08): the page's last tag, so nothing is parsed after it, but a plain script still holds the parser
// and the first paint's bookkeeping until it has come and run; deferred, it runs when the markup is done, after the
// deferred supabase-js above it (so the client is built at once instead of polled for) and before DOMContentLoaded,
// which the boot's listeners wait for as they did. The language and direction are set by the <head>'s own script.
src = src.slice(0, tagAt) + `<script src="/app.js?v=${appHash}" defer></script>` + src.slice(main.close + '</script>'.length);
// The <head> asks for the same address early and first (30 December 2026): a deferred script is fetched at low priority.
if (src.split('<link rel="preload" as="script" href="/app.js?v=0" fetchpriority="high">').length !== 2) throw new Error('build: the <head> preload of app.js (href="/app.js?v=0" fetchpriority="high") was not found exactly once');
src = src.replace('href="/app.js?v=0" fetchpriority="high"', `href="/app.js?v=${appHash}" fetchpriority="high"`);

let out = await minify(src, {
  collapseWhitespace: true,
  conservativeCollapse: true, // keep a single space where text nodes need it (layout-safe)
  removeComments: true, // HTML comments
  ignoreCustomComments: [/^!/, /^\s*#/, /^\/?email_off$/], // email_off: Cloudflare leaves the address between the two as it is written
  minifyCSS: true, // inline <style>
  minifyJS: {
    // terser options: strip comments + whitespace. compress stays OFF (its dead-code
    // elimination would drop top-level functions that are only referenced by name inside
    // onclick="fn()" strings). mangle is scoped to LOCAL variables only — toplevel:false
    // preserves every global/function name the onclick-by-string pattern depends on, while
    // shortening in-function locals to shrink the parse.
    compress: false,
    mangle: { toplevel: false },
    format: { comments: false },
  },
  // leave attribute quoting / structure alone to avoid any behavioural surprises
  keepClosingSlash: true,
  removeAttributeQuotes: false,
});

// ── Cache busting, derived not hand-maintained ───────────────────────────────
// styles.css used to be pinned as `?v=NNN` in BOTH index.html and the service worker's
// precache list, bumped by hand. It drifted 78 commits once, and because the SW serves
// same-origin assets cache-first with no revalidation, returning users and installed
// PWAs kept an old stylesheet forever while the HTML updated around it — new markup,
// old CSS. The tag is now the stylesheet's own content hash, so it moves automatically
// whenever the file changes, and the SW cache name moves with it.
// The tag is the hash of the bytes that SHIP - the minified copy scripts/assemble-dist.mjs writes into
// dist/ (the same clean-css call, so the same bytes) - not of the source. Hashing the source left the
// tag unchanged when minification arrived (2026-09-27), and the edge, which keeps /styles.css for a
// year, went on serving the old copy under the same address. (cssHash is taken above the split.)
//
// Since 2026-10-01 the page links app.css, styles.css less every rule only the staff screens can
// match (customerCss in scripts/split-staff.mjs, read against the page and app.js as they ship), and
// the staff loader adds styles.css itself. app.css is written minified here, so the file in the repo
// is the file that ships and its tag is the hash of those bytes.
// The survey page's classes (.svy-*) are also written by the staff Surveys editor's preview, so staff.js names them;
// rider-survey.js is read as part of the customer's page here, or every .svy-* rule would be taken for a staff rule
// and left out of app.css (2026-12-08).
// Since the full review of 2026-12-22 every rider module is read (rider-survey.js was the only one), so a class only
// member-hub.js or rider-results.js writes is not taken for a staff rule.
const riderSideText = custSideText + '\n' + Object.values(riderParts).join('\n'); // and the rider parts: their classes are the customer's
const appCssRes = customerCss(riderSkins.css, out + '\n' + appCode + '\n' + riderSideText, staffAll);
// ── Staff rules stay on the type scale, weights <= 600 and the radius ladder (staff round s10, item 27) ──
// scripts/check-staff-css.mjs; the intentional exceptions, each with its reason, are in scripts/staff-css-allow.json.
{
  const c = checkStaffCss(cssSource, out + '\n' + appCode + '\n' + riderSideText, staffAll, loadAllow());
  if (c.offenders.length || c.stale.length) throw new Error(`build: styles.css's staff rules left their tokens (use --sf-fs-*, a weight of 400-600 and the --sf-r-* ladder, or add a reason to scripts/staff-css-allow.json):\n${c.offenders.map((o) => `  ${o.why}: ${o.sel} { ${o.prop}: ${o.value} }`).concat(c.stale.map((a) => `  allow-list entry matches nothing: ${a.sel} { ${a.prop}: ${a.value} }`)).join('\n')}`);
  console.log(`build: staff CSS on its tokens (type scale, weights <= 600, radius ladder, colours, z-index ladder; ${c.allowed} listed exceptions)`);
}
// ── Rider rules stay on the type scale, the radius ladder and 44px controls (the UX round's token sweep, 2026-12-08) ──
// scripts/check-rider-css.mjs; the exceptions with their reasons are in scripts/rider-css-allow.json, the rules the sweep
// left as they were in scripts/rider-css-baseline.json (a list that only shrinks).
{
  const c = checkRiderCss(cssSource, out + '\n' + appCode + '\n' + riderSideText, staffAll, loadRiderAllow());
  if (c.offenders.length || c.stale.length) throw new Error(`build: styles.css's rider rules left their tokens (use a --fs-* step, a --fw-* weight, an --r-* step and 44px controls, or add a reason to scripts/rider-css-allow.json):\n${c.offenders.map((o) => `  ${o.why}: ${o.sel} { ${o.prop}: ${o.value} }`).concat(c.stale.map((a) => `  allow-list entry matches nothing (take it out of scripts/rider-css-allow.json or rider-css-baseline.json): ${a.sel} { ${a.prop}: ${a.value} }`)).join('\n')}`);
  console.log(`build: rider CSS on its tokens (type scale, radius ladder, 44px controls; ${c.allowed} listed exceptions)`);
}
// ── One look (2026-12-25): the website's brand tokens, the motion switch, shadow steps, no declaration that never applies, the width scale, one icon stroke ──
// scripts/check-design.mjs; what was there before is in scripts/design-baseline.json, a list that only shrinks.
{
  const c = checkDesign(cssSource);
  if (c.over.length) throw new Error(`build: the design check (node scripts/check-design.mjs):\n${c.over.map((o) => '  ' + o).join('\n')}`);
  console.log(`build: one look (brand tokens, motion switch, shadow steps, widths, icon stroke)${c.stale.length ? `; scripts/design-baseline.json can lose ${c.stale.length} entr(ies)` : ''}`);
}
const appHover = gateHover(appCssRes.css);
const appCss = new CleanCSS({ level: 1 }).minify(appHover.css);
if (appCss.errors.length) throw new Error(`build: app.css did not minify: ${appCss.errors.join('; ')}`);
const appCssHash = createHash('sha256').update(appCss.styles).digest('hex').slice(0, 10);
await put(new URL('../app.css', import.meta.url), appCss.styles);
console.log(`build: app.css ${appCss.styles.length} bytes (${appCssRes.dropped} staff-only rules, ${appCssRes.droppedBytes} bytes of styles.css, left to the staff loader; ${appHover.gated} hover rules gated to a pointer)`);
const beforeCss = out;
out = out.replace(/app\.css\?v=[a-z0-9]+/g, `app.css?v=${appCssHash}`);
if (out === beforeCss) throw new Error('build: the page links no app.css?v= to tag');
// A staff device's <head> writes the whole styles.css instead of app.css (2026-10-09): the same tag the
// staff loader asks for, so the loader finds that link and waits on it instead of adding a second one.
if (!/\/styles\.css\?v=[a-z0-9]+" data-staff-css/.test(out)) throw new Error('build: the <head> staff stylesheet (styles.css?v= data-staff-css) was not found');
// That <head> test names the staff sections' paths by hand, before any script of the app exists: the list is held to
// STAFF_PATHS here (full review 2026-12-22: 17 sections added since were missing, so a deep link to one of them on a
// device with no staff mark blocked on app.css and then loaded all of styles.css on top).
{
  const sp = whole.match(/const STAFF_PATHS=\{([^}]+)\}/);
  const hd = whole.match(/\|\|\/\^\\\/\(\?:([a-z|-]+)\)\(\?:\\\/\|\$\)\/\.test\(location\.pathname\)/);
  if (!sp || !hd) throw new Error('build: STAFF_PATHS or the <head> staff-path test (_stw) was not found');
  const want = [...new Set([...[...sp[1].matchAll(/:'([a-z/-]+)'/g)].map((m) => m[1].split('/')[0]), 'community', 'customers', 'waitlist'])].sort(); // waitlist: gone since 2026-12-29, its links open Bookings
  const have = [...new Set(hd[1].split('|'))].sort();
  if (want.join('|') !== have.join('|')) throw new Error(`build: the <head> staff-path test (_stw) and STAFF_PATHS differ: missing ${want.filter((x) => !have.includes(x)).join(', ') || 'none'}; extra ${have.filter((x) => !want.includes(x)).join(', ') || 'none'}`);
}
out = out.replace(/\/styles\.css\?v=[a-z0-9]+/g, `/styles.css?v=${cssHash}`);
// fonts.css the same way. Its ?v= was bumped by hand, and the print windows (receipt, day sheet,
// billing report) asked for it with none: /fonts/ is cached as immutable for a year, so those
// windows could keep an old copy that long. Every reference now carries the file's own hash.
out = out.replace(/fonts\/fonts\.css(?:\?v=[a-z0-9]+)?(?=["'])/g, `fonts/fonts.css?v=${fontsHash}`);
if (/fonts\/fonts\.css(?!\?v=[a-f0-9]{10}["'])/.test(out)) throw new Error('build: a fonts.css reference was left without its hash');

// Keep the service worker's precache entry and cache name in lockstep.
//
// The cache name used to be the styles.css hash alone, but the cache also holds manifest.json
// and seven images, served cache-first with no revalidation. Shipping a new logo or icon
// without touching the stylesheet left the service worker byte-identical: no install event,
// no re-precache, no cache rotation, and returning visitors kept the old bytes for ever with
// no way out but an unrelated CSS edit. The name then became a hash of the precache list - but
// the worker serves EVERY same-origin file cache-first, not just the ones it precaches: the tag
// badges, the National Day marks, logo-mark-dark.png, the splash screens, fonts.css (whose ?v=
// was then bumped by hand; it is its content hash now, above) and phone-rules.json all sat outside it, and a new version of any of them
// alone stayed stale for good. So the name now covers every file the site ships (the same
// FILES/DIRS assemble-dist.mjs copies), less the ones that cannot go stale in that cache:
//   index.html      - rewritten by THIS build further down, and stale-while-revalidate with a
//                     check of its mark on every navigation anyway (hashing it would read the previous
//                     build's bytes and rotate one build late). The page as THIS build makes it is
//                     hashed in below instead, from memory (2026-10-05).
//   service-worker.js, _headers, _redirects - never served from the cache
//   robots.txt, sitemap.xml - rewritten further down by this build, and only crawlers read them
//   styles.css      - already in, through cssHash
//   functions/      - not static files
//   lang/, cities/  - asked for with their own content hash (?v=), so a change is a new URL
//   report.css, receipt.css - the same (and read by the print windows, which no worker controls)
// The list is read from disk, exactly what assemble-dist would copy, so a new asset counts the
// moment it is there - build, then commit, the usual order here. Dotfiles (.DS_Store and the
// like) and anything .gitignore'd are left out: they are on this machine only, and CI, whose
// checkout is the committed tree, has to rebuild the very same name.
const swUrl = new URL('../service-worker.js', import.meta.url);
let sw = await readFile(swUrl, 'utf8');
const swBefore = sw;
// The staff half rides in the shell on staff hosts (service-worker.js, STAFF_JS) under its own
// hash, stamped here before the precache list is checked below.
if (!/const RIDER_PARTS = \[[^\]]*\];/.test(sw)) throw new Error('build: service-worker.js has no const RIDER_PARTS = [...] to stamp');
if (!/^const LANG_V = \{[^}]*\};$/m.test(sw)) throw new Error('build: service-worker.js has no const LANG_V = {...} to stamp');
sw = sw.replace(/const RIDER_PARTS = \[[^\]]*\];/, `const RIDER_PARTS = ${JSON.stringify(Object.entries(riderPartsV).flatMap(([n, v]) => [v[0] ? `./rider-parts/${n}.js?v=${v[0]}` : '', v[1] ? `./rider-parts/${n}.css?v=${v[1]}` : '']).filter(Boolean))};`)
  .replace(/^const LANG_V = \{[^}]*\};$/m, `const LANG_V = ${packMap};`); // a phone keeps the words of the language it reads (2026-12-25)
sw = sw.replace(/const STAFF_PARTS = \[[^\]]*\];/, `const STAFF_PARTS = ${JSON.stringify(Object.keys(staffPartsV).map((n) => `./staff-parts/${n}.js?v=${staffPartsV[n]}`))};`)
  .replace(/staff\.js\?v=[A-Za-z0-9_]+/g, `staff.js?v=${staffHash}`)
  .replace(/app\.js\?v=[A-Za-z0-9_]+/g, `app.js?v=${appHash}`)
  .replace(/app\.css\?v=[A-Za-z0-9_]+/g, `app.css?v=${appCssHash}`)
  .replace(/fonts\.css\?v=[A-Za-z0-9_]+/g, `fonts.css?v=${fontsHash}`);
// The collection-area TVs' page (display.html, 2026-11-21) talks to the database with fetch alone: the build stamps the
// app's own address and anon key into display.js, so a staging copy (scripts/staging-build.mjs rewrites app.src.html)
// names the staging database there too.
{
  const sbUrl = (whole.match(/^const SUPABASE_URL\s*=\s*'([^']+)';/m) || [])[1];
  const sbKey = (whole.match(/^const SUPABASE_KEY\s*=\s*'([^']+)';/m) || [])[1];
  if (!sbUrl || !sbKey) throw new Error('build: could not read SUPABASE_URL / SUPABASE_KEY from app.src.html for display.js');
  const dpUrl = new URL('../display.js', import.meta.url);
  const dpBefore = await readFile(dpUrl, 'utf8');
  const dp = dpBefore
    .replace(/^const SUPABASE_URL = '[^']*';$/m, `const SUPABASE_URL = '${sbUrl}';`)
    .replace(/^const SUPABASE_KEY = '[^']*';$/m, `const SUPABASE_KEY = '${sbKey}';`);
  if (!dp.includes(`const SUPABASE_URL = '${sbUrl}';`) || !dp.includes(`const SUPABASE_KEY = '${sbKey}';`)) throw new Error('build: could not stamp the database into display.js');
  if (dp !== dpBefore) await put(dpUrl, dp);
  // A rider's own ticket page (t/, 2026-12-27) the same way.
  const tkUrl = new URL('../t/t.js', import.meta.url), tkBefore = await readFile(tkUrl, 'utf8');
  const tk = tkBefore.replace(/^const SUPABASE_URL = '[^']*';$/m, `const SUPABASE_URL = '${sbUrl}';`).replace(/^const SUPABASE_KEY = '[^']*';$/m, `const SUPABASE_KEY = '${sbKey}';`);
  if (!tk.includes(`const SUPABASE_URL = '${sbUrl}';`) || !tk.includes(`const SUPABASE_KEY = '${sbKey}';`)) throw new Error('build: could not stamp the database into t/t.js');
  if (tk !== tkBefore) await put(tkUrl, tk);
}
// The TV page and the 404 page name their files by hash (full review 2026-12-22): unversioned, the service worker of a
// browser that had opened the app answered the new page with the last deploy's display.js / display.css from its cache.
// Both stamps are written here, above the cache name: display.js and the two pages are hashed into it below, so stamped
// after it they left the name one build behind and CI refused the commit as stale (review 2026-12-25).
for (const [page, files] of [['display.html', ['display.css', 'display.js']], ['404.html', ['404.css']], ['t/index.html', ['t/t.css', 't/words.js', 't/words-more.js', 't/t.js']]]) {
  const pUrl = new URL('../' + page, import.meta.url);
  const before = await readFile(pUrl, 'utf8');
  let html = before;
  for (const f of files) {
    const v = createHash('sha256').update(await readOut(new URL('../' + f, import.meta.url))).digest('hex').slice(0, 10);
    const re = new RegExp(`"/${f.replace(/\./g, '\\.')}(?:\\?v=[a-f0-9]{10})?"`, 'g');
    if (!(html.match(re) || []).length) throw new Error(`build: could not stamp ${f}'s hash into ${page}`);
    html = html.replace(re, `"/${f}?v=${v}"`);
  }
  if (html !== before) await put(pUrl, html);
}
const NOT_CACHE_FIRST = new Set(['index.html', 'service-worker.js', '_headers', '_redirects', 'robots.txt', 'sitemap.xml', 'styles.css', 'staff.js', 'app.js', 'app.css', 'report.css', 'receipt.css']); // staff.js, app.js, app.css, report.css, receipt.css: asked for with their own hash (?v=), like the packs
const VERSIONED_DIRS = new Set(['functions', 'lang', 'cities', 'staff-parts', 'rider-parts']);
const shipped = (rel) => DIST_FILES.includes(rel) || DIST_DIRS.some((d) => rel.startsWith(d + '/'));
// Every file the worker precaches must also ship, or cache.addAll() rejects and the worker
// never installs in production. Checked here so it fails at build time, not at "Assemble dist".
const shellList = [...sw.matchAll(/['"]\.\/([^'"]+?)(?:\?v=[A-Za-z0-9_]+)?['"]/g)].map((m) => m[1]); // the stamped lists are written with double quotes
for (const rel of new Set(shellList)) {
  if (rel === '') continue;
  if (!shipped(rel)) throw new Error(`build: service-worker.js precaches ${rel}, which scripts/assemble-dist.mjs does not ship`);
  try { await readOut(new URL(`../${rel}`, import.meta.url)); }
  catch { throw new Error(`build: service-worker.js precaches ${rel}, which is not in the repo`); }
}
const rootDir = fileURLToPath(new URL('../', import.meta.url));
async function walk(rel) {
  const out = [];
  for (const d of await readdir(new URL(`../${rel}/`, import.meta.url), { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue;
    const child = `${rel}/${d.name}`;
    if (d.isDirectory()) out.push(...(await walk(child)));
    else if (d.isFile()) out.push(child);
  }
  return out;
}
let onDisk = DIST_FILES.filter((rel) => !rel.startsWith('.'));
for (const dir of DIST_DIRS) if (!VERSIONED_DIRS.has(dir)) onDisk.push(...(await walk(dir)));
// git check-ignore answers from the ignore rules, not from what is committed; without git (a
// tarball build) nothing is filtered, which is still the same answer CI would give.
const ign = spawnSync('git', ['check-ignore', '--stdin', '-z'], { cwd: rootDir, input: onDisk.join('\0'), encoding: 'utf8' });
if (ign.status === 0) { const ignored = new Set(ign.stdout.split('\0').filter(Boolean)); onDisk = onDisk.filter((rel) => !ignored.has(rel)); }
const cacheFirst = onDisk.filter((rel) => !NOT_CACHE_FIRST.has(rel)).sort();
// The versioned halves go into the name too: a deploy that changes only app.js still gets a fresh
// cache, and the copies of the last version go with the old one instead of piling up.
// And the page itself (2026-10-05), as this build is about to write it (its site origin is filled in
// further down, so the origin goes in as well). A deploy that changed only the markup left the worker
// byte-identical, so the hourly reg.update() of a tab left open found nothing new and the tab never
// heard of the deploy; a new name is a new worker, whose activation tells open tabs (shell-updated).
const shellHasher = createHash('sha256').update(cssHash).update(appHash).update(appCssHash).update(staffHash).update(JSON.stringify(staffPartsV))
  .update(out).update(origin).update(JSON.stringify(formerOrigins));
for (const rel of cacheFirst) {
  let bytes;
  try { bytes = await readOut(new URL(`../${rel}`, import.meta.url)); }
  catch { throw new Error(`build: scripts/assemble-dist.mjs ships ${rel}, which is not in the repo`); }
  shellHasher.update(rel).update(bytes);
}
const shellHash = shellHasher.digest('hex').slice(0, 10);
sw = sw
  .replace(/styles\.css\?v=[a-z0-9]+/g, `styles.css?v=${cssHash}`)
  .replace(/const CACHE = '[^']*';/, `const CACHE = 'mmcq-${shellHash}';`)
  .replace(/^const LIVE_CUSTOMER_HOST = self\.location\.hostname === '[^']*';$/m, `const LIVE_CUSTOMER_HOST = self.location.hostname === '${new URL(origin).hostname}';`);
if (!/const CACHE = 'mmcq-/.test(sw)) throw new Error('build: could not rewrite the SW cache name');
if (!sw.includes(`const LIVE_CUSTOMER_HOST = self.location.hostname === '${new URL(origin).hostname}';`)) throw new Error('build: could not stamp the live host into service-worker.js');
if (sw !== swBefore) await put(swUrl, sw);
// The same hash is the page's mark (25 December 2026): <meta name="mm-build">. The worker compares the mark of the page it
// has with the one it fetched, and the page the mark in the worker's message with its own; Cloudflare sends the page with
// no ETag, so every return visit was taken for a new deploy. `out` went into the hash with the placeholder still in it.
if (out.split('__MM_BUILD__').length !== 2) throw new Error('build: the page must carry <meta name="mm-build" content="__MM_BUILD__"> once');
out = out.replace('__MM_BUILD__', shellHash);
if (!out.includes(`<meta name="mm-build" content="${shellHash}">`)) throw new Error('build: the build mark is not written as service-worker.js reads it (markOf)');
// The "must take now" level beside it (30 December 2026): raised by one, by hand in app.src.html, by a release an open
// page has to take at once. The worker reads it from the page (takeOf) and sends it with shell-updated.
if ((out.match(/<meta name="mm-take" content="\d{1,6}">/g) || []).length !== 1) throw new Error('build: the page must carry <meta name="mm-take" content="N"> once, written as service-worker.js reads it (takeOf)');

// ── Public origin, from one place ────────────────────────────────────────────
// The pages.dev host used to be typed into the canonical link, the OG/Twitter images, the
// JSON-LD, the sitemap and robots.txt independently, so moving to the custom domain meant
// finding every copy. app.src.html carries __SITE_ORIGIN__ and the two SEO files are
// rewritten here, all from site.config.json.
out = stampSite(out);
for (const [name, code] of [['index.html', out], ['app.js', appCode], ['staff.js', staffMin.code], ...Object.entries(staffParts).map(([n, c]) => [`staff-parts/${n}.js`, c]), ...Object.entries(riderParts).map(([n, c]) => [`rider-parts/${n}.js`, c])]) {
  if (/__SITE_(?:FORMER_)?ORIGINS?__/.test(code)) throw new Error(`build: a site origin placeholder survived substitution in ${name}`);
}

// sitemap.xml: one entry per language, each declaring the others as alternates, so the
// Arabic and Spanish pages are discoverable rather than hidden behind localStorage.
const langs = Array.isArray(site.languages) && site.languages.length ? site.languages : ['en'];
const def = site.defaultLanguage || langs[0];
const alt = (l) => `      <xhtml:link rel="alternate" hreflang="${l === 'zh' ? 'zh-Hans' : l}" href="${origin}/?lang=${l}"/>`;
// <lastmod>, the one date search engines read (they ignore changefreq and priority): the Saudi day the page a crawler
// reads last changed - its markup, words and structured data, less the scripts' code and the files' ?v= stamps, which
// every release moves. The sitemap keeps that page's sum beside the date: while the sum stands the date does too, so a
// rebuild on another day (CI's stale-build check) writes the same bytes, and a new one is written only with a new page.
const smUrl = new URL('../sitemap.xml', import.meta.url);
const pageSum = createHash('sha256').update(out.replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/g, '').replace(/\?v=[A-Za-z0-9_]+/g, '')).digest('hex').slice(0, 12);
const [, sumBefore, dayBefore] = (await readFile(smUrl, 'utf8').catch(() => '')).match(/<!-- page ([0-9a-f]{12}) (\d{4}-\d{2}-\d{2}) -->/) || [];
const lastmod = sumBefore === pageSum ? dayBefore : new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<!-- page ${pageSum} ${lastmod} -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${langs.map((l) => `  <url>
    <loc>${origin}/${l === def ? '' : `?lang=${l}`}</loc>
${langs.map(alt).join('\n')}
      <xhtml:link rel="alternate" hreflang="x-default" href="${origin}/"/>
    <lastmod>${lastmod}</lastmod>
  </url>`).join('\n')}
</urlset>
`;
await put(smUrl, sitemap);

const robotsUrl = new URL('../robots.txt', import.meta.url);
let robots = await readFile(robotsUrl, 'utf8');
const robotsBefore = robots;
robots = robots.replace(/^Sitemap: .*$/m, `Sitemap: ${origin}/sitemap.xml`);
if (!/^Sitemap: /m.test(robots)) throw new Error('build: robots.txt has no Sitemap line to rewrite');
// The crawlers that let a search engine or an assistant find and cite a page are named and allowed (seo-discovery-7). A named
// crawler reads its own group only, so the group repeats every private path of the first one: written here from it, so
// they cannot drift. Crawlers that collect text for training are not named: that is the owner's choice, not made yet.
const ANSWER_BOTS = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Bingbot'];
const privatePaths = (robots.split(/^User-agent: \*$/m)[1] || '').split(/^(?:User-agent|Sitemap|# Search and answer)/m)[0].match(/^Disallow: .*$/gm) || [];
if (!privatePaths.length) throw new Error("build: robots.txt's first group names no private path");
const answers = `# Search and answer crawlers, written by scripts/build-html.mjs: the same private paths as above.\n${ANSWER_BOTS.map((b) => `User-agent: ${b}\n`).join('')}Allow: /\n${privatePaths.join('\n')}\n\n`;
robots = robots.replace(/^# Search and answer crawlers[\s\S]*?(?=^Sitemap: )/m, '').replace(/^Sitemap: /m, () => `${answers}Sitemap: `);
if (robots !== robotsBefore) await put(robotsUrl, robots);

// The middleware answers by host: the site's own (no way into staff from it) and the ones it has had
// (a hand-over page, a 301, a worker that retires the old one). It is deployed as it is written, so
// the build stamps the two lines it reads them from, as it stamps service-worker.js.
const mwUrl = new URL('../functions/_middleware.js', import.meta.url);
const mwBefore = await readFile(mwUrl, 'utf8');
const formerHosts = formerOrigins.map((o) => new URL(o).hostname);
const mw = mwBefore
  .replace(/^const SITE_ORIGIN = '[^']*';$/m, `const SITE_ORIGIN = '${origin}';`)
  .replace(/^const FORMER_HOSTS = \[[^\]\n]*\];$/m, `const FORMER_HOSTS = ${JSON.stringify(formerHosts).replace(/"/g, "'").replace(/,/g, ', ')};`);
if (!mw.includes(`const SITE_ORIGIN = '${origin}';`) || !/^const FORMER_HOSTS = \[/m.test(mw)) throw new Error('build: could not stamp the site origin into functions/_middleware.js');
if (mw !== mwBefore) await put(mwUrl, mw);
// The push sender leads every tap to the rider app's address, whichever host called it (bug hunt 2026-11-18): the same
// stamp, so a staging copy (scripts/staging-build.mjs) leads to its own.
const psUrl = new URL('../functions/api/push-send.js', import.meta.url);
const psBefore = await readFile(psUrl, 'utf8');
const ps = psBefore.replace(/^const SITE_ORIGIN = '[^']*';$/m, `const SITE_ORIGIN = '${origin}';`);
if (!ps.includes(`const SITE_ORIGIN = '${origin}';`)) throw new Error('build: could not stamp the site origin into functions/api/push-send.js');
if (ps !== psBefore) await put(psUrl, ps);

// No build/tooling banner in the shipped file — index.html is public (View Source),
// so the "edit app.src.html, not index.html" rule lives in AGENTS.md / CLAUDE.md instead.
// Second guard, in case a future parser quirk slips past the check above: a real minify
// pass removes ~18% of this file. Anything under 5% means terser bailed out silently.
const shrink = 1 - (out.length + appCode.length) / srcWithMain.length;
if (shrink < 0.05) {
  throw new Error(`build: output shrank only ${(shrink * 100).toFixed(1)}% — terser almost certainly failed to parse an inline script`);
}

// The Content-Security-Policy allows no inline script (2026-09-27): handlers live in data-on-*
// attributes and the few inline <script> blocks are allowed by their SHA-256 hashes, which change
// with their bytes, so the policy line in _headers is written here from the built page (and the
// /staff/ stub). An on*="..." attribute anywhere in the shipped markup would be dead on the page
// - the build refuses it instead.
for (const [name, text] of [['index.html', out], ['app.js', appCode], ['staff.js', staffMin.code], ...Object.entries(staffParts).map(([n, c]) => [`staff-parts/${n}.js`, c]), ...Object.entries(riderParts).map(([n, c]) => [`rider-parts/${n}.js`, c])]) {
  const bad = text.match(/[\s`'"]on[a-z]+=["'][^"']{0,80}/); // any quote or backtick before it too: five handlers hid behind a template literal's backtick until 2026-09-28
  if (bad) throw new Error(`build: ${name} still carries an inline handler, which the policy would block: ${bad[0]}`);
  if (/javascript:/i.test(text)) throw new Error(`build: ${name} carries a javascript: URL, which the policy would block`);
}
// Since 2026-09-29 the policy has no style-src 'unsafe-inline' either: a style="..." in the markup or
// a template, or setAttribute('style'), is refused by the browser and would leave its element
// unstyled. Every look is a class (or a data-cssv value set through the CSSOM), and the build
// refuses an inline style the way it refuses an inline handler. The move there went area by area
// under a ceiling that only came down (1834 on 2026-09-28).
const STYLE_ATTRS_MAX = 0;
const styleAttrs = [out, appCode, staffAll, ...Object.values(riderParts)].reduce((n, text) => n + (text.match(/[\s`'"(+]style=/g) || []).length + (text.match(/setAttribute\(\s*['"]style['"]/g) || []).length, 0);
if (styleAttrs > STYLE_ATTRS_MAX) throw new Error(`build: the page writes ${styleAttrs} inline style(s), which the policy (style-src without 'unsafe-inline') would refuse - write a class, or data-cssv for a run-time value, instead of style="..." or setAttribute('style')`);
const inlineHashes = (html) => [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
  // Hash every block the browser runs: no type, or type text/javascript or module (quoted or not); a data block
  // such as ld+json is left out. The type's value is read whole, as a lookahead after an optional quote backtracks.
  .filter((m) => { const t = (m[1].match(/\btype\s*=\s*(["']?)([^"'\s>]*)\1/i) || [])[2]; return !t || /^(?:text\/javascript|module)$/i.test(t); })
  .map((m) => createHash('sha256').update(m[2]).digest('base64'));
const staffStub = await readFile(new URL('../staff/index.html', import.meta.url), 'utf8');
const hashes = [...new Set([...inlineHashes(out), ...inlineHashes(staffStub)])];
// The one Supabase project the page talks to, read from the app's own SUPABASE_URL (2026-10-05). The
// policy allowed any *.supabase.co, so a script that got onto the page could have sent what it read
// to a project of its own; now it names this project's host, https for the API and storage, wss for
// realtime. A build pointed at another project (staging) changes SUPABASE_URL and gets that host here.
const supaRef = (srcWithMain.match(/const SUPABASE_URL\s*=\s*'https:\/\/([a-z0-9]+)\.supabase\.co'/) || [])[1];
if (!supaRef) throw new Error("build: app.src.html has no const SUPABASE_URL = 'https://<ref>.supabase.co' to pin the policy's connect-src to");
const supaHost = `${supaRef}.supabase.co`;
// The website the staff page sends a card refund through (2026-11-10, /api/pay/refund): production's, or staging's when
// SUPABASE_URL is the staging project's (PAY_WEB in app.src.html names both). It is also the website the page reads
// (the editor's schema, /api/site-schema) and frames (the editor's preview): micromobility.sa, or staging's in a staging build.
const payWeb = srcWithMain.match(/const PAY_WEB=\/([a-z0-9]+)\/\.test\(SUPABASE_URL\)\?'(https:\/\/[a-z0-9.-]+)':'(https:\/\/[a-z0-9.-]+)'/);
if (!payWeb) throw new Error("build: app.src.html has no const PAY_WEB=/<staging ref>/.test(SUPABASE_URL)?'<staging site>':'<site>' to add to the policy's connect-src");
const payOrigin = payWeb[1] === supaRef ? payWeb[2] : payWeb[3];
const CSP = [
  "default-src 'self'",
  `script-src 'self' ${hashes.map((h) => `'sha256-${h}'`).join(' ')} https://static.cloudflareinsights.com`,
  "style-src 'self' 'report-sample'", // 'report-sample': a refused style's first 40 characters come with its report
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  `connect-src 'self' ${payOrigin} https://${supaHost} wss://${supaHost} https://cloudflareinsights.com https://api.open-meteo.com https://archive-api.open-meteo.com https://air-quality-api.open-meteo.com https://status.supabase.com https://www.cloudflarestatus.com`, // the last two: the staff page's question after two failed tries (_svcAsk), public lists of incidents
  "media-src 'self' blob:", "worker-src 'self'", "manifest-src 'self'", `frame-src ${payOrigin}`, "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", "form-action 'self'",
  'upgrade-insecure-requests', 'report-uri /api/csp-report', 'report-to csp',
].join('; ');
const headersUrl = new URL('../_headers', import.meta.url);
let headers = await readFile(headersUrl, 'utf8');
const headersBefore = headers;
if (!/^  Content-Security-Policy: /m.test(headers)) throw new Error('build: _headers has no Content-Security-Policy line to rewrite');
headers = headers.replace(/^  Content-Security-Policy: .*$/m, `  Content-Security-Policy: ${CSP}`);
if (!/^  Reporting-Endpoints: /m.test(headers)) headers = headers.replace(/^(  Content-Security-Policy: .*)$/m, `$1\n  Reporting-Endpoints: csp="/api/csp-report"`);
// Early Hints (2026-10-01). Cloudflare Pages sends a page's Link headers as a 103 before the page
// itself, so the phone starts on the first font while the HTML is still on its way. It builds them
// from <link rel=preload> only when the tag carries nothing else, and ours need crossorigin or
// integrity, so the root's are written here, like the policy above.
// Only addresses that stay the same from one deploy to the next (2026-10-05). The stylesheet and the
// script were named here too, by their ?v= hash, but Cloudflare replays the hints it saw on an earlier
// answer: after a deploy a phone fetched the old app.css and app.js from the hint, then the new ones
// the page asks for. The page's own <link rel=preload> tags still start those early.
const EARLY_FONT = '/fonts/SpaceGrotesk-var-latin.woff2';
if (!out.includes(`href="${EARLY_FONT}"`)) throw new Error(`build: the page no longer preloads ${EARLY_FONT} - update the Early Hints list`);
const early = `# The root page's Early Hints, written by scripts/build-html.mjs: only addresses that never change (a hashed one is replayed by Cloudflare after a deploy).\n/\n  Link: <${EARLY_FONT}>; rel=preload; as=font; type="font/woff2"; crossorigin\n`;
if (/\?v=/.test(early)) throw new Error('build: an Early Hints address carries a ?v= hash - Cloudflare replays hints from an earlier deploy, so only stable addresses belong there');
const EARLY_RE = /^(?:# The root page's Early Hints[^\n]*\n)?\/\n  Link: [^\n]*\n/m;
headers = EARLY_RE.test(headers) ? headers.replace(EARLY_RE, early) : headers.replace(/^(\/vendor\/\*\n)/m, `${early}$1`);
if (!headers.includes(early)) throw new Error('build: could not write the Early Hints block into _headers');
// The rider parts are named by their hash like the staff parts, and kept as long.
if (!headers.includes('/rider-parts/*\n')) headers = headers.replace(/^(\/staff-parts\/\*\n(  [^\n]*\n)+)/m, (m, a, l) => `${a}/rider-parts/*\n${l}`);
if (!/^\/rider-parts\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m.test(headers)) throw new Error('build: could not write the /rider-parts/* cache rule into _headers');
// The hand-written lazy modules at the root and the city lists are asked for by their hash too (s.src='/<file>?v='+X_V,
// stamped above; /cities/<cc>.json?v=CITIES_V), so they are kept as long (full review 2026-12-22). Only files the page
// asks for with a hash: member-ask.js may be asked for bare and display.js always is (the TV page), so they stay out.
const HASHED_ROOT_MODULES = ['member-hub.js', 'route-page.js', 'distance-board.js', 'calendar-feed.js', 'learn-ladder.js', 'lap-page.js', 'bike-report.js', 'rider-help.js', 'rider-testimonial.js', 'rider-safety.js', 'rider-results.js', 'staff-results.js', 'rider-merch.js', 'rider-survey.js', 'rider-updates.js', 'badge-share.js', 'helper-path.js', 'company-challenge.js'];
for (const f of HASHED_ROOT_MODULES) {
  if (!new RegExp(`src='/${f.replace(/[.]/g, '\\.')}\\?v='\\+[A-Z_]+_V;`).test(whole)) throw new Error(`build: app.src.html no longer asks for /${f} by its hash - take it out of HASHED_ROOT_MODULES (it would be kept a year)`);
  if (!DIST_FILES.includes(f)) throw new Error(`build: ${f} is in HASHED_ROOT_MODULES but scripts/assemble-dist.mjs does not ship it`);
}
if (!/fetch\('\/cities\/'\+code\.toLowerCase\(\)\+'\.json'\+\(CITIES_V\?'\?v='\+CITIES_V:''\)\)/.test(whole)) throw new Error('build: app.src.html no longer asks for /cities/ by its hash - take /cities/* out of the long cache rules');
const LAZY_START = '# Hash-named lazy modules at the root and the city lists, written by scripts/build-html.mjs: asked for only by ?v=<hash>.\n';
const LAZY_END = '# End of the hash-named lazy modules.\n';
const lazyBlock = LAZY_START + [...HASHED_ROOT_MODULES.map((f) => `/${f}`), '/cities/*'].map((r) => `${r}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('') + LAZY_END;
const reEsc = (x) => x.replace(/[.*+?^$(){}|[\]\\/]/g, '\\$&');
const LAZY_RE = new RegExp(reEsc(LAZY_START) + '[\\s\\S]*?' + reEsc(LAZY_END));
headers = LAZY_RE.test(headers) ? headers.replace(LAZY_RE, lazyBlock) : headers.replace(/^(\/rider-parts\/\*\n(  [^\n]*\n)+)/m, (m) => `${m}${lazyBlock}`);
if (!headers.includes(lazyBlock)) throw new Error('build: could not write the hash-named lazy modules\' cache rules into _headers');
if (headers !== headersBefore) await put(headersUrl, headers);

// ── The customer system keeps its colours in its tokens (scripts/split-staff.mjs) ─────────────
{
  const allow = JSON.parse(await readFile(new URL('./customer-colors-baseline.json', import.meta.url), 'utf8'));
  const cs = checkCustomerColors(await readFile(new URL('../styles.css', import.meta.url), 'utf8'), allow);
  if (!cs.found) throw new Error('build: styles.css has no CUSTOMER SYSTEM block (its start and end banners are read by checkCustomerColors)');
  if (cs.offenders.length) {
    throw new Error(`build: a raw colour in the customer system (styles.css) - name it in the token list at the top of the block and use var(--name):\n${cs.offenders.map((o) => `  line ${o.line}: ${o.prop}: ${o.value}`).join('\n')}`);
  }
  // the rider rules written after the block's end banner (full review 2026-12-22)
  if (cs.after.length) {
    throw new Error(`build: a raw colour in a rider rule after the customer system's end banner (styles.css) - use a token from the block (var(--name)):\n${cs.after.map((o) => `  line ${o.line}: ${o.sel.slice(0, 90)} { ${o.prop}: ${o.value} }`).join('\n')}`);
  }
  if (cs.stale.length) console.log(`build: scripts/customer-colors-baseline.json names ${cs.stale.length} rule(s) no longer in styles.css - take them out:\n${cs.stale.map((k) => `  ${k.slice(0, 160)}`).join('\n')}`);
}

// ── Each kind's colour set reads 4.5:1: its accent on white, its ink on its tint (scripts/split-staff.mjs) ──────
{
  const kc = checkKindContrast(await readFile(new URL('../styles.css', import.meta.url), 'utf8'));
  if (!kc.kinds.length) throw new Error('build: styles.css has no kind colour sets (--k-<kind>, -tint, -ink) in the CUSTOMER SYSTEM block');
  if (kc.short.length) throw new Error(`build: a kind's colours read under 4.5:1 (styles.css, the --k-* tokens):\n${kc.short.map((x) => `  ${x.what}: ${x.why || x.ratio + ':1'}`).join('\n')}`);
}

// ── No emoji anywhere in the source: icons are drawn (scripts/split-staff.mjs) ───────────────
{
  // app.src.html and every file it pulls in with <!--include:...-->, each with its own line numbers; since the full review of
  // 2026-12-22 also the hand-written modules that ship as they are (member-hub.js, display.js ...), the worker, styles.css,
  // the Pages Functions (less the generated wallet-pass.js) and the wallet pass's sources. The i18n packs are read by
  // scripts/check-i18n.mjs; lang/ is built from app.src.html and i18n/.
  const fnDir = new URL('../functions/', import.meta.url);
  const fnFiles = (await readdir(fnDir, { recursive: true })).filter((f) => /\.m?js$/.test(f) && f.replace(/\\/g, '/') !== 'api/wallet-pass.js').map((f) => `functions/${f}`);
  const walletFiles = (await readdir(new URL('./wallet/', import.meta.url))).filter((f) => /\.m?js$/.test(f)).map((f) => `scripts/wallet/${f}`);
  const more = [...SIDE_FILES, 'service-worker.js', 'styles.css', ...fnFiles, ...walletFiles];
  for (const [file, text] of [['app.src.html', raw], ...await Promise.all([...includedFiles(raw), ...more].map(async (f) => [f, await readFile(new URL(`../${f}`, import.meta.url), 'utf8')]))]) {
    const em = checkNoEmoji(text);
    if (em.length) throw new Error(`build: an emoji in ${file} - draw the icon instead (_cuIc for rider screens, _artIcon for staff) and keep message text plain:\n${em.slice(0, 20).map((e) => `  line ${e.line}: ${e.ch}  ${e.text}`).join('\n')}`);
  }
  // The hand-written modules the site ships beside it (member-hub.js, rider-results.js, display.html ...): they draw rider
  // screens too. The generated halves (index.html, app.js, staff.js) come from app.src.html, checked above.
  for (const file of DIST_FILES.filter((f) => /\.(js|html)$/.test(f) && !['index.html', 'app.js', 'staff.js'].includes(f))) {
    const em = checkNoEmoji(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
    if (em.length) throw new Error(`build: an emoji in ${file} - draw the icon instead and keep message text plain:\n${em.slice(0, 20).map((e) => `  line ${e.line}: ${e.ch}  ${e.text}`).join('\n')}`);
  }
}

// ── The phone-number rules are asked for by their version (scripts/split-staff.mjs) ──────────────
{
  const pr = checkPhoneRulesVersion(whole, await readFile(new URL('../assets/phone-rules.json', import.meta.url), 'utf8'));
  if (pr) throw new Error(`build: ${pr}`);
}

// ── The download budget ──────────────────────────────────────────────────────
// What a customer's phone fetches (index.html) and what a staffer's adds (staff.js), gzipped as
// the edge sends them. A creeping regression fails the build here, with the numbers; the limits
// are SIZE_BUDGET_CUSTOMER_KB / SIZE_BUDGET_STAFF_KB in the environment or the defaults in
// scripts/split-staff.mjs (checked again by tests/build-checks.spec.ts against the committed files).
// `rider` (full review 2026-12-22): what else a rider's phone fetches - the rider parts and their stylesheets, app.css and the
// hand-written rider modules - so a byte moved out of app.js is still counted.
const riderBytes = [...Object.values(riderParts), ...Object.values(riderCss), appCss.styles, ...riderSide.map((f) => sideTexts[f])].reduce((n, c) => n + gzipBytes(c), 0);
const budget = checkSizeBudget({ customer: gzipBytes(out) + gzipBytes(appCode), staff: gzipBytes(staffMin.code) + Object.values(staffParts).reduce((n, c) => n + gzipBytes(c), 0), core: gzipBytes(staffMin.code), rider: riderBytes });
console.log(`build: ${budget.text}`);
if (budget.over.length) {
  throw new Error(`build: over the size budget - ${budget.over.map((r) => `${r.half} half ${r.kb.toFixed(1)} KB gzipped > ${r.limitKb} KB`).join(', ')}. Trim what grew, or raise the budget deliberately (SIZE_BUDGET_*_KB, or the defaults in scripts/split-staff.mjs) and say why in the commit.`);
}

await flushOut();
await writeFile(new URL('../index.html', import.meta.url), out);
console.log(`built index.html: ${out.length} bytes + app.js ${appCode.length} bytes (${(shrink * 100).toFixed(1)}% smaller than the source, app.js v=${appHash}, app.css v=${appCssHash}, ${hashes.length} inline scripts in the policy)`);
