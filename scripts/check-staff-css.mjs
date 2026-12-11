// The staff screens' type, weight and radius stay on their tokens (staff round s10, item 27, 2026-11-11).
// The Soft Solid tokens (styles.css, body.view-staff) set one type scale (--sf-fs-xs .. --sf-fs-2xl: 12 / 13 / 15 / 17 /
// 22 / 28px, in rem so a phone's text-size setting reaches them), weights 400 / 500 / 600 and the radius ladder
// 4 / 8 / 12 / 14 / 16 / pill. A sweep moved every staff rule onto them; this check keeps it there. In every rule only
// the staff screens can match (the same test that keeps those rules out of the customer's app.css, staffSelTest in
// scripts/split-staff.mjs) it fails on:
//   - a font-size (or a font shorthand) with a raw px length outside a var() (a token, or a token with a px fallback, passes);
//   - a font-weight above 600 (700, 800, 900, bold, bolder);
//   - a border-radius with a raw length (since the token sweep of 2026-12-08; it allowed the ladder's own numbers before):
//     0, 50% / 100% and var() pass, every other length names an --sf-r-* step;
//   - a raw hex colour outside a custom property (the token sweep: a colour is named once, as an --sf-* or other token,
//     and the rules use var(); declaring a token with a hex value is where colours live, so -- properties pass);
//   - a raw z-index number (the token sweep: the staff layers stand on the --z-* ladder at the top of styles.css; 0,
//     auto and var() pass).
// The few intentional exceptions are listed in scripts/staff-css-allow.json, each with its reason: { "sel": a piece of
// the selector, "prop", "value": the declared value, "why" }. An entry that no longer matches anything fails too, so the
// list never keeps an exception the CSS dropped.
// The rules written before the token sweep that still carry a raw hex colour or radius are listed in
// scripts/staff-css-baseline.json, in the same form: a list that only shrinks (an entry whose rule changes no longer
// matches and fails as stale; take it out, and the changed rule then has to use a token). Write it again with
// `node scripts/check-staff-css.mjs --write-baseline` only when a merge renamed selectors, never to let a new rule in.
//
// Usage: node scripts/check-staff-css.mjs [--stats]   (reads the built index.html, app.js, staff.js and staff-parts/;
// exit 1 on any offender). The build runs it on the texts it has just built (build-html.mjs).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cssTokens, splitSelectors, staffSelTest, requiredNames } from './split-staff.mjs';

const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
// The staff view's own markup ships inside the customer's index.html (hidden), so staffSelTest alone calls a rule like
// `#tab-cashier .sl-lbl` shared. These hosts are only ever shown to staff: the section panels under #view-staff and the
// staff dialogs' hosts (the customer's page never opens them), so a selector that needs one is a staff rule too.
export const STAFF_HOSTS = new Set(['view-staff', 'tab-queue', 'tab-satride', 'tab-waitlist', 'tab-sessions', 'tab-lockers', 'tab-inventory', 'tab-cashier',
  'tab-store', 'tab-payments', 'tab-custombikes', 'tab-merch', 'tab-community', 'tab-customers', 'tab-badgereq', 'tab-ask', 'tab-testimonials', 'tab-surveys', 'tab-chat', 'tab-market', 'tab-safety', 'tab-forgotpw', 'tab-care', 'tab-analytics', 'tab-history', 'tab-website', 'tab-catalog',
  'tab-workshop', 'tab-messages', 'tab-ambassadors', 'tab-volunteers', 'tab-vendors', 'tab-team', 'tab-settings', 'tab-dashboard', 'tab-bikes',
  'pin-modal', 'bike-modal', 'checkin-modal', 'edit-price-modal', 'optlist-modal', 'return-pay-modal', 'return-modal', 'cust-modal',
  'bike-profile-modal', 'cashier-modal', 'receipt-edit-modal', 'team-mgr-modal', 'cancel-reason-modal', 'walkin-modal', 'op-gate-modal',
  'wl-add-modal', 'wl-ask-modal', 'comm-add-modal', 'rider-walkin-modal', 'jcc-group-modal', 'group-edit-modal', 'new-acct-modal', 'booking-edit-modal',
  'booking-note-modal', 'print-opts-modal', 'qnum-edit-modal', 'reschedule-modal', 'scan-modal', 'rider-modal', 'rider-report-modal',
  // the dialog hosts the sections draw for themselves (Store, Payments, Marketplace, Lockers, Ask, the desk; ui30, 2026-11-30)
  'sto-modal', 'sto-dlg', 'sto-pe', 'pay-rf', 'xp-pk', 'sps-dlg', 'sps-sup', 'sps-cam', 'spc-dlg', 'mk-modal', 'mks-pop', 'lk-as', 'lk-modal', 'lk-rent',
  'lk-hand', 'lk-ed', 'lk-item', 'lk-out', 'ask-pop', 'desk-sheet', 'eon-modal', 'ptc-modal', 'dep-modal', 'dq-modal', 'mny-modal']);
