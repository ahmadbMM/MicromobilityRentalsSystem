// The staff half of the app, split off at build time (2026-09-27).
//
// One file serves customers and staff, and a customer's phone used to download all of it: 450 KB
// gzipped, of which about two thirds - the roster, check-in, sales, inventory, analytics, the
// website editor - is code only a staffer ever runs. This module cuts the built page's main script
// in two:
//
//   - the CUSTOMER half stays inline in index.html: every top-level statement a customer's page can
//     reach, found by walking references from the roots - the statements that run at load, the
//     on*="..." (now data-on-*) handlers in the page's own markup, the head's small scripts - through function
//     bodies, template strings and handler strings (onclick="fn()" names a function by its name);
//   - the STAFF half goes to staff.js, fetched the moment a staffer enters (goStaff, the sign-in,
//     the staff address) and cached by the service worker like any versioned file.
//
// The two halves meet at the entry points below (STAFF_ENTRY): functions the customer half calls
// but that belong to staff - goStaff itself, the sign-in, the section renderers a background
// refresh or a realtime event repaints. The walk stops at them, and the customer half gets a stub
// for each: on a staff device it fetches staff.js and then runs the real function (whose
// declaration replaces the stub); on a customer's page it does nothing, because there is no staff
// page to draw. Every entry point is called for its effect, never for a value - a stub answers a
// promise, so one that had to return a value would break its caller.
//
// The build refuses two things, loudly: a customer-half reference to a staff-half name that is not
// an entry point (a stub would hide a ReferenceError until a customer hit it), and an entry point
// that is not a plain function declaration (only those can be replaced when staff.js loads).
//
// The second half of this file holds the build CHECKS (handler names, bare writes, the size budget)
// and the helpers they share with the build. They live here and not in build-html.mjs because that
// script runs on import; these are plain exports the build calls and tests/build-checks.spec.ts
// imports, so the checks guard the source even when nobody runs the build.
import * as acorn from 'acorn';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

/** Functions the customer half calls into staff through. Add here when the build says so. */
export const STAFF_ENTRY = [
  'goStaff', 'openPinModal', '_staffHostGate', // the way in: these always fetch the staff half
  '_bwkOpen', // 2026-12-31: Account > Print a week of birthdays, for a rider account the database allows; fetches the staff half too
  'renderVolunteers', '_vsfMount', '_vsfSave', '_cfVolMount', // 2026-11-05: the Volunteers section, and the two forms that ask for its block
  '_lkAdFill', // 2026-11-10: the booking's Locker card in the add-on picker (the picker is in the customer half)
  '_syncRecount', // 2026-11-15: Sync now (customer half) has the copies of the riders and tags counted again
  '_cbStaff', '_tickRefreshLabel', // 2026-12-30: the staff side's connection band (its sentence, Sync now) and the Bookings header's Live spot, out of every rider's page
  'setStaffTab', 'renderStaffTabs', '_renderStaffTab', '_bgRenderStaffTab',
  'renderStaffQueue', 'renderSessions', 'renderBikes', 'renderHistory', 'renderAnalytics', 'setAnView', 'renderInventory',
  'renderCashier', 'renderCommunity', 'renderCustomers', 'renderBadgeRequests', 'renderWebsite', 'renderCatalog', 'renderWorkshop', 'renderMessages',
  'renderAmbassadors', 'renderVendors', 'renderTeam', 'renderDashboard', 'renderLogs',
  'renderModal', 'renderCheckinModal', '_ntSync', '_tbRender',
  '_pckBoot', // 2026-12-27: the work check-in's state, asked by _accessSet through a built name: only _pckOpen named it, so it was cut into Settings' part, which comes after the sign-in, and the button never showed
  'bkBulkExport', // 2026-12-31: its word has its name (t('bkBulkExport')), which took the bikes' CSV and all it calls into the customer half
  '_mfaGate', // 2026-12-26: a session that owes the second step, asked at the boot's restore
  'doUndo', // the topbar's Undo (2026-09-28)
  '_retBackFromTill', // the till closed from a return: the return sheet comes back (2026-10-09, D7; closeCashierModal is customer-half code)
  '_tpMsgOpen', // the account editor's temporary-password message (2026-09-29): its save is customer-half code
  // The staff top bar's search (2026-09-29): Ctrl/Cmd+K is listened for at load, and through the
  // search every account's history and the whole account editor were reached from the customer
  // half - about 116 statements a customer's page carried and could never run (the listener
  // answers only in the staff view, where staff.js is loaded).
  '_gsOpen',
  '_kbStaff', // the walk-in / scan / shortcut-list keys (2026-10-03), listened for at load like Ctrl/Cmd+K
  // Staff-only hooks the customer half named, each pulling a staff chain into every customer's page
  // (2026-10-04, the customer half was at 231.9 of 232 KB on the runner): the riders table's realtime
  // handler (riders list -> scanner -> check-in, return, cashier, hand-over), the N shortcut (check-in
  // and the riders report), the operator gate's keypad, and the add-on picker's way into the price editor.
  '_lkRt', '_onRidersRt', '_kbCheckInNext', '_opgKey', 'showEditPriceModal',
  '_opGateRender', // the operator keypad's drawing (2026-11-10): only a staff device opens the keypad, and by then staff.js is in; 1.3 KB gzipped off every rider's page
  '_idleStaff', // the idle clock (2026-10-04): started by the operator gate's check, which showView runs
  'lockStaff', // the top bar's lock (drawn by customer-half code): its sign-out settles the outboxes and asks first
  '_vendorLatePoll', // the bell's late cancels by venues (2026-10-04): the vendor poll and the bell's opening fetch them
  '_bizFromOpts', // the business settings (2026-10-09): applied when the staff lists arrive, which customer-half code fetches
  '_snapQueue', // the boot snapshot's bookings from the sync copy (2026-10-09): awaited by the boot; a customer's page gets nothing
  // A signed-in staff device's copy of the bookings and the riders (2026-10-28: the whole read kept page by page took the
  // customer half to 254.8 of 256 KB). Its callers await what it answers: on a staff device staff.js is in before the
  // first data load, and a customer's page never asks (its reads are the public ones); a stub's undefined reads as "no
  // sync", and the old reads answer.
  '_syncFetch',
  '_secPolls', // the section polls whole (2026-12-26, staff_rail_counts): the timer and the full refresh call it, on a staff page only
  '_askCount', // Ask's answers waiting for approval, on the rail (2026-11-13): asked by _secPolls too; only ever on a staff page
  '_tsmCount', // the testimonials waiting for review, on the rail (2026-11-18): asked by _secPolls too; only ever on a staff page
  '_mrcCount', // the MMC x KAUST orders waiting for a check on the rail (2026-12-02): asked by _secPolls too; only ever on a staff page
  '_cbkCount', // the new custom bike requests on the rail (2026-12-01): asked by _secPolls too; only ever on a staff page
  '_crCount', // Care's cases on the rail and in the bell, and the roster's marks (2026-12-03): asked by _secPolls too; only ever on a staff page
  '_harMarks', // the help riders ticked for their arrival (card 64, 2026-12-25): the roster's marks, asked by _secPolls too; only ever on a staff page
  '_sfsCount', // safety feedback's new ones on the rail and a crash or injury in the bell (2026-11-21): asked by _secPolls too; only ever on a staff page
  '_chsCount', // the chat's reported messages nobody has looked at, on the rail (2026-11-20): asked by _secPolls too; only ever on a staff page
  '_mkCount', // the Marketplace's waiting number on the rail (2026-11-20): asked by _secPolls too; only ever on a staff page
  '_stoCounts', // the Store's and Payments' numbers on the rail (2026-11-10): asked by _secPolls, which the customer half holds; only ever on a staff page
  '_brLoad', // the Workshop's bike reports (new features build F15, 2026-11-13): read beside the requests by _wsLoad and _wsPoll, which the customer half holds; only ever on a staff page
  '_wsPaysBook', // workshop payments not in the till yet (2026-12-25): asked after each read of the jobs by _wsLoad and _wsPoll; only ever on a staff page
  '_actPaint', // the tapped control's busy ring, tick and in-place refusal (UX round 2026-12-08): drawn on staff screens only, so the drawing stays out of every rider's page
];
/** Entry points that fetch the staff half whatever the page's state: entering staff is the point. */
const ALWAYS_LOAD = new Set(['goStaff', 'openPinModal', '_staffHostGate', '_bwkOpen']);

const PURE = new Set(['ObjectExpression', 'ArrayExpression', 'Literal', 'ArrowFunctionExpression', 'FunctionExpression', 'TemplateLiteral']);
const WORD = /[A-Za-z_$][\w$]*/g;

/**
 * Splits the main script of an assembled page. `html` is the whole document (includes resolved,
 * translation packs extracted); the main script is the one after the supabase-js tag, closed by a
 * </script> alone on its line (the report templates carry </script> inside strings).
 * Returns the page with the customer half (plus the stubs and loader) and the staff half's code.
 * `staffUrl` is what the loader fetches; the caller knows the hash only after minifying, so it
 * passes a placeholder and replaces it. `staffCssUrl` is the whole stylesheet a staff device adds
 * (empty: none).
 */
/**
 * The names a hand-written module (member-hub.js, rider-results.js ...) reads that it does not declare itself: the globals it
 * takes from the main script. Only identifiers in code count, and window.X / globalThis.X: a word in a comment or a string
 * (member-hub.js looks for a button by its handler's name) is not a call.
 */
export function freeNames(js) {
  const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  const declared = new Set(), used = new Set();
  const pat = (p) => {
    if (!p) return;
    if (p.type === 'Identifier') declared.add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach((q) => pat(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
    else if (p.type === 'AssignmentPattern') pat(p.left);
    else if (p.type === 'RestElement') pat(p.argument);
  };
  (function walk(n, parent, key) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression') { if (n.id) declared.add(n.id.name); n.params.forEach(pat); }
    else if (n.type === 'VariableDeclarator') pat(n.id);
    else if (n.type === 'CatchClause') pat(n.param);
    else if (n.type === 'ClassDeclaration' && n.id) declared.add(n.id.name);
    if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && /^(?:window|globalThis|self)$/.test(n.object.name)) used.add(n.property.name);
    if (n.type === 'Identifier') {
      const isProp = parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed)
        || (parent.type === 'Property' && key === 'key' && !parent.computed && !parent.shorthand)
        || (parent.type === 'MethodDefinition' && key === 'key'));
      if (!isProp) used.add(n.name);
      return;
    }
    for (const k of Object.keys(n)) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, n, k));
      else if (v && typeof v.type === 'string') walk(v, n, k);
    }
  })(ast, null, null);
  return [...used].filter((u) => !declared.has(u));
}

export function splitStaff(html, staffUrl, staffCssUrl = '', sideNames = []) {
  const { code, open, close } = mainScript(html);
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });

  const decl = new Map(); const stmts = [];
  ast.body.forEach((node, idx) => {
    let names = [];
    if (node.type === 'FunctionDeclaration') names = [node.id.name];
    else if (node.type === 'VariableDeclaration') names = node.declarations.flatMap((d) => (d.id.type === 'Identifier' ? [d.id.name] : []));
    const st = { idx, node, names, refs: new Set() };
    stmts.push(st);
    for (const n of names) decl.set(n, st);
  });
  const topNames = new Set(decl.keys());
  const wordsOf = (text, out) => { for (const w of text.match(WORD) || []) if (topNames.has(w)) out.add(w); };
  function walk(node, parent, key, out) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'Identifier') {
      const isProp = parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed)
        || (parent.type === 'Property' && key === 'key' && !parent.computed && !parent.shorthand)
        || (parent.type === 'MethodDefinition' && key === 'key'));
      if (!isProp && topNames.has(node.name)) out.add(node.name);
      return;
    }
    if (node.type === 'Literal' && typeof node.value === 'string') { wordsOf(node.value, out); return; }
    if (node.type === 'TemplateElement') { wordsOf(node.value.cooked || node.value.raw || '', out); return; }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'loc') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, node, k, out));
      else if (v && typeof v.type === 'string') walk(v, node, k, out);
    }
  }
  for (const st of stmts) walk(st.node, null, null, st.refs);

  // Roots: what runs at load, and what the page's own markup and other scripts name.
  const outside = html.slice(0, open) + html.slice(close);
  const roots = new Set();
  for (const m of outside.matchAll(/\son[a-z]+="([^"]*)"/g)) wordsOf(m[1], roots);
  // Handlers live in data-on-<event> attributes since 2026-09-27 (the CSP allows no inline script):
  // JSON naming a global function - a word like any other to this walk.
  for (const m of outside.matchAll(/\sdata-on-[a-z]+=(?:"([^"]*)"|'([^']*)')/g)) wordsOf(m[1] ?? m[2], roots);
  for (const m of outside.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) wordsOf(m[1], roots);
  // and what the hand-written modules a rider's page loads (member-hub.js, rider-results.js ...) call of the main script
  // (freeNames; full review 2026-12-22: a function only they called would go to staff.js and throw on a rider's phone)
  for (const n of sideNames) if (topNames.has(n)) roots.add(n);
  const bootStmts = stmts.filter((st) => st.node.type !== 'FunctionDeclaration'
    && !(st.node.type === 'VariableDeclaration' && st.node.declarations.every((d) => !d.init || PURE.has(d.init.type))));

  const cut = new Set(STAFF_ENTRY);
  const reached = new Set(); const queue = [];
  const reach = (n) => { if (cut.has(n) || !decl.has(n)) return; const st = decl.get(n); if (!reached.has(st)) { reached.add(st); queue.push(st); } };
  for (const st of bootStmts) { reached.add(st); queue.push(st); }
  roots.forEach(reach);
  while (queue.length) { const st = queue.pop(); for (const r of st.refs) reach(r); }

  const customer = stmts.filter((st) => reached.has(st));
  const staff = stmts.filter((st) => !reached.has(st));
  const customerNames = new Set(customer.flatMap((st) => st.names));
  const staffNames = new Set(staff.flatMap((st) => st.names));
  const bridges = new Set();
  for (const st of customer) for (const r of st.refs) if (staffNames.has(r) && !customerNames.has(r)) bridges.add(r);
  for (const r of roots) if (staffNames.has(r) && !customerNames.has(r)) bridges.add(r);
  const notEntry = [...bridges].filter((b) => !cut.has(b));
  if (notEntry.length) throw new Error(`split-staff: customer code reaches staff code through ${notEntry.join(', ')} - add to STAFF_ENTRY (an effect-only function) or move the reference`);
  const stubbed = STAFF_ENTRY.filter((n) => staffNames.has(n));
  // Every entry point, stubbed or not: one that stays in the customer half today may move
  // tomorrow, and only a plain function declaration can be replaced when staff.js loads.
  const missing = STAFF_ENTRY.filter((n) => !decl.has(n));
  if (missing.length) throw new Error(`split-staff: STAFF_ENTRY names ${missing.join(', ')} do not exist`);
  const notFn = STAFF_ENTRY.filter((n) => decl.get(n).node.type !== 'FunctionDeclaration');
  if (notFn.length) throw new Error(`split-staff: ${notFn.join(', ')} must be plain function declarations to be entry points`);

  const text = (arr) => arr.map((st) => code.slice(st.node.start, st.node.end)).join('\n');
  // The staff sections' own addresses, read off STAFF_PATHS (and the two older names _parsePath still takes): the early
  // load at the top of the script runs before that const and SIGNUP_PATH exist, where _parsePath throws (bug hunt 2026-11-11).
  const spDecl = decl.get('STAFF_PATHS');
  const spInit = spDecl && spDecl.node.type === 'VariableDeclaration' ? (spDecl.node.declarations.find((d) => d.id.name === 'STAFF_PATHS') || {}).init : null;
  if (!spInit || spInit.type !== 'ObjectExpression') throw new Error('split-staff: STAFF_PATHS (the staff sections\' paths) was not found as an object literal');
  const staffSegs = [...new Set([...spInit.properties.map((p) => (p.value && p.value.type === 'Literal' ? String(p.value.value).split('/')[0] : '')), 'community', 'customers'].filter(Boolean))];
  const staffPathRe = `^/(?:${staffSegs.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:/|$)`;
  // A stub whose name the loaded file did not replace (a deploy moved or renamed it, and the server
  // answers any ?v= with today's file) called itself on the cached resolved promise forever and froze
  // the tab: it now throws once instead (bug hunt 2026-10-28).
  // Each stand-in knows itself by _stubC, set as this block runs, not by what its name holds when it is
  // called: a reference kept before staff.js arrived (the rider_registrations realtime handler, a _debRender
  // callback) and called after it read the real function as itself and threw. Called once its name holds
  // something else (the real function, or a part's stand-in), it hands over at once (bug hunt 2026-11-10).
  const go = (n, f) => `()=>{if(${n}===m)throw new Error('${n} missing from ${f} - reload the page');return ${n}(...a);}`;
  const own = (n) => `const m=_stubC.${n};if(${n}!==m)return ${n}(...a);`;
  // A way in whose staff half did not come down (a timeout, offline before the service worker holds it) did nothing and
  // said nothing: its callers use it for the effect alone, so the rejection reached only the global log (bug hunt
  // 2026-11-11). Only the download's failure is taken here; an error of the real function goes on as before.
  const stubs = stubbed.map((n) => ALWAYS_LOAD.has(n)
    ? `function ${n}(...a){${own(n)}return _loadStaff().then(${go(n, 'staff.js')},e=>_staffLoadFailed(e,()=>${n}(...a)));}`
    : `function ${n}(...a){${own(n)}if(_staffWanted())return _loadStaff().then(${go(n, 'staff.js')});}`).join('\n')
    + `\nvar _stubC={${stubbed.map((n) => `${n}:${n}`).join(',')}};`;
  const loader = `
// ── The staff half of the app (generated by scripts/split-staff.mjs; do not edit here) ─────────
// Everything only staff reach lives in ${staffUrl.replace(/\?.*$/, '')}, fetched when a staffer enters and cached
// like any versioned file. The names below stand in for it until then: the real declarations
// replace them when the file has loaded. This block leads the script because the boot, further
// down, awaits _loadStaff before the script has finished running.
// Three things come down side by side (2026-10-01): the code, the whole stylesheet (the customer
// page links app.css, styles.css less every rule only staff screens can match; the staff screens
// get the file they were written against, and app.css is switched off under it), and the staff
// strings of the language on screen (lang/staff-<code>.json into LANG_STAFF; English ships inside
// staff.js). Each is kept once it has arrived, so a retry never runs staff.js a second time.
var _staffP=null,_staffJsP=null,_staffCssP=null;
var STAFF_JS=${JSON.stringify(staffUrl)}; // var, and this block leads the script: the boot calls _loadStaff before the script has finished running
var STAFF_CSS=${JSON.stringify(staffCssUrl || '')};
var STAFF_PATH_RE=new RegExp(${JSON.stringify(staffPathRe)},'i'); // the staff sections' paths (STAFF_PATHS), for the test below
var STAFF_LANG_V={}; // the build stamps {code:contentHash} of lang/staff-<code>.json
var LANG_STAFF={},_staffLangP={},_staffLangGot={};
// The stored marks and the address first, S.view last: this runs at the top of the script too
// (the early load below), before S exists, and the try answers false only when nothing else did.
// A staff section's path is matched by STAFF_PATH_RE first: _parsePath reads consts that do not exist
// yet up there, so it threw and every staff path answered false there. ?locker is a locker's tag, as
// the head's test (_stw) has it.
function _staffWanted(){try{if(localStorage.getItem('cq_staff')==='1'||sessionStorage.getItem('cq_staff_entry')==='1'||_isStaffHost())return true;const q=new URLSearchParams(location.search);if(q.has('staff')||q.has('bike')||q.has('locker'))return true;if(STAFF_PATH_RE.test(location.pathname))return true;const p=_parsePath(location.pathname);if(p&&p.view==='staff')return true;return S.view==='staff';}catch(e){return false;}}
// A script that neither loads nor errors (a proxy that swallows it, a tab frozen mid-download)
// used to hold the boot forever: after 30 s the promise rejects and a later call may try again.
// The 30 seconds are the page's own, ticked while it is awake (2026-12-30): a phone locked mid-download woke to a timer
// long due, the file was asked for again while the first was still coming, and both ran ("Can't create duplicate variable").
// A file that comes after its time still counts: it is not asked for a second time.
function _awake30(f){let n=30;const t=setInterval(()=>{if(--n<=0){clearInterval(t);f();}},1000);return t;}
function _loadStaffJs(){
  if(_staffJsP)return _staffJsP;
  _staffJsP=new Promise((res,rej)=>{
    const s=document.createElement('script');let done=false;
    const fail=why=>{if(done)return;done=true;_staffJsP=null;try{s.remove();}catch(e){}rej(new Error(why));};
    const tm=_awake30(()=>fail('staff.js did not load in 30 s'));
    s.src=STAFF_JS;s.onload=()=>{if(done){_staffJsP=Promise.resolve();return;}done=true;clearInterval(tm);res();};s.onerror=()=>{clearInterval(tm);fail('staff.js did not load');};
    document.head.appendChild(s);
  });
  return _staffJsP;
}
function _loadStaffCss(){
  if(_staffCssP)return _staffCssP;
  if(!STAFF_CSS)return(_staffCssP=Promise.resolve());
  // The page's <head> already wrote styles.css on a device it took for staff (2026-10-09), and app.css
  // not at all: a script runs only once the stylesheets above it are in, so the link has its sheet.
  const own=document.querySelector('link[data-staff-css]');
  if(own&&own.sheet)return(_staffCssP=Promise.resolve());
  if(own)try{own.remove();}catch(e){} // it failed: ask again below
  _staffCssP=new Promise((res,rej)=>{
    const l=document.createElement('link');let done=false;
    const fail=why=>{if(done)return;done=true;_staffCssP=null;try{l.remove();}catch(e){}_staffCssFallback();rej(new Error(why));};
    const tm=_awake30(()=>fail('styles.css did not load in 30 s'));
    l.rel='stylesheet';l.href=STAFF_CSS;l.setAttribute('data-staff-css','');
    // styles.css holds every rule app.css does, in the same order: switching app.css off leaves the
    // cascade exactly as it was when one file served both, and spares matching each rule twice.
    l.onload=()=>{if(done)return;done=true;clearInterval(tm);try{document.querySelectorAll('link[rel="stylesheet"][href^="/app.css"]').forEach(c=>{c.disabled=true;});}catch(e){}res();};
    l.onerror=()=>{clearInterval(tm);fail('styles.css did not load');};
    document.head.appendChild(l);
  });
  return _staffCssP;
}
// styles.css did not come (bug hunt 2026-11-11). A page whose head wrote styles.css alone was left with no stylesheet,
// and once staff.js is in, no stub calls _loadStaff again, so nothing ever asked for it again. app.css comes back at once
// (every customer screen's rules and most of the staff ones; styles.css switches it off when it arrives), and styles.css
// is asked for again a few times, sooner when the connection returns.
var _staffCssRetry=0,_staffCssTries=0;
function _appCssHref(){try{for(const n of document.querySelectorAll('noscript')){const m=/\\/app\\.css\\?v=[\\w-]+/.exec(n.textContent||'');if(m)return m[0];}}catch(e){}return'/app.css';} // the head's own tag, with its version
function _staffCssFallback(){
  try{if(!document.querySelector('link[rel="stylesheet"][href^="/app.css"]')){const a=document.createElement('link');a.rel='stylesheet';a.href=_appCssHref();document.head.appendChild(a);}}catch(e){}
  if(_staffCssRetry||_staffCssTries>=5)return;
  _staffCssTries++;
  const again=()=>{if(!_staffCssRetry)return;clearTimeout(_staffCssRetry);_staffCssRetry=0;try{window.removeEventListener('online',again);}catch(e){}_loadStaffCss().catch(()=>{});};
  _staffCssRetry=setTimeout(again,15000*_staffCssTries);try{window.addEventListener('online',again);}catch(e){}
}
// The language on screen: S when it exists, else what the head's early script chose (S is still in
// its temporal dead zone at the top of the script, where typeof throws too - hence the try).
function _staffLangCode(){try{if(S&&S.lang)return S.lang;}catch(e){}return window.__langPackCode||'en';}
function _staffLangReady(c){return !c||c==='en'||((!STAFF_LANG_V[c]||!!_staffLangGot[c])&&(typeof _partLangsReady!=='function'||_partLangsReady(c)));} // the parts' strings too, once staff.js is here (2026-10-09)
// Never rejects: a pack that did not arrive leaves t() answering in English, as the customer packs do.
function _loadStaffLang(c){
  if(_staffLangReady(c))return Promise.resolve();
  if(!_staffLangGot[c]&&STAFF_LANG_V[c]&&!_staffLangP[c])_staffLangP[c]=fetch('/lang/staff-'+c+'.json?v='+STAFF_LANG_V[c]).then(r=>r.ok?r.json():null).then(d=>{if(d&&typeof d==='object'){LANG_STAFF[c]=Object.assign(LANG_STAFF[c]||{},d);_staffLangGot[c]=true;}else delete _staffLangP[c];}).catch(()=>{delete _staffLangP[c];});
  return Promise.all([_staffLangP[c],typeof _loadPartLangs==='function'?_loadPartLangs(c):null]).then(()=>{});
}
function _loadStaff(){
  if(_staffP)return _staffP;
  // window.__staffPartsNow (set by the test suite's stubs): the staff half's parts come before the
  // promise resolves, so a spec may call a section's functions at once. Anywhere else they follow the
  // desk's first paint on their own (splitSections).
  // The rider parts (RIDER_PARTS below, 2026-12-08) come with the staff half: a staff screen that draws a rider's ticket or
  // a booking step never meets a stand-in.
  // A stylesheet that did not come is not a failed load (bug hunt 2026-11-11): the real functions are in once staff.js
  // is, and _staffCssFallback above keeps the page styled and asks again.
  _staffP=Promise.all([_loadStaffJs(),_loadStaffCss().catch(e=>{try{_logError((e&&e.message)||'styles.css did not load','staff-css',true);}catch(_){}}),_loadStaffLang(_staffLangCode()),typeof _loadRiderParts==='function'?_loadRiderParts().catch(()=>{}):null]).then(()=>{if(window.__staffPartsNow&&typeof _loadStaffParts==='function')return _loadStaffParts();},e=>{_staffP=null;throw e;});
  return _staffP;
}
// What a way in says when the staff half could not be fetched: the error bar, whose Try again calls the
// same way in again with the same arguments (bug hunt 2026-11-11).
function _staffLoadFailed(e,again){try{_logError((e&&e.message)||String(e||'staff.js did not load'),'staff-load',true);}catch(_){}try{errorBar(t('mbErr'),again);}catch(_){}}
// A staff device starts the download here, at the top of the script, instead of after the whole
// customer half has parsed and run to the boot: the files come down side by side.
try{if(_staffWanted())_loadStaff().catch(()=>{});}catch(e){}
${stubs}
`;
  const customerCode = loader + '\n' + text(customer); // the loader first: the boot, further down, awaits it before the script has finished
  const staffCode = '// The staff half of the booking app: generated by scripts/split-staff.mjs from app.src.html, never edited by hand.\n' + text(staff) + '\n';
  return {
    html: html.slice(0, open) + '\n' + customerCode + '\n' + html.slice(close), // the </script> alone on its line again: mainScript finds it (build-html moves it to app.js)
    staff: staffCode,
    report: { customerBytes: customerCode.length, staffBytes: staffCode.length, customerStmts: customer.length, staffStmts: staff.length, stubs: stubbed },
  };
}

