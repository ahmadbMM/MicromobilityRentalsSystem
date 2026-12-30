// The rider screens' type, radius and tap targets stay on their tokens (the UX round's token sweep, 2026-12-08).
// The customer system (styles.css, body:not(.view-staff)) sets one type scale, --fs-12 .. --fs-34, counted in --fs-u, a
// sixteenth of the root in rem (so an Android phone's text size reaches it; an iPhone's Dynamic Type sets --fs-u itself,
// html.ios-dt), the radius ladder --r-mark / tag / chip / tile / ctl / panel / card / sheet / hero / pill, and 44px as the
// smallest thing a rider taps. A sweep moved every rider rule onto them; this check keeps it there. In every rule the
// rider's page can match (any rule the staff-only test leaves in app.css) it fails on:
//   - a font-size (or a font shorthand) with a raw px length outside var(): use a step, var(--fs-15) (with the old px
//     as its fallback when the rule also reaches the staff page);
//   - calc(N * var(--fs-u)) with N inside the scale's range (12-34): the step is the answer there; calc() is for the few
//     sizes above it (a 60px numeral);
//   - calc(N * var(--fs-u)) with N under 12: nothing a rider reads is smaller than 12px (2026-12-30);
//   - a raw font-weight (2026-12-30): the four the typeface has are tokens, --fw-body 400, --fw-label 500, --fw-strong 600 and
//     --fw-title 700; text of 15px or smaller takes one step less than a title or a button would. An event design with
//     its own typeface keeps its weights (OWN_FACE below);
//   - min(a step, a share of the box or the screen): with no floor it draws a 12px label at 6px on a small phone (the T100
//     timer's, 2026-12-30). A numeral (--fs-34, a ticket number's --tk-cap) may;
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
import { staffRuleTest, declarations, forgive, baselineRows, atChain } from './check-staff-css.mjs';

