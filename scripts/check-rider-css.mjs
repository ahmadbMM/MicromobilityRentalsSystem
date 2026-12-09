// The rider screens' type, radius and tap targets stay on their tokens (the UX round's token sweep, 2026-12-08).
// The customer system (styles.css, body:not(.view-staff)) sets one type scale, --fs-12 .. --fs-34, counted in --fs-u, a
// sixteenth of the root in rem (so an Android phone's text size reaches it; an iPhone's Dynamic Type sets --fs-u itself,
// html.ios-dt), the radius ladder --r-mark / tag / chip / tile / ctl / panel / card / sheet / hero / pill, and 44px as the
// smallest thing a rider taps. A sweep moved every rider rule onto them; this check keeps it there. In every rule the
// rider's page can match (any rule the staff-only test leaves in app.css) it fails on:
//   - a font-size (or a font shorthand) with a raw px length outside var(): use a step, var(--fs-15) (with the old px
//     as its fallback when the rule also reaches the staff page);
//   - calc(N * var(--fs-u)) with N inside the scale's range (12-34): the step is the answer there; calc() is for the few
//     sizes outside it (a 10px mark, a 60px numeral);
//   - a border-radius with a raw length (0, 50% / 100% and var() pass);
//   - a height or min-height under 44px on a control (a button, a .btn, a tab, a chip, a stepper or a tick).
// The rules written before the sweep that it left alone are listed in scripts/rider-css-baseline.json ({ sel, prop,
// value }): a list that only shrinks, as an entry whose rule changed fails as stale. The intentional exceptions with
// their reasons are in scripts/rider-css-allow.json ({ sel, prop, value, why }).
//
// Usage: node scripts/check-rider-css.mjs [--write-baseline]   (reads the built index.html, app.js, staff.js, staff-parts/
// and rider-parts/; exit 1 on any offender or stale entry). The build runs it on the texts it has just built.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cssTokens, splitSelectors } from './split-staff.mjs';
import { staffRuleTest, declarations } from './check-staff-css.mjs';

const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
const noVars = (v) => { let s = v; for (let k = 0; k < 10 && /var\(/.test(s); k++) s = s.replace(/var\((?:[^()]|\([^()]*\))*\)/g, 'TOKEN'); return s; };
const val = (v) => v.replace(/\s*!important\s*$/i, '').trim();
const FS_CALC = /calc\(\s*(\d*\.?\d+)\s*\*\s*var\(--fs-u(?:,[^()]*)?\)\s*\)/g;
// The last compound of a selector names a control a rider taps (a pseudo-element is drawn, not tapped).
const CONTROL = /(?:^|[^\w-])button\b|\.btn(?:-[\w-]+)?\b|[\w-]-btn\b|\[role="?button|[\w-]-tab\b|\.tab\b|[\w-]-chip\b|[\w-]-step\b|[\w-]-tick\b/;
const lastCompound = (sel) => sel.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '()').split(/\s+|>|\+|~/).filter(Boolean).pop() || '';

/** What is wrong with one declaration of a rider rule `sel`, or '' when nothing is. */
export function badRiderDecl(prop, value, sel = '') {
  const raw = val(value);
  if (prop === 'font-size' || prop === 'font') {
    for (const m of raw.matchAll(FS_CALC)) { const n = Number(m[1]); if (n >= 12 && n <= 34) return 'calc() size inside the type scale'; }
    const v = noVars(raw.replace(FS_CALC, 'UNIT'));
    return /(?:^|[^\w.-])\d*\.?\d+px\b/.test(v) ? 'raw px font-size' : '';
  }
  if (/^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/.test(prop)) {
    for (const m of noVars(raw).matchAll(/(-?\d*\.?\d+)(px|rem|em)\b/g)) if (Number(m[1]) !== 0) return 'raw radius';
    return '';
  }
  if ((prop === 'height' || prop === 'min-height') && sel && !/::/.test(lastCompound(sel)) && CONTROL.test(lastCompound(sel))) {
    const m = /^(\d*\.?\d+)px$/.exec(raw);
    if (m && Number(m[1]) > 0 && Number(m[1]) < 44) return 'tap target under 44px';
  }
  return '';
}

/** Walk the rules the rider's page can match: [{sel, prop, value, why}] for each declaration badRiderDecl refuses. */
export function riderCssOffenders(css, isStaffSel) {
  const out = [];
  (function walk(text) {
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule') {
        const sels = splitSelectors(t.prelude);
        if (sels.every(isStaffSel)) continue;
        const sel = t.prelude.replace(/\s+/g, ' ').trim();
        for (const { prop, value } of declarations(t.body)) {
          const why = sels.map((s) => isStaffSel(s) ? '' : badRiderDecl(prop, value, s)).find(Boolean) || '';
          if (why) out.push({ sel, prop, value: val(value), why });
        }
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) walk(t.body);
    }
  })(css);
  return out;
}

