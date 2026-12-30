import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Home (the owner, 2026-12-11): the first tab is Home and always opens the home page; the page is the rider's next
// booking, the next open ride, the dates coming up, then every experience as a row in its own theme.

const NOW = Date.parse('2026-12-11T14:30:00Z'); // Friday 11 December 2026, 17:30 in Riyadh
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const base = (id: string, o: Record<string, unknown> = {}) => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (d: string) => base(d, { location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 12 }) });
const com = (id: string, k: string, tm: string) => base(id, { event_kind: 'community', ride_kind: k, needs_approval: false, bike_slots: JSON.stringify({ _time: tm }) });
const SESS = [jcc('2026-12-13'), jcc('2026-12-17'), com('2026-12-12-sat', 'saturday', '06:00 - 06:30'), com('2026-12-16-wed', 'wed', '18:30 - 19:00'),
  com('2026-12-18-fri', 'fri', '05:30 - 06:00'), com('2026-12-20-yg', 'yoga', '17:00 - 18:00')];
const BOOKED = { id: 'q1', customer_id: 'c1', session_id: '2026-12-17', session_date: '2026-12-17', status: 'waiting', queue_num: 4, name: 'Spec Rider', bike_type: 'Road', created_at: 5 };

async function rider(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: SESS, bikes: [], queue_entries: [], ...extra });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', session_token: 'tok' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true`);
}
const homeTab = (page: Page) => page.locator('#cust-bottom-nav .cust-bnav-btn:visible, #customer-tab-nav .tab-btn[data-ctab="register"]:visible').first();

test.describe('@customer:home the Home tab', () => {
  test('the first tab is named Home and opens the home page from anywhere, never a booking', async ({ page }) => {
    await rider(page, { 'rpc:community_member': true });
    await expect(homeTab(page)).toHaveText('Home');
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides')).toBeVisible();
    await homeTab(page).click();
    await expect(page.locator('#land-events .lq-greet')).toBeVisible();
    await expect(page.locator('#tab-register')).toBeHidden();
    expect(await page.evaluate(`S.view`)).toBe('landing');
    // from inside the booking steps too
    await page.locator('#osd-hero').click();
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    await page.evaluate(`custHome()`);
    expect(await page.evaluate(`S.view`)).toBe('landing');
  });
  test('Home is its word in Arabic', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setLang('ar')`);
    await expect(homeTab(page)).toHaveText('الرئيسية');
  });
  test('My Bookings with nothing booked sends the rider home to book', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setCustTab('myrides')`);
    await page.locator('#tab-myrides .rides-zero .btn-primary').click();
    expect(await page.evaluate(`S.view`)).toBe('landing');
  });
});

