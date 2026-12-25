// Every staff section joins the shared patterns when it is made, not at the next tidy (the UX round, 2026-12-08: three
// rounds in a row found the newest sections outside them). Read from app.src.html and tests/a11y.spec.ts, it fails when:
//   - a section of the rail, _staffSections(), the People desk (PPL_DESK) or a folded view (SEC_FOLD) is missing from the
//     Ctrl K palette's Go list (_staffSections() or the literal list beside it in _n6tCmds) or has no Arabic search name
//     in GS_AKA;
//   - a sub-view of SUB_PATHS (other than a section's own page, '') is not in the palette's GS_SUBS, unless SUB_EXEMPT
//     below names it with its reason;
//   - a section is not in the accessibility gate's list (STAFF_TABS in tests/a11y.spec.ts).
// That each section draws its header with _secHead is checked in the browser (tests/staff-sections-guard.spec.ts).
//
// Usage: node scripts/check-staff-sections.mjs   (npm run lint runs it; exit 1 on any gap).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { appSource } from './split-staff.mjs';

// Sub-views the palette leaves out on purpose.
export const SUB_EXEMPT = {
  'queue.screen': 'The calling screen is opened for one session from Bookings (it needs the session), not from a list of views.',
  'community.summary': 'An old address only: People\'s Summary is one page with its overview since the people round (2026-12-17), and /people/summary opens it.',
};

const listOf = (src, re, what) => { const m = re.exec(src); if (!m) throw new Error(`check-staff-sections: app.src.html has no ${what}`); return m[1]; };
const quoted = (s) => [...s.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);

/** The gaps, as lines of text (empty when there are none). */
export function staffSectionGaps(src, a11y) {
  const out = [];
  const nav = listOf(src, /<nav class="tab-nav" id="staff-tab-nav"[^>]*>([\s\S]*?)<\/nav>/, 'staff rail (#staff-tab-nav)');
  const rail = [...nav.matchAll(/data-stab="([a-z0-9_]+)"/g)].map((m) => m[1]);
  const secs = quoted(listOf(src, /function _staffSections\(\)\{return\[([^\]]*)\]/, '_staffSections()'));
  const desk = quoted(listOf(src, /const PPL_DESK=\[([^\]]*)\]/, 'PPL_DESK'));
  const fold = [...listOf(src, /const SEC_FOLD=\{([^}]*)\}/, 'SEC_FOLD').matchAll(/([a-z0-9_]+):'/g)].map((m) => m[1]);
  const all = [...new Set([...rail, ...secs, ...desk, ...fold])];
  // the palette's Go list: _staffSections() and the literals beside it
  const goExtra = quoted(listOf(src, /\[\.\.\._staffSections\(\),([^\]]*)\]\.filter\(_deskTabOk\)/, "the palette's Go list in _n6tCmds"));
  const aka = listOf(src, /const GS_AKA=\{([\s\S]*?)\};/, 'GS_AKA');
  for (const k of all) {
    if (!secs.includes(k) && !goExtra.includes(k)) out.push(`Ctrl K: the section "${k}" is not in the palette's Go list (_staffSections() or the list beside it in _n6tCmds)`);
    if (!new RegExp(`(?:^|[,{\\s])${k}:'`).test(aka)) out.push(`Ctrl K: the section "${k}" has no Arabic search name in GS_AKA`);
  }
  const subs = listOf(src, /const SUB_PATHS=\{([\s\S]*?)\n\};/, 'SUB_PATHS');
  const gs = listOf(src, /const GS_SUBS=\{([\s\S]*?)\};/, 'GS_SUBS');
  for (const m of subs.matchAll(/^\s*([a-z0-9_]+):\{([^}]*)\}/gm)) {
    const k = m[1], views = [...m[2].matchAll(/([A-Za-z0-9_]+):'([^']*)'/g)].filter((x) => x[2] !== '').map((x) => x[1]);
    const listed = ((new RegExp(`(?:^|[,{\\s])${k}:'([^']*)'`).exec(gs) || [])[1] || '').split(/\s+/).map((p) => p.split(':')[0]);
    for (const v of views) if (!listed.includes(v) && !SUB_EXEMPT[`${k}.${v}`]) out.push(`Ctrl K: the view ${k}/${v} is not in GS_SUBS (or SUB_EXEMPT in scripts/check-staff-sections.mjs, with its reason)`);
  }
  const gate = quoted((/const STAFF_TABS = \[([\s\S]*?)\]/.exec(a11y) || [])[1] || '');
  if (!gate.length) out.push('tests/a11y.spec.ts has no STAFF_TABS list');
  for (const k of all) if (!gate.includes(k)) out.push(`axe gate: the section "${k}" is not in STAFF_TABS (tests/a11y.spec.ts)`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const gaps = staffSectionGaps(appSource(root), readFileSync(new URL('tests/a11y.spec.ts', root), 'utf8'));
  for (const g of gaps) console.log(g);
  console.log(`check-staff-sections: ${gaps.length} gap(s)`);
  process.exit(gaps.length ? 1 : 0);
}
