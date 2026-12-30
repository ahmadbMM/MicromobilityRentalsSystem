import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The week's figures in Analytics and Reports: This week and Last week, the opening on six figures, what changed, Last week
// on one page, who waited and never rode, and the kind of first ride that brings people back. The clock is fixed on a
// Tuesday, so last week is 20 to 26 December. Every name and number is invented.
const NOW = '2026-12-29T09:00:00Z';
type Row = Record<string, unknown>;
const sess = (id: string, date: string, o: Row = {}): Row => ({ id, day: 'Tuesday', session_date: date, capacity: 10, status: 'closed', created_at: 1, ...o });
const SESSIONS = [
  sess('w0', '2026-12-28'),
  sess('w1', '2026-12-22'), sess('w1s', '2026-12-26', { day: 'Saturday', ride_kind: 'saturday', price: 0 }),
  sess('w2', '2026-12-15'), sess('w2s', '2026-12-19', { day: 'Saturday', ride_kind: 'saturday', price: 0 }),
  sess('old', '2026-11-10'),
];
let n = 0;
const row = (sid: string, cust: string, o: Row = {}): Row => {
  const d = String(SESSIONS.find((s) => s.id === sid)!.session_date);
  return { id: `r${++n}`, session_id: sid, session_date: d, session_day: 'Tuesday', customer_id: cust, name: `Rider ${cust}`, status: 'done', paid: true, price: 50,
    type_preference: 'Hybrid', height: 168, queue_num: n, registered_at: `${d}T10:00:00Z`, checked_in_at: `${d}T15:00:00Z`, ...o };
};
const ROWS = [
  row('w0', 'a'),
  // last week's circuit night: five rides (one of them owes), two who did not come, two left waiting
  row('w1', 'a', { rating_exp: 9 }), row('w1', 'b', { rating_exp: 4 }), row('w1', 'c'), row('w1', 'd'), row('w1', 'e', { paid: false, price: 75 }),
  row('w1', 'f', { status: 'noshow', paid: false, checked_in_at: null }), row('w1', 'g', { status: 'noshow', paid: false, checked_in_at: null }),
  row('w1', 'h', { status: 'waitlist', paid: false, checked_in_at: null }), row('w1', 'i', { status: 'waitlist', paid: false, checked_in_at: null, type_preference: 'Road', height: 182, price: 95 }),
  row('w1s', 'b', { price: 0 }), row('w1s', 'j', { price: 0 }),
  // the week before
  row('w2', 'a', { rating_exp: 10 }), row('w2', 'k'), row('w2', 'l', { status: 'waiting', paid: false, checked_in_at: null }),
  row('w2s', 'k', { price: 0 }),
  row('old', 'a'), row('old', 'h', { status: 'waitlist', paid: false, checked_in_at: null }),
];
async function boot(page: Page, o: { role?: string; lang?: string; setup?: string } = {}) {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, {});
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(([ss, rows, o]) => {
    const g = (x: string) => (0, eval)(x);
    const S = g('S'), fromDB = g('entryFromDB');
    S.staffRole = o.role || 'admin';
    S.sessions = ss; S.cashSales = [{ id: 'c1', receipt_id: 'c1', session_id: 'w1', name: 'Water', category: 'Drinks', qty: 2, price: 5, pay: 'paid', created_at: '2026-12-22T16:00:00Z' }];
    S.customers = [...'abcdefghijkl'].map((id) => ({ id, name: `Rider ${id}`, created_at: '2026-11-01T10:00:00Z' })); S.riders = []; S.ridersLoaded = true;
    S.queue = rows.map((r) => fromDB(r));
  }, [SESSIONS, ROWS, o] as const);
  if (o.lang) await page.evaluate(`setLang(${JSON.stringify(o.lang)})`);
  if (o.setup) await page.evaluate(o.setup);
}
const tab = (page: Page) => page.locator('#tab-analytics');

test.describe('@staff:analytics This week and Last week', () => {
  test('Sunday to Saturday, set against the week before', async ({ page }) => {
    await boot(page, { setup: `S.analyticsRange='all';S.anView='ridership';setStaffTab('analytics')` });
    const pill = (l: string) => tab(page).locator('.an-range-bar .filter-pill', { hasText: l });
    const count = tab(page).locator('.an-range-bar .result-count');
    await pill('Last week').click();
    await expect(pill('Last week')).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toHaveText('2 sessions held · 7 rides');
    const rides = tab(page).locator('.analytics-kpi-label', { hasText: 'Number of rides' }).locator('.an-delta').first();
    await expect(rides).toHaveText('▲ +133%'); // 7 against 3
    expect(await page.evaluate(`_anRangeSessions().map(s=>s.id)`)).toEqual(['w1', 'w1s']); // the Sunday to the Saturday, both in
    await pill('This week').click();
    await expect(count).toHaveText('1 sessions held · 1 rides');
    expect(await page.evaluate(`_anWk(0).concat(_anWk(1))`)).toEqual(['2026-12-27', '2027-01-02', '2026-12-20', '2026-12-26']);
  });

  test('in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar', setup: `setStaffTab('analytics')` });
    await expect(tab(page).locator('.an-range-bar .filter-pill', { hasText: 'الأسبوع الماضي' })).toBeVisible();
  });
});
