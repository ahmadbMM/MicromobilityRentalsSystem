import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, rateGateOn } from './helpers/supabase';

// 25 December 2026: Bookings on a computer. From 1024 px the tabs stand in the top bar, and Bookings is the list with the open
// ticket beside it: the phone's own ticket, once on the page. A row swaps it and names it in the address (/my-bookings/<date>).
// Under 1024 px the page is the phone's. (stubSupabase draws one column for every other spec: __mrOne.)

const NOW = Date.parse('2026-12-25T14:30:00Z'); // Friday 25 December 2026, 17:30 in Riyadh
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dow = (d: string) => DOW[new Date(d.slice(0, 10) + 'T12:00:00Z').getUTCDay()];
type Row = Record<string, unknown>;
const jcc = (d: string, o: Row = {}): Row => ({ id: d, session_date: d.slice(0, 10), day: dow(d), status: 'open', capacity: 40, spots: 40, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}', ...o });
const bk = (id: string, sid: string, o: Row = {}): Row => ({ id, name: 'Sara Haddad', customer_id: 'c1', session_id: sid, session_day: dow(sid), session_date: sid.slice(0, 10), queue_num: 4, status: 'waiting', paid: false, price: 57.5,
  type_preference: 'Hybrid', height: 165, size: 'S', created_at: 5, registered_at: '2026-12-01T10:00:00Z', waiver_version: 'x', ...o });
const SESS = [jcc('2026-12-25'), jcc('2026-12-27'), jcc('2026-12-29'), jcc('2027-01-03'), ...['2026-12-22', '2026-12-20'].map((d) => jcc(d, { status: 'closed' }))];
const A = bk('qaaaaaaa1', '2026-12-27'), B = bk('qbbbbbbb1', '2026-12-29', { status: 'waitlist', queue_num: 5 }), C = bk('qccccccc1', '2027-01-03', { queue_num: 6 });
const P1 = bk('qppppppp1', '2026-12-22', { status: 'done', paid: true, queue_num: 1, rating_detail: { form: 'rental', s: { service: 10 } } }), P2 = bk('qppppppp2', '2026-12-20', { status: 'done', paid: true, queue_num: 2, rating_detail: { form: 'rental', s: { service: 10 } } });
const ALL = [A, B, C, P1, P2];

async function open(page: Page, rows: Row[] = ALL, o: { path?: string; w?: number; h?: number; init?: () => void; gate?: boolean } = {}) {
  await page.setViewportSize({ width: o.w || 1440, height: o.h || 900 });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { (window as unknown as { __mrOne: boolean }).__mrOne = false; });
  await stubSupabase(page, { sessions: SESS, bikes: [], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': true });
  if (o.gate) await rateGateOn(page);
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female', birth_date: '1995-05-05', nationality: 'SA', height: 165, session_token: 'tok' });
  if (o.init) await page.addInitScript(o.init);
  await page.goto(o.path || '/my-bookings');
  await waitForSb(page);
}
const pane = (page: Page) => page.locator('#tab-myrides .mr2-pane');
const tk = (page: Page) => pane(page).locator('>.ticket-card');
const row = (page: Page, id: string) => page.locator(`#tab-myrides .mr2-list [id="${id}"] button`);
const at = (page: Page) => new URL(page.url()).pathname;
const doubled = (page: Page) => page.evaluate(() => { const n: Record<string, number> = {}; document.querySelectorAll('[id]').forEach((e) => { n[e.id] = (n[e.id] || 0) + 1; }); return Object.keys(n).filter((k) => n[k] > 1); });

test.describe('@customer:wide Bookings on a computer', () => {
  test.skip(({ isMobile }) => !!isMobile, 'a wide window');

  test('the list holds every booking and the next one is open beside it, once; a row swaps it, the address follows, Back and Forward walk it', async ({ page }) => {
    await open(page);
    await expect(tk(page)).toHaveCount(1);
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(at(page)).toBe('/my-bookings');
    await expect(page.locator('#tab-myrides .mr2-list .mr-up')).toHaveCount(3);
    await expect(page.locator('#tab-myrides .mr2-list .wl-strip')).toHaveCount(2);
    await expect(page.locator('#tab-myrides [aria-current]')).toHaveCount(1);
    await expect(row(page, 'up-2026-12-27')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#tab-myrides .mr2-list [aria-expanded]:not(.tk-more-btn)')).toHaveCount(0);
    expect(await page.locator('#tab-myrides [data-qr], #tab-myrides .cu-qr-box').count()).toBeGreaterThan(0);
    expect(await doubled(page)).toEqual([]);
    const [l, r] = [await page.locator('.mr2-list').boundingBox(), await tk(page).boundingBox()];
    expect(r!.x).toBeGreaterThan(l!.x + l!.width);

    await row(page, 'up-2027-01-03').click();
    await expect(tk(page)).toContainText('3 Jan 2027');
    await expect(tk(page)).toHaveCount(1);
    expect(at(page)).toBe('/my-bookings/2027-01-03');
    await expect(row(page, 'up-2027-01-03')).toBeFocused();
    await expect(row(page, 'up-2027-01-03')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#toast-live')).toContainText('3 Jan 2027');
    await row(page, 'wl-2026-12-20').click(); // a ride done: its own buttons
    await expect(tk(page)).toContainText('20 Dec 2026');
    await expect(tk(page).getByRole('button', { name: /Book again/ })).toBeVisible();
    expect(at(page)).toBe('/my-bookings/2026-12-20');
    expect(await doubled(page)).toEqual([]);

    await page.goBack();
    await expect(tk(page)).toContainText('3 Jan 2027');
    await page.goBack();
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(at(page)).toBe('/my-bookings');
    await page.goForward();
    await expect(tk(page)).toContainText('3 Jan 2027');
    await page.locator('#customer-tab-nav [data-ctab="account"]').click();
    expect(at(page)).toBe('/account');
    await page.goBack();
    await expect(tk(page)).toContainText('3 Jan 2027');
    await page.locator('#customer-tab-nav [data-ctab="myrides"]').click(); // the tab: the next booking
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(at(page)).toBe('/my-bookings');
  });

  test('a link to a booking and a reload open it; one that is not there opens the next and leaves the address', async ({ page }) => {
    await open(page, ALL, { path: '/my-bookings/2026-12-29' });
    await expect(tk(page)).toContainText('29 Dec 2026');
    expect(at(page)).toBe('/my-bookings/2026-12-29');
    await page.reload();
    await waitForSb(page);
    await expect(tk(page)).toContainText('29 Dec 2026');
    await page.goto('/my-bookings/2026-11-01');
    await waitForSb(page);
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(at(page)).toBe('/my-bookings');
  });

  test('the open booking cancelled: the next one; moved to another night: followed there; neither adds a step to Back', async ({ page }) => {
    await open(page);
    await row(page, 'up-2027-01-03').click();
    const n = await page.evaluate('history.length');
    await page.evaluate(`(()=>{const e=getQueue().find(x=>x.id==='qccccccc1');e.sessionId=e.sessionDate='2026-12-25';e.sessionDay='Friday';renderMyRides();})()`);
    await expect(tk(page)).toContainText('25 Dec 2026');
    expect(at(page)).toBe('/my-bookings/2026-12-25');
    await page.evaluate(`(()=>{getQueue().find(x=>x.id==='qccccccc1').status='cancelled';renderMyRides();})()`);
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(at(page)).toBe('/my-bookings');
    await expect(page.locator('#tab-myrides .mr-cx')).toHaveCount(1);
    expect(await page.evaluate('history.length')).toBe(n);
  });

  test('nothing ahead: the latest ride done is open; cancelled alone or nothing at all is one column', async ({ page }) => {
    await open(page, [P2, P1]);
    await expect(tk(page)).toContainText('22 Dec 2026');
    await expect(row(page, 'wl-2026-12-22')).toHaveAttribute('aria-current', 'true');
    await page.evaluate(`(()=>{const q=getQueue();q.forEach(e=>{e.sessionId=e.sessionDate='2027-01-03';e.status='cancelled';});renderMyRides();})()`);
    await expect(pane(page)).toHaveCount(0);
    await expect(page.locator('#tab-myrides .mr-cx')).toHaveCount(1);
    await page.evaluate(`(()=>{getQueue().length=0;renderMyRides();})()`);
    await expect(page.locator('#tab-myrides .rides-zero')).toBeVisible();
  });

  test('a redraw keeps the row that has the focus, the pane where it was scrolled, and what was opened in the ticket', async ({ page }) => {
    await open(page, ALL, { h: 620 });
    await row(page, 'up-2027-01-03').focus();
    await page.keyboard.press('Enter');
    await expect(tk(page)).toContainText('3 Jan 2027');
    await pane(page).evaluate((e) => { e.scrollTop = 60; });
    const y = await pane(page).evaluate((e) => e.scrollTop);
    await page.evaluate('renderMyRides()');
    await expect(row(page, 'up-2027-01-03')).toBeFocused();
    expect(await pane(page).evaluate((e) => e.scrollTop)).toBe(y);
    await page.keyboard.press('Enter'); // the open row again: into its ticket
    await expect(pane(page)).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement!.closest('.mr2-pane .ticket-card'))).toBe(true);
    await tk(page).locator('.cu-tk-more').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack(); // Back closes the pop-up, the ticket stays
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(tk(page)).toContainText('3 Jan 2027');
  });

  test('today\'s ticket runs one clock and is asked about once', async ({ page }) => {
    const T = bk('qttttttt1', '2026-12-25', { status: 'waitlist', queue_num: 9, here_at: null, wl_told_at: null });
    let n = 0;
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rpc/customer_booking_state')) n++; });
    await open(page, [T, ...ALL]);
    await expect(tk(page).locator('.tk-qr-big')).toHaveCount(1);
    await expect(page.locator('[data-tk-clock]')).toHaveCount(1);
    await expect.poll(() => n).toBe(1);
    await row(page, 'up-2026-12-27').click();
    await expect(page.locator('[data-tk-clock]')).toHaveCount(0);
    await page.locator('#topbar .chrome-today').click();
    await expect(tk(page)).toContainText('25 Dec 2026');
    expect(n).toBe(1);
  });

  test('Home\'s card opens its own ticket in the pane, and an evening reminder\'s link the one it names', async ({ page }) => {
    await open(page, ALL, { path: '/', init: () => { const w = window as unknown as { __vt: number }; w.__vt = 0; const d = document as unknown as { startViewTransition?: (f: () => void) => unknown }, o = d.startViewTransition; if (o) d.startViewTransition = function (f: () => void) { w.__vt++; return o.call(document, f); }; } });
    await page.evaluate(() => document.documentElement.classList.remove('lite'));
    await page.waitForFunction('S._lkOn===1');
    await page.locator('.land-today-b').click();
    await expect(tk(page)).toContainText('27 Dec 2026');
    expect(await page.evaluate('window.__vt')).toBe(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('tk-grow') || !!document.querySelector('.tk-grow-el'))).toBe(false);
    await page.goBack();
    await expect(page.locator('.land-today-b')).toBeVisible();
    await page.evaluate(`setCustTab('myrides');_stcSeek('qccccccc1',4)`);
    await expect(tk(page)).toContainText('3 Jan 2027');
  });

  test('the ticket stays in view while the list scrolls; a low window lays it out whole', async ({ page }) => {
    const past = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 11, 10 - i)).toISOString().slice(0, 10));
    await open(page, [A, ...past.map((d, i) => bk('qz' + i + 'zzzzzz', d, { status: 'done', paid: true, rating_detail: { form: 'rental', s: { service: 10 } } }))]);
    await page.evaluate(() => window.scrollTo(0, 500));
    const top = await pane(page).evaluate((e) => e.getBoundingClientRect().top), bar = await page.evaluate(`document.getElementById('topbar').offsetHeight`);
    expect(top).toBeGreaterThanOrEqual(Number(bar));
    expect(top).toBeLessThan(Number(bar) + 40);
    await page.setViewportSize({ width: 1280, height: 420 });
    expect(await pane(page).evaluate((e) => [getComputedStyle(e).position, e.scrollHeight <= e.clientHeight + 1])).toEqual(['static', true]);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.locator('.mr2-list .wl-strip').last().click();
    await expect(tk(page)).toBeInViewport(); // brought up to be read
  });

  test('across 1024 px: the open ticket stays open, in its row on a narrow window and in the pane on a wide one; the tabs stay in the top bar', async ({ page }) => {
    await open(page);
    await row(page, 'up-2027-01-03').click();
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(page.locator('.mr2')).toHaveCount(0);
    await expect(page.locator('#tab-myrides [id="up-2027-01-03"].wl-open')).toHaveCount(1);
    expect(at(page)).toBe('/my-bookings');
    await expect(page.locator('#topbar>#customer-tab-nav')).toBeVisible();
    await page.locator('#tab-myrides [id="up-2026-12-29"] .mr-up-strip').click(); // in place, as on a phone
    await page.setViewportSize({ width: 1300, height: 800 });
    await expect(tk(page)).toContainText('29 Dec 2026');
    expect(at(page)).toBe('/my-bookings/2026-12-29');
    await expect(page.locator('#topbar>#customer-tab-nav')).toBeVisible();
    await row(page, 'wl-2026-12-20').click();
    await page.setViewportSize({ width: 820, height: 1100 });
    await expect(page.locator('#tab-myrides [id="wl-2026-12-20"].wl-open')).toHaveCount(1);
  });

  test('a computer\'s link on a phone opens that booking in its row', async ({ page }) => {
    await open(page, ALL, { path: '/my-bookings/2027-01-03', w: 390, h: 844 });
    await expect(page.locator('#tab-myrides [id="up-2027-01-03"].wl-open')).toBeInViewport();
    await expect(page.locator('.mr2')).toHaveCount(0);
    expect(at(page)).toBe('/my-bookings');
  });

  test('one top bar: logo, tabs, icons, in the order Tab walks them, on every page and in every language at 1024', async ({ page }) => {
    await open(page, ALL, { w: 1024, h: 768 });
    const L: string[] = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
    for (const l of L) {
      await page.evaluate(`setLang('${l}')`);
      await page.waitForFunction(`S.lang==='${l}'`);
      const r = await page.evaluate(() => {
        const bar = document.getElementById('topbar')!, b = (q: string) => bar.querySelector(q)!.getBoundingClientRect(), [lo, nav, end] = [b('.topbar-logo'), b('#customer-tab-nav'), b('.chrome-tb-end')];
        const rtl = document.documentElement.dir === 'rtl', [x, y, z] = rtl ? [end, nav, lo] : [lo, nav, end];
        const tabs = [...bar.querySelectorAll('.tab-btn')].filter((e) => (e as HTMLElement).offsetParent) as HTMLElement[];
        return { apart: x.right <= y.left && y.right <= z.left, cut: tabs.some((e) => e.scrollWidth > e.clientWidth + 1 || e.offsetHeight > 48), in: x.left >= 0 && z.right <= innerWidth, h: bar.offsetHeight, wide: document.documentElement.scrollWidth <= innerWidth, tall: nav.height <= bar.offsetHeight, n: tabs.length, scroll: bar.querySelector('#customer-tab-nav')!.scrollWidth <= bar.querySelector('#customer-tab-nav')!.clientWidth + 1 };
      });
      expect(r, l).toEqual({ apart: true, cut: false, in: true, h: 64, wide: true, tall: true, n: 5, scroll: true });
    }
    await page.evaluate(`setLang('en')`);
    await page.locator('#topbar .topbar-logo').focus();
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const a = document.activeElement as HTMLElement; return a.dataset.ctab || a.id || a.className; })); }
    expect(seen.slice(0, 6)).toEqual(['register', 'myrides', 'members', 'rsec', 'account', 'lang-sw']);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('#topbar .cust-topbar-name')).toBeVisible();
    for (const go of [`goLanding()`, `setCustTab('account')`, `setCustTab('rsec')`]) { await page.evaluate(go); await expect(page.locator('#topbar>#customer-tab-nav')).toBeVisible(); await expect(page.locator('main>#customer-tab-nav')).toHaveCount(0); }
  });

  test('the rating page still opens over everything, the bar too', async ({ page }) => {
    await open(page, [A, { ...P1, rating_detail: null, rating_bike: null, rating_exp: null }], { gate: true });
    await expect(page.locator('#rate-modal .rg-box')).toBeVisible();
    await expect.poll(() => page.evaluate(() => { const r = document.querySelector('#customer-tab-nav [data-ctab="account"]')!.getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)!.closest('#rate-modal'); })).toBe(true); // once the loading screen has gone
  });

  test('the part that draws the two panes could not come: the page a phone draws, and the panes once it does', async ({ page }) => {
    let stop = true;
    await page.addInitScript(() => { (window as unknown as { __riderPartsNow: boolean }).__riderPartsNow = false; });
    await page.route('**/rider-parts/wide.js*', (r) => (stop ? r.abort() : r.fallback()));
    await open(page);
    await expect(page.locator('#tab-myrides .myrides-grid>.ticket-card:not(.mr-up)')).toHaveCount(1);
    await expect(pane(page)).toHaveCount(0);
    stop = false;
    await page.evaluate('S._mr2At=0;renderMyRides()');
    await expect(tk(page)).toHaveCount(1);
  });

  test('a reminder\'s link on a low window brings "Still coming?" into the pane, which scrolls by itself', async ({ page }) => {
    await open(page, [bk('qtttttttt1', '2026-12-25', { coming_at: null }), ...ALL], { path: '/my-bookings?tk=qtttttttt1', h: 640 });
    await expect(tk(page).locator('.stc-row')).toHaveCount(1);
    await expect.poll(() => pane(page).evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
    await expect(tk(page).locator('.stc-row')).toBeInViewport({ ratio: 0.98 }); // a part of a pixel may be cut
  });
});
