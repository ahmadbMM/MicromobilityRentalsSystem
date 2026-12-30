import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// The UX round's token sweep and build guards (2026-12-08; reports/Staff and booking app UX review.md, "A token sweep completes
// text scaling and stops the 44 px regressions" and "New sections skip the shared patterns within days of each tidy").

const run = (file: string, code: string) => execFileSync(process.execPath, ['--input-type=module', '-e', `import * as m from './scripts/${file}'; ${code}`], { encoding: 'utf8' });

test.describe('the build checks', () => {
  test('rider CSS: a raw px size, an in-scale calc(), a size under 12px, a raw weight, a raw radius and a control under 44px are refused; tokens pass', () => {
    const cases: [string, string, string, boolean][] = [
      ['font-size', '14px', '.x', true], ['font-size', 'var(--fs-15)', '.x', false], ['font-size', 'var(--fs-15,14px)', '.x', false],
      ['font-size', 'calc(22 * var(--fs-u))', '.x', true], ['font-size', 'calc(60 * var(--fs-u,1px))', '.x', false],
      ['font', '600 13px/1.2 inherit', '.x', true],
      // 2026-12-30: the four weights are tokens, and nothing a rider reads is under 12px
      ['font-weight', '600', '.x', true], ['font-weight', '800', '.x', true], ['font-weight', 'bold', '.x', true], ['font-weight', 'var(--fw-strong)', '.x', false],
      ['font-weight', 'var(--fw-title,800)', '.x', false], ['font-weight', 'inherit', '.x', false], ['font', '600 var(--fs-13)/1.2 inherit', '.x', true],
      ['font', 'var(--fw-label) var(--fs-13)/1.2 inherit', '.x', false], ['font-size', 'calc(10 * var(--fs-u))', '.x', true],
      // a step cut down to a share of its box has no floor; a numeral may
      ['font-size', 'min(var(--fs-12,12px),2.6cqi)', '.x', true], ['font-size', 'min(var(--fs-34,34px),9cqi)', '.x', false],
      ['border-radius', '10px', '.x', true], ['border-radius', 'var(--r-tile,10px)', '.x', false],
      ['border-radius', '50%', '.x', false], ['border-radius', '0', '.x', false],
      ['min-height', '36px', '.rsb-tab', true], ['min-height', '44px', '.rsb-tab', false], ['height', '32px', 'button.go', true],
      ['height', '20px', '.rsb-tab::after', false], ['height', '20px', '.rsb-mark', false],
    ];
    const got = JSON.parse(run('check-rider-css.mjs', `console.log(JSON.stringify(${JSON.stringify(cases)}.map(([p, v, s]) => m.badRiderDecl(p, v, s) !== '')))`));
    expect(got).toEqual(cases.map((c) => c[3]));
  });
  test('rider CSS: an event design with its own typeface keeps its weights, by the face it names or by its class', () => {
    const css = `.a{font-weight:800}.t1-hero-h{font-weight:900}.fh-card-title b{font-weight:800}.q{font-family:'Rubik',sans-serif;font-weight:800}.q2{font-family:var(--face);font-weight:800}` +
      `.t1-code-v{font-weight:900}.t1-i-v{font-weight:600}.kt-k{font-weight:900}.ticket-card.th-t100r .ticket-num{font-weight:800}.t1-bp-pr{font-weight:700}.kt-know-k{font-weight:800}`;
    const got = JSON.parse(run('check-rider-css.mjs', `console.log(JSON.stringify(m.riderCssOffenders(${JSON.stringify(css)}, () => false).map((o) => o.sel)))`));
    expect(got).toEqual(['.a', '.q2', '.t1-bp-pr', '.kt-know-k']);
  });
  test('staff CSS: a raw hex colour, a raw z-index and a raw radius are refused; a token and a token\'s own hex pass', () => {
    const cases: [string, string, boolean][] = [
      ['color', '#123019', true], ['color', 'var(--sf-ink,#111)', false], ['--sf-chip-bg', '#f2f2ec', false], ['background', 'url(#grad)', false],
      ['z-index', '250', true], ['z-index', 'var(--z-stack)', false], ['z-index', '0', false], ['z-index', 'auto', false],
      ['border-radius', '8px', true], ['border-radius', 'var(--sf-r-ctl)', false],
    ];
    const got = JSON.parse(run('check-staff-css.mjs', `console.log(JSON.stringify(${JSON.stringify(cases)}.map(([p, v]) => m.badDecl(p, v) !== '')))`));
    expect(got).toEqual(cases.map((c) => c[2]));
  });
  test('an allow-list entry covers its own selector or one of a group\'s, never a longer selector that merely contains it', () => {
    for (const f of ['check-rider-css.mjs', 'check-staff-css.mjs']) {
      const got = JSON.parse(run(f, `console.log(JSON.stringify([['.btn-sm','.btn-sm'],['.a, .btn-sm','.btn-sm'],['.xp-card .btn-sm-alt','.btn-sm'],['.topbar-btn-x','.topbar-btn'],['.bk-card .bk-x','.bk-card']].map(([s, a]) => m.selCovers(s, a))))`));
      expect(got, f).toEqual([true, true, false, false, false]);
    }
  });
  // Full review 2026-12-22: a control sized in rem, by calc() on --fs-u or by a var() with a px fallback, or capped by
  // max-height, was never judged; one baseline entry forgave any number of rules, in any @media or comma-joined.
  test('a control\'s height is read in any unit; a baseline entry pins its one rule, the allow-list stays loose', () => {
    const cases: [string, string, string, boolean][] = [
      ['height', '2rem', '.xp-chip', true], ['min-height', 'calc(34 * var(--fs-u))', '.rs-tab', true], ['height', 'var(--h,36px)', '.bk-step', true],
      ['max-height', '36px', '.cal-btn', true], ['min-height', '2.75rem', '.rs-tab', false], ['height', 'var(--h)', '.bk-step', false], ['height', 'auto', '.bk-step', false],
    ];
    const got = JSON.parse(run('check-rider-css.mjs', `console.log(JSON.stringify(${JSON.stringify(cases)}.map(([p, v, s]) => m.badRiderDecl(p, v, s) !== '')))`));
    expect(got).toEqual(cases.map((c) => c[3]));
    const o = (sel: string, at = '') => ({ sel, prop: 'border-radius', value: '10px', at });
    const base = { sel: '.sto-card', prop: 'border-radius', value: '10px', why: 'x', base: true };
    const allow = { sel: '.sto-card', prop: 'border-radius', value: '10px', why: 'x' };
    const left = (all: object[], list: object[]) => JSON.parse(run('check-staff-css.mjs', `const r = m.forgive(${JSON.stringify(all)}, ${JSON.stringify(list)}); console.log(JSON.stringify([r.offenders.length, r.stale.length]))`));
    expect(left([o('.sto-card')], [base])).toEqual([0, 0]);
    expect(left([o('.sto-card'), o('.sto-card')], [base])).toEqual([1, 0]); // a second rule repeating it
    expect(left([o('.sto-card', '@media (max-width:600px)')], [base])).toEqual([1, 1]); // the same rule in an @media
    expect(left([o('.x, .sto-card')], [base])).toEqual([1, 1]); // a new selector comma-joined to it
    expect(left([o('.sto-card'), o('.sto-card')], [{ ...base, n: 2 }])).toEqual([0, 0]);
    expect(left([o('.sto-card'), o('.x, .sto-card', '@media (x)')], [allow])).toEqual([0, 0]);
  });
  test('styles.css as it stands: no rider offender, no stale entry, and every exception gives its reason', () => {
    const out = execFileSync(process.execPath, ['scripts/check-rider-css.mjs'], { encoding: 'utf8' });
    expect(out).toMatch(/check-rider-css: 0 offender\(s\), 0 stale allow-list entr\(ies\), \d+ allowed/);
    const allow = JSON.parse(run('check-rider-css.mjs', `console.log(JSON.stringify(m.loadRiderAllow(null)))`)) as { why: string }[];
    for (const a of allow) expect(a.why.length).toBeGreaterThan(20);
  });
  test('the section check: no gap today, and a section left out of the palette, GS_AKA and the axe gate is named', () => {
    expect(execFileSync(process.execPath, ['scripts/check-staff-sections.mjs'], { encoding: 'utf8' })).toContain('check-staff-sections: 0 gap(s)');
    const gaps = JSON.parse(run('check-staff-sections.mjs', `import { readFileSync } from 'node:fs';
      import { appSource } from './scripts/split-staff.mjs';
      const src = appSource().replace('data-stab="settings"', 'data-stab="settings"></button><button data-stab="newsec"');
      const a11y = readFileSync('tests/a11y.spec.ts', 'utf8').replace("'results'] as const", "] as const");
      console.log(JSON.stringify(m.staffSectionGaps(src, a11y)))`)) as string[];
    expect(gaps).toEqual(expect.arrayContaining([
      expect.stringContaining('"newsec" is not in the palette'), expect.stringContaining('"newsec" has no Arabic search name'),
      expect.stringContaining('axe gate: the section "newsec"'), expect.stringContaining('axe gate: the section "results"')]));
  });
});

