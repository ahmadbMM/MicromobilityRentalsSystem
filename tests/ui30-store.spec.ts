import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';
import { sheetActs } from './helpers/store-sheet';
import { toolTap, toolHas } from './helpers/phone-tools';

// Staff UI round ui30 (the user, 2026-11-30: "do them all"), the Store and Payments: the views in named groups, the orders'
// toolbar (Filters, saved views, export, "N of M" and Show more), the order sheet (no stray dot, no empty Deliver to, the
// desk's own Call and WhatsApp buttons, one primary and a More menu), a name opening the account, the Products header's More
// menu, the product editor's Price and Delete, days of stock left and the reorder point. All traffic stubbed; invented data.

const NOW = '2026-11-10T09:00:00Z';
const pay = (id: string, x: Record<string, unknown> = {}) => ({
  id, kind: 'order', ref: 'o1', amount: 200, currency: 'SAR', description: 'Order MM-1001', status: 'paid', hold: true, customer_id: 'c1', customer: 'Huda Buyer',
  expires_at: NOW, paid_at: NOW, method: 'creditcard', brand: 'mada', last4: '4242', message: null, refunded: 0, receipt_no: 77, created_at: NOW, refunds: [], ...x,
});
const order = (id: string, no: number, status: string, x: Record<string, unknown> = {}) => ({
  id, no, status, fulfil: 'pickup', name: 'Huda Buyer', phone: '966501112233', email: null, address: null, note: null,
  staff_note: null, customer_id: 'c1', subtotal: 200, delivery_fee: 0, total: 200, wallet_paid: 0, vat: 26.09, courier: null, tracking_no: null,
  expires_at: null, paid_at: NOW, created_at: `2026-11-10T09:${String(no % 60).padStart(2, '0')}:00Z`, cancel_reason: null, payment_id: 'p-' + id, payment: pay('p-' + id, { ref: id }),
  items: [{ name: 'Trail helmet', variant: 'M · Black', qty: 1, unit_price: 200, product_id: 'pr1', variant_id: 'v1', image: null, slug: 'trail-helmet' }],
  events: [{ at: NOW, status: 'paid', note: null, by: null, public: true }], refunds: [], ...x,
});
const customers = [{ id: 'c1', name: 'Huda Buyer', email: 'huda@example.test', phone: '+966501112233', created_at: '2026-01-01T00:00:00Z' }];
const prod = (id: string, x: Record<string, unknown> = {}) => ({ id, slug: id, name_en: 'Bottle ' + id, name_ar: null, category: 'accessories', brand: null, price: 50, compare_at: null,
  published: true, kind: 'item', images: [], sort: 10, created_at: NOW, updated_at: NOW, ...x });
const vari = (id: string, pid: string, x: Record<string, unknown> = {}) => ({ id, product_id: pid, sku: id, size: null, color_en: null, color_ar: null, price: null, stock: 10, active: true, sort: 0, ...x });

async function staff(page: Page, fx: Fixtures = {}, url = '/?staff') {
  const ops = [{ name: 'Spec Staff', has_pin: false }];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, staff_options: [], 'rpc:staff_operator_list': ops, 'rpc:staff_store_ready': true, store_orders: [], payment_refunds: [], ...fx });
  await unlockStaff(page);
  await page.goto(url);
  await waitForSb(page);
  await page.evaluate(`S._opPins=${JSON.stringify(ops)};S._opPinsAt=Date.now();S.staffRole='admin';renderStaffTabs();`);
}
const sec = (page: Page) => page.locator('#tab-store');
const spyAccount = (page: Page) => page.evaluate(`window.__ah=[];window.openAccountHistory=(id)=>{window.__ah.push(id);}`);

