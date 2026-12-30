import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The till, quicker (the owner's picks of 2026-12-30): Card or Cash in one tap with neither picked at the start (27), an item
// found by its first letters (31), and an opening float that starts from what the last count left (32).
const DAY = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const item = (id: string, name: string, price: number) => ({ id, name, category: 'EnergyGels', qty: 10, price, low_threshold: 1 });
async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [{ id: 's0', day: 'Friday', session_date: DAY, capacity: 12, status: 'open', created_at: 1 }], queue_entries: [], bikes: [], cashier_sales: [],
    inventory: [item('g1', 'Energy Gel', 8), item('g2', 'Water', 3), item('g3', 'Gel Blocks', 9)], till_sessions: [], till_counts: [], ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`localStorage.setItem('cq_op_name','Spec Staff');S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
}

test.describe('@staff:sales the till in one tap', () => {
  test('typing filters the items, Enter adds the first, and the sale waits for Card or Cash', async ({ page }) => {
    await boot(page);
    const sold: Record<string, unknown>[][] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/(cashier_sales|rpc\/staff_\w*(sale|sell|receipt)\w*)/.test(r.url())) sold.push([r.postDataJSON()].flat()); });
    await page.locator('#ct-find').fill('wat');
    await expect(page.locator('#ct-pick')).toContainText('Water');
    await expect(page.locator('#ct-pick')).not.toContainText(/Gel Blocks|Energy Gel(?!s)/);
    await page.locator('#ct-find').press('Enter');
    await expect(page.locator('#tab-cashier .mm-cart-foot')).toContainText('SAR 3');
    await expect(page.locator('#ct-how-card')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#ct-how-cash')).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate('_ctRecord()');
    await expect(page.locator('#tab-cashier .sl-howerr')).toBeVisible();   // refused, in words, next to the buttons
    expect(sold).toHaveLength(0);
    await page.locator('#ct-how-card').click();
    await expect(page.locator('#ct-how-card')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#tab-cashier .sl-howerr')).toHaveCount(0);
    await page.evaluate('_ctRecord()');
    const card = () => sold.flat().find((x) => x.category === '__cardmeta__'); // the card's line follows the item's, in its own request
    await expect.poll(card).toBeTruthy();
    expect(card()).toMatchObject({ price: 3 });                               // the whole amount to the pressed one
  });

  test('on a laptop the cursor is in the box when Sales opens from the menu; a phone keeps its keyboard down', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('queue')`);
    await page.evaluate(`document.body.insertAdjacentHTML('beforeend','<div style="display:none"><div class="modal-backdrop"></div></div>')`); // a closed pop-up stays in the page, hidden
    await page.evaluate(`(()=>{const b=document.createElement('button');b.id='menu-like';document.body.append(b);b.focus();setStaffTab('cashier');})()`);
    await expect(page.locator('#ct-find')).toBeVisible();
    if ((page.viewportSize()?.width || 0) >= 1024) await expect(page.locator('#ct-find')).toBeFocused();
    else await expect(page.locator('#ct-find')).not.toBeFocused();
  });

  test('no item has those letters: it says so', async ({ page }) => {
    await boot(page);
    await page.locator('#ct-find').fill('zzz');
    await expect(page.locator('#ct-pick')).not.toContainText('Water');
    await expect(page.locator('#tab-cashier')).toContainText(await page.evaluate(`t('tcFindNone')`) as string);
  });

  test('the opening float starts from the last count, and what staff type is what is kept', async ({ page }) => {
    await boot(page);
    const last = { id: 't0', day: '2026-01-02', session_id: 'x', closed_at: '2026-01-02T20:00:00Z', closed_by_name: 'Huda', counted_cash: 350 };
    const made: Record<string, unknown>[] = [];
    await page.route(/\/rest\/v1\/till_sessions/, (r) => {
      if (r.request().method() === 'POST') { made.push([r.request().postDataJSON()].flat()[0]); return r.fallback(); }
      const today = decodeURIComponent(r.request().url()).includes('day=eq.');
      return r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(today ? [] : [last]) });
    });
    await page.locator('#tab-cashier').getByRole('button', { name: 'Till', exact: true }).click();
    await expect(page.locator('#mny-till-float')).toHaveValue('350');
    await expect(page.locator('#mny-till-left')).toContainText('Huda');
    await page.locator('#mny-till-float').fill('330');
    await expect(page.locator('#mny-till-left')).toContainText('Short SAR 20');
    await page.getByRole('dialog', { name: /^Till/ }).getByRole('button', { name: 'Open till' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(made[0]).toMatchObject({ float: 330 });
  });
});