const S1 = '2099-02-01';
const sessions = [{ id: S1, session_date: S1, day: 'Sunday', status: 'open', capacity: 10, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":10}' }];
async function rider(page: Page) {
  await page.setViewportSize({ width: 390, height: 900 });
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [], customers: [] });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setCustTab('account')`);
  await expect(page.locator('#tab-account .acc-row').first()).toBeVisible();
}
const px = (page: Page, sel: string, prop: string) => page.locator(sel).first().evaluate((el, p) => parseFloat(getComputedStyle(el).getPropertyValue(p)), prop);

test.describe('the rider scale in rem', () => {
  test('at the browser\'s default the sizes are the design\'s; a phone\'s larger text (a larger root) makes them larger', async ({ page }) => {
    await rider(page);
    expect(await page.evaluate(`getComputedStyle(document.body).getPropertyValue('--fs-u').trim()`)).toBe('.0625rem');
    const row = '#tab-account .acc-row';
    const base = await px(page, row, 'font-size');
    expect(await page.evaluate(`parseFloat(getComputedStyle(document.body).getPropertyValue('--fs-17'))||getComputedStyle(document.body).getPropertyValue('--fs-17')`)).toBeTruthy();
    await page.addStyleTag({ content: 'html{font-size:20px}' }); // an Android phone's text size at 125%
    await expect.poll(() => px(page, row, 'font-size')).toBeCloseTo(base * 1.25, 1);
  });
  test('the secondary ink on the darkest surface reads 4.5:1: the account switch takes the deeper ink and green there', async ({ page }) => {
    await rider(page);
    const ink = await page.locator('#tab-account .acc-views').evaluate((el) => getComputedStyle(el).getPropertyValue('--ink-3').trim());
    expect(ink.toUpperCase()).toBe('#66635B');
  });
});

test.describe('@staff the sections share the patterns', () => {
  const SECTIONS = ['dashboard', 'queue', 'sessions', 'lockers', 'care', 'safety', 'volunteers', 'inventory', 'workshop', 'catalog', 'cashier',
    'payments', 'store', 'custombikes', 'merch', 'community', 'market', 'vendors', 'ambassadors', 'website', 'messages', 'analytics', 'history', 'reports', 'team', 'settings',
    'chat', 'ask', 'badgereq', 'testimonials', 'surveys', 'results'];
  test('every section draws its header with _secHead, and Ctrl K offers Reports and the views added to it (the Store and Payments views are checked in the source)', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await staffReady(page);
    await waitForSb(page);
    // The sections whose page still writes its header by hand (a .section-header or an h1 of its own, from before _secHead):
    // the list only shrinks; a section added after 2026-12-08 is not on it, so it fails here unless it uses _secHead.
    const HAND = ['dashboard', 'queue', 'sessions', 'volunteers', 'inventory', 'workshop', 'catalog', 'cashier', 'payments', 'community',
      'market', 'vendors', 'ambassadors', 'website', 'messages', 'analytics', 'history', 'team', 'settings'];
    const missing: string[] = [];
    for (const k of SECTIONS) {
      await page.evaluate((t) => (window as unknown as { setStaffTab: (x: string) => void }).setStaffTab(t), k);
      const ok = await page.locator('#view-staff .tab-panel.active .sec-head').first().waitFor({ timeout: 4000 }).then(() => true, () => false);
      if (!ok && !HAND.includes(k)) missing.push(k);
      if (ok && HAND.includes(k)) missing.push(k + ' (uses _secHead now: take it off HAND)');
    }
    expect(missing).toEqual([]);
    const subs = await page.evaluate(`_n6tCmds().map(c=>c.l)`) as string[];
    expect(subs).toEqual(expect.arrayContaining(['Reports', 'Sessions › Summary', 'People › Tidy answers', 'People › Suggested tags', 'History › Incidents', 'Analytics › Distances']));
  });
});