// ── Which translation keys a customer's page needs (2026-10-01) ────────────────────────────────
// Two thirds of LANG's ~3,100 keys are words only the staff screens say, and every rider downloaded
// them: in the inline English and again in each language pack. A key goes to the staff half only
// when staff code names it and nothing on the customer's page can: the customer page names it
// nowhere as a word, and no key the page builds at run time can be it - a plural form (base_one,
// base_other: _tn), a literal prefix the page concatenates ('heard_'+x, \`rateTag\${x}\`) or a
// literal suffix it appends to a word it does name (n[2]+'D'). A key no code names at all stays
// with the customer: nothing proves it is staff's. Too little moved is a few bytes; too much is a
// raw key on a rider's screen.
export const PLURAL_RE = /^(.+)_(?:zero|one|two|few|many|other)$/;
const IDENT_WORD = /[A-Za-z_$][\w$]*/g;
export function langKeyParts(text) {
  const words = new Set(text.match(IDENT_WORD) || []);
  const prefixes = new Set(), suffixes = new Set();
  // Not a key's prefix: an id or a class being put together (el.id='f'+Math.random(), el.className='toast'+...), and a field
  // of an object (D['em'+k]) unless the object is the words themselves. 'd', 'f', 'g' and 'toast' used so held some 250 staff
  // words in every rider's first file (2026-12-25). The same letters inside a t() call count, as before.
  for (const m of text.matchAll(/(['"`])([A-Za-z_$][\w$]*)\1\s*\+(\s*Math\.random\()?/g)) {
    if (m[3] || /(?:\.(?:id|className)\s*=|(?<!\b(?:LANG|LANG_STAFF|en|ar))(?<=[\w$])\[)\s*$/.test(text.slice(Math.max(0, m.index - 40), m.index))) continue;
    prefixes.add(m[2]);
  }
  for (const m of text.matchAll(/`([A-Za-z_$][\w$]*)\$\{/g)) prefixes.add(m[1]);
  for (const m of text.matchAll(/\+\s*(['"`])([A-Za-z_$][\w$]*)\1/g)) suffixes.add(m[2]);
  for (const m of text.matchAll(/\}([A-Za-z_$][\w$]*)`/g)) suffixes.add(m[1]);
  return { words, prefixes: [...prefixes], suffixes: [...suffixes] };
}
/** Could the page whose text gave `parts` ask for `key`? */
export function namesKey(parts, key) {
  if (parts.words.has(key)) return true;
  const pl = key.match(PLURAL_RE);
  if (pl && parts.words.has(pl[1])) return true;
  if (parts.prefixes.some((p) => key.length > p.length && key.startsWith(p))) return true;
  if (parts.suffixes.some((x) => key.length > x.length && key.endsWith(x) && parts.words.has(key.slice(0, -x.length)))) return true;
  return false;
}
/**
 * @param keys every key of LANG (English's are the full set)
 * @param customerText the customer's page as it ships, the LANG object itself left out
 * @param staffText the staff half's code
 * @returns {Set<string>} the keys that go to the staff half
 */
export function staffOnlyLangKeys(keys, customerText, staffText) {
  const cust = langKeyParts(customerText), staff = langKeyParts(staffText);
  const out = new Set();
  for (const k of keys) if (!namesKey(cust, k) && namesKey(staff, k)) out.add(k);
  return out;
}

// ── Which file of the staff half carries each staff string (2026-10-09) ────────────────────────
// The staff strings used to ride whole in the desk's core (English in staff.js, the rest in
// lang/staff-<code>.json): some 20 KB gzipped of words only Analytics, Community, the till or the
// website editor say, parsed on every boot. A staff key now goes with the part that names it when
// the core cannot ask for it - not as a word, not through a prefix or suffix it builds keys from,
// and not as one of DYNAMIC_KEYS (keys built away from any t() call, which stay in the core
// whoever names them). A key two parts name stays in the core too. English rides in the part's own file,
// the other languages in lang/staff-<part>-<code>.json, fetched with the part.
/** Keys built away from the t() call (a variable or a map filled by code holds the name). Regexes on the key. */
export const DYNAMIC_KEYS = [
  /^ev[A-Z]\w*Name$/, // evJccName, evSatName, ...: NS_EV_NAME and the ride-kind fallbacks name them, some by ride kind at runtime
  /^bdg?[A-Z0-9]\w*[DA]$/, // bdFirstLapD, bdgMarshalA, ...: a badge's how-to and about lines, read as t(BD_SYS[slug][2]+'D'|'A')
  /^\w+_(zero|one|two|few|many|other)$/, // mrRides_one, ...: a count's plural forms, read by _tn(base, n) through Intl.PluralRules
  /^(pif|bnk)Co[A-Z]\w*$/, // pifCoLabel, bnkCoNone, ...: a work tag's company words, read as t(p.ck+'CoLabel') (PRO_TAGS ck, 2026-11-26)
  /^pii(Via|Fld)_\w+$/, // piiVia_reveal, piiFld_phone: the core's look log (_piiLog, _piiExport) names them by the way and the field
];
/**
 * @param staffKeys the keys staffOnlyLangKeys gave the staff half
 * @param coreText the desk's core (staff.js) as splitSections cut it
 * @param partTexts {name: code} of every staff part
 * @returns {{ core: Set<string>, parts: Record<string, Set<string>> }}
 */
export function partLangKeys(staffKeys, coreText, partTexts, dynamic = DYNAMIC_KEYS, up = STAFF_PART_UP) {
  const core = langKeyParts(coreText), fam = famOf(up);
  const parts = Object.entries(partTexts).map(([n, text]) => [n, langKeyParts(text)]);
  const out = { core: new Set(), parts: Object.fromEntries(parts.map(([n]) => [n, new Set()])) };
  for (const k of staffKeys) {
    if (dynamic.some((re) => re.test(k)) || namesKey(core, k)) { out.core.add(k); continue; }
    // One part only: a key two parts share stays in the core (copied into both it cost the staff
    // half ~7 KB gzipped for ~5 KB off the core, measured 2026-10-09).
    // A part and the parts inside it (STAFF_PART_UP) are one owner: the key rides with the outer part, which has always come first.
    const owners = parts.filter(([, pp]) => namesKey(pp, k)).map(([n]) => n);
    const fams = [...new Set(owners.map(fam))];
    if (fams.length !== 1) { out.core.add(k); continue; }
    out.parts[owners.length === 1 ? owners[0] : fams[0]].add(k);
  }
  return out;
}

// ── The customer's stylesheet (2026-10-01) ─────────────────────────────────────────────────────
// styles.css serves both halves, and it blocks a rider's first paint: about half of it is the staff
// screens'. app.css is styles.css less every rule no customer page can match - a rule goes when each
// of its selectors needs an element carrying a class or id that staff code writes and the customer's
// page never does (not as a word anywhere on it, not through a prefix or suffix it concatenates).
// Tokens under :not()/:is()/:where() and inside [attribute] brackets do not count: they do not make
// an element necessary. Everything else keeps its place, so the order of what stays is the order
// of styles.css, and a staff device loads the whole styles.css over it (see the loader above).

/** Top-level CSS tokens: rules, at-rules (with their body, or none), comments and whitespace. Joined, they give the input back. */
export function cssTokens(s) {
  const out = []; let i = 0;
  const skipComment = (j) => { const e = s.indexOf('*/', j + 2); return e < 0 ? s.length : e + 2; };
  while (i < s.length) {
    const st = i;
    if (/\s/.test(s[i])) { while (i < s.length && /\s/.test(s[i])) i++; out.push({ kind: 'ws', text: s.slice(st, i) }); continue; }
    if (s.startsWith('/*', i)) { i = skipComment(i); out.push({ kind: 'comment', text: s.slice(st, i) }); continue; }
    let q = null;
    while (i < s.length) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; i++; continue; }
      if (s.startsWith('/*', i)) { i = skipComment(i); continue; }
      if (c === '{' || c === ';' || c === '}') break;
      i++;
    }
    if (i >= s.length || s[i] === '}') { if (s[i] === '}') i++; out.push({ kind: 'junk', text: s.slice(st, i) }); continue; }
    if (s[i] === ';') { i++; out.push({ kind: 'at', text: s.slice(st, i), prelude: s.slice(st, i - 1).trim(), body: null }); continue; }
    const prelude = s.slice(st, i).trim(); const bodyStart = i + 1; let d = 0; q = null;
    for (; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (s.startsWith('/*', i)) { i = skipComment(i) - 1; continue; }
      if (c === '{') d++;
      else if (c === '}' && --d === 0) { i++; break; }
    }
    out.push({ kind: prelude.startsWith('@') ? 'at' : 'rule', text: s.slice(st, i), prelude, body: s.slice(bodyStart, i - 1), open: s.slice(st, bodyStart) });
  }
  return out;
}
/** A selector list's selectors (commas inside brackets or parentheses do not split). */
export function splitSelectors(p) {
  const r = []; let d = 0, cur = '';
  for (const c of p.replace(/\/\*[\s\S]*?\*\//g, '')) { if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ',' && !d) { r.push(cur.trim()); cur = ''; } else cur += c; }
  r.push(cur.trim());
  return r;
}
/** The classes and ids an element must carry for `sel` to match (brackets and :not/:is/:where left out). */
export function requiredNames(sel) {
  let s = sel.replace(/\[[^\]]*\]/g, '');
  for (let k = 0; k < 20 && /:(?:not|is|where|matches|-webkit-any)\(/.test(s); k++) s = s.replace(/:(?:not|is|where|matches|-webkit-any)\((?:[^()]|\([^()]*\))*\)/g, '');
  return [...s.matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]);
}
// A class prefix is one that ends in a dash or underscore (c-, cu-g-) or runs four letters or more:
// shorter ones are the minified page's own variable names in front of a template's \${ (f\${, d\${).
const classPrefix = (p) => /[-_]$/.test(p) ? p.length >= 2 : p.length >= 4;
function classParts(text) {
  const words = new Set(text.match(/-?[A-Za-z_][\w-]*/g) || []);
  const prefixes = new Set(), suffixes = new Set();
  for (const m of text.matchAll(/(-?[A-Za-z_][\w-]*)\$\{/g)) if (classPrefix(m[1])) prefixes.add(m[1]); // `bdg-m c-${colour}`
  for (const m of text.matchAll(/(-?[A-Za-z_][\w-]*)(['"`])\s*\+/g)) if (classPrefix(m[1])) prefixes.add(m[1]); // 'cu-g-'+g
  for (const m of text.matchAll(/\}(-?[\w-]+)/g)) suffixes.add(m[1]); // `${state}-chip`
  for (const m of text.matchAll(/\+\s*(['"`])(-?[\w-]+)/g)) suffixes.add(m[2]); // x+'-chip'
  return { words, prefixes: [...prefixes], suffixes: [...suffixes] };
}
function classOnPage(parts, n) {
  if (parts.words.has(n)) return true;
  if (parts.prefixes.some((p) => n.length > p.length && n.startsWith(p))) return true;
  if (parts.suffixes.some((x) => n.length > x.length && n.endsWith(x) && parts.words.has(n.slice(0, -x.length)))) return true;
  return false;
}
/**
 * @param css styles.css as written
 * @param customerText everything a customer's page carries (index.html and app.js)
 * @param staffText staff.js
 * @param scope classes to treat as staff-only however the page names them (STAFF_SCOPE)
 * @returns {{ css: string, kept: number, dropped: number, droppedBytes: number, droppedSelectors: string[] }}
 */
// Classes the customer's page does write, but only once staff.js and styles.css are there: showView
// puts view-staff on <body> in the staff view, which is entered through goStaff (staff code) or by
// the boot after it has awaited _loadStaff.
export const STAFF_SCOPE = new Set(['view-staff']);
/** The test customerCss puts to a selector: true when only the staff screens can match it (scripts/check-staff-css.mjs uses it too). */
export function staffSelTest(customerText, staffText, scope = STAFF_SCOPE) {
  const cust = classParts(customerText), staffWords = new Set(staffText.match(/-?[A-Za-z_][\w-]*/g) || []);
  const staffOnly = (n) => scope.has(n) || (staffWords.has(n) && !classOnPage(cust, n));
  return (sel) => requiredNames(sel).some(staffOnly);
}
export function customerCss(css, customerText, staffText, scope = STAFF_SCOPE) {
  const staffSel = staffSelTest(customerText, staffText, scope);
  let kept = 0, dropped = 0, droppedBytes = 0;
  const droppedSelectors = [];
  const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
  function filter(text) {
    let out = '';
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule') {
        const sels = splitSelectors(t.prelude);
        if (sels.every(staffSel)) { dropped++; droppedBytes += t.text.length; droppedSelectors.push(...sels); continue; }
        kept++; out += t.text;
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) {
        const inner = filter(t.body);
        if (!inner.trim() || /^\s*(?:\/\*[\s\S]*?\*\/\s*)*$/.test(inner)) continue; // nothing left inside
        out += t.open + inner + '}';
      } else out += t.text;
    }
    return out;
  }
  return { css: filter(css), kept, dropped, droppedBytes, droppedSelectors };
}

// A phone has no pointer to rest on anything: a tap leaves :hover stuck on the button until the next tap
// elsewhere, so a pressed card stays tinted and a lifted button stays lifted (2026-10-10, the "less AIsh"
// pass). Every rider rule written with :hover is moved under @media (hover:hover) and (pointer:fine) as
// app.css is built; the source keeps writing :hover as it always has. A selector list that mixes hover and
// non-hover selectors is split, so the non-hover half still applies everywhere.
export const HOVER_MEDIA = '@media (hover:hover) and (pointer:fine)';
export function gateHover(css) {
  const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
  let gated = 0;
  function walk(text) {
    let out = '';
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule' && /:hover\b/.test(t.prelude)) {
        const sels = splitSelectors(t.prelude), hov = sels.filter((x) => /:hover\b/.test(x)), rest = sels.filter((x) => !/:hover\b/.test(x));
        if (rest.length) out += `${rest.join(',')}{${t.body}}`;
        out += `${HOVER_MEDIA}{${hov.join(',')}{${t.body}}}`; gated++;
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude) && !t.prelude.includes('hover:hover')) {
        out += t.open + walk(t.body) + '}';
      } else out += t.text;
    }
    return out;
  }
  return { css: walk(css), gated };
}

