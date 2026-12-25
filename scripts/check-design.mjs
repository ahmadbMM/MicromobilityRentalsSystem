// One look, held by the build (the design clean-up of 2026-12-25). It reads styles.css and the page's sources and refuses:
//   brand    a shared token (the brand colours, motion, card shadows, corners) that is not the website's value
//            (scripts/brand-tokens.json, a copy of micromobility.sa's design tokens);
//   motion   a motion time that "Reduce motion" does not switch off;
//   shadow   a box-shadow with a blur written by hand: use a step - riders --pl-1 (a card), --pl-2 (raised), --lq-3 (a
//            pop-up); staff --sf-sh-lift / --sf-sh-1, --sf-sh-2, --sf-sh-3. Hairlines, rings and inset lines have no blur and pass;
//   dead     a declaration that never applies: the same selector sets the same property again further down (in the same
//            @media or outside any). Change the later one, or take the earlier one out;
//   unread   a custom property nothing reads;
//   width    an @media width off the scale (380 480 640 / 768 1024 1280, written at the top of styles.css);
//   icon     a line icon on the 24 grid whose stroke is not the set's: 1.75, a little heavier under 15px and lighter over
//            27px, as _cuIc draws it (iconStroke below).
// What was there before is listed in scripts/design-baseline.json, a list that only shrinks: an entry says how many of that
// finding there may be. `node scripts/check-design.mjs --write-baseline` writes it again (after a merge, or when it shrank);
// never to let a new one in. Usage: node scripts/check-design.mjs [--write-baseline]; the build runs it too (build-html.mjs).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rules, splitSel } from './css-rules.mjs';

const root = new URL('../', import.meta.url);
export const BASELINE_URL = new URL('./design-baseline.json', import.meta.url);
const important = (v) => /!\s*important\s*$/i.test(v);
const plain = (v) => v.replace(/\s*!\s*important\s*$/i, '').trim();
const short = (v) => v.replace(/\b0\./g, '.').replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim().toLowerCase();

/** A value with every var(...) taken out, its fallback too. */
export function noVars(v) { let s = v; for (let k = 0; k < 10 && /var\(/.test(s); k++) s = s.replace(/var\((?:[^()]|\([^()]*\))*\)/g, 'TOKEN'); return s; }
/** A comma list's parts (commas inside brackets do not split). */
export const layers = (v) => splitSel(v);
/** True when one layer of the shadow is drawn by hand and has a blur. */
export function rawShadow(value) {
  return layers(noVars(plain(value))).some((l) => {
    if (/\binset\b/.test(l)) return false;
    const n = [...l.replace(/\([^)]*\)/g, '').matchAll(/(?:^|\s)(-?\d*\.?\d+)(?:px|rem|em)?(?=\s|$)/g)].map((m) => Number(m[1]));
    return n.length >= 3 && n[2] > 0;
  });
}