const GROUP = /^@(?:media|supports|layer|container|document)\b/i;
const noVars = (v) => { let s = v; for (let k = 0; k < 10 && /var\(/.test(s); k++) s = s.replace(/var\((?:[^()]|\([^()]*\))*\)/g, 'TOKEN'); return s; };
const val = (v) => v.replace(/\s*!important\s*$/i, '').trim();
const FS_CALC = /calc\(\s*(\d*\.?\d+)\s*\*\s*var\(--fs-u(?:,[^()]*)?\)\s*\)/g;
// The last compound of a selector names a control a rider taps (a pseudo-element is drawn, not tapped).
const CONTROL = /(?:^|[^\w-])button\b|\.btn(?:-[\w-]+)?\b|[\w-]-btn\b|\[role="?button|[\w-]-tab\b|\.tab\b|[\w-]-chip\b|[\w-]-step\b|[\w-]-tick\b/;
const lastCompound = (sel) => sel.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '()').split(/\s+|>|\+|~/).filter(Boolean).pop() || '';

// A length as px at the default text size (16px to the rem and the em), or NaN when it cannot be told (auto, a %, a
// var() with no fallback). Not only a literal px (full review 2026-12-22: 2rem, calc(34 * var(--fs-u)) and
// var(--h, 36px) passed unjudged): calc(N * var(--fs-u)) is N px, a var() is read as its fallback.
export function pxOf(raw) {
  let v = String(raw).trim().replace(FS_CALC, (_, n) => `${n}px`);
  for (let k = 0; k < 10 && /var\(/.test(v); k++) v = v.replace(/var\(\s*--[\w-]+\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (_, fb) => (fb ? fb.trim() : 'X'));
  for (let k = 0; k < 5; k++) v = v.replace(/^calc\(\s*(.*?)\s*\)$/, '$1');
  const m = /^(\d*\.?\d+)(px|rem|em)$/.exec(v);
  return m ? Number(m[1]) * (m[2] === 'px' ? 1 : 16) : NaN;
}

// The event designs set in their own typeface (the T100, the Arena race, KAUST's triathlon, the farm night, the tee painting
// workshop, yoga): their titles, and everything on the T100's own blocks, keep the weights that face was drawn for. A rule is one of them when it names such a face
// itself or styles one of these classes.
const FACE = /'(?:Barlow Condensed|Rubik|Marcellus|Archivo)'|var\(--(?:ar-face|t1-ff)\)/;
const OWN_FACE = new RegExp([
  String.raw`\.t1-(?!bp-|sw|sum)[\w-]+`, // T100's own blocks are whole in Archivo; its price list, summary and staff switch are not
  String.raw`\.th-t100r[^{]*\.ticket-num(?![\w-])`,
  String.raw`\.kt-k(?![\w-])`, // the word KAUST inside its title
  String.raw`\.(?:ar-flow-name|(?:yg|tp|fh|kt)-(?:card-title|flow-name))(?![\w-])`,
  String.raw`\.ev-(?:runher|arena) \.lec-title(?![\w-])`,
  String.raw`\.ar-skin[^{]*\.(?:page-title|form-title|run-h)(?![\w-])`,
].join('|'));
export const ownFace = (sel, decls = []) => OWN_FACE.test(sel) || decls.some((d) => /^font(?:-family)?$/.test(d.prop) && FACE.test(d.value));

/** What is wrong with one declaration of a rider rule `sel`, or '' when nothing is. */
export function badRiderDecl(prop, value, sel = '') {
  const raw = val(value);
  if (prop === 'font-size' || prop === 'font') {
    for (const m of raw.matchAll(FS_CALC)) { const n = Number(m[1]); if (n >= 12 && n <= 34) return 'calc() size inside the type scale'; if (n < 12) return 'text under 12px'; }
    if (prop === 'font' && /(?:^|\s)(?:[1-9]\d\d|bold|bolder|lighter)\s/i.test(noVars(raw))) return 'raw font-weight';
    if (/\bmin\(/.test(raw) && /\d(?:cq[wihb]|cqmin|cqmax|vw|vi|vmin)\b/.test(raw) && !/var\(--(?:fs-34|tk-cap)\b/.test(raw)) return 'text sized by its box, with no floor';
    const v = noVars(raw.replace(FS_CALC, 'UNIT'));
    return /(?:^|[^\w.-])\d*\.?\d+px\b/.test(v) ? 'raw px font-size' : '';
  }
  if (prop === 'font-weight') return /^(?:\d+|bold|bolder|lighter|normal)$/i.test(noVars(raw)) ? 'raw font-weight' : '';
  if (/^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/.test(prop)) {
    for (const m of noVars(raw).matchAll(/(-?\d*\.?\d+)(px|rem|em)\b/g)) if (Number(m[1]) !== 0) return 'raw radius';
    return '';
  }
  if (/^(?:min-|max-)?(?:height|block-size)$/.test(prop) && sel && !/::/.test(lastCompound(sel)) && CONTROL.test(lastCompound(sel))) {
    const px = pxOf(raw);
    if (px > 0 && px < 44) return 'tap target under 44px';
  }
  return '';
}

/** Walk the rules the rider's page can match: [{sel, prop, value, why}] for each declaration badRiderDecl refuses. */
export function riderCssOffenders(css, isStaffSel) {
  const out = [];
  (function walk(text, at) {
    for (const t of cssTokens(text)) {
      if (t.kind === 'rule') {
        const sels = splitSelectors(t.prelude);
        if (sels.every(isStaffSel)) continue;
        const sel = t.prelude.replace(/\s+/g, ' ').trim();
        const ds = declarations(t.body), own = ownFace(sel, ds);
        for (const { prop, value } of ds) {
          if (own && prop === 'font-weight') continue;
          const why = sels.map((s) => isStaffSel(s) ? '' : badRiderDecl(prop, value, s)).find(Boolean) || '';
          if (why) out.push({ sel, prop, value: val(value), why, at });
        }
      } else if (t.kind === 'at' && t.body !== null && GROUP.test(t.prelude)) walk(t.body, atChain(at, t.prelude));
    }
  })(css, '');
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
  return forgive(riderCssOffenders(css, staffRuleTest(customerText, staffText)), allow); // a baseline entry pins one rule (check-staff-css.mjs)
}

export const ALLOW_URL = new URL('./rider-css-allow.json', import.meta.url);
export const BASELINE_URL = new URL('./rider-css-baseline.json', import.meta.url);
export function loadRiderAllow(baseline = BASELINE_URL) {
  const list = JSON.parse(readFileSync(ALLOW_URL, 'utf8'));
  for (const a of list) if (!a.sel || !a.prop || !a.value || !a.why) throw new Error(`rider-css-allow.json: every entry names sel, prop, value and why: ${JSON.stringify(a)}`);
  if (baseline) list.push(...JSON.parse(readFileSync(baseline, 'utf8')).map((b) => ({ ...b, why: 'Written before the token sweep of 2026-12-08, which left it as it was.', base: true })));
  return list;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const rd = (p) => readFileSync(new URL(p, root), 'utf8');
  const dir = (d) => { try { return readdirSync(new URL(d, root)).filter((f) => f.endsWith('.js')).map((f) => rd(d + f)).join('\n'); } catch { return ''; } };
  const css = rd('styles.css'), cust = rd('index.html') + '\n' + rd('app.js') + '\n' + (await import('./assemble-dist.mjs')).FILES.filter((f) => f.endsWith('.js') && !['app.js', 'staff.js', 'service-worker.js', 'staff-results.js'].includes(f)).map(rd).join('\n') + '\n' + dir('rider-parts/'), staff = rd('staff.js') + '\n' + dir('staff-parts/');
  if (process.argv.includes('--write-baseline')) {
    const rows = baselineRows(riderCssOffenders(css, staffRuleTest(cust, staff)), loadRiderAllow(null));
    writeFileSync(BASELINE_URL, '[\n' + rows.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
    console.log(`check-rider-css: wrote ${rows.length} baseline entr(ies)`);
  }
  const r = checkRiderCss(css, cust, staff, loadRiderAllow());
  for (const o of r.offenders) console.log(`${o.why}: ${o.sel} { ${o.prop}: ${o.value} }`);
  for (const a of r.stale) console.log(`allow-list entry matches nothing: ${JSON.stringify(a)}`);
  console.log(`check-rider-css: ${r.offenders.length} offender(s), ${r.stale.length} stale allow-list entr(ies), ${r.allowed} allowed`);
  process.exit(r.offenders.length || r.stale.length ? 1 : 0);
}