// ── The staff half in parts (2026-10-01) ────────────────────────────────────────────────────────
// A booth tablet parsed all of staff.js (297 KB gzipped) before it could draw the Bookings screen,
// though about half of it is sections the desk does not open at boot: Analytics, Community, the
// inventory and the bikes, the till, the website editor... Each section's renderer is cut here the
// way the customer half is cut from the staff half: what is reachable from it and from nothing else
// goes to staff-parts/<name>.js, and staff.js keeps a stand-in that fetches the part and runs the
// real function. A statement two parts share goes back to staff.js (and with it, until nothing
// changes, whatever it reaches), so staff.js never calls into a part except through a stand-in.
// Every part is fetched as soon as the desk has painted, so a section is there before it is opened.
// Customers (its own section since 2026-10-07) is drawn by Community's code, so both are one part; Badge requests (its own
// section since 2026-11-08) gives and reads the badges with Community's badge code, so it is in that part too. _bdgStrips (2026-10-09):
// an account's badges in the history window and the editor, which are core, drawn by the badges code Community holds.
export const STAFF_PARTS = {
  analytics: ['renderAnalytics'], community: ['renderCommunity', 'renderCustomers', '_ahActShow', '_bdgStrips', '_bqLoad', '_n6qTlShow', '_n6pAhLoad', 'renderBadgeRequests'], bikes: ['renderBikes'], cashier: ['renderCashier', '_eonOpen', '_ctBook', '_ctBooked'],
  catalog: ['renderCatalog', '_catUploadImage', '_catStorageRemove', '_catUploadToast'], inventory: ['renderInventory', '_invMove', '_invSetCount'], website: ['renderWebsite', '_webLoad', '_webRestore'], history: ['renderHistory'],
  wallet: ['_cwOpen', '_cwDeskPay', '_cwDeskRefund'], // 2026-11-02: an account's wallet, and the desk paying from it or refunding into it
  workshop: ['renderWorkshop'], ambassadors: ['renderAmbassadors'], messages: ['renderMessages'],
  volunteers: ['renderVolunteers', '_vsfMount', '_vsfSave', '_vsfCheck', '_cfVolMount', '_vaAppsView'], // 2026-12-17: People > Applications > Volunteers (the list in place; People draws it through _pplPartHtml); 2026-11-05: the section, the switch in the session form, the hours in the account editor; 2026-11-11: the switch's check before a session form writes
  vendors: ['renderVendors'], // 2026-10-03: Vendors, admins only
  sessions: ['renderSessions'], // 2026-11-06: the Sessions section (its own since then), admins only; its forms, figures, table and Customize
  // 2026-11-10 (s10, item 10): cashier's _ctBook/_ctBooked, the till's receipt write, which the lockers part's Hand the keys sheet
  // (moved out of the core then, a stand-in left for a QR read and _lkRepaint) books a desk-paid locker through
  lockers: ['renderLockers', '_lkEdOpen', '_lkAssignOpen', '_lkAsRepaint', '_lkAsTag', '_lkHandOpen', '_lkHandDraw', '_lkItemOpen'], // 2026-11-09: the Lockers section (the board, reservations, units, history); the sheet, the check-in line and tag taps stay in the core; 2026-11-10: a reservation's edit dialog (refund, on the house, WhatsApp), which the core's sheet opens; 2026-11-10: Assign a locker (a booking's menu), with what the core tells it - a read landed, a tag tapped while it is open
  ask: ['renderAsk'], // 2026-11-13: Ask (/ask) - the pages, a page's setup, answers and results; the rail's number stays in the core
  chat: ['renderChat'], // 2026-11-20: Chat (/chat) - the Community chat's staff page: the room live, edit, delete, keep, mute, the team's box; the rail's number stays in the core
  ridecodes: ['_satcOpen'], // 2026-12-24: Edit codes - the Ride codes dialog of a Saturday ride (the list and this ride's own settings, a code's price, tag and when it closes), which only an admin or a manager opens; the panel and the codes' names stay in the core
  codeacc: ['_scbOpen'], // 2026-12-09: Accounts by ride code - a report builder over every Saturday ride's ride-code bookings and their accounts (the Ride codes panel, Reports)
  bikeprice: ['_bprOpen'], // 2026-12-03: Bike types and prices - every session's bike types, sizes and prices (Reports card, Sessions head)
  satride: ['renderSatRide', '_sr3kWalkOpen'], // 2026-12-13: the ride's own walk-in, from Bookings too; 2026-12-12: the Saturday ride (/saturday-ride) - the ride's own section: requests, the list, the morning's check-in, the results; every write is the desk's own
  surveys: ['renderSurveys'], // 2026-12-08: Surveys (/surveys) - the list, the editor (questions, texts, settings, the phone preview), the results and their exports
  merch: ['renderMerch', '_mrbOpen', '_mrlGo'], // 2026-12-03: the merch report builder, from a Reports card too; 2026-12-02: Merch (/merch-orders) - the MMC x KAUST collection's orders (proof, approve, reject, handed over), stock and settings; the rail's number stays in the core
  custombike: ['renderCustomBikes'], // 2026-12-01: Custom bikes (/custom-bikes) - the website's custom bike requests: the list, a request's two orders, its status and note, the copied sheets; the rail's number stays in the core
  care: ['renderCare'], // 2026-12-03: Care (/care) - low ratings as cases: the list, a case's pop-up (contact, cause, owner, note, promise, reply, make it right), the recovery message's built-in words, the weekly review and first-timers tabs' host, the feedback QR and Care settings; the rail's number, the bell and the roster's marks stay in the core
  cx: ['_sftRender', '_cxReviewRender', '_nrcMount', '_nrcBell'], // 2026-12-03 (Care, builder B): the Care section's First-timers (S06) and Weekly review (S10) tabs, the night report card on Sessions and the close-out's summary (S07) and its bell line; Analytics > Customer experience is in the analytics part, Check before next ride in workshop
  forgotpw: ['renderForgotPw', '_fpwAsk'], // 2026-12-11: Forgot password (/forgot-password) - the search box, the accounts found and New password; _fpwOk (who may open it) stays in the core
  safety: ['renderSafety'], // 2026-11-21: Safety feedback (/safety) - the list, its trends, the status, note and reply; the rail's number and the bell line stay in the core
  testimonials: ['renderTestimonials'], // 2026-11-18: Testimonials (/testimonials) - the list, its actions, the switch and Add testimonial; the rail's number stays in the core
  market: ['renderMarket'], // 2026-11-20: the Marketplace (/marketplace) - listings, held, reports and sellers (MK-S1), shops, our listings, commission, settings and categories (MK-S2); the probe and the rail's number stay in the core
  store: ['renderStore', 'renderPayments', '_payRfOpen', '_stoScanOpen'], // 2026-11-10: the Store (orders, products) and Payments (online payments, refunds owed, settings) sections, and the refund dialog a booking's pay menu opens; 2026-11-18: a store order's pickup pass scanned at the desk (_stoScanOpen); the rail's probe and counts stay in the core
  sela: ['printSelaReport', 'exportSelaXlsx'], // 2026-10-08: Run for Her's report for Sela (print + .xlsx), read at each tap
  events: ['_evxOpen', '_bstOpen', '_bstOff'], // 2026-12-30: a race's or a trip's own window (At a glance, Plan, Villas) and the switch that stops new bookings; the Dashboard's cards of them are Settings' (events-dash.js)
  mcard: ['_mcvOpen', '_mcvReturn'], // 2027-01-01: a member card scanned - the account behind it on one page; _mcScan, which asks for it, stays in the core
  water: ['_wtrOpen', '_wtrReport'], // 2027-01-01: a session's water - the pop-up (lines, presets, brands) and Reports > Water by session; the button, the forms' group and what carries it to a copy stay out
  bkdet: ['_bdxOpen'], // 2026-12-30: Booking details - every detail a booking holds, on every kind of session and in every state
  vlap: ['_vlStaffOpen', '_vlAthleteEdit', '_vlPairOpen', '_vkRegOpen', '_vlCfgOpen', 'printKaminReport', 'exportKaminXlsx', '_vrbOpen', '_prbOpen', 'printVlReceipts'], // 2026-10-17: Victory Lap - athletes and teams, an athlete's race, pairing, the race's settings, the report for Kamin Sports; 2026-10-23: the report builder, and the partner (Defe) report builder beside it, which shares its workbook writer
  // _ahActShow (community): a customer's own activity in their profile; imports: partner companies' employee lists (2026-10-09)
  imports: ['openRosterImport'],
  practice: ['_prcOpen'], // 2026-12-30: the practice desk, invented riders in the page's memory; fetched when somebody opens it
  ops: ['_opsLoad'], // 2026-12-31: the admins' Behind the site card, Settings > Errors and > Renewals, and their bell lines; reached by built names (_opsW, _ntOffice)
  access: ['_mfaGate', '_mfaCard', '_acsRule', '_ahSeenShow', '_dvCard', '_dvPerson', '_dvRider', '_rauOpen', '_pdrFill'], // 2026-12-26: the second step at sign-in (the code, its set-up, Settings' switch and the admins' rule) and an account's Seen by; what decides whether a sign-in owes it (_mfaOwes) stays out
  team: ['renderTeam', '_ptcOpen', '_ibgOpen', '_acsGo', '_tmResetPwd'], settings: ['renderSettings', '_gsOpen', 'renderDashboard', '_waLog', '_pckOpen', '_msfOpen', '_nwsOpen'], // 2026-12-24: + the work check-in's pop-up (a part-timer's or a volunteer's own; the bar's button and the state stay in the core). 2026-10-02: the account's Settings page, and Team with it, out of the desk's core; 2026-11-08: the part-timers' hours asked at a JCC or Petromin close-out; 2026-11-10 (staff round s10): the Ctrl K bar and the Dashboard ride in Settings' part, which every account fetches (Settings is always open): out of the desk's core without a file of their own; 2026-11-11 (s10b, extras): _waLog, the WhatsApp line in the shared log a wa.me tap writes (the core's _waTap hears every tap), and the search operators' parser (_sqParse, which the core's matchers ask for by a built name)
  nights: ['_ncsPaint', '_ncsMount', '_slkPaint'], // 2026-12-31: Analytics > What each night left and > Where new riders come from, and the Costs box of a session; admins only, fetched when one is opened
  // 2026-10-09: the fleet's condition (the check after a return, incidents, the maintenance log and its report)
  fleet: ['_bpFleetFill', '_fleetAfterReturn', '_bkCheckClear', '_fleetReport', '_retPhotoPick'],
  // 2026-10-09: the audit trail, void/refund reasons, the till, the exceptions and Team reports
  // (with the Action Log, which shares the account names and the record links with them)
  money: ['renderMoneyView', 'openAuditPanel', 'recordDrawerCount', 'renderTeamReport', '_askMoneyReason', 'renderLogs',
    '_dmoLoad', '_dmoRfOpen', '_dmoRfInto', '_dmoRefAsk', '_dmoRefPut', '_dmoTwins', '_dmoAcOpen', '_dmoPcOpen'], // 2026-12-30: refunds handed back, transfers' references, companies' bills (money-4.js)
  // 2026-10-09 (round 2): the desk note's editor, My shift, joining and leaving a party; 2026-11-10 (s10, D2): Check in all paid
// 2026-11-11 (s10 second batch, D10): the night checklists (_ckOpen: the opening and close-night lists, the Dashboard's prompt and
// Settings' editor by a built name through _s10W, another desk's tick through setupRefRealtime)
// 2026-11-10 (staff round s10): the night's Close out (its dialog and its one-call write, staff_close_out) and the menu's
// No-show question, out of the desk's core, which the round's bulk writes had taken to its budget
// 2026-11-18: the check-in drawer's Last ride (_lfbBox) and the ⋯ menu's Book next week (_bnwItem) are drawn here and named by the
// core through _s10W (built names; _sntLoad names them so they ride in this part); _bnwOpen and the rest are reached from them
// 2026-11-19: the rider's note for the desk, in the check-in drawer (_dntCi, as _lfbBox) and the roster mark's pop-up (_dntOpen)
  desk: ['renderCollect', '_tvOpen', '_deskNoteEdit', '_myShiftOpen', '_partyJoin', '_dupOpen', '_partyLeave', '_n6cPrepOpen', '_n6cFtOpen', '_tcOpen', 'closeOutSession', 'confirmNoShow', '_ciAllPaid', '_sntLoad', '_sntOpen', '_incLoad', '_incOpen', '_incOpenS', '_outPick', '_outSend', '_retOutLoad', '_incHist', '_ckOpen', '_ongOpen',
    '_wvcOpen', '_crwLoad', '_crwOpen', '_hlpOpen', '_hlpSeen', '_bmvOpen', '_qclCall', '_qclNext', '_qclOpen', '_qclScreen', '_qclRx', '_lnfOpen', '_nwxBoot', '_dntOpen', '_nsrOpen', '_nlOpen'], // 2026-11-18: Tonight's crew (its read and pop-up) and Call for help (the caller's pop-up, and the other devices' call from a presence sync, which the core's _hlpSync hands over only when a call or an answer is in it); 2026-11-07: the bike prep sheet and the first-timers to follow up; 2026-11-10: Booking card (a booking's ticket as its rider sees it, and its picture); 2026-11-10 (round s10): the handover notes' read and pop-up, Record incident, History > Incidents
  // 2026-12-22 (sc L03): Release no-shows, the dialog tonight's Bookings opens (_nsrOpen); its button stays in the core
// 2026-10-10: the desk outbox's store (IndexedDB), its replay and the unsynced list (the list, the overlay and the chip stay in the core)
  deskq: ['_dqEnqueue', '_dqFlush', '_dqBoot', '_dqOpen'],
  // 2026-10-09: the self-service kiosk (a desk tablet in kiosk mode), and the deposit ledger's writes and settle dialog
  kiosk: ['_kioskOpen'], deposits: ['_depTake', '_depSettle', '_depSettleOpen'],
  // 2026-10-09 (R7): ride reminders on WhatsApp and who a freed waitlist place goes to (staff pick or a timed offer)
  // 2026-11-04: and telling the riders a freed place went to (its list and row chip stay in the core; its words in all ten languages here)
  remind: ['openRemindSheet', 'openWlOffers', '_ptOpen', '_remMsgOpen', '_remOutOpen'],
  // 2026-11-16: the week's WhatsApp announcement and each session's (the dialog from the Bookings week's head, the types' built-in
  // texts in English and Arabic, which the templates editor asks for through _annDef)
  announce: ['_annOpen', '_annDef', '_ivtOpen', '_annQuick'], // 2026-11-19: + Invite to a session (a booking's ⋯ menu, an account window), with its ready message
  // 2026-11-11 (staff round s10, item 47): People's rarely opened views, out of the community part, each set fetched the
  // first time one of its views is opened (STAFF_PART_TABS: none), and inside community (STAFF_PART_UP): Applications
  // (community and learning to ride) in one; in the other Recognition (badges, titles, the members' page), Birthdays (and
  // its printed week), Referrals, Tags, Duplicates, the customers' activity log, the account report (its builder and the
  // default print) and the actions on a group of accounts (openSegmentActions, from the selection and the report).
  peopleapps: ['_commApplications', '_learnApplications', '_commMentors', '_bkaOpen'], // + People > Mentorship (2026-11-13); + a booking's rider's applications, from its ⋯ menu (2026-12-05)
  peoplemore: ['_bwkOpen', '_commBadges', '_commTitles', '_commActivities', '_commBirthdays', '_refRpHtml', '_commTags', '_commDuplicates',
    'renderCustActivity', 'showAccountReportOptions', 'printDefaultAccountReport', 'openSegmentActions',
    '_commCompanies', '_pplNat', '_commTidy', '_commSugTags'], // 2026-12-08: + People > Suggested tags. 2026-12-06: + People > Tidy answers. 2026-11-25: + People > New nationalities (its list, Invite and the rest). 2026-11-13 (F26): Recognition > Company challenges (the list, a challenge's dialog, who joined)
  // 2026-11-11 (item 47): a session's report - its options dialog and the sheets it prints or saves (the report, its CSV, the
  // breakfast report, the Saturday roster) - out of the desk's core: ~9 KB gzipped no desk parsed before its first paint.
  // The day sheet and the close-out stay in the core.
  sessreport: ['showPrintReportOptions', '_satcRepOpen'], // 2026-12-08: + a Saturday ride's Riders by code report (the Ride codes panel, Reports)
  // 2026-11-13 (the reports rework): the report viewer (S1) - a report on a sheet over the site, its number, Excel, CSV and PDF -
  // fetched the first time a report opens; _reportShell and _openReport stay in the core with the sections that call them.
  reports: ['_rxView', 'renderReports'],
  // 2026-11-11 (staff round s10, D11): the Door role's locked scan screen (a Door account signs in to it; nobody else fetches it)
  door: ['_doorEnter', '_doorPaint', '_doorScanned'],
  // 2026-12-24: the Bike crew role's locked bike screen (Hand-over, Prep, Fleet; migration 20261224150000): a Bike crew account
  // signs in to it; nobody else fetches it
  bikecrew: ['_bcwEnter', '_bcwShow', '_bcwScanned'], // _bcwLay, _bcwSynced and _bcwErr are called by the desk outbox through built names
  // 2026-12-22 (scanning and check-in round, L02/M04): Check this phone (Settings > This device, the opening checklist) and a
  // ride's desk report (Reports); the way-in marks and the failed-scan log they read stay in the core with the scanner
  measure: ['_scmChkOpen', '_scmRepOpen'],
};
// ── Parts inside a part (2026-11-11, staff round s10 item 47) ─────────────────────────────────────
// People's code was a quarter of every part (community: 474 KB raw, 135 KB gzipped), all of it fetched to
// open the Accounts list. Its rarely opened views are parts of their own now, each fetched the first time
// it is opened. A part named here only ever runs after its parent part: its loader fetches the parent
// first (_loadStaffPart), so what the child and its parent both reach - or two children of one parent -
// stays in the PARENT instead of going back to the core (cut as plain parts, the views shared some 36 KB
// gzipped of helpers with Accounts, and the core would have grown by that). One level only.
// The view renderers People calls for their markup are entry points like any other: until the part has
// come their stand-in answers a promise, so _renderPeople draws a short loading line (_pplPartHtml) and
// paints again once it has come.
export const STAFF_PART_UP = {
  peopleapps: 'community', peoplemore: 'community',
};
// The parent's own family name: a part, or the part it lives inside.
const famOf = (up) => (p) => up[p] || p;
function refsOf(code) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  const decl = new Map(); const stmts = [];
  ast.body.forEach((node, idx) => {
    let names = [];
    if (node.type === 'FunctionDeclaration') names = [node.id.name];
    else if (node.type === 'VariableDeclaration') names = node.declarations.flatMap((d) => (d.id.type === 'Identifier' ? [d.id.name] : []));
    const st = { idx, node, names, refs: new Set() };
    stmts.push(st); for (const n of names) decl.set(n, st);
  });
  const top = new Set(decl.keys());
  const words = (t, out) => { for (const w of t.match(WORD) || []) if (top.has(w)) out.add(w); };
  function walk(node, parent, key, out) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'Identifier') {
      const isProp = parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed)
        || (parent.type === 'Property' && key === 'key' && !parent.computed && !parent.shorthand) || (parent.type === 'MethodDefinition' && key === 'key'));
      if (!isProp && top.has(node.name)) out.add(node.name);
      return;
    }
    if (node.type === 'Literal' && typeof node.value === 'string') { words(node.value, out); return; }
    if (node.type === 'TemplateElement') { words(node.value.cooked || node.value.raw || '', out); return; }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'loc') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, node, k, out));
      else if (v && typeof v.type === 'string') walk(v, node, k, out);
    }
  }
  for (const st of stmts) walk(st.node, null, null, st.refs);
  return { stmts, decl };
}
/**
 * @param code the staff half's source (before minifying)
 * @returns {{ core: string, parts: Record<string,string>, report: Record<string, number> }}
 */
export function splitSections(code, parts = STAFF_PARTS, roots = STAFF_ENTRY, up = STAFF_PART_UP, opts = {}) {
  const { stmts, decl } = refsOf(code);
  for (const [c, p] of Object.entries(up)) {
    if (!parts[c] || !parts[p]) throw new Error(`split-staff: STAFF_PART_UP names ${parts[c] ? p : c}, which is not a staff part`);
    if (up[p]) throw new Error(`split-staff: staff part ${p} is inside ${up[p]} and cannot hold ${c}: one level only`);
  }
  const fam = famOf(up);
  const entries = new Map();
  for (const [p, fns] of Object.entries(parts)) for (const f of fns) {
    const st = decl.get(f);
    if (!st) throw new Error(`split-staff: staff part ${p} names ${f}, which is not in the staff half`);
    if (st.node.type !== 'FunctionDeclaration') throw new Error(`split-staff: ${f} must be a plain function declaration to start a staff part`);
    entries.set(f, p);
  }
  const reach = (from, core, cut) => {
    const seen = new Set(); const q = [];
    const add = (n) => { if (cut.has(n)) return; const st = decl.get(n); if (st && !seen.has(st) && !(core && core.has(st))) { seen.add(st); q.push(st); } };
    from.forEach(add);
    while (q.length) { const st = q.pop(); for (const r of st.refs) add(r); }
    return seen;
  };
  const boot = stmts.filter((st) => st.node.type !== 'FunctionDeclaration'
    && !(st.node.type === 'VariableDeclaration' && st.node.declarations.every((d) => !d.init || PURE.has(d.init.type))));
  const allEntries = new Set(entries.keys());
  // What the desk reaches without opening a section: the ways in from the customer half (less the
  // sections' own renderers) and every statement that runs when the file loads.
  // A load-time statement with no name (addEventListener(...), an if, a try) is followed through what it names, as
  // splitStaff does: otherwise a helper only it and one part reach went to that part, and the boot threw (full review 2026-12-22).
  let coreRoots = [...roots.filter((n) => decl.has(n) && !allEntries.has(n)), ...boot.flatMap((st) => [...st.names, ...st.refs])];
  let core = reach(coreRoots, null, allEntries);
  boot.forEach((st) => core.add(st));
  let own = {};
  for (let round = 0; round < 50; round++) {
    own = {};
    const by = new Map();
    for (const [p, fns] of Object.entries(parts)) {
      own[p] = reach(fns, core, new Set([...allEntries].filter((f) => entries.get(f) !== p)));
      for (const st of own[p]) (by.get(st) || by.set(st, new Set()).get(st)).add(p);
    }
    // What a part and the parts inside it reach (or two parts inside one) goes to that part: they run only after it.
    for (const [st, ps] of by) {
      if (ps.size < 2) continue;
      const fs = new Set([...ps].map(fam));
      if (fs.size !== 1) continue;
      const f = [...fs][0];
      for (const p of ps) own[p].delete(st);
      own[f].add(st); by.set(st, new Set([f]));
    }
    const count = new Map([...by].map(([st, ps]) => [st, ps.size]));
    // A statement nothing reaches by name (a bell kind the desk calls through a list of names, as
    // _r7Bell -> _remDue) stays in the core, so whatever it calls must be there too: _remTargets went to
    // the reminders part and every bell paint threw "_remTargets is not defined" (2026-10-14).
    const owned = new Set(Object.values(own).flatMap((s) => [...s]));
    const orphans = stmts.filter((st) => !core.has(st) && !owned.has(st));
    const pulled = reach(orphans.flatMap((st) => [...st.names, ...st.refs]), core, allEntries);
    const shared = [...count].filter(([, c]) => c > 1).map(([st]) => st).concat([...pulled].filter((st) => owned.has(st)));
    orphans.forEach((st) => core.add(st));
    if (!shared.length) break;
    // shared statements join the core, with everything they reach that is not a section's way in
    const more = reach(shared.flatMap((st) => st.names), core, allEntries);
    shared.forEach((st) => core.add(st)); more.forEach((st) => core.add(st));
  }
  const inPart = new Map();
  for (const [p, set] of Object.entries(own)) for (const st of set) inPart.set(st, p);
  // The core must never name what only a part declares (other than a part's way in, which has a stand-in).
  const stray = [];
  for (const st of core) for (const r of st.refs) { const d = decl.get(r); if (d && inPart.has(d) && !allEntries.has(r)) stray.push(`${r} (part ${inPart.get(d)})`); }
  if (stray.length) throw new Error(`split-staff: the core names ${[...new Set(stray)].join(', ')}, which only a part declares`);
  const text = (arr) => arr.map((st) => code.slice(st.node.start, st.node.end)).join('\n');
  // Same guard as the customer stubs: a part that loaded without f (an older core fetching a newer
  // part after a deploy) must not leave the stub calling itself forever (bug hunt 2026-10-28).
  // and, as there, each stand-in knows itself by _stubP, so a kept reference called after its part arrived hands over (2026-11-10)
  // One body for every stand-in, _partGo, which reads the name off window (a script's top-level function is a property of
  // it): the ~100 stand-ins each wrote that body out, 2.5 KB gzipped of the desk's core (2026-11-11, item 47).
  const stubs = `function _partGo(f,p,a){const m=_stubP[f];if(window[f]!==m)return window[f](...a);return _loadStaffPart(p).then(()=>{if(window[f]===m)throw new Error(f+' missing from staff part '+p+' - reload the page');return window[f](...a);});}\n`
    + [...entries].map(([f, p]) => `function ${f}(...a){return _partGo(${JSON.stringify(f)},${JSON.stringify(p)},a);}`).join('\n')
    + `\nvar _stubP={${[...entries].map(([f]) => `${f}:${f}`).join(',')}};`;
  const loader = `
// ── The staff half's parts (generated by scripts/split-staff.mjs; do not edit here) ──────────────
// A section's code is in staff-parts/<name>.js; the stand-ins below fetch it and run the real function,
// whose declaration replaces the stand-in. Once the desk has painted, the parts this account can open
// are fetched (_staffPartWanted, 2026-10-09: a desk account no longer runs Analytics, the website
// editor or Vendors on every boot); any other part comes the first time something asks for it.
// A part's strings in the language on screen come with it (lang/staff-<part>-<code>.json; English
// rides inside the part).
var STAFF_PARTS_V={}; // the build stamps {name:contentHash}
var STAFF_PART_LANG_V={}; // the build stamps {name:{code:contentHash}}
var STAFF_PART_UP=${JSON.stringify(Object.fromEntries(Object.entries(up).filter(([c]) => parts[c])))}; // a part inside another: {part:theOther} (STAFF_PART_UP in scripts/split-staff.mjs)
var _staffPartP={},_staffPartsAll=null,_staffPartsDone=false,_staffPartsIdle=false,_partLangP={},_partLangGot={};
// Never rejects: a pack that did not arrive leaves t() answering in English, as the core's packs do.
function _loadPartLang(n,c){
  const v=STAFF_PART_LANG_V[n]&&STAFF_PART_LANG_V[n][c];
  if(!c||c==='en'||!v||_partLangGot[n+':'+c])return Promise.resolve();
  const k=n+':'+c;
  if(!_partLangP[k])_partLangP[k]=fetch('/lang/staff-'+n+'-'+c+'.json?v='+v).then(r=>r.ok?r.json():null).then(d=>{if(d&&typeof d==='object'){LANG_STAFF[c]=Object.assign(LANG_STAFF[c]||{},d);_partLangGot[k]=true;}delete _partLangP[k];}).catch(()=>{delete _partLangP[k];});
  return _partLangP[k];
}
// The strings of every part already asked for, in language c (a language chosen after they came).
function _loadPartLangs(c){return Promise.all(Object.keys(_staffPartP).map(n=>_loadPartLang(n,c)));}
function _partLangsReady(c){return Object.keys(_staffPartP).every(n=>!c||c==='en'||!(STAFF_PART_LANG_V[n]&&STAFF_PART_LANG_V[n][c])||!!_partLangGot[n+':'+c]);}
function _loadStaffPart(n){
  if(_staffPartP[n])return _staffPartP[n];
  // A part inside another (STAFF_PART_UP, 2026-11-11) runs after it: the other comes first, and a failed one lets a later call try again.
  const up=STAFF_PART_UP[n];
  const code=(up?_loadStaffPart(up):Promise.resolve()).then(()=>new Promise((res,rej)=>{
    const s=document.createElement('script');let done=false;
    const fail=why=>{if(done)return;done=true;delete _staffPartP[n];try{s.remove();}catch(e){}rej(new Error(why));};
    const tm=_awake30(()=>fail('staff part '+n+' did not load in 30 s'));
    s.src='/staff-parts/'+n+'.js?v='+STAFF_PARTS_V[n];s.onload=()=>{if(done){_staffPartP[n]=_loadPartLang(n,_staffLangCode());return;}done=true;clearInterval(tm);res();};s.onerror=()=>{clearInterval(tm);fail('staff part '+n+' did not load');};
    document.head.appendChild(s);
  }),e=>{delete _staffPartP[n];throw e;});
  _staffPartP[n]=Promise.all([code,_loadPartLang(n,_staffLangCode())]).then(()=>{});
  return _staffPartP[n];
}
function _loadStaffParts(){
  if(_staffPartsAll)return _staffPartsAll;
  _staffPartsAll=Promise.all(Object.keys(STAFF_PARTS_V).map(_loadStaffPart)).then(()=>{_staffPartsDone=true;},e=>{_staffPartsAll=null;throw e;});
  return _staffPartsAll;
}
// The parts this account can open (the app's _staffPartWanted; every part where it is missing).
function _loadStaffPartsWanted(){
  if(_staffPartsDone)return Promise.resolve();
  const want=Object.keys(STAFF_PARTS_V).filter(n=>{try{return typeof _staffPartWanted!=='function'||_staffPartWanted(n);}catch(e){return true;}});
  return Promise.all(want.map(n=>_loadStaffPart(n).catch(()=>{}))).then(()=>{if(Object.keys(STAFF_PARTS_V).every(n=>_staffPartP[n]))return _loadStaffParts();});
}
function _staffPartsReady(){return _staffPartsDone;}
try{(window.requestIdleCallback||(f=>setTimeout(f,1200)))(()=>{_staffPartsIdle=true;_loadStaffPartsWanted().catch(()=>{});},{timeout:3000});}catch(e){}
${stubs}
`;
  const coreStmts = stmts.filter((st) => !inPart.has(st));
  const head = code.match(/^(\/\/[^\n]*\n)?/)[0];
  // opts.loader (the rider parts, 2026-12-08): the caller writes the stand-ins and the loader from the ways in.
  const out = { core: head + (opts.loader ? opts.loader(entries) : loader) + '\n' + text(coreStmts) + '\n', parts: {}, report: { core: coreStmts.length } };
  for (const p of Object.keys(parts)) {
    const list = stmts.filter((st) => inPart.get(st) === p);
    out.parts[p] = `// A part of the ${opts.what || 'staff half'} (${p}): generated by scripts/split-staff.mjs from app.src.html, never edited by hand.\n` + text(list) + '\n';
    out.report[p] = list.length;
  }
  return out;
}