/** The offenders neither list names, and the entries that name nothing. */
// An entry names an offending rule when it is the rule's whole selector or one of its comma-separated selectors. A
// plain piece of the text is not enough (bug hunt 2026-12-09): '.btn-sm' would cover a new '.xp .btn-sm-alt', and the
// baseline, a list that only shrinks, would let new raw values in.
export function selCovers(sel, entry) {
  return sel === entry || sel.split(',').map((x) => x.trim()).includes(entry.trim());
}
export function checkRiderCss(css, customerText, staffText, allow) {
  const all = riderCssOffenders(css, staffRuleTest(customerText, staffText));
  const used = new Set();
  const offenders = all.filter((o) => {
    let i = allow.findIndex((a) => a.prop === o.prop && a.value === o.value && o.sel === a.sel);
    if (i < 0) i = allow.findIndex((a) => a.prop === o.prop && a.value === o.value && selCovers(o.sel, a.sel));
    if (i >= 0) { used.add(i); return false; }
    return true;
  });
  return { offenders, stale: allow.filter((_, i) => !used.has(i)), allowed: used.size };
}

export const ALLOW_URL = new URL('./rider-css-allow.json', import.meta.url);
export const BASELINE_URL = new URL('./rider-css-baseline.json', import.meta.url);
export function loadRiderAllow(baseline = BASELINE_URL) {
  const list = JSON.parse(readFileSync(ALLOW_URL, 'utf8'));
  for (const a of list) if (!a.sel || !a.prop || !a.value || !a.why) throw new Error(`rider-css-allow.json: every entry names sel, prop, value and why: ${JSON.stringify(a)}`);
  if (baseline) list.push(...JSON.parse(readFileSync(baseline, 'utf8')).map((b) => ({ ...b, why: 'Written before the token sweep of 2026-12-08, which left it as it was.' })));
  return list;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const rd = (p) => readFileSync(new URL(p, root), 'utf8');
  const dir = (d) => { try { return readdirSync(new URL(d, root)).filter((f) => f.endsWith('.js')).map((f) => rd(d + f)).join('\n'); } catch { return ''; } };
  const css = rd('styles.css'), cust = rd('index.html') + '\n' + rd('app.js') + '\n' + rd('rider-survey.js') + '\n' + dir('rider-parts/'), staff = rd('staff.js') + '\n' + dir('staff-parts/');
  if (process.argv.includes('--write-baseline')) {
    const own = loadRiderAllow(null);
    const rest = riderCssOffenders(css, staffRuleTest(cust, staff)).filter((o) => !own.some((a) => a.prop === o.prop && a.value === o.value && selCovers(o.sel, a.sel)));
    const seen = new Set(), rows = [];
    for (const o of rest) { const k = JSON.stringify([o.sel, o.prop, o.value]); if (!seen.has(k)) { seen.add(k); rows.push({ sel: o.sel, prop: o.prop, value: o.value }); } }
    writeFileSync(BASELINE_URL, '[\n' + rows.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
    console.log(`check-rider-css: wrote ${rows.length} baseline entr(ies)`);
  }
  const r = checkRiderCss(css, cust, staff, loadRiderAllow());
  for (const o of r.offenders) console.log(`${o.why}: ${o.sel} { ${o.prop}: ${o.value} }`);
  for (const a of r.stale) console.log(`allow-list entry matches nothing: ${JSON.stringify(a)}`);
  console.log(`check-rider-css: ${r.offenders.length} offender(s), ${r.stale.length} stale allow-list entr(ies), ${r.allowed} allowed`);
  process.exit(r.offenders.length || r.stale.length ? 1 : 0);
}
