import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Bookings round (2026-12-08), "layout": the owner's picks 1-5 and 12 of the staff Bookings study.
//  1. laptop: the week is one line (the session before, the one picker, the session after, Week opens the grid; kept per
//     device), Filters and the saved views end the search line; at 1280x800 the first rows are on the first screen
//  2. phone: a card is about 190px (291 before); the Add-ons band only for a booking with add-ons, a small control else
//  3. phone: Walk-in and Scan float, and no row action or menu is ever under them, at any scroll, in Arabic too
//  4. tablet (under 1000px): cards, not the table; laptop: the menu's column on screen at 1280, columns that stay put
//  5. the figures bar sticks by its live line only; a phone shows every live figure
// 12. one session picker; saved views are one button and a centred pop-up

const NOW = Date.parse('2026-09-24T17:30:00Z'); // Thursday 24 September 2026, 20:30 in Riyadh
const TODAY = '2026-09-24', NEXT = '2026-09-25', THIRD = '2026-09-26';
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayOf = (d: string) => DOW[new Date(d + 'T12:00:00Z').getUTCDay()];
const sess = (d: string, o: Record<string, unknown> = {}) => ({ id: d, day: dayOf(d), session_date: d, capacity: 40, status: 'open', location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), created_at: 1, addons: '["inv1"]', ...o });
const sessions = [sess(TODAY), sess(NEXT), sess(THIRD)];
const inventory = [{ id: 'inv1', name: 'Energy Gel', category: 'Nutrition', price: 10, qty: 50, active: true }];
const NAMES = ['Wafa Haddad', 'Omar Saleh', 'Maximilian Alexander von Hohenzollern', 'عبدالرحمن بن عبدالعزيز الغامدي', 'Ali Khan', 'Cara Vale', 'Tamer Aziz', 'Lina Noor', 'Yousef Ali', 'Sara Malik'];
const q = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, session_id: TODAY, session_day: dayOf(TODAY), session_date: TODAY, queue_num: n, name: NAMES[n % NAMES.length], status: 'waiting', paid: n % 3 === 0,
  price: 80, type_preference: n % 4 === 0 ? 'Road Carbon' : n % 2 ? 'Hybrid' : 'Road', size: 'M', height: 160 + n, phone: '05500000' + String(n).padStart(2, '0'), registered_at: '2026-09-15T10:00:00Z', ...o,
});
const queue_entries = [
  ...Array.from({ length: 14 }, (_, i) => q('t' + String(i + 1).padStart(2, '0'), i + 1, i === 2 ? { addons: '["inv1"]' } : {})),
  ...Array.from({ length: 4 }, (_, i) => q('a' + (i + 1), 15 + i, { status: 'active', checked_in_at: '2026-09-24T17:00:00Z', paid: i % 2 === 0 })),
  q('d1', 19, { status: 'done', paid: true }), q('n1', 20, { status: 'noshow' }), q('n2', 21, { status: 'noshow' }), q('c1', 22, { status: 'cancelled' }),
  q('x1', 23, { session_id: NEXT, session_day: dayOf(NEXT), session_date: NEXT }),
];

async function open(page: Page, width: number, height: number, o: { lang?: string; weekOpen?: boolean } = {}) {
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, queue_entries, inventory, customers: [], cashier_sales: [], bikes: [], tags: [], customer_tags: [] });
  await unlockStaff(page);
  await page.addInitScript(([lang, wk]) => {
    if (!sessionStorage.getItem('bkx_once')) { sessionStorage.setItem('bkx_once', '1'); if (!wk) localStorage.removeItem('cq_wk_open'); } // a device as it comes: the week folded
    if (lang) { localStorage.setItem('cq_lang', lang as string); localStorage.setItem('cq_lang_pick', '1'); }
  }, [o.lang || '', !!o.weekOpen] as const);
  await page.goto('/');
  await waitForSb(page);
  await page.locator('#snav-burger, #staff-tab-nav, #staff-tabbar').filter({ visible: true }).first().waitFor();
}
const show = (page: Page, sid = TODAY, extra = '') =>
  page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';S._sfPicked=true;S.sfStatus='all';S.sfSearch='';${extra}renderStaffQueue();window.scrollTo(0,0)`);