test.describe('@staff:store ui30 the Store', () => {
  test('the views sit in four named groups, the open group\'s views under them; a phone has every view in one sliding row', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await staff(page, { 'rpc:staff_store_orders': [order('o1', 1001, 'paid')] });
    await page.evaluate(`setStaffTab('store')`);
    await expect(sec(page).locator('.sto-grp .filter-pill')).toHaveText([/^Sales/, /^Catalogue/, /^Marketing/, /^Setup/, /^Custom bikes/, /^Merch/]); // the Store's two folded views end the row (2026-12-08): six cells, still two rows on a phone
    await expect(sec(page).locator('[data-sto-grp="sell"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(sec(page).locator('.sto-sub .filter-pill').first()).toHaveText(/^Orders/);
    await expect(sec(page).locator('.page-sub')).toHaveCount(0); // no line under a section's title (sp170, 137)
    await sec(page).locator('[data-sto-grp="catalog"]').click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/store/products');
    await expect(sec(page).locator('.sto-sub .filter-pill.active')).toHaveText('Products');
    await page.setViewportSize({ width: 390, height: 844 });
    await sec(page).locator('.sto-grp > *', { hasText: /^Orders/ }).click();
    await expect(sec(page).locator('.sto-sub')).toHaveCount(0);
    expect(await sec(page).locator('.sto-grp > *').evaluateAll((l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().top))).size)).toBe(1);
    const y = await sec(page).locator('.sto-row').first().evaluate((e) => e.getBoundingClientRect().top);
    expect(y).toBeLessThan(640); // was about 720 under nine rows of pills
  });

  test('orders: Open, To prepare and All as pills, every status behind Filters, 100 at a time with "N of M", export', async ({ page }) => {
    const many = Array.from({ length: 130 }, (_, i) => order('o' + i, 1000 + i, i < 120 ? 'paid' : 'delivered', i % 2 ? { fulfil: 'jeddah' } : {}));
    await staff(page, { 'rpc:staff_store_orders': many });
    await page.evaluate(`setStaffTab('store')`);
    await expect(sec(page).locator('.sto-pills .filter-pill')).toHaveText(['Open', /^To prepare\s*120$/, 'All']);
    await expect(sec(page).locator('.sto-row')).toHaveCount(100);
    await expect(sec(page).locator('.sto-count')).toContainText('100 of 120');
    await sec(page).locator('.sto-more').click();
    await expect(sec(page).locator('.sto-row')).toHaveCount(120);
    await expect(sec(page).locator('.sto-more')).toHaveCount(0);
    // a status behind Filters, counted on the button
    await sec(page).locator('.f-show').click();
    await sec(page).locator('#sto-f-st').selectOption('delivered');
    await expect(sec(page).locator('.sto-row')).toHaveCount(10);
    await expect(sec(page).locator('.f-show')).toContainText('(1)');
    await sec(page).locator('#sto-f-way').selectOption('jeddah');
    await expect(sec(page).locator('.sto-row')).toHaveCount(5);
    await expect(sec(page).locator('.f-show')).toContainText('(2)');
    await sec(page).locator('.f-clr').click();
    await expect(sec(page).locator('.sto-pills .filter-pill.active')).toHaveText('Open');
    // saved views and export
    expect(await toolHas(sec(page), '.sv-pick, .sv-open')).toBe(true);
    const [dl] = await Promise.all([page.waitForEvent('download'), toolTap(page, sec(page), '.lt-csv')]);
    expect(dl.suggestedFilename()).toBe('store_orders.csv');
    // one item reads as one
    await expect(sec(page).locator('.sto-row').first()).toContainText('1 item');
  });

  test('the order sheet: no stray dot, the desk\'s Call and WhatsApp, no empty Deliver to, one primary and More; the name opens the account', async ({ page }) => {
    await staff(page, { 'rpc:staff_store_orders': [order('o1', 1001, 'paid'), order('o2', 1002, 'preparing', { fulfil: 'jeddah', address: {} })] });
    await page.evaluate(`setStaffTab('store')`);
    await sec(page).locator('.sto-row', { hasText: 'MM-1001' }).click();
    const sh = page.locator('#sto-modal [role="dialog"]');
    const contact = sh.locator('.sto-contact');
    await expect(contact).not.toContainText('·');
    await expect(contact.locator('a.btn-sm')).toHaveText([/Call/, /WhatsApp/]);
    expect(await contact.locator('a.btn-sm').first().evaluate((a) => getComputedStyle(a).textDecorationLine)).toBe('none');
    // Close, the More menu, then the one primary (Preparing)
    await expect(sh.locator('.sto-acts > button')).toHaveText(['Close', '', 'Preparing']);
    expect(await sheetActs(page)).toEqual(['Close', 'Preparing', 'Ready for pickup', 'Refund…', 'Cancel order…']);
    await spyAccount(page);
    await contact.locator('.sto-who').click();
    expect(await page.evaluate('window.__ah')).toEqual(['c1']);
    await expect(page.locator('#sto-modal [role="dialog"]')).toHaveCount(0);
    // a delivery order with no address read: no empty Deliver to
    await sec(page).locator('.sto-row', { hasText: 'MM-1002' }).click();
    await expect(sh).not.toContainText('Deliver to');
    // the row's own account button
    await page.evaluate(`_stoClose()`);
    await sec(page).locator('.sto-orow', { hasText: 'MM-1001' }).locator('.sto-acct').click();
    expect(await page.evaluate('window.__ah')).toEqual(['c1', 'c1']);
  });

  test('Products: New product and a More menu; the editor\'s Price (SAR) with its VAT hint and a red Delete; days left and Reorder', async ({ page }) => {
    const moves = [{ id: 1, at: NOW, variant_id: 'va', product_id: 'pa', delta: -30, stock_after: 6, reason: 'order' }, { id: 2, at: NOW, variant_id: 'va', product_id: 'pa', delta: 3, stock_after: 9, reason: 'cancel' }];
    await staff(page, { store_products: [prod('pa'), prod('pb')], store_variants: [vari('va', 'pa', { stock: 9 }), vari('vb', 'pb', { stock: 4 })],
      store_product_private: [{ product_id: 'pa', supplier_id: null, supplier_sku: null, cost: null, staff_note: null, reorder_at: 12 }], store_suppliers: [],
      store_variant_costs: [], store_collection_items: [] });
    await page.route(/\/rest\/v1\/rpc\/staff_store_stock_moves/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify(moves.filter((m) => m.reason === (r.request().postDataJSON() || {}).p_reason)) }));
    await page.evaluate(`S.stoView='products';setStaffTab('store')`);
    await expect(sec(page).locator('.sto-head-acts > button')).toHaveText(['New product', '']);
    await sec(page).locator('.sto-head-acts .rq-more').click();
    await expect(page.locator('.row-sheet .pay-menu-opt')).toContainText(['Resize photos', 'Bulk edit']);
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Bulk edit' }).click();
    await sec(page).locator('.sto-head-acts .rq-more').click();
    await expect(page.locator('.row-sheet .pay-menu-opt', { hasText: 'Stop bulk edit' })).toHaveCount(1);
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Stop bulk edit' }).click();
    // 27 sold over 30 days: 0.9 a day, 9 left: about 10 days; at or under the reorder point of 12: Reorder
    const rowA = sec(page).locator('.sps-prow', { hasText: 'Bottle pa' });
    await expect(rowA.locator('.sto-dleft')).toHaveText('About 10 days left');
    await expect(rowA.locator('.sto-p-ro')).toHaveText('Reorder');
    await expect(sec(page).locator('.sps-prow', { hasText: 'Bottle pb' }).locator('.sto-p-ro')).toHaveCount(0);
    await expect(rowA).toContainText('1 variant');
    // the editor
    await rowA.locator('.sto-prod').click();
    const pe = page.locator('#sto-pe [role="dialog"]');
    await expect(pe.locator('label[for="sto-pe-price"]')).toHaveText('Price (SAR)');
    await expect(pe.locator('#sto-pe-price-h')).toHaveText('VAT included');
    await expect(pe.locator('.sto-pe-del')).toHaveClass(/btn-red/);
    await pe.locator('.sto-pe-sh', { hasText: 'Ordering' }).click();
    await expect(pe.locator('#sps-pe-reorder_at')).toHaveValue('12');
  });

  test('a database before the reorder point\'s column: no field and no Reorder mark', async ({ page }) => {
    await staff(page, { store_products: [prod('pa')], store_variants: [vari('va', 'pa', { stock: 1 })], store_product_private: [], store_suppliers: [], store_variant_costs: [], store_collection_items: [] });
    await page.route(/\/rest\/v1\/store_product_private\?select=reorder_at/, (r) => r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ code: '42703', message: 'column store_product_private.reorder_at does not exist', details: null, hint: null }) }));
    await page.evaluate(`S.stoView='products';setStaffTab('store')`);
    await expect(sec(page).locator('.sps-prow')).toHaveCount(1);
    await expect.poll(() => page.evaluate('_spsX().roOk')).toBe(false);
    await sec(page).locator('.sto-prod').click();
    const pe = page.locator('#sto-pe [role="dialog"]');
    await pe.locator('.sto-pe-sh', { hasText: 'Ordering' }).click();
    await expect(pe.locator('#sps-pe-reorder_at')).toHaveCount(0);
  });

  test('an empty list offers its first step: No quotes -> New quote', async ({ page }) => {
    await staff(page, { 'rpc:staff_store_orders': [], 'rpc:staff_store_quotes': [] });
    await page.evaluate(`S.stoView='quotes';setStaffTab('store')`);
    await expect(sec(page).locator('.empty-state .es-act button')).toHaveText('New quote');
  });
});