// ── The rider parts (2026-12-08, UX round: "the first visit is heavy and getting heavier") ─────────
// Every one-off event's booking step, ticket block and skin rode in app.js and app.css, parsed on every
// cold start by riders who never open that event. The customer half is now cut the way the staff half
// is: an event's code goes to rider-parts/<name>.js, its skin (every rule that needs one of its `skin`
// classes on an element) to rider-parts/<name>.css, and its English words with the code; the other
// languages stay in lang/<code>.json. app.js keeps a stand-in for each way in:
//   html - a function the page calls WHILE IT DRAWS for a piece of markup. Until the part has come the
//          stand-in answers '' and the page is drawn again when it lands (_riderPartPaint, app.src.html).
//   run  - a function whose answer nobody reads at once (a Next button, a pop-up, an awaited save): the
//          stand-in fetches the part, then calls the real one, and answers that promise.
// A function the page asks for a VALUE while it draws or checks (a price, an "is it on") is neither: do
// not name it here. Whatever is not named, and whatever the core also reaches, simply stays in app.js,
// so a wrong guess costs bytes, never behaviour. A way in that the staff half, the page's markup or a
// hand-written side file names is left in app.js too (the build says which).
// `shared` names a `run` way in that a hand-written side file calls as well, for its effect alone (the module waits for the
// part itself, or does not mind when it opens). `words` are patterns of words the part takes though the core could build
// their names: every rider screen that says them is in the part, and the core's own reader answers '' without them.
// The service worker precaches every part (RIDER_PARTS in service-worker.js), so a flow or ticket that
// opened offline before still does. On a staff device the parts come with staff.js (_loadStaff), and
// the test suite's stubs ask for them before the boot goes on (window.__riderPartsNow).
export const RIDER_PARTS = {
  blood: { html: ['_bldPanelHtml', '_bldHeadHtml', '_bldTkHtml'], run: ['_bldNext', '_bldAgeModal'], skin: ['bld-skin'] }, // the blood donation day
  runher: { html: ['_runPanelHtml'], run: ['_runNext', '_runAgeModal'], skin: [] }, // Run for Her
  race: { html: ['_vlPanelHtml', '_arPanelHtml', '_arHeadHtml', '_vlReviewHtml', '_vlTkHtml', '_vlSideRows', '_vkGateHtml', '_vkTkHtml', '_vtBankHtml'], run: ['_vlStepNext', '_arStepNext', '_vlAgeModal', '_vlEditOpen', '_vlTeamsLoad', 'renderVtGate'], skin: ['ar-skin'] }, // Victory Lap and the Arena race, which shares its step
  ktri: { html: ['_ktPanelHtml', '_ktHeadHtml', '_ktSessCard', '_ktKnowHtml', '_ktRegNoHtml', '_defeHeadHtml', '_defeSessCard', '_defeRegHtml', '_defeRegNoHtml', '_defeKitHtml', '_buHeadHtml', '_buKitHtml', '_buRegPanelHtml', '_buRegNoHtml'], run: ['_ktNext', '_ktSaveRace', '_ktTeamAfter', '_defeRegSet', '_t1Info', '_buRegNext', '_buRegSave', 'renderRaceGate'], skin: ['ktri-skin', 't100-skin', 'bu-skin'] }, // the KAUST Triathlon and the Defe run, which share the race registration; the T100 race shares the triathlon's step (2026-12-09); the Riyadh Marathon Build Up Race, which asks the same question as a step (2026-12-24)
  ktbus: { html: ['_ktbPanelHtml', '_ktbGateStepHtml', '_ktbTkHtml', '_ktbOfferHtml', '_ktbSessCard'], run: ['_ktbNext', '_ktbBook'], skin: [] }, // the KAUST transport
  more: { html: ['_fhHeadHtml', '_fhSessCard', '_tpHeadHtml', '_tpSessCard', '_tpKnowHtml', '_ygHeadHtml', '_ygSessCard', '_ygKnowHtml'], run: ['_fhDropOpen', '_tpPayAsk'], skin: ['farm-skin', 'paint-skin', 'yoga-skin'] }, // the farm night, the tee painting workshop, yoga
  alula: { html: ['_alPanelHtml', '_alTkHtml', '_alRegNoHtml'], run: ['_alNext', '_alSave'], skin: ['alula-skin'] }, // the AlUla Trail Race Trip (2026-12-28): its distance step, its ticket block, the way to the race's page
  snd: { html: [], run: [], skin: ['snd96'] }, // the National Day ride: its skin only
  selfci: { html: [], run: ['_sr3mSelfOpen', '_satLink', '_btgLink', '_dkrLink'], skin: [] }, // the Saturday ride's self check-in: the camera, the position and the answer (sr3, 2026-12-13); and what a rider's camera opens besides its posters: a bike's own tag and the return desk's code (2026-12-30)
  place: { html: ['_plTicksHtml', '_ptRowHtml', '_brTkHtml', '_brgListHtml'], run: ['_plOpen', '_plKeep', '_saRead', 'downloadBookingICS', '_ormCal', '_dirPick'], skin: ['pl-pop', 'pl-ticks'] }, // not an event: the place's pop-up behind Directions and Map, its photo and what is there, and an iPhone's choice of Apple or Google Maps for the circuit (2026-12-30); what to bring on the ticket and in Details, and the bike set aside read again (2026-12-27); a booking's calendar entry (2026-12-30: every ticket has drawn this part before its Calendar can be tapped, and an iPhone takes the file only inside the tap)
  riders: { html: ['_rdRowsHtml', '_rvHtml'], run: ['showBikes', '_rdTilesPaint', '_rdNxPaint', '_svrKeep'], skin: [] }, // not an event: the riders step's rows, bike tiles and names to tap, and the bikes side by side (2026-12-25); and the last step's card, add-ons, locker and note; the next night with a type that says Waitlist (2026-12-30)
  ride: { html: ['_rideLineHtml', '_rdTopHtml', '_nrHtml'], run: [], skin: ['rd-ln', 'rd-more', 'rd-in', 'nr-l'] }, // not an event: a ride's two lines and More on its dates, and a new Saturday route's own line (2026-12-27)
  locked: { html: [], run: ['showCommMembersModal', '_lkMe', '_acbRun', '_tkGrow', '_stpMove', '_fbpOpen', '_accOutAll', '_wpDraw', '_wpAsk', '_a11yGo', '_a11yHeadFocus', 'showBloodInfo', 'showGroupInfo'], skin: ['lkr-box', 'tk-grow', 'tk-grow-el'] }, // not an event: a locked ride's pop-up, the newest badges on the Account card, Home's booking card growing into its ticket (2026-12-27), Add to Home Screen's pop-up and Log out of all devices (2026-12-25), the work points' card (2026-12-29), the keyboard's place on a new screen's heading (2026-12-31), an experience opening from Home as a step moves (2026-12-30), the blood drive's and a group's pop-up (2027-01-01)
  signin: { html: [], run: ['_lwSay', '_suInit', '_suHave', '_suPhone', '_slOpen', '_fgHrsPaint', '_suNext', 'doSignup'], skin: [] }, // not an event: why a sign-in was refused, Create account's checks and draft, and a one-use sign-in link (2026-12-27); when the Forgot password page's number is answered (2026-12-30); Continue on Create account's screens and the request itself (2026-12-30)
  waits: { html: ['_wtTkHtml', '_wtHereHtml', '_wtNoneRow', '_tyoHtml'], run: ['_wtPlaceOpen', '_wtAskRun', '_tyoEdit'], skin: [] }, // not an event: waiting for a place - You have a place, I would also take, I'm here, No place opened (2026-12-25)
  attend: { html: ['_cxOffHtml'], run: ['_stcNo', '_stcOpen', '_comePick', 'showCancelReasonModal', 'showRescheduleModal', '_cxBack', '_newsOpen', 'submitModifyBooking', '_tkHelpGo'], skin: [] }, // not an event: Can't come and Cancel (who of a party, move to another night), the choice after a yes, a cancel taken back, what changed on a ride, a booking's change being saved (2026-12-25); Help from a ticket's More, with the ride written in the message box (2026-12-30)
  arrive: { html: [], run: ['_harRow', '_mdGo', '_abfOpen', '_palOpen', '_atsOpen'], skin: ['har-list', 'har-pop', 'abf-list', 'ats-opts'] }, // not an event: Help when I arrive on Account > Riding, its ticks and the yes (2026-12-25); Account's Riders I book for and Text size pages (2026-12-30), and Friends (2026-12-31)
  mates: { html: [], run: ['_rktOpen', '_rktPlan', '_gvpOpen', '_gvpLook', '_wvlOpen'], skin: ['mt-pop', 'gvp-card'] }, // not an event: a rider's own ticket link and the plan for the group (2026-12-27)
  company: { html: [], run: ['_cpyOpen'], skin: ['cpy-box'] }, // not an event: a company's link and its organiser's count (2026-12-30)
  info: { html: ['_jccTkHtml'], run: ['showSessInfo', 'showEventInfo', '_infoPaint', 'showNutrition'], skin: [] }, // not an event: the Details and About pop-up with its facts and texts, and an add-on's nutrition label, fetched once Home or the booking page is quiet (_idleParts) (2026-12-25)
  badges: { html: [], run: ['_mrBadgeInfo', '_bdrOpen'], shared: ['_mrBadgeInfo'], words: [/^bdg?[A-Z0-9]\w*A$/], skin: [] }, // not an event: a badge's pop-up, and what each badge means (key+'A', read by _bdgAbout), fetched the same way (2026-12-25); and Request a badge's pop-up (2026-12-31)
  appfix: { html: [], run: ['_afxOpen'], skin: [] }, // not an event: an applicant's changes (/?appfix=, /?learnfix=), a page only a personal link opens (2026-12-25, 4 KB gzipped off every rider's page)
  wide: { html: [], run: ['_mr2Draw', '_mr2Pick', '_mr2Turn', '_mr2Phone'], skin: [] }, // not an event: Bookings on a computer, the list and the open ticket side by side (2026-12-25); _mr2On asks for it
  pops: { html: [], run: ['_mchPopShow', '_svyPopShow'], skin: [] }, // not an event: the collection's and a survey's pop-up, their markup and words, fetched by the one queue of pop-ups when one is due (2026-12-30; 'booked': when a survey's opens after a booking)
  rain: { html: ['_rainTk'], run: ['_rainDraw'], skin: [] }, // not an event: the rain warning staff put on a session (_rnwOpen, 2026-12-28): the band, the sign-in box's block and the booking cards', fetched the first time one is on (_rainSync)
  volun: { html: [], run: ['_avlDraw', '_avlHelp'], skin: ['avl', 'avl-t'] }, // not an event: Account's Volunteering page (2027-01-01), fetched when the page is opened
  mcard: { html: [], run: ['_mcdPaint', '_mcdAdd', '_mcdAsk'], skin: ['mcd-w'] }, // not an event: the member card at the top of Account (2027-01-01), kept by the service worker so it opens with no signal
  qrbig: { html: [], run: ['_qrOpen'], skin: [] }, // not an event: a QR code filling the screen (2027-01-01), fetched at the first tap on one and kept by the service worker for a venue with no signal
  goal: { html: [], run: ['_glDraw'], skin: ['gl-in', 'gl-pop'] }, // not an event: My goal on Stats, its card and its pop-up (2026-12-30), fetched when Stats is opened
  privacy: { html: [], run: ['showPrivacyNotice'], skin: [] }, // not an event: the privacy notice's text in English and Arabic (22 KB gzipped), read by the few who open it
};
/** The stand-ins and the loader the customer's core carries (splitSections' opts.loader). */
export function riderLoader(parts = RIDER_PARTS) {
  const kind = new Map();
  for (const c of Object.values(parts)) { for (const f of c.html) kind.set(f, 1); for (const f of c.run) kind.set(f, 0); }
  const skins = Object.entries(parts).flatMap(([p, c]) => c.skin.map((s) => [s, p]));
  return (entries) => `
// ── The rider parts (generated by scripts/split-staff.mjs, RIDER_PARTS; do not edit here) ─────────
// An event's step, ticket block and skin are in rider-parts/<name>.js and .css. The stand-ins below fetch
// the part: one the page draws with answers '' and has the page drawn again when the part lands, any
// other calls the real function then.
var RIDER_PARTS_V={}; // the build stamps {name:[hash of the .js or '', hash of the .css or '']}
var RIDER_SKINS=${JSON.stringify(skins)}; // [a class on <body>, the part whose stylesheet styles it]
var _rpP={},_rpGot={},_rpPaintQ=false,_rpErr={};
function _rpFile(k,mk){
  if(_rpGot[k])return Promise.resolve();
  if(!_rpP[k])_rpP[k]=new Promise((res,rej)=>{
    const el=mk();let done=false;
    const end=ok=>{if(ok)_rpGot[k]=true;if(done)return;done=true;clearInterval(tm);delete _rpP[k];if(ok)res();else{try{el.remove();}catch(e){}rej(new Error('rider part '+k+' did not load'));}};
    const tm=_awake30(()=>end(false));
    el.onload=()=>end(true);el.onerror=()=>end(false);
    document.head.appendChild(el);
  });
  return _rpP[k];
}
// Never fetched twice; a file that did not come is asked for again by the next call.
function _loadRiderPart(n){
  const v=RIDER_PARTS_V[n];
  if(!v)return Promise.reject(new Error('no rider part '+n));
  return Promise.all([
    v[0]?_rpFile(n+'.js',()=>{const s=document.createElement('script');s.src='/rider-parts/'+n+'.js?v='+v[0];return s;}):null,
    v[1]?_rpFile(n+'.css',()=>{const l=document.createElement('link');l.rel='stylesheet';l.href='/rider-parts/'+n+'.css?v='+v[1];return l;}).catch(()=>{}):null, // a stylesheet that did not come never holds back the code (the next call asks for it again)
  ]).then(()=>{});
}
function _loadRiderParts(){return Promise.all(Object.keys(RIDER_PARTS_V).map(_loadRiderPart)).then(()=>{});}
// A skin that is on <body> has its part on the way (called where the page sets the skins).
function _riderPartsSync(){try{const c=document.body.classList;for(const s of RIDER_SKINS)if(c.contains(s[0]))_loadRiderPart(s[1]).catch(()=>{});}catch(e){}}
// A drawn step whose part did not come: said once, and asked for again a little later (the page is drawn when it lands).
function _rpFail(p){
  if(_rpErr[p])return;_rpErr[p]=1;
  try{toast(t('errConnection'),'error');}catch(_){}
  setTimeout(()=>_loadRiderPart(p).then(()=>{delete _rpErr[p];_rpPaint();},()=>{delete _rpErr[p];}),3000);
}
function _rpPaint(){
  if(_rpPaintQ)return;_rpPaintQ=true;
  setTimeout(()=>{_rpPaintQ=false;try{if(typeof _riderPartPaint==='function')_riderPartPaint();}catch(e){}},0);
}
// f: the function, p: its part, a: the arguments, h: 1 when the page draws with its answer.
// A part that could not be fetched (no signal, and not in the worker's cache) says so where the rider tapped and
// answers nothing: the next tap asks again.
// A part that came without f (an older core and a newer part) must not have the page drawn for ever, nor the
// stand-in call itself: the drawing one answers '' and stops, the other says so.
function _rpGo(f,p,a,h){
  const m=_rpStub[f];
  if(window[f]!==m)return window[f](...a);
  if(h){if(!_rpGot[p+'.js'])_loadRiderPart(p).then(_rpPaint,()=>_rpFail(p));return'';}
  return _loadRiderPart(p).then(()=>{if(window[f]===m)throw new Error(f+' missing from rider part '+p+' - reload the page');return window[f](...a);},()=>{try{toast(t('errConnection'),'error');}catch(_){}});
}
${[...entries].map(([f, p]) => `function ${f}(...a){return _rpGo(${JSON.stringify(f)},${JSON.stringify(p)},a,${kind.get(f) ? 1 : 0});}`).join('\n')}
var _rpStub={${[...entries].map(([f]) => `${f}:${f}`).join(',')}};
`;
}
/** The names RIDER_PARTS gives splitSections: {part: [function, ...]}, less the ways in `taken` holds (named outside the customer's script). */
export function riderEntries(taken = new Set(), parts = RIDER_PARTS) {
  const out = {}, left = [];
  for (const [p, c] of Object.entries(parts)) {
    out[p] = [...c.html, ...c.run].filter((f) => { if (taken.has(f) && !(c.shared || []).includes(f)) { left.push(f); return false; } return true; });
  }
  return { parts: out, left };
}
/**
 * The skins leave the customer's stylesheet: a rule goes to a part when every one of its selectors needs an
 * element carrying one of that part's skin classes (body.bld-skin .x). Rules keep their order inside a part.
 * @returns {{ css: string, parts: Record<string,string>, moved: number }}
 */
