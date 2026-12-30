import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A business enquiry followed to a yes or a no (20261231171200): quoted with its amount, won, lost with the reason, the next call on
// the Dashboard, and each quarter's offered and won. All data is made up.
const msg = (o: object) => ({ id: 7, created_at: '2099-05-01T09:30:00Z', kind: 'business', topic: 'group', name: 'Omar Test', company: 'Sample Company', email: 'omar@example.test', phone: null, message: 'A day for our team.', lang: 'en', customer_id: null,
  status: 'new', staff_notes: null, updated_at: '2099-05-01T09:30:00Z', updated_by: 'website', deal: null, quote_amount: null, lost_reason: null, next_call: null, ...o });
async function open(page: Page, rows: object[], lang = 'en') {
  const writes: Record<string, unknown>[] = [];
  await page.clock.setFixedTime(new Date('2099-05-05T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_messages: rows, 'rpc:staff_deal_totals': [{ q: '2099-Q2', offered_n: 3, offered: 9000, won_n: 1, won: 4000 }] });
  page.on('request', (r) => { if (/\/site_messages(\?|$)/.test(r.url()) && r.method() === 'PATCH') writes.push(r.postDataJSON()); });
  await unlockStaff(page);
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto('/'); await waitForSb(page);
  await page.evaluate(`setStaffTab('messages')`);
  await expect(page.locator('.sm-row').first()).toBeVisible();
  return writes;
}
const deal = (page: Page) => page.evaluate(`_smDeal(7)`);

test('@staff:messages quoted asks the amount, lost asks the reason', async ({ page }) => {
  const w = await open(page, [msg({})]);
  await deal(page);
  await page.locator('#sm-d-st').selectOption('quoted'); await page.locator('.ws-dlg-save').click();
  await expect(page.locator('#sm-d-amt')).toBeFocused(); expect(w).toHaveLength(0);
  await page.locator('#sm-d-amt').fill('4500'); await page.locator('#sm-d-call').fill('2099-05-05'); await page.locator('.ws-dlg-save').click();
  await expect.poll(() => w.length).toBe(1);
  expect(w[0]).toMatchObject({ deal: 'quoted', quote_amount: 4500, next_call: '2099-05-05', status: 'replied' });
  await deal(page);
  await page.locator('#sm-d-st').selectOption('lost'); await expect(page.locator('#sm-d-call-w')).toBeHidden(); await page.locator('.ws-dlg-save').click();
  await expect(page.locator('#sm-d-why')).toBeFocused(); expect(w).toHaveLength(1);
  await page.locator('#sm-d-why').fill('Chose another date'); await page.locator('.ws-dlg-save').click();
  await expect.poll(() => w.length).toBe(2);
  expect(w[1]).toMatchObject({ deal: 'lost', lost_reason: 'Chose another date', next_call: null, status: 'closed' });
});

test('@staff:messages the calls due today are listed, and the quarter says offered and won, in Arabic too', async ({ page }) => {
  await open(page, [msg({ deal: 'quoted', quote_amount: 4500, next_call: '2099-05-04', status: 'replied' }), msg({ id: 8, next_call: '2099-05-09' }), msg({ id: 9, deal: 'won', quote_amount: 4000, status: 'closed' })], 'ar');
  await expect(page.locator('#sm-qt')).toContainText('9,000'); await expect(page.locator('#sm-qt')).toContainText('4,000');
  await page.evaluate(`setStaffTab('dashboard')`);
  expect(await page.evaluate(`_smCalls().map(m=>m.id)`)).toEqual([7]);
  await page.evaluate(`_dnaCall()`);
  await expect(page.locator('.sm-row')).toHaveCount(1); await expect(page.locator('.sm-row[data-sm-id="7"]')).toBeVisible();
});