async function bookings(page: Page, sid = TODAY, extra = '') {
  await show(page, sid, extra);
  await expect(page.locator('#q-results [data-id="t01"]').first()).toBeVisible();
}
const rowTops = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#q-results .queue-table tbody tr[data-id], #q-results .q-card')]
  .filter((e) => (e as HTMLElement).offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; }));
const moreOff = (page: Page) => page.evaluate(() => { const vw = document.documentElement.clientWidth; const L = [...document.querySelectorAll('#q-results .rq-more')].filter((e) => (e as HTMLElement).offsetWidth).map((e) => e.getBoundingClientRect()); return { n: L.length, off: L.filter((r) => r.right > vw + 0.5 || r.left < -0.5).length }; });

test.describe('@staff:bookings bkx layout, laptop', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'a laptop: the desktop project'); });

  test('1280x800: the week is one line, one session picker, Filters and the views on the search line, rows on the first screen', async ({ page }) => {
    await open(page, 1280, 800);
    await bookings(page);
    const strip = page.locator('#tab-queue #sess-strip');
    await expect(strip.locator('.wk-grid')).toHaveCount(0); // folded as the device comes
    await expect(strip.locator('#rq-sess-sel')).toHaveCount(1);
    await expect(page.locator('#tab-queue #sf-sess-sel')).toHaveCount(0); // the filter bar's second picker is gone
    expect((await strip.boundingBox())!.height).toBeLessThanOrEqual(56);
    // the first rows: none showed before (the first started at y=762)
    const rows = await rowTops(page);
    expect(rows[0].top).toBeLessThanOrEqual(520);
    expect(rows.filter((r) => r.bottom <= 800).length).toBeGreaterThanOrEqual(4);
    // one line: search, Scan, the views, Filters
    const y = async (sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return b.y + b.height / 2; };
    const ys = [await y('#tab-queue .filter-bar .search-wrap'), await y('#tab-queue .filter-bar .scan-inline'), await y('#tab-queue .filter-bar .sv-open'), await y('#tab-queue .filter-bar .filter-toggle.f-show')];
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(6);
    // Week opens the grid under the line, and the device remembers it
    const week = strip.locator('.wk-open');
    await expect(week).toHaveAttribute('aria-expanded', 'false');
    await week.click();
    await expect(page.locator('#sess-strip .wk-grid .wk-day')).toHaveCount(7);
    await expect(page.locator('#sess-strip .wk-open')).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => localStorage.getItem('cq_wk_open'))).toBe('1');
    await page.reload(); await waitForSb(page); await bookings(page);
    await expect(page.locator('#sess-strip .wk-grid .wk-day')).toHaveCount(7);
    await page.locator('#sess-strip .wk-open').click();
    await expect(page.locator('#sess-strip .wk-grid')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('cq_wk_open'))).toBeNull();
    // the session after and before
    await expect(page.locator('#sess-strip .wk-sprev')).toBeDisabled(); // tonight is the first open session
    await page.locator('#sess-strip .wk-snext').click();
    await expect.poll(() => page.evaluate('S.sfSession')).toBe(NEXT);
    await expect(page.locator('#q-results [data-id="x1"]').first()).toBeVisible();
    await page.locator('#sess-strip .wk-sprev').click();
    await expect.poll(() => page.evaluate('S.sfSession')).toBe(TODAY);
  });

  for (const lang of ['en', 'ar']) test(`1280x800 ${lang}: every row menu is on screen, finished rows and All sessions too, and the columns stay put`, async ({ page }) => {
    await open(page, 1280, 800, { lang });
    await bookings(page);
    const noSide = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    const cols = () => page.evaluate(() => [...document.querySelectorAll('#q-results .queue-table thead th')].filter((e) => (e as HTMLElement).offsetWidth).map((e) => Math.round(e.getBoundingClientRect().left)));
    let m = await moreOff(page); expect(m.n).toBeGreaterThan(10); expect(m.off).toBe(0);
    expect(await noSide()).toBe(true);
    const c0 = await cols();
    await bookings(page, TODAY, 'S.sfShowFinished=true;'); // "Customer showed" rows: the wide label pushed every menu off the edge
    await expect(page.locator('#q-results [data-id="n1"]').first()).toBeVisible();
    m = await moreOff(page); expect(m.off).toBe(0);
    expect(await cols()).toEqual(c0);
    const tbl = await page.evaluate(() => { const t = document.querySelector('#q-results .queue-table') as HTMLElement; return { w: t.scrollWidth, box: t.parentElement!.clientWidth }; });
    expect(tbl.w).toBeLessThanOrEqual(tbl.box);
    await show(page, TODAY, `S.sfSearch='ali';`); // a search: the columns were sized by what it found
    await expect(page.locator('#q-results .queue-table tbody tr[data-id]').first()).toBeVisible();
    expect(await cols()).toEqual(c0);
    await show(page, TODAY, `S.sfSort='name';`);
    expect(await cols()).toEqual(c0);
    await page.evaluate(`S.sfSort='queue'`);
    await bookings(page, 'all'); // All sessions adds a column
    m = await moreOff(page); expect(m.n).toBeGreaterThan(10); expect(m.off).toBe(0);
    expect(await noSide()).toBe(true);
  });

  test('the figures bar sticks by its live line only', async ({ page }) => {
    await open(page, 1280, 800);
    await bookings(page);
    const read = () => page.evaluate(() => { const lc = document.getElementById('q-live-count')!, rest = lc.querySelector('.q-lc-rest') as HTMLElement, nums = lc.querySelector('.q-lc-nums') as HTMLElement, th = document.querySelector('#q-results thead th') as HTMLElement;
      const stick = parseFloat(getComputedStyle(lc).top) + (parseFloat(getComputedStyle(document.getElementById('tab-queue')!).getPropertyValue('--q-rest-h')) || 0);
      return { h: lc.offsetHeight, lcBottom: lc.getBoundingClientRect().bottom, restBottom: rest.getBoundingClientRect().bottom, numsTop: nums.getBoundingClientRect().top, thTop: th.getBoundingClientRect().top, stick }; });
    const at0 = await read();
    expect(at0.h).toBeLessThanOrEqual(92); // both lines on the first screen (the card was 96 and all of it stuck)
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(150);
    const s = await read();
    expect(s.restBottom).toBeLessThanOrEqual(s.stick + 1); // the other figures are under the top bar
    expect(s.numsTop).toBeGreaterThanOrEqual(s.stick);
    expect(s.lcBottom - s.stick).toBeLessThanOrEqual(52); // what stays: one line (96 before)
    expect(Math.abs(s.thTop - s.lcBottom)).toBeLessThanOrEqual(1.5); // the table's head right under it
    await page.locator('#q-live-count .q-lc-waiting').click(); // still the filter
    await expect.poll(() => page.evaluate('S.sfStatus')).toBe('waiting');
  });

  test('saved views: one button, a centred pop-up to choose, save and delete', async ({ page }) => {
    await open(page, 1280, 800);
    await bookings(page);
    const bar = page.locator('#tab-queue .filter-bar .sv-bar');
    await expect(bar.locator('select, .sv-del')).toHaveCount(0);
    await expect(bar.locator('button')).toHaveCount(1);
    await page.evaluate(`S.sfStatus='active';renderStaffQueue()`);
    await bar.locator('.sv-open').click();
    const pop = page.locator('#confirm-modal .sv-pop');
    await expect(pop).toBeVisible();
    const b = (await pop.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThanOrEqual(8); // centred
    expect(Math.abs(b.y + b.height / 2 - 400)).toBeLessThanOrEqual(60);
    await pop.locator('.sv-save').click();
    await page.locator('#sv-name').fill('On bikes');
    await page.locator('#sv-ok').click();
    await expect(page.locator('#confirm-modal .modal-box')).toHaveCount(0);
    await page.evaluate(`S.sfStatus='all';renderStaffQueue()`);
    await page.locator('#tab-queue .sv-open').click();
    await expect(pop.locator('.sv-row', { hasText: 'On bikes' })).toHaveCount(1);
    await pop.locator('.sv-row', { hasText: 'On bikes' }).click();
    await expect(pop).toHaveCount(0);
    await expect.poll(() => page.evaluate('S.sfStatus')).toBe('active');
    await expect(page.locator('#tab-queue .sv-open')).toContainText('On bikes');
    await page.locator('#tab-queue .sv-open').click();
    await expect(pop.locator('.sv-row[aria-pressed="true"]')).toHaveText(/On bikes/);
    await pop.locator('.sv-rdel').click();
    await page.locator('#confirm-modal .btn-red').click(); // the delete's own question
    await page.locator('#tab-queue .sv-open').click();
    await expect(pop.locator('.sv-rdel')).toHaveCount(0);
  });
});