test.describe('@staff:store ui30 Payments', () => {
  test('one toolbar with saved views and export, "N of M" and Show more, and a payer\'s name opens the account', async ({ page }) => {
    const rows = Array.from({ length: 105 }, (_, i) => pay('p' + i, { receipt_no: i }));
    await staff(page, { 'rpc:staff_payments': rows, 'rpc:staff_payment_figures': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_payment_figures' } } });
    await page.evaluate(`setStaffTab('payments')`);
    const p = page.locator('#tab-payments');
    await expect(p.locator('.pay-row')).toHaveCount(100);
    await expect(p.locator('.sto-count')).toContainText('100 of 105');
    await p.locator('.sto-more').click();
    await expect(p.locator('.pay-row')).toHaveCount(105);
    expect(await toolHas(p, '.sv-pick, .sv-open')).toBe(true);
    const [dl] = await Promise.all([page.waitForEvent('download'), toolTap(page, p, '.lt-csv')]);
    expect(dl.suggestedFilename()).toBe('payments.csv');
    await spyAccount(page);
    await p.locator('.pay-row').first().locator('.sto-who').click();
    expect(await page.evaluate('window.__ah')).toEqual(['c1']);
  });

  test('Experiences: the buyer\'s name opens the account', async ({ page }) => {
    await staff(page, { 'rpc:staff_xp_packs': [], 'rpc:staff_xp_purchases': [{ id: 1, what: 'pack', kind: 'learn', customer_id: 'c1', customer: 'Huda Buyer', code: 'XP-1', amount: 300, status: 'paid', paid_at: NOW, created_at: NOW }] });
    await page.evaluate(`S.payView='xp';setStaffTab('payments')`);
    await spyAccount(page);
    await page.locator('#tab-payments .xp-row .sto-who', { hasText: 'Huda Buyer' }).click();
    expect(await page.evaluate('window.__ah')).toEqual(['c1']);
  });
});