export function riderSkinCss(css, parts = RIDER_PARTS) {
  const owner = new Map(Object.entries(parts).flatMap(([p, c]) => c.skin.map((s) => [s, p])));
  const out = Object.fromEntries(Object.keys(parts).map((p) => [p, '']));
  const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
  let moved = 0;
  const partOf = (sel) => { const ps = new Set(requiredNames(sel).filter((n) => owner.has(n)).map((n) => owner.get(n))); return ps.size === 1 ? [...ps][0] : null; };
  function filter(text, wrap) {
    let keep = '';
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule') {
        const ps = new Set(splitSelectors(t.prelude).map(partOf));
        const p = ps.size === 1 ? [...ps][0] : null;
        if (p) { moved++; out[p] += wrap(t.text) + '\n'; continue; }
        keep += t.text;
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) {
        const inner = filter(t.body, (x) => wrap(t.open + x + '}'));
        if (!inner.trim() || /^\s*(?:\/\*[\s\S]*?\*\/\s*)*$/.test(inner)) continue;
        keep += t.open + inner + '}';
      } else keep += t.text;
    }
    return keep;
  }
  return { css: filter(css, (x) => x), parts: out, moved };
}
/**
 * The English words that ride with a rider part: a key a part names, and neither the rest of the customer's page nor a
 * hand-written side file can ask for. Two parts that say the same word each carry it (2026-12-25: it stayed in app.js).
 * What the staff half names as well is the build's to copy to the staff files (build-html.mjs, sharedKeys).
 * A plural (crFree_one) follows its base's name; `claims` are words a part takes by their pattern (RIDER_PARTS' `words`).
 * @param keys the customer's keys (the staff-only ones already gone)
 * @param elsewhere what else on a rider's page can call t(): the customer's core and page, the side files
 * @param partTexts {name: code}
 */
export function riderPartLangKeys(keys, elsewhere, partTexts, dynamic = DYNAMIC_KEYS, claims = riderWordClaims()) {
  const other = langKeyParts(elsewhere);
  const parts = Object.entries(partTexts).map(([n, text]) => [n, langKeyParts(text)]);
  const out = Object.fromEntries(parts.map(([n]) => [n, new Set()]));
  for (const k of keys) {
    const claim = claims.find(([, re]) => re.test(k));
    if (claim) { if (!other.words.has(k)) out[claim[0]].add(k); continue; }
    const plural = k.match(PLURAL_RE);
    if ((!plural && dynamic.some((re) => re.test(k))) || namesKey(other, k)) continue;
    for (const [n, pp] of parts) if (namesKey(pp, k)) out[n].add(k);
  }
  return out;
}
/** The words RIDER_PARTS gives a part by pattern: [[part, RegExp], ...]. */
export const riderWordClaims = (parts = RIDER_PARTS) => Object.entries(parts).flatMap(([p, c]) => (c.words || []).map((re) => [p, re]));

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Shared helpers: the source as the build sees it
// ═══════════════════════════════════════════════════════════════════════════════════════════════

const INCLUDE_RE = /<!--\s*include:\s*([^\s]+?)\s*-->/g;

const ROOT = new URL('../', import.meta.url);
/** The source as pieces, each with the file it was written in and the line it starts on there. */
function includeSegments(text, root) {
  const out = []; let last = 0, line = 1;
  const page = (to) => { const t = text.slice(last, to); if (t) out.push({ file: 'app.src.html', line, text: t }); line += t.split('\n').length - 1; };
  for (const m of text.matchAll(new RegExp(INCLUDE_RE.source, 'g'))) {
    page(m.index);
    last = m.index + m[0].length;
    let body = readFileSync(new URL(m[1], root), 'utf8').replace(/^[ \t]*\/\/[ \t]*@ts-check[ \t]*$/m, ''); // without the dev-only type-check pragma
    // a marker on a line of its own stands for the file's lines and no more: the file's last line break is the marker's
    if (text[last] === '\n' && body.endsWith('\n')) body = body.slice(0, -1);
    if (body) out.push({ file: m[1], line: 1, text: body });
  }
  page(text.length);
  return out;
}

/**
 * Inlines the `<!--include:path-->` markers (paths relative to the repo root). Inlining, not ES
 * importing, keeps the app's single global scope, so handlers named by string keep working.
 */
export function resolveIncludesSync(text, root = ROOT) {
  return includeSegments(text, root).map((s) => s.text).join('');
}
export async function resolveIncludes(text, root = ROOT) { return resolveIncludesSync(text, root); }

/**
 * The whole app source as one text, the files under src/js/ in their places. Whatever reads the source for code (a check,
 * a spec) reads this and not app.src.html alone, where a staff section kept in src/js/staff/ is only a marker (2026-12-28).
 */
export function appSource(root = ROOT) {
  return resolveIncludesSync(readFileSync(new URL('app.src.html', root), 'utf8'), root);
}

/** A report on that whole text says `app.src.html:<line>`: the same report with the file and line each one was written on. */
export function ownLines(report, root = ROOT) {
  if (!/app\.src\.html:\d/.test(report)) return report;
  const starts = []; let n = 1, fresh = true; // each piece's first whole line in the joined text
  for (const s of includeSegments(readFileSync(new URL('app.src.html', root), 'utf8'), root)) {
    starts.push({ at: fresh ? n : n + 1, file: s.file, line: fresh ? s.line : s.line + 1 });
    n += s.text.split('\n').length - 1; fresh = s.text.endsWith('\n');
  }
  return report.replace(/app\.src\.html:(\d+)/g, (_, l) => { const p = starts.filter((x) => x.at <= +l).pop(); return `${p.file}:${+l - p.at + p.line}`; });
}

/** The files the `<!--include:path-->` markers pull in (paths relative to the repo root), in order. */
export function includedFiles(text) {
  return [...text.matchAll(new RegExp(INCLUDE_RE.source, 'g'))].map((m) => m[1]);
}

/** Blanks the include markers instead, so the raw source parses and keeps its own line numbers. */
export function stripIncludes(text) {
  return text.replace(new RegExp(INCLUDE_RE.source, 'g'), '');
}

/** The app's main script: the one after the supabase-js tag, closed by a </script> alone on its line. */
export function mainScript(html) {
  const tag = html.indexOf('<script defer src="/vendor/supabase-js');
  const open = html.indexOf('<script>', tag) + '<script>'.length;
  const close = html.indexOf('\n</script>', open) + 1;
  if (tag < 0 || open < '<script>'.length || close < 1) throw new Error('split-staff: the main script was not found');
  return { code: html.slice(open, close), open, close };
}

const SCRIPT_RE = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
const NOT_JS_TYPE = /\btype\s*=\s*["']?(?!(?:text\/javascript|module)["'\s>])/i;

/** Every inline <script> that is code (not JSON-LD or a data block), with its offset in the page. */
export function inlineScripts(html) {
  const out = [];
  for (const m of html.matchAll(SCRIPT_RE)) {
    if (NOT_JS_TYPE.test(m[1])) continue;
    out.push({ attrs: m[1], code: m[2], start: m.index + m[0].indexOf('>') + 1 });
  }
  return out;
}

/** Parses every inline script once: the AST, the comments, and the document offset of each. */
function parsedScripts(html) {
  return inlineScripts(html).map((s) => {
    const comments = [];
    let ast;
    try {
      ast = acorn.parse(s.code, { ecmaVersion: 'latest', sourceType: 'script', onComment: comments });
    } catch (e) {
      const line = html.slice(0, s.start).split('\n').length;
      throw new Error(`inline <script> at line ${line} does not parse: ${e.message}`);
    }
    return { ...s, ast, comments };
  });
}

/** Names the dispatcher can reach as window[name]: top-level `function name(` declarations of every inline script. */
export function globalFunctionNames(html) {
  const names = new Set();
  for (const s of parsedScripts(html)) for (const n of s.ast.body) if (n.type === 'FunctionDeclaration') names.add(n.id.name);
  return names;
}

/** pos -> 1-based line number, in O(log n) after one pass. */
function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (pos) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

/** The line a position sits on, trimmed to fit a report. */
function lineText(text, pos, max = 120) {
  const a = text.lastIndexOf('\n', pos - 1) + 1;
  let b = text.indexOf('\n', pos);
  if (b < 0) b = text.length;
  const s = text.slice(a, b).trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Comment ranges of the whole page: JS comments (from acorn) in every inline script, HTML comments outside them. */
function commentRanges(html, scripts) {
  const ranges = [];
  for (const s of scripts) for (const c of s.comments) ranges.push([s.start + c.start, s.start + c.end]);
  const inScript = (pos) => scripts.some((s) => pos >= s.start && pos < s.start + s.code.length);
  for (const m of html.matchAll(/<!--[\s\S]*?-->/g)) if (!inScript(m.index)) ranges.push([m.index, m.index + m[0].length]);
  ranges.sort((a, b) => a[0] - b[0]);
  return (pos) => {
    let lo = 0, hi = ranges.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ranges[mid][1] <= pos) lo = mid + 1;
      else if (ranges[mid][0] > pos) hi = mid - 1;
      else return true;
    }
    return false;
  };
}

/** The text between the ( at `open` and its matching ), minding strings, template literals and comments; null when unbalanced. */
export function balancedArgs(text, open) {
  const stack = ['p'];
  for (let i = open + 1; i < text.length; i++) {
    const c = text[i], top = stack[stack.length - 1];
    if (top === 't') {
      if (c === '\\') { i++; continue; }
      if (c === '`') { stack.pop(); continue; }
      if (c === '$' && text[i + 1] === '{') { stack.push('e'); i++; }
      continue;
    }
    if (c === "'" || c === '"') {
      for (i++; i < text.length && text[i] !== c; i++) { if (text[i] === '\\') i++; else if (text[i] === '\n') return null; }
      continue;
    }
    if (c === '`') { stack.push('t'); continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); if (e < 0) return null; i = e + 1; continue; }
    if (c === '(') stack.push('p');
    else if (c === '[') stack.push('b');
    else if (c === '{') stack.push('c');
    else if (c === ')' || c === ']' || c === '}') {
      if (top === 'e' && c === '}') { stack.pop(); continue; }
      if (top !== (c === ')' ? 'p' : c === ']' ? 'b' : 'c')) return null;
      stack.pop();
      if (!stack.length) return text.slice(open + 1, i);
    }
  }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Check 1: every handler names a global function
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Markup says what an event does in a data-on-<event> attribute holding JSON, ["name", ...args],
// and _onDispatch looks the name up as window[name] at the time of the event. A misspelt name is
// therefore not a build error and not a ReferenceError at load: it is a console warning when a
// staffer taps the button, and nothing happens. This reads every static attribute, every
// _on('name', ...) / _on("name", ...) call (the first argument may be a ternary of literals; a
// variable or spread is dynamic and left alone) and every ['name', ...] in an _on([...],[...]) list,
// and refuses a name that is not a top-level `function name(` declaration of an inline script.

const IDENT = /^[A-Za-z_$][\w$]*$/;

/** The names a handler expression can resolve to: a literal, or the branches of a ternary of literals. Anything else is dynamic (empty). */
function literalNames(node) {
  if (!node) return [];
  if (node.type === 'Literal' && typeof node.value === 'string') return [node.value];
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return [node.quasis[0].value.cooked];
  if (node.type === 'ConditionalExpression') return [...literalNames(node.consequent), ...literalNames(node.alternate)];
  if (node.type === 'LogicalExpression') return [...literalNames(node.left), ...literalNames(node.right)];
  return [];
}

/** The event types the dispatcher listens for (`const _ON_TYPES=[...]` in the source), or null when the list is not found. */
function dispatchedEvents(html) {
  const m = html.match(/const _ON_TYPES=(\[[^\]]*\]);/);
  if (!m) return null;
  try { return new Set(new Function(`return ${m[1]};`)()); } catch { return null; }
}

/**
 * @param rawHtml the source as written (line numbers are reported against it)
 * @param resolvedHtml the source with includes inlined (where the declarations are read); defaults to rawHtml
 * @returns {{ offenders: {name:string,line:number,how:string,why:string,text:string}[], checked: number, dynamic: number, declared: number }}
 */