test.describe('@staff:bookings bkx layout, phone and tablet', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'mobile', 'touch: the mobile project'); });

  test('tablet 820x1180: cards, not the table; payment and status in sight on every card', async ({ page }) => {
    await open(page, 820, 1180);
    await bookings(page);
    await expect(page.locator('#q-results .queue-table-desktop-wrap')).toBeHidden(); // the head is drawn, the box hidden, as a phone's
    await expect(page.locator('#q-results .queue-table tbody tr[data-id]')).toHaveCount(0);
    const cards = page.locator('#q-results .q-card');
    expect(await cards.count()).toBeGreaterThan(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const seen = await page.evaluate(() => [...document.querySelectorAll('#q-results .q-card')].slice(0, 12).map((c) => { const vw = innerWidth, cr = c.getBoundingClientRect(); const ok = (sel: string) => { const e = c.querySelector(sel); if (!e) return true; const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= cr.left - 1 && r.right <= Math.min(vw, cr.right) + 1; }; return ok('.status-badge') && ok('.pay-toggle') && ok('.rq-act') && ok('.rq-more'); }));
    expect(seen.every(Boolean)).toBe(true);
    const tops = await rowTops(page);
    expect(tops.filter((r) => r.bottom <= 1180).length).toBeGreaterThanOrEqual(4); // two to a row
    expect(tops[0].top).toBe(tops[1].top);
  });

  test('phone 390x844: the card is short, the Add-ons band only where there are add-ons, the control opens the picker', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    const h = async (id: string) => Math.round((await page.locator(`#q-results .q-card[data-id="${id}"]`).boundingBox())!.height);
    expect(await h('t01')).toBeLessThanOrEqual(215); // 291 before
    expect(await h('t02')).toBeLessThanOrEqual(226); // a two-line name (216 until the Add-ons pill had a finger's room of its own, 2026-12-30)
    await expect(page.locator('#q-results .q-card[data-id="t01"] .rq-cad')).toHaveCount(0);
    await expect(page.locator('#q-results .q-card[data-id="t03"] .rq-cad')).toHaveCount(1); // the booking with a gel
    await expect(page.locator('#q-results .q-card[data-id="t03"] .rq-cad')).toContainText('Energy Gel');
    await expect(page.locator('#q-results .q-card[data-id="t03"] .rq-cadd')).toHaveCount(0);
    // the status and the payment end the name's line
    const line = await page.evaluate(() => { const c = document.querySelector('#q-results .q-card[data-id="t01"]')!; const r = (s: string) => c.querySelector(s)!.getBoundingClientRect(); const n = r('.rq-cname'), s = r('.status-badge'), p = r('.pay-toggle'); return { n: n.top, nb: n.bottom, s: (s.top + s.bottom) / 2, p: (p.top + p.bottom) / 2, pt: p.top, pb: p.bottom }; });
    expect(line.s).toBeGreaterThan(line.pt); expect(line.s).toBeLessThan(line.pb);
    expect(line.n).toBeGreaterThanOrEqual(line.pt - 2); expect(line.nb).toBeLessThanOrEqual(line.pb + 2);
    const add = page.locator('#q-results .q-card[data-id="t01"] .rq-cadd');
    await expect(add).toBeVisible();
    // the payment pill right above it keeps its whole face: its lower edge used to open the Add-ons picker (2026-12-30)
    expect(await page.evaluate(() => { const p = document.querySelector('#q-results .q-card[data-id="t01"] .pay-toggle')!, r = p.getBoundingClientRect(); return [3, r.height / 2, r.height - 3].map((y) => p.contains(document.elementFromPoint(r.left + r.width / 2, r.top + y))); })).toEqual([true, true, true]);
    await add.click();
    await expect(page.locator('.modal-box, [role="dialog"]').filter({ hasText: 'Energy Gel' }).first()).toBeVisible();
  });

  for (const lang of ['en', 'ar']) test(`phone 390x844 ${lang}: no row action or menu is under Walk-in or Scan at any scroll, and the last card clears them`, async ({ page }) => {
    await open(page, 390, 844, { lang });
    await bookings(page, TODAY, 'S.sfShowFinished=true;');
    await expect(page.locator('.fab-row .walkin-fab')).toBeVisible();
    await expect(page.locator('.fab-row .scan-fab')).toBeVisible();
    // the Arabic font and the pair's entrance settle first: a card measured mid-reflow read as under the pair at scroll 0
    await page.evaluate(() => document.fonts.ready.then(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null)))));
    const hits = () => page.evaluate(() => {
      const fabs = [...document.querySelectorAll('.fab-row .fab-btn')].map((e) => e.getBoundingClientRect());
      const acts = [...document.querySelectorAll('#q-results .q-card .rq-act, #q-results .q-card .rq-more, #q-results .q-card .pay-toggle, #q-results .q-card input[type="checkbox"]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      const x = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { fabs: fabs.length, acts: acts.length, hit: acts.filter((a) => fabs.some((f) => x(a, f))).length, fw: fabs.map((f) => Math.round(f.width)) };
    });
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    let stops = 0;
    for (let y = 0; ; y += 60) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.min(y, total));
      const r = await hits();
      expect(r.fabs).toBe(2); expect(r.acts).toBeGreaterThan(10);
      expect(r.hit, `at scroll ${Math.min(y, total)}`).toBe(0);
      expect(Math.min(...r.fw)).toBeGreaterThanOrEqual(44); // still a finger's size
      stops++;
      if (y >= total) break;
    }
    expect(stops).toBeGreaterThan(20);
    // at the list's end the last card is whole above the pair
    const end = await page.evaluate(() => { const cards = [...document.querySelectorAll('#q-results .q-card')]; const last = cards[cards.length - 1].getBoundingClientRect(); const top = Math.min(...[...document.querySelectorAll('.fab-row .fab-btn')].map((e) => e.getBoundingClientRect().top)); return { last: last.bottom, top }; });
    expect(end.last).toBeLessThanOrEqual(end.top + 1);
  });

  test('phone 390x844: every live figure is on screen, and the bar sticks by that line', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    const f = await page.evaluate(() => [...document.querySelectorAll('#q-live-count .q-lc-nums .q-lc-btn')].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; }));
    expect(f.length).toBeGreaterThanOrEqual(3);
    for (const b of f) { expect(b.l).toBeGreaterThanOrEqual(0); expect(b.r).toBeLessThanOrEqual(390); expect(b.w).toBeGreaterThan(40); }
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.waitForTimeout(150);
    const s = await page.evaluate(() => { const lc = document.getElementById('q-live-count')!; const n = lc.querySelector('.q-lc-nums')!.getBoundingClientRect(), r = lc.querySelector('.q-lc-rest')!.getBoundingClientRect(); const el = document.elementFromPoint(n.left + 20, n.top + n.height / 2); return { nums: !!el && !!el.closest('.q-lc-nums'), nTop: n.top, rBottom: r.bottom }; });
    expect(s.nums).toBe(true); // the live line is what stays
    expect(s.rBottom).toBeLessThanOrEqual(s.nTop);
  });
});