/** staffSelTest, widened by STAFF_HOSTS. */
export function staffRuleTest(customerText, staffText) {
  const base = staffSelTest(customerText, staffText);
  return (sel) => base(sel) || requiredNames(sel).some((n) => STAFF_HOSTS.has(n)) || hostGroup(sel);
}
// `:is(#lk-ed,#lk-item) .x` needs one of the hosts in the group, so it is a staff rule when every one of them is a staff
// host (requiredNames leaves an :is() group out, as one of its names alone is not required). Not inside a :not().
function hostGroup(sel) {
  const s = sel.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');
  return [...s.matchAll(/:is\(([^()]*)\)/g)].some((m) => {
    const alts = m[1].split(',').map((a) => a.trim());
    return alts.length > 0 && alts.every((a) => /^#[\w-]+$/.test(a) && STAFF_HOSTS.has(a.slice(1)));
  });
}
const LADDER = new Set([0, 4, 8, 12, 14, 16]);

/** The declarations of a rule body: [{prop, value}] (semicolons inside brackets or strings do not split). */
export function declarations(body) {
  const out = []; let d = 0, q = null, cur = '';
  const push = () => { const i = cur.indexOf(':'); if (i > 0) out.push({ prop: cur.slice(0, i).trim().toLowerCase(), value: cur.slice(i + 1).trim() }); cur = ''; };
  for (const c of body.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (q) { if (c === q) q = null; cur += c; continue; }
    if (c === '"' || c === "'") q = c;
    if (c === '(') d++; else if (c === ')') d--;
    if (c === ';' && !d) push(); else cur += c;
  }
  push();
  return out;
}
/** A value with every var(...) taken out (its fallback is the token's, not a raw value). */
const noVars = (v) => { let s = v; for (let k = 0; k < 10 && /var\(/.test(s); k++) s = s.replace(/var\((?:[^()]|\([^()]*\))*\)/g, 'TOKEN'); return s; };
const val = (v) => v.replace(/\s*!important\s*$/i, '').trim();

/** What is wrong with one declaration, or '' when nothing is. */
export function badDecl(prop, value) {
  const v = noVars(val(value));
  if (prop === 'font-size') return /(?:^|[^\w.-])\d*\.?\d+px\b/.test(v) ? 'raw px font-size' : '';
  if (prop === 'font-weight') return /^(?:[7-9]\d\d|bold|bolder)$/i.test(v) ? 'weight above 600' : '';
  if (prop === 'font' && /(?:^|\s)(?:[7-9]00|bold|bolder)\s/i.test(v)) return 'weight above 600';
  if (prop === 'font' && /(?:^|[^\w.-])\d*\.?\d+px\b/.test(v)) return 'raw px font-size';
  if (/^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/.test(prop)) {
    for (const m of v.matchAll(/(-?\d*\.?\d+)(px|rem|em)\b/g)) {
      const px = Number(m[1]) * (m[2] === 'px' ? 1 : 16);
      if (!LADDER.has(px) && px < 999) return 'radius off the ladder';
      if (px !== 0) return 'raw radius';
    }
    return '';
  }
  if (prop === 'z-index') return /^-?\d+$/.test(v) && v !== '0' ? 'raw z-index' : '';
  if (!prop.startsWith('--') && /#[0-9a-f]{3,8}\b/i.test(v.replace(/url\((?:[^()]|\([^()]*\))*\)/g, 'URL'))) return 'raw hex colour';
  return '';
}

/** Walk the staff-only rules of `css`: [{sel, prop, value, why}] for each declaration badDecl refuses. */
export function staffCssOffenders(css, isStaffSel) {
  const out = [];
  (function walk(text) {
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule') {
        if (!splitSelectors(t.prelude).every(isStaffSel)) continue;
        for (const { prop, value } of declarations(t.body)) {
          const why = badDecl(prop, value);
          if (why) out.push({ sel: t.prelude.replace(/\s+/g, ' ').trim(), prop, value: val(value), why });
        }
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) walk(t.body);
    }
  })(css);
  return out;
}

/** The offenders the allow-list does not name, and the allow-list entries that name nothing. */
// An entry names an offending rule when it is the rule's whole selector or one of its comma-separated selectors. A
// plain piece of the text is not enough (bug hunt 2026-12-09): '.btn-sm' would cover a new '.xp .btn-sm-alt', and the
// baseline, a list that only shrinks, would let new raw values in.
export function selCovers(sel, entry) {
  return sel === entry || sel.split(',').map((x) => x.trim()).includes(entry.trim());
}
export function checkStaffCss(css, customerText, staffText, allow) {
  const all = staffCssOffenders(css, staffRuleTest(customerText, staffText));
  const used = new Set();
  const offenders = all.filter((o) => {
    // the entry naming the whole selector first, so a shorter entry that is a piece of it does not take its place
    let i = allow.findIndex((a) => a.prop === o.prop && a.value === o.value && o.sel === a.sel);
    if (i < 0) i = allow.findIndex((a) => a.prop === o.prop && a.value === o.value && selCovers(o.sel, a.sel));
    if (i >= 0) { used.add(i); return false; }
    return true;
  });
  const stale = allow.filter((_, i) => !used.has(i));
  return { offenders, stale, allowed: used.size };
}

export const BASELINE_URL = new URL('./staff-css-baseline.json', import.meta.url);
export const BASELINE_WHY = 'Written before the token sweep of 2026-12-08, which left it as it was: move it onto a token when the rule is next touched.';
export function loadAllow(url = new URL('./staff-css-allow.json', import.meta.url), baseline = BASELINE_URL) {
  const list = JSON.parse(readFileSync(url, 'utf8'));
  if (baseline) list.push(...JSON.parse(readFileSync(baseline, 'utf8')).map((b) => ({ ...b, why: b.why || BASELINE_WHY })));
  for (const a of list) if (!a.sel || !a.prop || !a.value || !a.why) throw new Error(`staff-css-allow.json: every entry names sel, prop, value and why: ${JSON.stringify(a)}`);
  return list;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const rd = (p) => readFileSync(new URL(p, root), 'utf8');
  const parts = readdirSync(new URL('staff-parts/', root)).filter((f) => f.endsWith('.js')).map((f) => rd('staff-parts/' + f));
  // the rider parts' classes are the customer's, as in the build (build-html.mjs, riderSideText)
  let riderParts = ''; try { riderParts = readdirSync(new URL('rider-parts/', root)).filter((f) => f.endsWith('.js')).map((f) => rd('rider-parts/' + f)).join('\n'); } catch { /* not built yet */ }
  const css = rd('styles.css'), cust = rd('index.html') + '\n' + rd('app.js') + '\n' + rd('rider-survey.js') + '\n' + riderParts, staff = rd('staff.js') + '\n' + parts.join('\n');
  if (process.argv.includes('--stats')) {
    const isStaff = staffRuleTest(cust, staff); const n = { size: new Map(), weight: new Map(), radius: new Map() };
    (function walk(text) {
      for (const t of cssTokens(text)) {
        if (t.kind === 'rule' && splitSelectors(t.prelude).every(isStaff)) for (const { prop, value } of declarations(t.body)) {
          const k = prop === 'font-size' ? 'size' : prop === 'font-weight' ? 'weight' : /radius$/.test(prop) ? 'radius' : '';
          if (k) n[k].set(val(value), (n[k].get(val(value)) || 0) + 1);
        } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) walk(t.body);
      }
    })(css);
    for (const k of Object.keys(n)) console.log(k, [...n[k]].sort((a, b) => b[1] - a[1]).map(([v, c]) => `${v} x${c}`).join(' | '));
  }
  if (process.argv.includes('--write-baseline')) {
    // the offenders the hand-written allow-list does not name, written as the baseline (see the head of this file)
    const all = staffCssOffenders(css, staffRuleTest(cust, staff)), own = loadAllow(undefined, null);
    const rest = all.filter((o) => !own.some((a) => a.prop === o.prop && a.value === o.value && selCovers(o.sel, a.sel)));
    const seen = new Set(), rows = [];
    for (const o of rest) { const k = JSON.stringify([o.sel, o.prop, o.value]); if (!seen.has(k)) { seen.add(k); rows.push({ sel: o.sel, prop: o.prop, value: o.value }); } }
    writeFileSync(BASELINE_URL, '[\n' + rows.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
    console.log(`check-staff-css: wrote ${rows.length} baseline entr(ies)`);
  }
  const r = checkStaffCss(css, cust, staff, loadAllow());
  for (const o of r.offenders) console.log(`${o.why}: ${o.sel} { ${o.prop}: ${o.value} }`);
  for (const a of r.stale) console.log(`allow-list entry matches nothing: ${JSON.stringify(a)}`);
  console.log(`check-staff-css: ${r.offenders.length} offender(s), ${r.stale.length} stale allow-list entr(ies), ${r.allowed} allowed`);
  process.exit(r.offenders.length || r.stale.length ? 1 : 0);
}