// ── Declarations that never apply ──
// A value an old browser may not read: the earlier declaration is then its fallback, so it stays.
const NEWER = /dvh|svh|lvh|cq[whib]|color-mix|oklch|linear\(|round\(|-webkit-|-moz-|fit-content|image-set/i;
const NEWER_SEL = /:has\(|::-(?:webkit|moz)|::view-transition|::part|:popover/i;
/** The declarations a later one of the same selector always beats: [{ rule, decl, by }]. Same or wider group, same or more weight. */
export function deadDecls(css) {
  const R = rules(css), seen = new Map(), out = [];
  const within = (outer, inner) => outer.length <= inner.length && outer.every((a, i) => a === inner[i]);
  for (let i = R.length - 1; i >= 0; i--) {
    const r = R[i];
    if (r.atRule || r.at.some((a) => a.startsWith('@layer'))) continue;
    const sels = splitSel(r.sel), mine = [];
    for (let k = r.decls.length - 1; k >= 0; k--) {
      const d = r.decls[k], imp = important(d.value);
      const beaten = sels.map((s) => (seen.get(s + '\n' + d.prop) || []).find((l) => within(l.at, r.at) && (l.imp || !imp)
        && !(NEWER.test(l.value) && !NEWER.test(d.value)) && !(NEWER_SEL.test(l.sel) && !NEWER_SEL.test(r.sel))
        && !(l.sel !== r.sel && /-skin\b|snd96|\.pl-|\.rd-|\.nr-l|\.lkr-|\.tk-grow|\.har-|\.mt-pop/.test(r.sel)))); // a part's skin loads after app.css: only the same rule beats it
      if (beaten.every(Boolean)) out.push({ rule: r, decl: d, by: beaten[0] });
      mine.push([d.prop, { at: r.at, imp, value: d.value, sel: r.sel }]);
    }
    for (const s of sels) for (const [p, l] of mine) { const key = s + '\n' + p; if (!seen.has(key)) seen.set(key, []); seen.get(key).push(l); }
  }
  return out.reverse();
}

/** The custom properties the sheet defines and no text reads. */
export function unreadProps(css, texts) {
  const read = new Set(); // every --name that is not the start of a definition, and any name in a script or a page
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/(--[\w-]+)(\s*:)?/g)) if (!m[2]) read.add(m[1]);
  for (const m of texts.matchAll(/--[a-zA-Z][\w-]*/g)) read.add(m[0]);
  return [...new Set(rules(css).flatMap((r) => r.decls.map((d) => d.prop)).filter((n) => n.startsWith('--') && !read.has(n)))];
}

// ── Widths ──
export const WIDTHS = { max: [380, 480, 640, 767, 1023, 1279], min: [381, 481, 641, 768, 1024, 1280] };
export const offScale = (at) => [...at.matchAll(/\b(min|max)-width:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => !WIDTHS[m[1]].includes(Number(m[2]))).map((m) => `${m[1]}-width:${m[2]}px`);

// ── Icons ──
/** The stroke of the set at `px` on the screen (app.src.html, _cuIc). */
export const iconStroke = (px) => Math.round(Math.min(Math.max(1.75, 26.4 / px), 48 / px) * 100) / 100;
const attr = (tag, n) => (new RegExp(`(?:^|\\s)${n}=\\\\?["']([^"'\\\\]*)`).exec(tag) || [])[1];
/** The line icons on the 24 grid: [{ tag, index, px, stroke, want }]; a mark drawn in fills, or with strokes of its own inside, is not one. */
export function lineIcons(text) {
  const out = [];
  for (const m of text.matchAll(/<svg\b[^>]*>/g)) {
    const tag = m[0], stroke = attr(tag, 'stroke-width');
    if (attr(tag, 'viewBox') !== '0 0 24 24' || attr(tag, 'fill') !== 'none' || !stroke || !/^[\d.]+$/.test(stroke)) continue;
    const w = attr(tag, 'width'), px = w && /^\d+$/.test(w) ? Number(w) : null;
    if (w && px === null && /\$\{/.test(w)) { out.push({ tag, index: m.index, px: null, stroke: Number(stroke), want: 1.75 }); continue; }
    out.push({ tag, index: m.index, px, stroke: Number(stroke), want: px ? iconStroke(px) : 1.75 });
  }
  return out;
}

export function sources() {
  const rd = (f) => readFileSync(new URL(f, root), 'utf8');
  const js = readdirSync(root).filter((f) => f.endsWith('.js') && !['app.js', 'staff.js', 'service-worker.js'].includes(f));
  const inc = existsSync(new URL('src/js/', root)) ? readdirSync(new URL('src/js/', root)).filter((f) => f.endsWith('.js')).map((f) => 'src/js/' + f) : [];
  return ['app.src.html', ...inc, ...js].map((f) => [f, rd(f)]);
}

/** Every finding but the brand's: { "kind": { "what": how many } }. The tokens `shared` with the website may wait for a reader. */
export function findings(css, files, shared = new Set()) {
  const out = { shadow: {}, dead: {}, unread: {}, width: {}, icon: {} };
  const add = (k, w) => { out[k][w] = (out[k][w] || 0) + 1; };
  const at = (r) => (r.at.length ? r.at.join(' | ') + ' ' : '') + r.sel;
  for (const r of rules(css)) for (const d of r.decls) if (d.prop === 'box-shadow' && rawShadow(d.value)) add('shadow', `${at(r)} { ${plain(d.value)} }`);
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/@media[^{]*/g)) for (const w of offScale(m[0])) add('width', w);
  for (const x of deadDecls(css)) add('dead', `${at(x.rule)} { ${x.decl.prop}: ${x.decl.value} }`);
  for (const n of unreadProps(css, files.map((f) => f[1]).join('\n'))) if (!shared.has(n)) add('unread', n);
  for (const [f, text] of files) for (const i of lineIcons(text)) if (Math.abs(i.stroke - i.want) > 0.02) add('icon', `${f} ${i.tag}`);
  return out;
}

/** What is wrong with the shared tokens and the motion switch: a list of sentences. */
export function brandFaults(css, copy) {
  const R = rules(css), out = [];
  for (const [name, [theirs, value]] of Object.entries(copy.tokens)) {
    const defs = R.filter((r) => !r.at.length && (r.sel === ':root' || r.sel === 'body:not(.view-staff)')).flatMap((r) => r.decls.filter((d) => d.prop === name));
    if (!defs.length) out.push(`${name} is gone (the website's ${theirs}: ${value})`);
    for (const d of defs) if (short(d.value) !== short(value)) out.push(`${name} is ${d.value}, the website's ${theirs} is ${value}`);
  }
  const still = R.filter((r) => r.sel === ':root' && r.at.join() === '@media (prefers-reduced-motion:reduce)').flatMap((r) => r.decls.map((d) => d.prop));
  for (const n of Object.keys(copy.tokens).filter((x) => x.startsWith('--t-'))) if (!still.includes(n)) out.push(`${n} is not switched off under prefers-reduced-motion`);
  return out;
}

const SAY = {
  shadow: 'a shadow drawn by hand: use a step (--pl-1 --pl-2 --lq-3; staff --sf-sh-lift --sf-sh-1 --sf-sh-2 --sf-sh-3)',
  dead: 'never applies, the same selector sets it again further down: change that one instead',
  unread: 'a custom property nothing reads', width: 'an @media width off the scale at the top of styles.css',
  icon: 'a line icon off the set\'s stroke (iconStroke in scripts/check-design.mjs; _cuIc draws it right)',
};
/** What the baseline does not hold, as sentences, and the entries it can lose. */
export function compareDesign(found, base) {
  const over = [], stale = [];
  for (const k of Object.keys(SAY)) {
    for (const [w, n] of Object.entries(found[k])) { const had = (base[k] || {})[w] || 0; if (n > had) over.push(`${SAY[k]}${had ? ` (${n}, was ${had})` : ''}:\n    ${w.slice(0, 400)}`); }
    for (const [w, n] of Object.entries(base[k] || {})) if ((found[k][w] || 0) < n) stale.push(`${k}: ${w.slice(0, 160)}`);
  }
  return { over, stale };
}

export function checkDesign(css = readFileSync(new URL('styles.css', root), 'utf8')) {
  const rd = (u) => JSON.parse(readFileSync(u, 'utf8'));
  const copy = rd(new URL('./brand-tokens.json', import.meta.url));
  const found = findings(css, sources(), new Set(Object.keys(copy.tokens)));
  const c = compareDesign(found, existsSync(BASELINE_URL) ? rd(BASELINE_URL) : {});
  return { found, over: [...brandFaults(css, copy), ...c.over], stale: c.stale };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let r = checkDesign();
  if (process.argv.includes('--write-baseline')) {
    const sorted = Object.fromEntries(Object.entries(r.found).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).sort((a, b) => (a[0] < b[0] ? -1 : 1)))]));
    writeFileSync(BASELINE_URL, JSON.stringify(sorted, null, 1) + '\n');
    r = checkDesign();
  }
  for (const o of r.over) console.log(o);
  if (r.stale.length) console.log(`check-design: the baseline can lose ${r.stale.length} entr(ies) (--write-baseline)`);
  console.log(`check-design: ${r.over.length} offender(s); baseline ${Object.entries(r.found).map(([k, v]) => `${k} ${Object.values(v).reduce((a, b) => a + b, 0)}`).join(', ')}`);
  process.exit(r.over.length ? 1 : 0);
}
