import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Reports: every card opens its own report (the two that only lead elsewhere stand last and say where), and the automatic
// ones are found by kind and month. The clock is fixed; every name and number is invented.
const NOW = '2026-12-29T09:00:00Z', D = '2026-12-22';
const json = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const FX: Fixtures = {
  sessions: [{ id: 'n1', day: 'Tuesday', session_date: D, session_time: '18:00 - 20:00', capacity: 10, status: 'closed', created_at: 1 }, { id: 'n2', day: 'Thursday', session_date: '2026-12-31', capacity: 10, status: 'open', created_at: 2 }],
  queue_entries: [
    { id: 'q1', session_id: 'n1', session_date: D, session_day: 'Tuesday', queue_num: 1, name: 'Night Rider', type_preference: 'Hybrid', status: 'done', paid: true, price: 50, pay_method: 'card', rating_exp: 9, registered_at: `${D}T10:00:00Z` },
    { id: 'q2', session_id: 'n2', session_date: '2026-12-31', session_day: 'Thursday', queue_num: 1, name: 'Coming Rider', type_preference: 'Hybrid', status: 'waiting', paid: false, price: 50, registered_at: `${D}T10:00:00Z` },
  ],
  till_sessions: [{ id: 't1', day: D, session_id: 'n1', opened_at: `${D}T14:00:00Z`, closed_at: `${D}T18:00:00Z`, opening_float: 100, expected_cash: 150, counted_cash: 150 }],
};
async function boot(page: Page, fx: Fixtures = FX, role = 'admin', lang = 'en') {
  await page.clock.setFixedTime(new Date(NOW));
  if (lang !== 'en') await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await stubSupabase(page, fx);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await expect.poll(() => page.evaluate('!!S.dataLoaded')).toBe(true);
  await page.evaluate(`S.staffRole='${role}';setStaffTab('reports')`);
}
const card = (page: Page, id: string) => page.locator(`#tab-reports .rp2-card[data-rp2="${id}"]`).first();
const paper = (page: Page) => page.frameLocator('#rx-modal .rx-frame').locator('body');

test.describe('@staff:reports every card opens its own report', () => {
  test('the close-out of the last night and the lead\'s sheet of the next one', async ({ page }) => {
    await boot(page);
    await expect(card(page, 'close').locator('select')).toHaveValue('n1');
    await card(page, 'close').locator('.rp2-go').click();
    await expect(paper(page)).toContainText('Day close-out');
    await expect(paper(page)).toContainText('22 Dec 2026');
    await page.evaluate(`_rxClose()`);
    await page.evaluate(`setStaffTab('reports')`);
    await expect(card(page, 'lead').locator('select')).toHaveValue('n2');
    await card(page, 'lead').locator('.rp2-go').click();
    await expect(paper(page)).toContainText('Coming Rider');
  });

  test('the last till, the exceptions and the ratings', async ({ page }) => {
    await boot(page);
    await card(page, 'z').locator('.rp2-go').click();
    await expect(paper(page)).toContainText('150');
    await page.evaluate(`_rxClose();setStaffTab('reports')`);
    await card(page, 'exc').locator('.rp2-go').click();
    await expect(page.locator('#rx-modal .rx-frame')).toBeVisible();
    await page.evaluate(`_rxClose();setStaffTab('reports')`);
    await card(page, 'rate').locator('.rp2-go').click();
    await expect(page.locator('#print-opts-modal [role="dialog"]')).toBeVisible();
  });

  test('the birthday week, and the volunteers\' report', async ({ page }) => {
    await boot(page, { ...FX, customers: [{ id: 'c1', name: 'Member One', created_at: '2026-10-01T10:00:00Z' }] });
    await card(page, 'bday').locator('.rp2-go').click();
    await expect(page.locator('#bd-wk-sat')).toBeVisible();
  });

  test('two only lead to their section, last and saying where; a refused account sees neither', async ({ page }) => {
    await boot(page);
    await expect(page.locator('#rp2-away')).toHaveText('In their own section');
    await expect(card(page, 'pay').locator('.rp2-go')).toContainText('Go to Team');
    await expect(card(page, 'pay').locator('.rp2-pdf')).toHaveCount(0);
    await page.evaluate(`S.staffRole='staff';renderReports()`);
    await expect(card(page, 'pay')).toHaveCount(0);
    await expect(card(page, 'close')).toHaveCount(0);
  });
});

test.describe('@staff:reports automatic reports by kind and month', () => {
  const all = [
    { id: 9, kind: 'daily_closeout', period_from: '2026-12-28', period_to: '2026-12-28', created_at: '2026-12-29T01:00:00Z', data: { totals: {} } },
    { id: 3, kind: 'month_bill', period_from: '2026-10-01', period_to: '2026-10-31', created_at: '2026-11-01T01:00:00Z', data: { companies: [{ name: 'Example Co', rides: 4, total: 200 }] } },
  ];
  test('an old company bill is asked of the server and found', async ({ page }) => {
    const asked: string[] = [];
    await boot(page);
    await page.route(/\/rest\/v1\/report_snapshots\?/, (r) => {
      const p = new URL(r.request().url()).searchParams, k = (p.get('kind') || '').replace('eq.', '');
      if (k) asked.push([k, p.get('period_to'), p.get('period_from')].join(' '));
      const rows = p.get('period_to') === 'gte.2026-11-01' ? [] : k ? all.filter((x) => x.kind === k) : all.slice(0, 1);
      return r.fulfill({ status: 200, headers: json, body: JSON.stringify(rows) });
    });
    await page.evaluate(`_rpiLoad(true);_rp2Set('area','auto')`);
    const items = page.locator('#tab-reports .rpi-item');
    await expect(items).toHaveCount(1);
    await page.locator('.rpi-find .filter-pill', { hasText: 'Company bill' }).click();
    await expect(items).toHaveCount(1);
    await expect(items).toContainText('October 2026');
    await items.locator('.rpi-open').click();
    await expect(items).toContainText('Example Co');
    await page.locator('#rpi-mon').selectOption('2026-10');
    await expect.poll(() => asked.at(-1)).toBe('month_bill gte.2026-10-01 lte.2026-10-31');
    await page.locator('#rpi-mon').selectOption('2026-11');
    await expect(page.locator('#rp2-body')).toContainText('No report of that kind in that month');
    await page.locator('#rpi-mon').selectOption('');
    await page.locator('.rpi-find .filter-pill', { hasText: 'All' }).click();
    await expect(items).toContainText('Daily close-out');
  });

  test('in Arabic', async ({ page }) => {
    await boot(page, { ...FX, report_snapshots: all }, 'admin', 'ar');
    await page.evaluate(`_rp2Set('area','auto')`);
    await expect(page.locator('.rpi-find .filter-pill', { hasText: 'فاتورة الشركة' })).toBeVisible();
  });
});