test.describe('@customer:home the page', () => {
  test('a member: the next community session leads, every experience is a themed row with its next date, soonest first', async ({ page }) => {
    await rider(page, { 'rpc:community_member': true });
    const rows = page.locator('#land-events .hx-xs .hx-x');
    await expect(rows).toHaveCount(4); // the circuit is its own drawn card (2026-12-25)
    await expect(rows.first()).toHaveClass(/ev-saturday/);
    await expect(rows.first()).toHaveClass(/hx-lead/);
    await expect(rows.first().locator('.mo-mark')).toHaveText('Community members');
    expect(await rows.evaluateAll(els => els.map(e => (e as HTMLElement).dataset.hx))).toEqual(['saturday', 'wed', 'fri', 'yoga']);
    await expect(page.locator('#osd-hero')).toContainText('Open Sports Day');
    await expect(page.locator('#osd-hero')).toContainText('Sun 13 Dec');
    await expect(rows.nth(2).locator('.k-art')).toHaveCount(1); // the Friday Ride's drawing
    expect(await rows.nth(2).evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(154, 52, 18)'); // first light (2026-12-30)
    await expect(page.locator('#land-events :is(.ev-community.landing-event-card, .land-more)')).toHaveCount(0);
    await expect(page.locator('#land-events')).not.toContainText(/\d+ (going|places|left)/);
  });
  test('a row opens Experiences on that kind', async ({ page }) => {
    await rider(page, { 'rpc:community_member': true });
    await page.locator('.hx-x[data-hx="wed"]').click();
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(1);
    await expect(page.locator('#tab-register .sess-card')).toHaveClass(/ev-wed/);
  });
  test('not a member: members-only kinds wear the lock and no date; the Wednesday ride is not shown', async ({ page }) => {
    await rider(page, { 'rpc:community_member': false });
    await expect(page.locator('.hx-x[data-hx="jcc"]')).toHaveCount(0); // Open Sports Day is its own card above (osd-hero)
    await expect(page.locator('.hx-x[data-hx="wed"]')).toHaveCount(0);
    const sat = page.locator('.hx-x[data-hx="saturday"]');
    await expect(sat).toHaveClass(/hx-lock/);
    await expect(sat.locator('.mo-mark')).toBeVisible();
    await expect(sat).not.toContainText('Dec');
    await expect(page.locator('.hx-up .hx-d')).toHaveCount(1); // only what they can book: the circuit's second date
    await expect(page.locator('.hx-up .hx-d')).toHaveAttribute('data-hx-d', '2026-12-17');
  });
  test('not a member: Open Sports Day is its own large card under the greeting; the card opens its dates, Book its next one', async ({ page }) => {
    await rider(page, { 'rpc:community_member': false });
    const hero = page.locator('#land-events #osd-hero');
    await expect(hero).toBeVisible();
    await expect(hero).toHaveClass(/ev-jcc/);
    await expect(hero.locator('.osd-hero-t')).toHaveText('Open Sports Day');
    await expect(hero).toContainText('Sun 13 Dec');
    await expect(page.locator('#osd-hero-go')).toHaveText('Book');
    await expect(page.locator('#land-next')).toHaveCount(0); // the same date, said once
    const greet = await page.locator('#land-events .lq-greet').boundingBox(), box = await hero.boundingBox();
    const xp = await page.locator('#land-events .hx-xs').boundingBox();
    expect(box!.y).toBeGreaterThan(greet!.y);
    expect(box!.y).toBeLessThan(xp!.y);
    await hero.click(); // the card: the circuit's dates
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    await page.evaluate(`custHome()`);
    await page.locator('#osd-hero-go').click(); // Book: its next open date at once
    await page.waitForFunction(`S.view==='customer'&&S.selEvent==='jcc'&&S.selSession==='2026-12-13'&&S.regStep===2`);
  });
  test('a member: the same drawn card in place of the white one, and no row (2026-12-25)', async ({ page }) => {
    await rider(page, { 'rpc:community_member': true });
    await expect(page.locator('#osd-hero')).toHaveCount(1);
    await expect(page.locator('.hx-x[data-hx="jcc"]')).toHaveCount(0);
  });
  test('Coming up: three dates, not the circuit card\'s; a tap opens that date', async ({ page }) => {
    await rider(page, { 'rpc:community_member': true });
    await expect(page.locator('#osd-hero')).toContainText('13 Dec');
    const up = page.locator('.hx-up .hx-d');
    expect(await up.evaluateAll(els => els.map(e => (e as HTMLElement).dataset.hxD))).toEqual(['2026-12-12-sat', '2026-12-16-wed', '2026-12-17']);
    await up.nth(2).click();
    await page.waitForFunction(`S.view==='customer'&&S.selSession==='2026-12-17'`);
  });
  test('the booking card is the next booking, whatever its day', async ({ page }) => {
    await rider(page, { queue_entries: [BOOKED] });
    const card = page.locator('#land-events .land-today');
    await expect(card).toBeVisible();
    await expect(card.locator('.land-today-k')).toContainText('Thu');
    await expect(card.locator('.land-today-k')).toContainText('17 Dec');
    await expect(card.locator('.land-today-n')).toHaveText('#4');
    await expect(page.locator('.hx-up .hx-d[data-hx-d="2026-12-17"]')).toHaveCount(0); // a date they hold is not offered again
  });
  test('For you hides while it holds nothing', async ({ page }) => {
    await rider(page);
    await expect(page.locator('#land-events .hx-fy')).toBeHidden();
  });
});

test.describe('@customer:home Open Sports Day bookings', () => {
  test('the ticket and the later booking\'s row show each rider\'s bike type, height and size', async ({ page }) => {
    const a = { ...BOOKED, id: 'q0', session_id: '2026-12-13', session_date: '2026-12-13', height: 175, size: 'M', type_preference: 'Road' };
    const b = { ...BOOKED, height: 162, type_preference: 'Hybrid', size: 'S' };
    await rider(page, { queue_entries: [a, b] });
    await page.evaluate(`setCustTab('myrides')`);
    const fit = page.locator('#tab-myrides .ticket-card:not(.mr-up) .cu-tr-fit').first();
    await expect(fit).toHaveText(/^Road · 175 cm · Size \w+$/);
    await expect(page.locator('#tab-myrides .ticket-card:not(.mr-up) .cu-tr-row .type-badge, #tab-myrides .ticket-card:not(.mr-up) .cu-tr-head .tb')).toHaveCount(0);
    await expect(page.locator('#tab-myrides .mr-up .mr-up-fit')).toHaveText(/^Hybrid · 162 cm · Size \w+$/);
  });
});

test.describe('@customer:nav the sections in the top bar', () => {
  test('a wide screen has them inside the top bar, on one line with the logo and the account, in both directions', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a phone has the bottom bar');
    await rider(page, { 'rpc:community_member': true });
    for (const l of ['en', 'ar']) {
      await page.evaluate(`setLang('${l}')`);
      for (const width of [768, 1100, 1440]) {
        await page.setViewportSize({ width, height: 700 });
        const r = await page.evaluate(() => {
          const box = (q: string) => (document.querySelector(q) as HTMLElement).getBoundingClientRect();
          const bar = box('#topbar'), nav = box('#customer-tab-nav');
          const sides = [box('#topbar .topbar-logo'), box('#topbar .chrome-tb-end')].sort((a, b) => a.left - b.left);
          return { inside: nav.height > 0 && nav.top >= bar.top && nav.bottom <= bar.bottom, apart: sides[0].right <= nav.left && nav.right <= sides[1].left, over: document.documentElement.scrollWidth - innerWidth };
        });
        expect(r, `${l} at ${width}`).toEqual({ inside: true, apart: true, over: 0 });
        // plain words on the bar: nothing painted behind them, the current one included (the user, 2026-12-25)
        const painted = await page.locator('#customer-tab-nav, #customer-tab-nav .tab-btn').evaluateAll((els) => els.filter((e) => { const c = getComputedStyle(e); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.boxShadow !== 'none'; }).length);
        expect(painted, `${l} at ${width}`).toBe(0);
      }
    }
  });
});