export function checkHandlerNames(rawHtml, resolvedHtml = rawHtml) {
  const declared = globalFunctionNames(resolvedHtml);
  const html = stripIncludes(rawHtml);
  const scripts = parsedScripts(html);
  const inComment = commentRanges(html, scripts);
  const lineOf = lineIndex(html);
  const events = dispatchedEvents(html);
  const offenders = [];
  let checked = 0, dynamic = 0;
  const check = (name, pos, how) => {
    checked++;
    const why = typeof name !== 'string' ? 'the handler is not a string' : !IDENT.test(name) ? 'not a function name' : !declared.has(name) ? 'no top-level function of that name' : null;
    if (why) offenders.push({ name: String(name), line: lineOf(pos), how, why, text: lineText(html, pos) });
  };

  // _on(...) calls, wherever they are written (mostly inside template literals).
  for (const m of html.matchAll(/\b_on\(/g)) {
    if (inComment(m.index) || html.slice(m.index - 9, m.index) === 'function ') continue; // a comment, or its own declaration
    let expr;
    try { expr = acorn.parseExpressionAt(html, m.index, { ecmaVersion: 'latest' }); } catch { expr = null; }
    // The call may be the left side of a longer expression ('...'+_on(...)+'...'): find it.
    let call = null;
    (function find(n) {
      if (!n || call || typeof n.type !== 'string') return;
      if (n.type === 'CallExpression' && n.start === m.index && n.callee.type === 'Identifier' && n.callee.name === '_on') { call = n; return; }
      for (const k of Object.keys(n)) {
        const v = n[k];
        if (Array.isArray(v)) v.forEach(find); else if (v && typeof v.type === 'string') find(v);
      }
    })(expr);
    if (!call) {
      offenders.push({ name: '?', line: lineOf(m.index), how: '_on(...)', why: 'the call could not be read', text: lineText(html, m.index) });
      continue;
    }
    const args = call.arguments;
    if (!args.length) continue; // _on() with nothing: writes "[]", a no-op
    if (args[0].type === 'ArrayExpression') {
      // _on(['a', 1], ['b']): several calls in a row, each list's first element is a name.
      for (const a of args) {
        if (a.type !== 'ArrayExpression' || !a.elements.length) { dynamic++; continue; }
        const names = literalNames(a.elements[0]);
        if (!names.length) { dynamic++; continue; }
        for (const n of names) check(n, a.start, "_on(['name', ...], ...)");
      }
      continue;
    }
    const names = literalNames(args[0]);
    if (!names.length) { dynamic++; continue; }
    for (const n of names) check(n, call.start, "_on('name', ...)");
    // _on('_on_backdropOnly', _EV, _EL, 'closeX'): the fourth argument names the function that closes.
    if (names.length === 1 && names[0] === '_on_backdropOnly' && args[3]) for (const n of literalNames(args[3])) check(n, args[3].start, "_on('_on_backdropOnly', _EV, _EL, 'name')");
  }

  // Static attributes: the JSON as written, in a single-quoted (or double-quoted) attribute.
  for (const m of html.matchAll(/\sdata-on-([a-z]+)=(?:'([^']*)'|"([^"]*)")/g)) {
    if (inComment(m.index)) continue;
    const pos = m.index + 1;
    if (events && !events.has(m[1])) offenders.push({ name: m[1], line: lineOf(pos), how: `data-on-${m[1]}`, why: 'no document listener for this event type (_ON_TYPES)', text: lineText(html, pos) });
    const v = m[2] ?? m[3];
    if (v.includes('${') || v.includes('_on(')) continue; // written by a template or by concatenation: its _on(...) call is checked above
    let steps;
    try { steps = JSON.parse(v); } catch { steps = undefined; }
    if (!Array.isArray(steps) || !steps.length) {
      offenders.push({ name: v.slice(0, 40), line: lineOf(pos), how: `data-on-${m[1]}='...'`, why: 'not a JSON list ["name", ...args]', text: lineText(html, pos) });
      continue;
    }
    for (const st of Array.isArray(steps[0]) ? steps : [steps]) check(Array.isArray(st) ? st[0] : st, pos, `data-on-${m[1]}='["name", ...]'`);
  }
  return { offenders, checked, dynamic, declared: declared.size };
}

/** One line per offender, for the build's error message. */
export function formatHandlerOffenders(result) {
  return result.offenders.map((o) => `  app.src.html:${o.line}  ${o.how}  "${o.name}" - ${o.why}\n      ${o.text}`).join('\n');
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Check 2: a refused write is said, never swallowed
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// supabase-js answers {error}; it does not throw. A write whose result nobody reads is a Saved
// toast over a failed save. The rule (AGENTS.md): every sb.from('<table>').insert|update|delete|
// upsert(...) goes through `await _wr(promise, ctx)` or hands its result to `_writeErr(res, ctx)`.
// Only logging (staff_actions, error_log) is exempt by table; anything else that is deliberately
// unchecked - a rollback compensation, a best-effort touch - carries the marker comment
// `// fire-and-forget` on the line of the write (or on the first line of its statement).
//
// This is a WARNING for now, not a failure: the 2026-09-27 review left a tail of writes that read
// `.error` themselves or return the write to a caller that checks it, and those are reported apart
// so the list can be worked down.

export const WRITE_OPS = new Set(['insert', 'update', 'delete', 'upsert']);
export const LOG_TABLES = new Set(['staff_actions', 'error_log']);
export const FIRE_AND_FORGET = '// fire-and-forget';
const CHECKERS = new Set(['_wr', '_writeErr']);

const isFn = (n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
const isStmt = (n) => (/Statement$/.test(n.type) || n.type === 'VariableDeclaration');
const patternHasError = (p) => p.type === 'ObjectPattern' && p.properties.some((q) => q.type === 'Property' && q.key.type === 'Identifier' && q.key.name === 'error');

function isSbWrite(n) {
  if (n.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.computed) return false;
  if (!WRITE_OPS.has(n.callee.property.name)) return false;
  const from = n.callee.object;
  return from.type === 'CallExpression' && from.callee.type === 'MemberExpression' && !from.callee.computed
    && from.callee.object.type === 'Identifier' && from.callee.object.name === 'sb' && from.callee.property.name === 'from'
    && from.arguments.length > 0 && from.arguments[0].type === 'Literal' && typeof from.arguments[0].value === 'string';
}

/** Does a `_wr(` / `_writeErr(` call in `text` take `name` among its arguments? Not inside a quoted string, not as a
 * property (x.res): the name itself (full review 2026-12-22). */
function passedToChecker(text, name) {
  const word = new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
  for (const m of text.matchAll(/\b(_wr|_writeErr)\(/g)) {
    const args = balancedArgs(text, m.index + m[0].length - 1);
    if (args !== null && word.test(args.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''"))) return true;
  }
  return false;
}
/** Where `after` ends for a write bound to `name` by statement a[s]: at the next statement of the SAME block that gives the
 * name a new value not made from it (res = await sb.from(...)...), as a check after that reads the new value, not this
 * write's (full review 2026-12-22). `q = q.select()` keeps the same write; a catch's or another branch's `r = {error}` is
 * another block and cuts nothing. */
function reassignedAt(code, a, s, name) {
  const stmt = a[s], up = a[s - 1];
  const body = up && (Array.isArray(up.body) ? up.body : Array.isArray(up.consequent) ? up.consequent : null);
  if (!stmt || !body) return Infinity;
  const mentions = new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
  for (const sib of body) {
    if (sib.start <= stmt.start) continue;
    const ex = sib.type === 'ExpressionStatement' ? sib.expression : null;
    const asg = ex && (ex.type === 'SequenceExpression' ? ex.expressions : [ex]).find((e) => e.type === 'AssignmentExpression' && e.operator === '='
      && e.left.type === 'Identifier' && e.left.name === name);
    if (asg && !mentions.test(code.slice(asg.right.start, asg.right.end))) return sib.start;
  }
  return Infinity;
}

/**
 * @param rawHtml the source as written
 * @returns {{ total:number, checked:number, log:number, marker:number, returned:{}[], calls:number, self:{}[], bare:{}[] }}
 *   bare: the result is dropped; self: the code reads .error itself instead of _writeErr; returned: the write is the
 *   return value of a named function, whose call sites are then classified the same way (calls: how many; one that
 *   drops the result is bare, filed under the write with `via`). Each entry: {table, op, line, text}.
 */
export function checkBareWrites(rawHtml, { script = false } = {}) { // script: the text is a hand-written module (route-page.js ...), not the page
  const html = script ? rawHtml : stripIncludes(rawHtml);
  const { code, open } = script ? { code: rawHtml, open: 0 } : mainScript(html);
  const comments = [];
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', onComment: comments });
  const lineOf = lineIndex(html);
  const markerLines = new Set(comments.filter((c) => c.value.includes('fire-and-forget')).map((c) => lineOf(open + c.start)));

  const found = [];
  const walkAll = (visit) => {
    const anc = [];
    (function walk(node) {
      visit(node, anc);
      anc.push(node);
      for (const k of Object.keys(node)) {
        if (k === 'type' || k === 'start' || k === 'end') continue;
        const v = node[k];
        if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') walk(c); }
        else if (v && typeof v.type === 'string') walk(v);
      }
      anc.pop();
    })(ast);
  };
  walkAll((node, anc) => { if (isSbWrite(node)) found.push({ node, ancestors: anc.slice() }); });

  // What happens to the value of `node` (a write, or a call of a function that returns one): checked, bare, self,
  // marker, or returned (then fn: the function that returns it, a: its ancestors).
  function classify(node, a) {
    const line = lineOf(open + node.start);
    let kind = null, binding = null, self = false, child = node, stopAt = a.length, fnAt = -1;
    for (let i = a.length - 1; i >= 0; i--) {
      const n = a[i];
      stopAt = i;
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && CHECKERS.has(n.callee.name)) { kind = 'checked'; break; }
      if (script && n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === 'wr') { kind = 'checked'; break; } // a module is handed the page's _wr as dep.wr
      if (n.type === 'VariableDeclarator') {
        if (n.id.type === 'Identifier') binding = n.id.name; else if (patternHasError(n.id)) self = true;
        break;
      }
      if (n.type === 'AssignmentExpression') {
        if (n.left.type === 'Identifier') binding = n.left.name; else if (patternHasError(n.left)) self = true;
        break;
      }
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.property.name === 'push'
        && n.callee.object.type === 'Identifier' && n.arguments.includes(child)) { binding = n.callee.object.name; break; }
      // Returned from a function: a callback (map/then) hands the value on to its caller's expression, so keep
      // climbing from there; a named or assigned function leaves the check to whoever calls it.
      const returnsIt = n.type === 'ReturnStatement' || (isFn(n) && n.expression && n.body === child);
      if (returnsIt) {
        let f = i;
        while (f >= 0 && !isFn(a[f])) f--;
        if (f < 0) { kind = 'bare'; break; }
        const parent = a[f - 1];
        if (parent && parent.type === 'CallExpression' && parent.arguments.includes(a[f])) { child = a[f]; i = f; continue; }
        kind = 'returned'; fnAt = f; break;
      }
      if (isFn(n) || isStmt(n)) {
        if ((n.type === 'IfStatement' || n.type === 'ConditionalExpression') && n.test === child) self = true; // if((await sb...).error)
        break;
      }
      child = n;
    }

    if (!kind && binding) {
      // From the statement that binds it to the end of the function it lives in - past any callback
      // (a forEach that pushes into `calls` is read by the function around it) and up to a new value for the
      // name: is the name, or a one-hop alias of it, handed to _wr/_writeErr afterwards?
      let s = stopAt; while (s >= 0 && !isStmt(a[s])) s--;
      let f = stopAt;
      while (f >= 0 && !(isFn(a[f]) && !(a[f - 1] && a[f - 1].type === 'CallExpression' && a[f - 1].arguments.includes(a[f])))) f--;
      const stmt = s >= 0 ? a[s] : null, scope = f >= 0 ? a[f] : ast;
      const after = code.slice(stmt ? stmt.end : node.end, Math.min(scope.end, s >= 0 ? reassignedAt(code, a, s, binding) : Infinity));
      const name = binding.replace(/\$/g, '\\$');
      const aliases = [
        `\\b([A-Za-z_$][\\w$]*)\\s*=\\s*await\\s+(?:Promise\\.all\\(\\s*)?${name}\\b`, // const res = await Promise.all(calls); const r = await q.select()
        `\\b([A-Za-z_$][\\w$]*)\\.push\\(\\s*${name}\\s*\\)`, // res.push(u)
        `\\bfor\\s*\\(\\s*(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s+of\\s+${name}\\b`, // for (const r of results)
        `\\b([A-Za-z_$][\\w$]*)\\s*=\\s*${name}\\s*\\[`, // const r = res[i]
      ].flatMap((re) => [...after.matchAll(new RegExp(re, 'g'))].map((x) => x[1]));
      if ([binding, ...aliases].some((n) => passedToChecker(after, n))) kind = 'checked';
      else if (new RegExp(`\\breturn\\s+${name}\\s*[;}\\n]`).test(after)) {
        // bound, then handed back: by a callback to the call it is given to (classified as that call), else to its callers
        let nf = stopAt; while (nf >= 0 && !isFn(a[nf])) nf--;
        const call = nf > 0 && a[nf - 1].type === 'CallExpression' && a[nf - 1].arguments.includes(a[nf]) ? a[nf - 1] : null;
        if (call) return classify(call, a.slice(0, nf - 1));
        kind = 'returned'; fnAt = nf;
      } else if (new RegExp(`\\breturn\\s*\\{[^}]*(?<![.\\w$])${name}(?![\\w$])`).test(after)) kind = 'returned'; // handed back inside an object: not followed
      else if ([binding, ...aliases].some((n) => new RegExp(`\\b${n.replace(/\$/g, '\\$')}\\b[^;\\n]{0,48}\\.error\\b`).test(after))) self = true; // res.forEach(({b,r})=>{if(r&&!r.error
    }
    if (!kind) kind = self ? 'self' : 'bare';
    if ((kind === 'bare' || kind === 'self')) {
      let s = stopAt; while (s >= 0 && !isStmt(a[s])) s--;
      const stmtLine = s >= 0 ? lineOf(open + a[s].start) : line;
      if (markerLines.has(line) || markerLines.has(stmtLine)) kind = 'marker';
    }
    return { kind, fnAt };
  }
  // The name a returning function is called by, and the stretch of code where that name means it.
  function fnName(a, f) {
    if (f < 0) return null;
    const fn = a[f], up = a[f - 1];
    let name = null;
    if (fn.type === 'FunctionDeclaration' && fn.id) name = fn.id.name;
    else if (up && up.type === 'VariableDeclarator' && up.init === fn && up.id.type === 'Identifier') name = up.id.name;
    else if (up && up.type === 'AssignmentExpression' && up.right === fn && up.left.type === 'Identifier') name = up.left.name;
    if (!name) return null;
    let g = f - 1; while (g >= 0 && !isFn(a[g])) g--;
    const scope = g >= 0 ? a[g] : ast;
    return { name, start: scope.start, end: scope.end };
  }

  const out = { total: found.length, checked: 0, log: 0, marker: 0, returned: [], calls: 0, self: [], bare: [] };
  let follow = [];
  for (const w of found) {
    const table = w.node.callee.object.arguments[0].value, op = w.node.callee.property.name;
    const line = lineOf(open + w.node.start);
    const rec = { table, op, line, text: lineText(html, open + w.node.start) };
    if (LOG_TABLES.has(table)) { out.log++; continue; }
    const { kind, fnAt } = classify(w.node, w.ancestors);
    if (kind === 'checked') out.checked++;
    else if (kind === 'marker') out.marker++;
    else if (kind === 'returned') { out.returned.push(rec); const fn = fnName(w.ancestors, fnAt); if (fn) follow.push({ ...fn, rec }); }
    else out[kind].push(rec);
  }
  // Each returning function's call sites, classified as the write would be (a wrapper of a wrapper is followed too, a few levels).
  const seen = new Set();
  for (let depth = 0; depth < 4 && follow.length; depth++) {
    const next = [];
    const byName = new Map();
    for (const f of follow) { const k = `${f.name}@${f.start}`; if (seen.has(k)) continue; seen.add(k); (byName.get(f.name) || byName.set(f.name, []).get(f.name)).push(f); }
    if (!byName.size) break;
    walkAll((node, anc) => {
      if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier' || !byName.has(node.callee.name)) return;
      for (const f of byName.get(node.callee.name)) {
        if (node.start < f.start || node.end > f.end) continue;
        out.calls++;
        const { kind, fnAt } = classify(node, anc.slice());
        const rec = { ...f.rec, line: lineOf(open + node.start), text: lineText(html, open + node.start), via: f.name };
        // a caller that reads .error itself handles the refusal (the helpers' callers do so on purpose); one that drops it is bare
        if (kind === 'bare') out.bare.push(rec);
        else if (kind === 'returned') { const fn = fnName(anc, fnAt); if (fn) next.push({ ...fn, rec: f.rec }); }
      }
    });
    follow = next;
  }
  return out;
}

/** What the build says: counts, the convention, and the first `limit` locations (bare first, then self-checked). */
export function formatBareWrites(r, limit = 20, file = 'app.src.html') {
  const flagged = r.bare.length + r.self.length;
  if (!flagged) return `build: every database write is checked (${r.checked} through _wr/_writeErr, ${r.marker} marked ${FIRE_AND_FORGET}, ${r.log} logging, ${r.returned.length} returned to callers, whose ${r.calls || 0} call site(s) are checked the same way)`;
  const via = (x) => (x.via ? `, through ${x.via}()` : '');
  const list = [...r.bare.map((x) => ({ ...x, tag: 'bare' + via(x) })), ...r.self.map((x) => ({ ...x, tag: 'reads .error itself' + via(x) }))];
  const lines = list.slice(0, limit).map((x) => `  ${file}:${x.line}  ${x.table}.${x.op}  [${x.tag}]  ${x.text}`);
  return [
    `build: ${flagged} database write(s) in ${file} are neither wrapped in _wr(...) nor handed to _writeErr(...): `
      + `${r.bare.length} drop the result, ${r.self.length} read .error themselves `
      + `(${r.checked} are checked, ${r.returned.length} return the write to a caller, ${r.log} write a log table, ${r.marker} carry the marker).`,
    `  A write that is deliberately unchecked (a rollback, a best-effort touch) says so with the comment ${FIRE_AND_FORGET} on its line;`,
    `  the tables ${[...LOG_TABLES].join(' and ')} need no marker. Everything else belongs in await _wr(promise, ctx) or if(_writeErr(res, ctx))return.`,
    `  First ${Math.min(limit, list.length)} of ${list.length}:`,
    ...lines,
  ].join('\n');
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Check 2b: every form field has a name a screen reader can say (a WARNING, 2026-10-04)
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// An <input>, <select> or <textarea> written in the source - static markup or a template - is named
// when it carries aria-label / aria-labelledby / title, sits inside an open <label>, or has an id that
// some <label for="..."> in the source names (compared as written, so for="${id}" matches id="${id}").
// A placeholder is not a name. Hidden inputs and the button kinds are skipped, and so is a tag named
// in a comment ("the group that is not an <input>"). The tag is read up to its own '>', skipping ${...}
// (a template expression may hold '>' or '=>').
// The build reads each half on its own (2026-10-05): the staff half's functions (a Set of their names),
// then the customer half, { except: <the same Set> } - every other function and the page's static markup.
const FIELD_SKIP_TYPES = /\btype\s*=\s*["']?(hidden|submit|button|reset|image)\b/i;
function tagEnd(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (depth) { if (c === '{') depth++; else if (c === '}') depth--; continue; }
    if (c === '$' && text[i + 1] === '{') { depth = 1; i++; continue; }
    if (c === '>') return i;
  }
  return -1;
}
/**
 * @param {string} rawHtml app.src.html as written
 * @param {Set<string>|{except:Set<string>}|null} scope the top-level function names to report (the staff
 *   half's); { except: names } for everything else (the customer half: its functions and the static markup);
 *   or null for all
 * @returns {{ half:string, total:number, named:number, unnamed:{ line:number, tag:string, fn:string, text:string }[] }}
 */
export function checkFieldNames(rawHtml, scope = null) {
  const html = stripIncludes(rawHtml);
  const lineOf = lineIndex(html);
  const inComment = commentRanges(html, parsedScripts(html));
  const fors = new Set([...html.matchAll(/\bfor\s*=\s*"([^"]+)"|\bfor\s*=\s*'([^']+)'/g)].map((m) => m[1] || m[2]));
  // The top-level function each position falls in: declarations start at the beginning of a line.
  const fnStarts = [...html.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm)].map((m) => [m.index, m[1]]);
  const fnAt = (pos) => { let lo = 0, hi = fnStarts.length - 1, f = ''; while (lo <= hi) { const mid = (lo + hi) >> 1; if (fnStarts[mid][0] <= pos) { f = fnStarts[mid][1]; lo = mid + 1; } else hi = mid - 1; } return f; };
  const { open, close } = mainScript(html);
  const only = scope instanceof Set ? scope : null, except = scope && !only && scope.except instanceof Set ? scope.except : null;
  const out = { half: only ? 'staff' : except ? 'customer' : 'all', total: 0, named: 0, unnamed: [] };
  for (const m of html.matchAll(/<(input|select|textarea)\b/gi)) {
    if (inComment(m.index)) continue;
    const end = tagEnd(html, m.index + m[0].length);
    if (end < 0) continue;
    const tag = html.slice(m.index, end + 1);
    if (FIELD_SKIP_TYPES.test(tag)) continue;
    const inScript = m.index > open && m.index < close;
    const fn = inScript ? fnAt(m.index) : '';
    if (only && inScript && !only.has(fn)) continue;
    if (only && !inScript) continue; // static markup is the customer's page and the shells
    if (except && inScript && except.has(fn)) continue;
    out.total++;
    const idm = tag.match(/\bid\s*=\s*"([^"]+)"|\bid\s*=\s*'([^']+)'/);
    const id = idm && (idm[1] || idm[2]);
    const before = html.slice(Math.max(0, m.index - 600), m.index);
    const wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>');
    if (/\baria-label(?:ledby)?\s*=|\btitle\s*=/i.test(tag) || wrapped || (id && fors.has(id))) { out.named++; continue; }
    out.unnamed.push({ line: lineOf(m.index), tag: m[1].toLowerCase(), fn, text: tag.replace(/\s+/g, ' ').slice(0, 110) });
  }
  return out;
}
export function formatFieldNames(r, limit = 20) {
  const half = r.half === 'customer' ? 'customer ' : r.half === 'all' ? '' : 'staff '; // a result from before `half` was the staff half's
  if (!r.unnamed.length) return `build: every ${half}form field has an accessible name (${r.total} checked)`;
  return [
    `build: WARNING - ${r.unnamed.length} of ${r.total} ${half}form field(s) have no accessible name `
      + '(no <label for>, no wrapping <label>, no aria-label/aria-labelledby/title; a placeholder is not a name).',
    `  First ${Math.min(limit, r.unnamed.length)} of ${r.unnamed.length}:`,
    ...r.unnamed.slice(0, limit).map((x) => `  app.src.html:${x.line}  <${x.tag}> in ${x.fn || '(markup)'}  ${x.text}`),
  ].join('\n');
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// Check 3: the two halves stay within their download budget
// ═══════════════════════════════════════════════════════════════════════════════════════════════
// The split exists so a customer's phone downloads a quarter of what it used to. A budget on the
// gzipped size of each half turns a creeping regression into a red build. KB here is 1000 bytes.
// SIZE_BUDGET_CUSTOMER_KB and SIZE_BUDGET_STAFF_KB in the environment move the limits (a deliberate
// step up is a one-line change to the defaults below, with the reason in the commit).

// 2026-09-29: customer 260 -> 250, staff 250 -> 270. Making _gsOpen an entry point moved the account
// history and the account editor (about 19 KB) out of the customer half into staff.js; a staff device
// downloads the same total as before, a customer's phone 19 KB less, and the customer budget comes
// down so that saving is kept.
// 2026-09-30: staff 270 -> 275. The application messages in ten languages (the ride list, the
// Instagram line) took the staff half to 270.3 KB; only staff devices download it, and the customer
// budget stays where it was.
// 2026-10-01: customer 250 -> 225, staff 275 -> 300. The strings only staff screens say (1,913 of 3,122
// keys) left the customer's page: their English now heads staff.js (+26.5 KB there), the rest went to
// lang/staff-<code>.json. The customer half (now index.html + app.js, the script having moved out of
// the page) fell from 243.5 to 219.3 KB; a staff device downloads what it did.
// Later on 2026-10-01: staff 300 -> 315, and a third row, core 165. The staff half became staff.js (the
// desk's core, what a booth tablet parses before it draws) and twelve section parts fetched after the
// first paint: the same code, but thirteen gzip streams instead of one cost ~15 KB more in all. The
// core, 158 KB where the whole half was 297, keeps its own budget so the saving stays.
// 2026-10-02: staff 315 -> 318. The Saturday ride's three messages (_rmRender) are the owner's
// wording, two of them long (~1.6 KB gzipped); only staff devices download them.
// Later on 2026-10-02: customer 225 -> 227. The Saturday ride's group step (the two pills, their
// sheet and its strings, ~1 KB gzipped) is the rider's own. CI's gzip also reads ~1.3 KB more than a
// Mac's for the same file, so a local build at 224.1 was 225.4 on the runner: leave that much room.
// Staff 318 -> 320 for the same gap (316.2 here, 317.7 on the runner).
// Staff 320 -> 324 (2026-10-02): the Settings page, and Team and Settings as parts of their own, which
// took the desk's core from 164.9 to 160.9 KB but cost two more gzip streams in the half's total.
// Core 165 -> 170 (2026-10-02): the message templates' editor builds each message's built-in text from
// the same dictionaries the Community, Workshop, Messages and Ambassadors parts use (ten languages each),
// so they are shared and live in the core (160.9 -> 167.1 KB here, ~1.5 KB more on the runner).
// Customer 227 -> 228 and staff 324 -> 326 the same day, for the templates' fill-in code (0.3 and
// 2 KB here) and the runner's larger gzip readings.
// Core 170 -> 174, staff 326 -> 330 (2026-10-02): the Saturday ride's three messages in Arabic (~3 KB
// gzipped), which the bookings rows' envelope opens, so they belong to the core.
// Customer 228 -> 231 (2026-10-03): My Account's change-password dialog and the rider's own purchases
// (customer_change_password, customer_purchases; ~2 KB gzipped, the owner's request) are the rider's
// own page. 227.6 KB here is ~228.9 on the runner, over 228: leave the runner's margin.
// Staff 330 -> 344, core 174 -> 176 (2026-10-03): Vendors, a section of its own (the vendors part, 12 KB
// gzipped) whose 169 English strings ride in the core with every staff string (173.1 KB here, ~1.3 KB
// more on the runner).
// Staff 344 -> 346 (2026-10-03): Vendors' Feedback tab (the vendors part 12 -> 14 KB); 343.5 KB here is
// ~344.8 on the runner, over 344.
// Staff 346 -> 348 (2026-10-03): riders' breakfast ratings shared with the vendor (the vendors part 14 ->
// 16 KB, 17 strings); 346.0 KB here is ~347.3 on the runner.
// Customer 231 -> 232 (2026-10-03): the Privacy Notice names the breakfast venues that may receive riders'
// breakfast ratings (EN + AR rows, notice 2026-10-03); 229.7 KB here is ~231.0 on the runner.
// Staff 348 -> 350 (2026-10-03): Instagram follower counts on Accounts (chip + dialog, 18 strings);
// 348.4 KB here is ~349.7 on the runner.
// Staff 350 -> 352 (2026-10-03): the staff UI pass (roster fits a laptop, fleet row menu, one money and
// places rule for Dashboard + Analytics, the keyboard-shortcut list); 349.1 KB here is ~350.7 on the runner.
// Customer 232 -> 190, staff 352 -> 398, core 176 -> 222 (2026-10-04): _onRidersRt, _kbCheckInNext, _opgKey and
// showEditPriceModal became entry points, and ~45 KB of staff code the customer half carried (the riders list,
// scanner, check-in, return, cashier, hand-over, riders report, operator gate) moved to staff.js. Here: customer
// 185.5, staff 392.4, core 218.1 (the runner reads ~1.2 / ~1.6 / ~0.8 more). The customer budget is lowered to
// keep the win.
// Staff 398 -> 400 (2026-10-04): invited riders' three lists and Revoke invitation, and a priority on each
// learn-to-ride sign-up (the community part 47.1 -> 48.8 KB, 17 strings); 396.0 KB here is ~398.2 on the runner
// (it read 2.0 more than here for 1c230561).
// Staff 400 -> 404 (2026-10-04): History > Customer activity (renderCustActivity in the history part, 36 strings);
// 399.2 KB here is ~401.4 on the runner (it read 2.2 more than here for 9e45176b: 394.1 here, 396.3 there).
// Customer 190 -> 191, staff 404 -> 412, core 222 -> 227 (2026-10-04, the audit's "fix them all"): the staff security
// pass (idle lock, sign-out wipe, one-call check-in, exports helper), the vendor staff side (Tell the venue, late
// cancels), desk speed (scanner banner and tones, Open the next rider, Not here yet, wake lock, booth mode), the
// accessibility pass (named popups, focus restore, field names) and the performance pass (indexes, Analytics memo,
// per-row sync). Here, merged with main: customer 188.2, staff 407.3, core 224.2 (the runner reads ~1.3 / ~2.2 / ~0.8 more). The
// customer half keeps a 1 KB margin over the runner's reading so a tenth of a KB cannot turn CI red.
// Customer 191 -> 193 (2026-10-05): the rider's waiver step on the ticket for riders staff added (renderWaiverGate,
// acceptWaiverGate, _pendingWaiver; ~2 KB, customer code by design) merged with the audit; 190.1 KB here is ~191.4 on
// the runner, over 191.
// Staff 412 -> 418 (2026-10-05): ratings as pictures to share in Analytics > All ratings (_rsDraw draws each rating
// on a canvas; Select, the share dialog, 24 strings; the analytics part +4.8 KB); 413.1 KB here is ~415.3 on the runner.
// Customer 193 -> 198, staff 418 -> 424, core 227 -> 231 (2026-10-05, the full bug audit's fixes, ~150 across the
// app): waitlist places from customer_waitlist_ranks, the profile/correction gates' refusals, translated page names
// and spotsLeft plurals, booking-form focus and hidden types, offline parties in one write, the language-pack retry
// (customer); guarded approvals/removes/undos, the picker's staff_checkin, the sales outbox (updates, stock, PIN),
// party moves through staff_rider_party_move, on-the-house totals, the WhatsApp link from staff_options (staff).
// Here: customer 195.3, staff 419.9, core 228.4; the runner reads ~1.3 / ~2.2 / ~1.3 more, so each keeps ~1.4 KB.
// Customer 198 -> 206, staff 424 -> 428, core 231 -> 235 (2026-10-05, Run for Her): the event's card, the runner step
// (distance, the account details race day needs, the emergency contact, 18 and over), the emergency contact on My
// Account, the ticket's distance and meeting point, the pink ribbon badge and 42 strings (customer); the roster's
// distance column, filter and split, the runner's Finished and emergency contact, the distance in Add rider / walk-in /
// booking editor, the account editor's emergency contact and the Run for Her session form (staff).
// Here, on 0969444c: customer 202.0, staff 422.4, core 230.9; the runner reads ~1.3 / ~2.2 / ~1.3 more.
// Customer 206 -> 208 (2026-10-05): "About this event" under the event cards and "Details" under each date (the
// owner's 1B/2B/3B: a short description, the live facts and a book button in one sheet; members-only events show it
// to members only), the site's own words read from site_content, and 29 strings; 205.2 KB here is ~206.5 on the runner.
// Staff 428 -> 440, core 235 -> 240 (2026-10-05): the ratings reports in Analytics > Ratings (the owner: "import all
// the ratings in one report with anonymous names and only the breakfast part for the restaurants ... make a reports
// builder that includes a lot of customization"): the restaurant's anonymous breakfast report over any dates and the
// team's builder (filters, questions, columns, sections and their charts, names, order; print and CSV) in the analytics
// part (+9 KB, loaded after the desk paints); in the core, its 78 strings, the account report's chart drawer it now
// shares, and editing and removing a saved breakfast spot from the ride forms (13 strings).
// Here, on ae320241: staff 436.1, core 236.7; the runner reads ~2.2 / ~1.3 more, so each keeps ~1.7 / ~2.0 KB.
// Staff 440 -> 443 (2026-10-06): the staff half read ~439.5 of 440 on the runner after 813a8e5d (Run for Her's
// race-day paperwork), so any staff change failed the build step. With "no Mark paid on a free ride" (the bulk bar,
// the bulk action, the return's payment question, the bike pop-up's payment line; +0.1 KB) it is 437.5 here, ~439.6
// on the runner; 443 keeps ~3.4 KB.
// Customer 208 -> 211 (2026-10-06): staff can flag every field of an account, so the rider's correction page
// answers nine more (the bike type, profession, company, how they heard of us, each social handle, the emergency
// contact) with "I don't have one" for the optional ones; 207.2 KB here is ~208.6 on the runner.
// Staff 443 -> 445, core 240 -> 242 (2026-10-06): the Saturday ride's meeting point and breakfast spot told at a
// time staff choose (sessions.reveal_at): the "announce at" box on the new-session form and the editor, its checks,
// the Sessions card's mark and 8 strings (+1.0 KB each); the riders' "announced <time>" lines and the read at the
// time add +0.8 KB to the customer half, inside 211. Here, on 7a4e8185: customer 208.0, staff 440.1, core 238.9; the
// runner reads ~1.3 / ~2.2 / ~1.3 more, which left the staff half 0.7 KB and the core 0.2.
// Customer 211 -> 213 (2026-10-06): a Run for Her runner agrees before their details go to Sela and JYC (the owner:
// "force them to approve it"): the page asked on the runner step and on the next visit of anyone booked before or
// added at the desk, its 10 strings in each language, and the Privacy Notice's new rows in English and Arabic
// (+1.5 KB). Here, on 8e3c6869: customer 208.1 -> 209.6, ~211.0 on the runner.
// Core 242 -> 244 (2026-10-07): Reserve bike reserves with no bike chosen, and the picker takes a bike's number
// (the owner: "change the reserve bike to not force the staff to choose a bike and add a bike number option when
// choosing a bike"), with 4 strings in each language (+0.9 KB). Here, on 01c23a1d: core 238.9 -> 239.8, ~241.1 on
// the runner, 0.9 KB under 242; staff 441.0 (~443.2 on the runner) stays inside 445.
// Customer 213 -> 215, staff 445 -> 448, core 244 -> 246 (2026-10-07, on top of the Reserve change above): the line-by-line bug hunt's fixes across the
// whole app (one-at-a-time guards on double taps, Riyadh days for UTC stamps, Arabic-keyboard digits, a party moved
// under the new ride's fare, the light reload keeping riders' names, the check-in's pending bike lookup...). Here,
// on 01c23a1d + the hunt: customer 209.6 -> 210.2, staff 440.1 -> 442.0, core 238.9 -> 240.0; the runner reads
// ~1.4 / ~2.2 / ~1.3 more, which left 0.8 KB on the staff half and 0.7 on the core.
// Customer 215 -> 217, staff 448 -> 450 (2026-10-07): a second, optional emergency contact (the owner: "add a second
// optional emergency contact field show it in the customer my account field and allow the staff to flag it"): My
// Account's Add / Change / Remove and the correction page's answer, the account editor's second fieldset, the row
// menu's second card and the flag dialog's database check, 4 strings in each language. Here, on eaf80c7a (WhatsApp on
// My Account) + it: customer 212.9, staff 445.1, core 242.1, ~214.3 / ~447.3 / ~243.4 on the runner, which left the
// customer and the staff half 0.7 KB each; 217 / 450 keep ~2.7.
// Staff 450 -> 453 (2026-10-07): Customers and Community as two sections (the owner: "make a separate customer
// management/dashboard page and a separate community management dashboard page"), each with an overview, Community's
// Tags page with its holders, the leaderboard and statistics as Analytics views, and 29 strings in each language
// (+2.0 KB on the staff half; the core stays within 246).
// Staff 453 -> 460, core 246 -> 250 (2026-10-07): Applications made the admins' own (the owner: "add more
// customization in it"): sort, card details, saved views, approving or rejecting several at once, default tags and
// rules, the messages in every language and the form's questions, with 47 strings in each language. The code is in
// the community part; the English strings sit in the core. Here, on f24d9da5: staff 449.2 -> 455.6 (~457.8 on
// the runner), core 243.1 -> 247.2 (~248.5).
// Customer 217 -> 218 (2026-10-07): the first emergency contact required on Create account (its boxes, the second
// behind its button) and the check-up's own words; 214.6 local, ~216.0 on the runner. Staff 460 -> 461 the same day:
// the Riders pop-up's emergency contacts on top of Applications.
// Staff 461 -> 464, core 250 -> 253 (2026-10-07, on top of the above): the owner's decisions on the bug hunt's
// questions - Undo check-in puts a rider who came off the waitlist back onto it (every check-in path keeps what
// leaving the waitlist did), a party or booking moved onto Run for Her is asked its distance and age, a ride moved
// to another date takes its announce time along, deleting a tag and resetting or deactivating a venue login ask
// first, and 7 strings in each language (~+1.5 KB staff, ~+1.3 KB core).
// Staff 464 -> 466 (2026-10-07, on top of the above): every filter on both Applications lists (and
// Learn to ride's sort; the community list's Sort gains money spent, height, times sent and decided), and money spent
// as a filter and a sort on every list of accounts (Accounts, the account report, Applications, Flagged, Birthdays),
// 38 strings in each language; the owner asked for both. Here, on f89b9b24
// + it: staff 461.4, core 249.1 (~463.5 / ~250.4 on the runner); the core stays within 253.
// Staff 466 -> 475, core 253 -> 254 (2026-10-07): Team > Part-timers (the owner: "create me a part timers logging
// system ... give me the total for a date range or a number of sessions i choose from the calendar view or list", then
// "1 do it, 2 do a, 3 admins only, 4 rate for each kind of work"): the front desk's part-timers as staff accounts,
// kinds of work with their rates, hours per day and ride, what we owe over a range or picked rides, Mark as paid,
// payments with undo, pay slips and statements, 88 strings in each language (the Team part; the English strings sit
// in the core). Here, on d5c7f43e: staff 471.8 (~474.0 on the runner), core 251.1 (~252.4).
// Staff 475 -> 478 (2026-10-07): no Walk-in on the pool session, a Saturday ride or Run for Her, no Add rider on
// Petromin or a circuit night (+0.1 KB); the staff half was at 472.0 here (~474.2 on the runner), inside 2.5 KB of 475.
// Customer 218 -> 219, staff 478 -> 480 (2026-10-08): the three T100 race badges (T100 / T50 / T25, the owner: "do
// badges for completing the t100 races that will take place in jeddah"), their drawings and 9 strings in each
// language. main was already at 216.8 / 477.2 on the runner; here 215.9 / 475.3 local.
// Customer 219 -> 221, staff 480 -> 498, core 254 -> 262 (2026-10-09, branch s1009-settings): Settings > Business and
// > Pricing (the hard-coded values and fares an admin now changes, with the riders' public copy and fares read at boot),
// saved views on six lists, Team accounts (invite, disable, temporary password, presets, caps), approvals, retention
// and the KPI card, 171 strings in each language (the English sit in the core). Here: customer 218.2, staff 493.1,
// core 258.8 local (main was 216.3 / ~477 / 251.2).
// Staff 480 -> 496, core 254 -> 257 (2026-10-09, builder S4): fleet condition (the check after a return,
// incidents, the maintenance log), stock movements (receive at cost, reasons, history, value, CSV import) and
// the workshop's payment, parts and reports - mostly in the fleet / inventory / workshop parts, but 145 strings in
// each language whose English sits in the core (~2 KB gz). Here: staff 492.0, core 254.2 local.
// Staff 480 -> 484, core 254 -> 257 (2026-10-09): personal customisation (Start on, the phone tab bar, filters kept per
// section and synced, text size, density, the bell's read state on the account, templates in every language) and 18
// strings in each language; here 480.2 / 253.8 local.
// Staff 480 -> 494, core 254 -> 257 (2026-10-09, builder S5): Analytics months / reports inbox / year-on-year, acting on a
// selection, the employee-list import and a customer's own activity, 111 strings in each language (English in the core).
// Staff 480 -> 498, core 254 -> 257 (2026-10-09): the money controls (audit trail panel and search, void/refund reasons,
// the till with its Z-report, the exceptions and Team reports; staff part "money", 16 KB) and their ~125 strings, which
// sit in the core with every staff string. Here 491.9 / 253.0 local, from 476.7 / 251.2.
// Staff 480 -> 486, core 254 -> 259 (2026-10-09, s1009-desk): the front desk round (local bike numbers, the
// type/size warning, Sending and the failed check-in bar, single check-in Undo, bulk No-show, the live count,
// desk keys, Close out's per-bike marks, the Petromin bike) and 33 strings in each language; the night's
// summary went to the cashier part. Here 255.0 core / 481.6 staff local (~2 KB more on the runner).
// Staff 480 -> 483, core 254 -> 255 (2026-10-09): the accessibility and consistency pass (theme choice, shortcut
// switch, named buttons and toggle states, sortable headers as buttons, captions, 17 strings in each language);
// here staff 479.2, core 252.3 local (~481 / ~253.6 on the runner), inside 2.5 KB of the old limits.
// Round 2 (2026-10-09/10, s1010-int, after the perf branch): the staff strings only one part says live in that part
// (partLangKeys) and each account loads only its sections' parts; with the round's features (desk notes, My shift,
// the desk outbox, the kiosk, deposits, house rides, reminders...) measured here at customer 224.1, staff 577.1 and
// core 259.0 KB local. Limits: customer +2, staff +5, core +6 (rounded up). New staff code goes in a part.
// With R7 merged (ride reminders, waitlist offers: the 'remind' part ~9 KB, the rider's /?claim= page ~1.5 KB on the
// customer half) measured 225.8 / 588.2 / 260.8 KB local; the same margins give 228 / 594 / 267.
// With R6 merged (personal data masked until shown: the mask and its look log in the core, ~2.6 KB, since every roster
// row draws through them; History > Data access in the money part) measured 226.4 / 592.8 / 265.3; the same margins give 229 / 598 / 272.
// Staff 598 -> 602 (2026-10-10): Instagram followers on the reports (column, total, average, the builders' line) and
// against the community's average on the accounts lists and the applications' cards, with the members' Instagram ask:
// 596.3 KB here was 599.0 on the runner; +4 restores the margin.
// Customer 229 -> 232 (2026-10-10, the "less AIsh" second pass): the session picker's day headings, the empty My
// Bookings' next ride, the account's sentences in place of its meters: 227.3 KB here, about 228.7 on the runner; +3
// restores the margin.
// staff 606 -> 612 (2026-10-11): sort and filter inside every report (_rpLive) took the last of it, and CI's
// gzip reads ~3 KB more than a Mac's (604.7 here, 607.5 there).
// Customer 232 -> 235 (2026-10-12): Petromin Days, the Petromin tag holders' card and its check (petromin_member):
// 230.9 KB here, about 232.2 on the runner; +3 restores the margin.
// Staff 612 -> 616, core 272 -> 276 (2026-10-14, the bug hunt): ~30 workers' guards and fixes, and the split now keeps in
// the core what core code reached only by name calls (_remTargets, _socLinkHtml, _sessRawTime sat in parts and threw):
// core 271.4 / staff 607.7 here, ~272.7 / ~610 on the runner; +4 each restores the margin.
// Customer 235 -> 238, staff 616 -> 620, core 276 -> 279 (2026-10-17, Defe's places on the Saturday ride): the partner
// ticket line, the members' own-bike limit, ?signin=, the partner chip, filter, report column and Bookings panel:
// customer 233.6 / staff 610.7 / core 274.2 here, 235.0 / 613.3 / 275.3 on the runner; +3 / +4 / +3 restores the margin.
// Customer 247 -> 250 (2026-10-18, the DEFE 5KM Run): its date card, the runner step's filled-in details, the
// "registered for the race?" question and its strings: 245.8 KB here, about 247.1 on the runner; +3 restores the margin.
// Staff 628 -> 632, core 281 -> 284 (2026-10-23, Defe's several codes with their own places): the codes list in the
// Bookings partner panel, its add/remove/save and strings: staff 625.3 / core 279.1 here, 628.0 / ~280.5 on the
// runner (ca0c85b2 was refused at 628.0); +4 / +3 restores the margin.
// Staff 632 -> 634 (2026-10-23, Last login on every account row and as a sort): ~0.7 KB more; +2 keeps the margin.
// Staff 634 -> 641 (2026-10-23, the Victory Lap report builder in the vlap part): ~0.8 KB more; 634.8 here but 637.6 on the
// runner (0e11bb37 was refused at 637), so +7 restores the margin.
// Customer 253 -> 256 (2026-10-23, Petromin's invitation per night): its pop-up before booking, the ticket block and
// strings, on top of Victory Lap's ticket question: 251.9 KB here, 253.5 on the runner (a89901fd was refused); +3
// restores the margin.
// Staff 641 -> 645, core 284 -> 288 (2026-10-23, names for Defe's codes and more Bookings filters and sorts): code, shirt,
// ride group, gender, age, nationality and special needs filters, a Sort by list, and their strings: staff 638.0 / core
// 284.2 here, about +3 / +1.5 on the runner; +4 / +4 restores the margin.
// Staff 645 -> 650 (2026-10-23, the partner (Defe) report builder in the vlap part, 43 strings in each language; the vlap
// part's strings now ride in lang/staff-vlap-<code>.json): about +5.8 KB here, so ~646.5 on the runner; the core gains
// ~0.2 and keeps 288.
// Staff 650 -> 655, core 288 -> 291 (2026-10-23, staff comments on bookings and applications: the thread, the roster's
// mark, the menu row and the cards' line, in the desk core because the roster names them): staff 648.4 / core 287.0 here,
// 650.3 / 288.1 on the runner (23094324 was refused); +5 / +3 restores the margin.
// Staff 655 -> 661 (2026-10-25, Applications: what changed on each pending card, its checks, and Invite / Ask for changes
// on several at once with one sheet of messages, in the community part with 36 strings): staff 657.0 here, so ~659 on the
// runner; the core stays 289.0. +6 restores the margin.
// Staff 661 -> 665, core 291 -> 294 (2026-10-27, the staff panel tidy: one opening for every section, the Bookings figures
// bar and the views under each view's title in the desk core, folded table columns with two sort buttons, Analytics' two
// named rows, the waitlist's fixed slots, the Team report's date guard): staff 657.6 / core 289.3 here, ~659.8 / ~290.6 on
// the runner, inside the 2.5 KB the runner can add; +4 / +3 restores the margin.
// Staff 665 -> 668, core 294 -> 297 (2026-10-28, a staff device's copy of the bookings and the riders moved out of the
// customer half: _syncFetch became an entry point, and the copy - now read whole page by page and kept as it comes - went
// with it into the desk core): customer 254.8 -> 252.8 KB here (0.8 below where it stood before the change), core 291.0 ->
// 293.3 and staff 659.5 -> 661.7 here, ~294.6 / ~663.9 on the runner; a staff device downloads what it did. +3 / +3
// restores the margin.
// Customer 256 -> 258, staff 672 -> 676, core 300 -> 305 (2026-10-28, the staff review's first batch: Close out's paid list,
// early warning and Close's question, the bell's open-nights kind (its NT_KINDS entry and item hook ride in the customer
// half), one card/cash/not-recorded split for every money screen, the Petromin billing period and its rides still out, the
// sticky check-in footer, the search fold with its another-night line, and the walk-in's picked bike type): customer 253.9,
// staff 668.9, core 301.2 here, about 255.3 / 671.0 / 302.5 on the runner; +2 / +4 / +5 restores the margin.
// Customer 258 -> 261 (2026-10-28, the Arena Heros Hybrid Race: its card, its athlete step, its ticket lines and Change
// details, its share-gate words, the privacy notice's rows and 27 strings, all on a rider's page): customer 253.9 -> 257.7 KB
// here, about 259.1 on the runner; +3 restores the margin (staff 670.8, core 301.6 here, inside theirs).
// Staff 676 -> 683, core 305 -> 310 (2026-10-29, the staff review's second batch: VIP, default payment and the walk-up
// house through the server's approval, the second tap on gender and tags, Team's PIN and the deposit's card slip; requests
// not approved kept out of every bulk path, one-tap return, the picker's drawer check-in, emergency contact and No waiver
// yet with the desk's waiver sheet, the places warning; Analytics' three targets, held sessions, billed to companies and
// the Product filter): staff 678.7, core 305.9 here, about 680.8 / 308.0 on the runner; +7 / +5 restores the margin
// (customer 257.7 here, inside its own).
// Staff 706 -> 708, core 316 -> 318: a blood night's filters and sorts (703.3 / 314.7 here; CI reads about 2.2 / 1.6 more).
// 2026-11-05: the Volunteers section, a part of its own, which only its accounts fetch: staff 708 -> 726; customer 275 -> 277 for My Account's volunteering card and the notice's two rows (CI reads about 2.2 / 1.6 more).
// 2026-11-11 staff round s10 (51 items: the desk's bulk writes in one call each and the walk-in in one dialog; one roster
// paint per frame and the row undo gone, an admin's check-in undo in History > Log; the Saturday confirm, Hand the keys'
// payment, Check in all paid and the docked check-in; section headers with More and Desk tools, People's and Sessions'
// Summary, the account window's side panel; one toolbar per office list, declared filters, saved views for more sections,
// People in groups, Team's search; the rail in six groups, the palette, the bell's office kinds, the Dashboard's office
// card and seven nights, the leave-without-saving guard; section rights, accessibility, Arabic rail labels; handover
// notes, incidents and places left by type): staff 936 -> 956, 952.3 KB measured after merging main's Community tab
// rebuild, volunteer enhancements and ticket on top (943.7 after the first merge; each builder alone sat at its budget; the parts carry what they could: close-out, the No-show question, Check in all paid, notes and incidents
// are in the desk part, so the core stays at 338.8, inside 346 unraised). Customer 323.8, inside 326.
// 2026-11-11, the community form rework (the rider password rule with its list of common passwords and one box with
// show/hide, the Privacy Notice's guardian row, the applications' parent or guardian line and the Form drop-off dialog):
// about +1.0 customer and +1.9 staff here; customer 326 -> 328 and staff 939 -> 943 keep the margin.
// 2026-11-11 staff round s10 second batch (D10 checklists, D11 door, per-type caps, follow-ups/WhatsApp log/search operators,
// People parts), merged with main again (sports in the account report builder, the community form rework): staff 956 -> 978,
// 974.5 KB measured + 3 (main alone sat at 943). The customer half (326.1, main's 328) and the desk core (329.1 / 346) are not raised;
// the core went down with People's and the session report's parts (item 47).
// Then staff 978 -> 982: CI reads the staff half about 4.4 KB over a local build (934.9 on 18937aa0 against 930.5 here), so
// 974.5 locally would read about 978.9 on the runner and fail the deploy; 982 keeps about 3 KB of room there.
// Then staff 982 -> 985 with main's account archive merged in (976.9 locally, about 981.3 on the runner).
// 2026-11-12, yoga (Hatha Yoga for Cyclists, a kind of its own inside MicroMobility Experiences: its date card, flow, ticket
// and Details): customer 327.5 here, about 329.5 on the runner (CI reads about 2.0 more); customer 330 -> 332 keeps the margin.
// 2026-11-13, the Farm House Night (a kind of its own inside MicroMobility Experiences: its rust date card with the fanned
// feathers, the family step, the farm skin, the ticket in cream and rust, the featured card): customer 356 -> 358 (353.6 locally,
// 355.7 on the runner); staff 1086 -> 1090 (the family's Approve, the Arrival and Dinner labels: 1081.1 locally, 1086.0 on the runner).
// 2026-11-13, later: the waivers for everyone on a booking, the farm night's own waiver and the venue's Instagram on the ticket:
// customer 358 -> 361 (355.3 locally, about 357.4 on the runner).
// The Waitlist by bike (2026-12-08, migration 20261209130000): core 392 -> 396 for the Hybrid / Mountain / Road pages,
// each row's choices with height and fitted size, and the bike pop-up every way onto the list asks (392.8 KB here; the
// Waitlist is a desk section, so it is core, not a part). Riders' half unchanged.
// 2026-12-24, the full review's fix round (the 2026-12-22 review's fixes across the rider and staff screens, the hand-written
// modules, the stylesheet and the build's guards) added the weight: local customer 409.4 / staff 1662.4 / core 432.5 / rider
// extras 528.4 KB, and CI reads more than a local build (+4 / +8 / +4 / +4 kept): customer 406 -> 414, staff 1648 -> 1671,
// core 434 -> 437, rider extras 524 -> 533.
// 2026-12-25, the fix round merged with main (the Riyadh Marathon Build Up Race, the work check-in, the featured survey, the
// survey results' four views, the Saturday check-in by location, Add to waitlist; main's own staff figure was 1662): local
// customer 411.1 / staff 1675.8 / core 434.3 / rider extras 530.6 KB, with the same room for what CI reads over a local build
// (+4 / +8 / +4 / +4): customer 414 -> 416, staff 1671 -> 1684, core 437 -> 439, rider extras 533 -> 535.
// 2026-12-25 later, merged with main's Bike crew role (its own lazy part, about 8 KB gzipped, fetched by Bike crew accounts only):
// local staff 1684.0 KB, the same room kept for CI: staff 1684 -> 1692; the other three as they were.
// 2026-12-25 last, what the independent review of the fix round found, and the app's side of the database fixes: local customer
// 410 (an applicant's page left app.js for a rider part, about 4 KB) / staff 1693 / core 437.6 / rider extras 538, and CI reads
// 2.3 / 8.4 / 2.2 / about 1 KB more for the same files (measured on main 07aab3b40): staff 1692 -> 1705, core 439 -> 442, rider
// extras 535 -> 542; the customer figure stays.
// 2026-12-25, the enhancement packages (the blind till count and its moves, incidents followed up, the collection wait, a form that
// never saves over another desk's change, the staff halves of the volunteer and vendor portals, credit notes, stolen numbers):
// local customer 412.0 / staff 1715.3 / core 442.3 / rider extras 539.7 KB, with the same room for what CI reads over a local
// build (9.1 and 2.4, read on CI run 51764714528: 1724.4 and 444.7): staff 1705 -> 1726, core 442 -> 446. The customer figure and the rider extras stay.
// 2026-12-25 later, who opened an account, the second step at sign-in and suspended sign-ins (their own part, access, 3 KB, and
// the sign-in card's code step in the core): local staff 1720.7 / core 443.5, CI about 1729.8 / 445.9: staff 1726 -> 1732, core 446 -> 448.
// 2026-12-25 evening, the rail and bell numbers in one request: _secPolls moved from the riders' app.js to the core (the riders'
// half is 1.4 KB lighter for it). Local staff 1723.0 / core 445.9, CI about 1732.1 / 448.3: staff 1732 -> 1736, core 448 -> 451.
// 2026-12-25, the owner's 61 picks (booking app and staff panel), then cold code and words out of app.js: local customer 424.4 ->
// 408.6 (Details and the badge pop-up to rider parts, some 640 words to the parts or the staff files that say them). Merged with
// main and the Arabic round: customer 411.3, staff half 1755.0, desk core 461.0 (it carries the staff words riders used to
// download), rider extras 625.4 KB. The customer figure stays; the other three are the local figure and 1.5 %, which holds what
// CI reads over it: staff 1732 -> 1781, core 448 -> 468, rider extras 544 -> 635.
// 2026-12-30, Merch > Releases with a count per size (the merch part, fetched by the accounts that open Merch): 1772.2 KB
// locally on a main that had grown to about 1771 itself, and CI reads about 9.4 over: staff 1781 -> 1795.
// 2026-12-31, the 170 picks for the staff site, the forms, the portals and security, joined with the riders' round: 428.3 / 1945.6 /
// 525.7 / 691.2 KB locally, and CI reads about 2.2 / 9.2 / 2.3 / 3.2 over (run 52830551413). Customer 426 -> 433 (the two sentences
// for trouble, a sign-in on a new device in Updates, the lesson's links), staff 1795 -> 1970 (thirty new sheets, nearly all in their
// sections' lazy parts), core 468 -> 535 (the log in the reader's language, the desk's queue, leave warnings), rider extras 692 -> 702.
// 2027-01-01, the water of a session: its lazy part (water: the pop-up, the brand list, the report) and its words in ten staff
// packs, about 9.5 KB: 1962.1 KB locally and CI read 1971.6 (run 53147971456). Staff 1970 -> 1978; the other three stay.
export const SIZE_BUDGET_DEFAULT_KB = { customer: 433, staff: 1978, core: 535 }; // 2026-12-24, the Bike crew role: its own lazy part (bikecrew, about 8 KB gzipped, fetched by Bike crew accounts only) on top of a main CI read at 1658.3 KB: local 1658.1 with it, so CI about 1666.5: staff 1662 -> 1672. 2026-12-24 later, the survey results in four views (written answers with their owners, search, sort, grouping, an answer on a chart as a filter; all in the surveys part, about 3 KB gzipped with its words in 11 languages) and the Saturday check-in by location or code pushed after it: CI read the staff half at 1658.3 KB on 7e68091d5 (1654.3 before the two): staff 1656 -> 1662. Before: 2026-12-24, the work check-in (a part-timer's own pop-up in Settings' part, the admins' Check-ins in Team's): the staff half is 1643.9 KB locally, which CI reads about 7 KB higher: staff 1648 -> 1656. 2026-12-22 later, CI read the scanning round at customer 403.5 / staff 1642.0 / core 431.5 KB (local 401.2 / 1632.3 / 429.4): customer 404 -> 406, staff 1642 -> 1648, core 432 -> 434. 2026-12-22, the scanning and check-in round (47 items: camera kept between riders and read off the main thread, the live ticket code's check, one scanner mode bar and banner headlines, the scanner gun on every staff screen, bulk holds, the owing and pace figures, undo through one server call, the offline outbox kinds, the way-in marks and failed-scan queue; the report, phone check and release no-shows in lazy parts): local staff 1632.3 / core 429.0 KB, CI reads ~7 / ~2 KB more: staff 1624 -> 1642, core 419 -> 432. 2026-12-21, more ride details (climb, ride time, what to bring, meeting point and important notes in Details, the Friday Ride's one-ride dates, their words in 11 languages): local customer 399.5 / staff 1612.6 / core 415.4 KB, CI reads ~1.9 / ~7 / ~2 KB more: customer 402 -> 404, staff 1620 -> 1624. 2026-12-21, who a ride suits (levels, difficulty, pace and notes per group on the ride cards, the group pills and Details, words in 11 languages): local customer 398.8 / staff 1611.2 / core 415.3 KB, CI reads ~1.9 / ~7 / ~2 KB more: customer 400 -> 402. 2026-12-20, tag settings (the Tags page's editor, a row and a stylesheet for each tag staff make, shown wherever the work tags show): local staff 1608.7 / core 414.9 KB, CI reads ~7 / ~2 KB more: staff 1614 -> 1620, core 416 -> 419. 2026-12-19, with the birthday cake: local customer 394.9 / staff 1602.5 KB, so customer 398 -> 400 and staff 1610 -> 1614. 2026-12-18 night, the People round (28 items) on top of the Applications and Team rounds: local customer 392.1 / staff 1600.0 / core 411.9 KB, CI reads up to ~2.1 / ~7 / ~1.3 KB more: customer 395 -> 397, staff 1600 -> 1610, core 414 -> 416. Before it, 2026-12-18 later still, the Team round (Access rows, filters and grid, person window, leave the team, My access, Rota with tonight's crew, hours that follow the rota, payroll; staff +13.6 KB and core +2.3 KB locally on its own base, CI reads about 7 / 2.2 more): staff 1590 -> 1600, core 412 -> 414. Before: 2026-12-18 later, the T-shirt size (booking step, check-up ask, My Account field; +1.7 KB in the customer half, local 391.9, CI reads about 2 more): customer 393 -> 395; its staff side (Bookings chip, the Saturday section's sizes card and setter) builds the staff half at 1578.0 locally, about 1585 on CI: staff 1586 -> 1590. Before: 2026-12-18 staff 1580 -> 1586: the Applications round (live reads, claims, history, merge, volunteers list, report, CSV) builds the staff half at 1576.6 locally, CI reads about +7. Before that: 2026-12-15, the Saturday rating apart from its restaurant and the posters' links (CI read the customer half at 391.4, +2.1 over the local build): customer 391 -> 393; before: 2026-12-13 later, JCC Volunteers + rider link + access hours (staff half ~+6 KB, desk core ~+2 KB locally): staff 1573 -> 1580, core 408 -> 412; before: 2026-12-13, the Saturday ride section round two (CI read 1566.0 on 34a16e23e: 1566 -> 1573) (six slices: requests, leads and bikes, morning self check-in, walk-in and booking numbers, weather, route and next draft, after and iPad; all in the satride part, about 27 KB gzipped with its words in 11 languages, core +1.2 KB): staff 1543 -> 1566 (local 1558.5; CI reads about 7 KB over a local build). Before: 2026-12-12, the Saturday ride's own section (its own part satride, about 16 KB gzipped with its words; the desk core +0.4 KB for its registrations): staff 1526 -> 1543 (+17 KB local: 1510.4 -> 1527.6 on its own base, 1530.8 merged with main's Forgot password section and request batching; CI reads about 7 KB over a local build). Before: 2026-12-11, fewer requests from a rider's page at the rush (several reads in one request, the shared reads from Cloudflare's cache, in the request layer both halves share; about 2 KB gzipped): customer 388 -> 391 (local 385.2, and CI reads about 2 more). Before: 2026-12-11, the staff search boxes' one matcher (_sxHit: words in any order, other spellings, slips, Arabic / Latin; about 1.3 KB gzipped in the desk's core, none in the customer half): staff 1521 -> 1526, core 405 -> 408 (local 1513.9 / 402.9, and CI reads about 7.4 / 2.2 more). Before: 2026-12-11, the Saturday ride's breakfast pass and its own-bike question: customer 385 -> 388 (CI read 385.2 at f579e8dd, local 383.1; CI now measures about 2 KB over a local build). Before: 2026-12-10, T100 open to all + Friday Ride for its tag + the Friday Ride's announcements: staff 1518 -> 1521 (main read 1517.8 on CI, local 1510.4; this change +0.2 local). Before: 2026-12-09, Accounts by ride code (its own part codeacc, about 7 KB gzipped with its words): staff 1512 -> 1518 (local 1504.9, CI read 1512.4 on 41ced4f8). Before: The 2026-12-09 bug hunt's 340 fixes (local 374.5 / 1496.8 / 398.7; CI reads about 2.1 / 7 / 2.2 more). Before: // The UX round on the Bookings layout round (2026-12-08): customer 420 -> 379 now that one-off events load from rider-parts/ (local 374.1, so the saving holds); staff 1500 -> 1504 and core 398 -> 401 for the round's shared staff helpers (local 1491.3 / 397.3; CI reads about 7 / 2.2 more)
// The customer figure is FROZEN at 416 (404 when the freeze was written; the fix round of 2026-12-24 merged it with main's 406 and its own weight: 414; merged again on 2026-12-25 with main's Riyadh Marathon race and featured survey: 416) (full review 2026-12-22: it rose from 232 to 404 in eleven weeks, a few KB above each
// new feature): a new session kind, its flow and its words ship as a RIDER_PARTS entry, not in app.js; the figure only goes down
// (tests/build-checks.spec.ts holds it). `rider` counts what a rider's phone fetches besides the two halves: every rider part
// (.js and .css), app.css and the hand-written rider modules (member-hub.js, rider-results.js ...), so bytes moved out of
// app.js still count somewhere (2026-12-22: local 515.1 KB, and room for what CI reads over a local build: 524).
// 2026-12-25, the 156 enhancements: the nutrition label and the Add to Home Screen pop-up left app.js for the parts, and CI reads
// this half about 2.5 KB over a local build: 635 -> 640.
// 2026-12-28, Victory Lap 2nd Edition paid on the organiser's website: its last step (Singles, a Doubles team, an athlete still to be
// paired), the ticket's lines and the bank rows the ticket pop-up shared rode into the race part, because app.js has no room left
// (415.9 of 416 on CI). Local 637.6 KB read 640.4 on CI (run 52349619674), and the Doubles words came after: 640 -> 644.
// The AlUla Trail Race Trip (2026-12-28): a rider part of its own (1.6 KB + its skin) and its words in the fourteen packs, and the race pop-up and the transfer pop-up, which left app.js (no room: 415.9 of 416 on CI) for the ktri and race parts: 644 -> 648.
// A race badge's time (2026-12-30): the time's switch and the ask to link a result first in badge-share.js, with their words in the
// fifteen packs, about 0.7 KB on a half that main already read at 647.6 on CI (run 52650544673 read 648.3 with them): 648 -> 652.
// A change said first (2026-12-30): a rider's move or edit asks before anybody would wait or pay more (customer_booking_change); its
// question, its words and the one-write save ride in the attend part (about 2 KB), none of it in app.js beyond three short helpers.
// "Add to calendar" (the full hunt, 2026-12-30): the calendar file's code left app.js for the place part (the customer half is 1.1 KB
// lighter for it), with the whole days of a trip and a session's one time: 650.1 KB on a local build, about 653 on CI: 652 -> 655.
// Rider 655 -> 659 (2026-12-30, the second round of session themes: 14 new drawings and the four kinds that had none): 655.4 KB on CI.
SIZE_BUDGET_DEFAULT_KB.rider = 713; // 710 -> 713 the same day: the blood drive's and a group's pop-up left app.js for the part locked (customer half 1.5 KB lighter): 706.7 locally, 708.4 on CI before them // 706 -> 710 on 2027-01-01 later: the member card (part mcard, 3.0 KB): 705.1 locally, and CI reads about 3 KB over a local build // 702 -> 706 on 2027-01-01: the Volunteering page in full (part volun, 4.4 KB) beside the BBG tag: 701.3 locally, and CI reads about 3 KB over a local build // 692 -> 702 on 2026-12-31, both rounds together // // 2026-12-30, the customer experience picks (66 options): the sign-in form drawn in the page itself in every language (+6 KB on the customer half), the riders' goal, Create account's screens, text size and Riders I book for as rider parts: customer 416 -> 426 (420.9 locally, CI reads about 2.3 more), rider 659 -> 692 (683.7 locally).
export const SIZE_BUDGET_ENV = { customer: 'SIZE_BUDGET_CUSTOMER_KB', staff: 'SIZE_BUDGET_STAFF_KB', core: 'SIZE_BUDGET_CORE_KB', rider: 'SIZE_BUDGET_RIDER_KB' };

/** Bytes of the gzipped text, as zlib compresses it at its default level. */
export function gzipBytes(text) {
  return gzipSync(Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8')).length;
}

/**
 * @param bytes {{customer:number, staff:number}} gzipped byte counts of index.html and staff.js
 * @param env the environment to read the limits from (process.env in the build)
 * @returns {{ rows: {half:string,bytes:number,kb:number,limitKb:number,over:boolean}[], over: {}[], text: string }}
 */
export function checkSizeBudget(bytes, env = process.env) {
  const rows = ['customer', 'staff', 'core', 'rider'].filter((half) => (half !== 'core' && half !== 'rider') || bytes[half] !== undefined).map((half) => {
    const raw = env[SIZE_BUDGET_ENV[half]];
    const limitKb = raw === undefined || raw === '' ? SIZE_BUDGET_DEFAULT_KB[half] : Number(raw);
    if (!Number.isFinite(limitKb) || limitKb <= 0) throw new Error(`build: ${SIZE_BUDGET_ENV[half]}=${JSON.stringify(raw)} is not a size in KB`);
    const b = bytes[half];
    if (!Number.isFinite(b)) throw new Error(`build: no byte count for the ${half} half`);
    return { half, bytes: b, kb: b / 1000, limitKb, over: b > limitKb * 1000 };
  });
  const label = { customer: 'customer half (index.html + app.js)', staff: 'staff half (staff.js + staff-parts)', core: 'desk core (staff.js)', rider: 'rider extras (rider-parts + app.css + rider modules)' };
  const text = rows.map((r) => `${label[r.half]} ${r.kb.toFixed(1)} KB gzipped, budget ${r.limitKb} KB${r.over ? ' - OVER' : ''}`).join('; ');
  return { rows, over: rows.filter((r) => r.over), text };
}

// ── The customer system's colours (2026-09-30) ─────────────────────────────────────────────────
// styles.css ends with the CUSTOMER SYSTEM block, the one set of rules every rider screen answers to.
// Its colours live in its token list. A raw #hex, rgb() or hsl() in any other declaration inside the
// block is how the sprawl came back last time (five stacked reskins, 22 text colours on nine
// screens), so the build refuses it. Custom properties (--name: #hex) are the tokens and may hold
// raw values; everything else says var(--name). Since round two (2026-11-08) the wider colour
// functions are refused too: oklch(), oklab(), lab(), lch(), hwb() and color() (not color-mix(),
// which mixes tokens).
export const CUSTOMER_SYSTEM_START = 'CUSTOMER SYSTEM (2026-09-30)';
export const CUSTOMER_SYSTEM_END = 'END CUSTOMER SYSTEM';
const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/;
// Named colours (white, black, red ...) in a colour property are raw colours too; a url(), a var() or a token name is not read.
const NAMED_COLOUR = /\b(?:white|black|red|green|blue|yellow|orange|purple|pink|gr[ae]y|silver|gold|navy|teal|maroon|olive|lime|aqua|fuchsia|brown|cyan|magenta)\b/i;
const COLOUR_PROP = /^(?:color|background(?:-color|-image)?|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?)$/i;
const rawColour = (prop, value) => RAW_COLOUR.test(value)
  || (COLOUR_PROP.test(prop) && NAMED_COLOUR.test(value.replace(/url\([^)]*\)|var\([^)]*\)|--[\w-]+|"[^"]*"|'[^']*'/g, ' ')));
export function checkCustomerColors(css, allow = []) {
  const a = css.indexOf(CUSTOMER_SYSTEM_START);
  const b = a < 0 ? -1 : css.indexOf(CUSTOMER_SYSTEM_END, a);
  if (a < 0 || b < 0) return { found: false, offenders: [] };
  const firstLine = css.slice(0, a).split('\n').length;
  // comments keep their line breaks so the line numbers stay true
  const block = css.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const offenders = [];
  const re = /([-\w]+)\s*:\s*([^;{}]+)/g;
  let m;
  while ((m = re.exec(block))) {
    const [, prop, value] = m;
    if (prop.startsWith('--')) continue;
    if (rawColour(prop, value)) {
      offenders.push({ prop, value: value.trim(), line: firstLine + block.slice(0, m.index).split('\n').length - 1 });
    }
  }
  // The rider rules written AFTER the block's end banner (the newer rider sections, the event skins and tickets) answer to the
  // same refusal: a rule with body:not(.view-staff) in its selector and a raw colour is listed in `after`, less the ones
  // `allow` names (scripts/customer-colors-baseline.json: the skins that own their colours, a list that only shrinks);
  // `stale` is what the list names and is no longer there (full review 2026-12-22).
  const after = [], seen = new Set();
  const lineAt = lineIndex(css);
  (function walk(text, base) {
    let at = base;
    for (const tk of cssTokens(text)) {
      if (tk.kind === 'rule' && /body:not\(\.view-staff\)/.test(tk.prelude)) {
        const sel = tk.prelude.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
        for (const d of tk.body.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) {
          if (d[1].startsWith('--') || !rawColour(d[1], d[2])) continue;
          const key = `${sel} { ${d[1]}: ${d[2].trim()} }`;
          seen.add(key);
          if (!allow.includes(key)) after.push({ prop: d[1], value: d[2].trim(), sel, key, line: lineAt(at + Math.max(0, tk.text.indexOf('{'))) }); // the line of the rule's brace: the token starts with what precedes the rule
        }
      } else if (tk.kind === 'at' && tk.body) walk(tk.body, at + tk.open.length);
      at += tk.text.length;
    }
  })(css.slice(b), b);
  return { found: true, offenders, after, stale: allow.filter((k) => !seen.has(k)) };
}

// ── The kinds' colour sets (2026-11-13, the owner's pick C1 on the Experiences theming page) ──────────────────────
// Each kind's set lives in the customer system's tokens: --k-<kind> (its accent, read as text on white), --k-<kind>-tint
// and --k-<kind>-ink (the text and marks drawn on that tint). Both pairs must reach 4.5:1 (WCAG 2.2 AA, small text), so a
// colour picked by eye cannot slip under it. Answers the sets found and the pairs that fall short.
const relLum = (hex) => {
  // #RGB and #RGBA are doubled out, #RRGGBB and #RRGGBBAA read as they are (the alpha is not weighed); any other
  // length is no colour and answers NaN, which checkKindContrast reports instead of passing (bug hunt 2026-12-09)
  const h = hex.replace('#', ''), v = h.length === 3 || h.length === 4 ? h.slice(0, 3).split('').map((c) => c + c).join('') : h.length === 6 || h.length === 8 ? h.slice(0, 6) : '';
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return NaN;
  const ch = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
export const contrastRatio = (a, b) => { const [x, y] = [relLum(a), relLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export function checkKindContrast(css) {
  const a = css.indexOf(CUSTOMER_SYSTEM_START);
  const b = a < 0 ? -1 : css.indexOf(CUSTOMER_SYSTEM_END, a);
  const block = a < 0 || b < 0 ? '' : css.slice(a, b);
  // Every definition of every --k-<kind>[-tint|-ink] token, digits in the name too (t100r), whatever the value: a kind is a
  // name with a -tint or -ink token, or whose own token holds a colour (not --k-art: var(...), --k-lean: -9deg); a value that
  // is no #hex is reported as unparsed, and a token set twice (a skin's override) is measured each time (full review 2026-12-22).
  const tok = {};
  for (const m of block.matchAll(/--k-([a-z0-9]+)(-tint|-ink)?\s*:\s*([^;}]+)/g)) (tok[m[1] + (m[2] || '')] ||= []).push(m[3].trim());
  const COLOURISH = /^(?:#|(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\()/i;
  const kinds = [...new Set(Object.keys(tok).map((k) => k.replace(/-(?:tint|ink)$/, '')))]
    .filter((k) => tok[`${k}-tint`] || tok[`${k}-ink`] || (tok[k] || []).some((v) => COLOURISH.test(v)));
  const hexOf = (v) => (v && /^#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})$/.test(v) ? v : v ? 'x' : undefined);
  const short = [];
  for (const k of kinds) {
    const acc = tok[k] || [undefined], ink = tok[`${k}-ink`] || [undefined], tint = tok[`${k}-tint`] || [undefined];
    const pairs = acc.map((v) => [`--k-${k} on white`, hexOf(v), '#FFFFFF']);
    for (let i = 0; i < Math.max(ink.length, tint.length); i++) pairs.push([`--k-${k}-ink on --k-${k}-tint`, hexOf(ink[Math.min(i, ink.length - 1)]), hexOf(tint[Math.min(i, tint.length - 1)])]);
    for (const [what, fg, bg] of pairs) {
      if (!fg || !bg) { short.push({ what, ratio: 0, why: 'missing' }); continue; }
      const r = contrastRatio(fg, bg);
      if (!Number.isFinite(r)) short.push({ what, ratio: 0, why: 'unparsed' });
      else if (r < 4.5) short.push({ what, ratio: Math.round(r * 100) / 100 });
    }
  }
  return { kinds, short };
}

// ── No emoji (the owner, 2026-09-30: "use no emojis always create your own icons") ─────────────
// An icon is drawn (the rider's _CU set, the staff's _ART set); an emoji or a pictograph standing
// in for one is refused anywhere in the source, message templates and comments included.
// Read by the build: app.src.html and the files it includes, the hand-written modules that ship, service-worker.js, styles.css,
// functions/ (less the generated wallet-pass.js) and scripts/wallet/; the i18n packs by scripts/check-i18n.mjs (full review 2026-12-22).
// Also the characters drawn as emoji by default outside those blocks (watch, hourglass, the media and clock marks, the
// curved arrows, the big squares, the wavy dash and the circled ideographs; bug hunt 2026-12-09): with no FE0F after
// them they slipped through.
export const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2B50}\u{2B55}\u{FE0F}\u{231A}\u{231B}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{2934}\u{2935}\u{25FD}\u{25FE}\u{2B1B}\u{2B1C}\u{3030}\u{303D}\u{3297}\u{3299}]/u;
// typographic marks that are not emoji and are allowed: ✓ ✕ ✎ ★ (staff tables still print them)
const EMOJI_OK = new Set(['\u2713', '\u2715', '\u270E', '\u2605']);
export function checkNoEmoji(text) {
  const out = [];
  text.split('\n').forEach((l, i) => {
    for (const ch of l.match(new RegExp(EMOJI_RE.source, 'gu')) || []) if (!EMOJI_OK.has(ch)) { out.push({ line: i + 1, ch, text: l.trim().slice(0, 120) }); break; }
  });
  return out;
}

// ── The phone-number rules' version (2026-10-04) ───────────────────────────────────────────────
// The app asks for assets/phone-rules.json?v=PHONE_RULES_V, and /assets/* is kept a week by the
// browser (and served cache-first by the worker for a ?v= address): rules rebuilt without moving the
// version reached nobody for up to a week. The file carries the version it was built from ("v"),
// so the two have to agree. Answers an error message, or null.
export function checkPhoneRulesVersion(src, rulesJson) {
  const m = src.match(/const PHONE_RULES_V='([^']*)'/);
  if (!m) return 'PHONE_RULES_V was not found in app.src.html';
  let v;
  try { v = JSON.parse(rulesJson).v; } catch { return 'assets/phone-rules.json does not parse'; }
  if (String(v) !== m[1]) return `assets/phone-rules.json is version ${JSON.stringify(v)} but app.src.html asks for PHONE_RULES_V='${m[1]}' - set PHONE_RULES_V to the file's version so the new rules are fetched`;
  return null;
}
