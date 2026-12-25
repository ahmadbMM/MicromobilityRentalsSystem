import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Store + Marketplace round 2 (2026-12-01; rentals migration 20261201235000), the staff side: Marketplace > Checks (the
// paid workshop checks sellers ask for: Book, Done with its checklist, Cancel), the two new Marketplace settings
// (company_on, check_price), Our listings hidden while company_on is false, the Store editor's ex-rental, rental type and
// kit fields, and the Store setting store.tabby_line. All traffic is stubbed; the data is
// invented.

const NOW = '2026-12-01T09:00:00Z';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
type Body = Record<string, unknown>;
type Call = { name: string; body: Body };

const check = (id: number, status: string, x: Body = {}) => ({
  id, listing_id: 100 + id, customer_id: 'c' + id, status, price: 150, preferred_date: '2026-12-0' + (id % 9 + 1), note: null, booked_for: null, checklist: [],
  done_at: null, done_by: null, staff_note: null, created_at: NOW, updated_at: NOW, listing_title: 'Road bike ' + id, listing_status: 'live',
  listing_photo: null, listing_city: 'jeddah', listing_category: 'cycling-bike-road', listing_checked_at: null, customer_name: 'Seller ' + id, customer_phone: '96650000000' + id, ...x,
});
const checks = [
  check(1, 'requested', { preferred_date: '2026-12-05', note: 'Please look at the brakes' }),
  check(2, 'booked', { booked_for: '2026-12-03' }),
  check(3, 'requested', { preferred_date: '2026-12-02' }),
  check(4, 'done', { done_at: NOW, done_by: 'Spec Staff', booked_for: '2026-11-30', checklist: [{ item: 'Frame', ok: true }, { item: 'Chain', ok: false }] }),
  check(5, 'cancelled'),
];
const content = [
  { key: 'marketplace.on', value: false, updated_at: NOW },
  { key: 'marketplace.company_on', value: false, updated_at: NOW },
  { key: 'marketplace.check_price', value: null, updated_at: NOW },
];

function rpcCalls(page: Page) {
  const seen: Call[] = [];
  page.on('request', (r) => {
    const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/);
    if (!m || r.method() !== 'POST') return;
    let body: Body = {}; try { body = r.postDataJSON() || {}; } catch { /* none */ }
    seen.push({ name: m[1], body });
  });
  return seen;
}
const of = (calls: Call[], name: string) => calls.filter((c) => c.name === name);
function writes(page: Page, table: string) {
  const seen: { method: string; body: unknown }[] = [];
  page.on('request', (r) => {
    if (!r.url().includes(`/rest/v1/${table}`) || !['POST', 'PATCH', 'DELETE'].includes(r.method())) return;
    let body: unknown = null; try { body = r.postDataJSON(); } catch { /* none */ }
    seen.push({ method: r.method(), body });
  });
  return seen;
}
async function answer(page: Page, name: string, fn: (body: Body) => unknown) {
  await page.route(`**/rest/v1/rpc/${name}`, async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.fallback();
    let body: Body = {}; try { body = req.postDataJSON() || {}; } catch { /* none */ }
    const out = fn(body) as { __rpcError?: Body } | null;
    if (out && typeof out === 'object' && out.__rpcError) {
      return route.fulfill({ status: 400, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ code: 'P0001', message: out.__rpcError.message, details: null, hint: null }) });
    }
    return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(out) });
  });
}
// MK-S1's frame stood in for, as the second half's spec does: one view drawn at a time through the seam's names.
async function frame(page: Page) {
  await page.addStyleTag({ content: '#view-staff .tab-panel:not(#tab-market){display:none!important}#tab-market{display:block!important}' });
  await page.evaluate(`(()=>{
    let p=document.getElementById('tab-market');
    if(!p){p=document.createElement('div');p.id='tab-market';p.className='tab-panel';document.getElementById('tab-testimonials').after(p);}
    const V={checks:[_mkChecksHtml,_mkChecksLoad],settings:[_mkSetHtml,_mkSetLoad]};
    window.__mkV='checks';window.__mkCounts=0;
    window._mkPaint=function(){p.innerHTML='<h1 class="page-title">Marketplace</h1><div class="form-section ws-mt0">'+V[window.__mkV][0]()+'</div>';};
    window._mkCount=function(){window.__mkCounts++;};
    window.__mkOpen=function(k,force){window.__mkV=k;window._mkPaint();return Promise.resolve(V[k][1](!!force)).then(()=>{window._mkPaint();});};
  })()`);
}
const open = (page: Page, view: string) => page.evaluate(`window.__mkOpen(${JSON.stringify(view)},false)`);
async function staff(page: Page, fx: Fixtures = {}, role = 'admin', withFrame = true) {
  const ops = [{ name: 'Spec Staff', has_pin: false }];
  await stubSupabase(page, {
    sessions: [], queue_entries: [], bikes: [], customers: [], staff_options: [], 'rpc:staff_operator_list': ops, site_content: content, site_content_history: [],
    'rpc:staff_market_checks': { items: checks, total: checks.length, check_price: null }, ...fx,
  });
  await unlockStaff(page);
  await page.goto('/?staff');
  await waitForSb(page);
  await page.evaluate(`S._opPins=${JSON.stringify(ops)};S._opPinsAt=Date.now();S.staffRole=${JSON.stringify(role)};renderStaffTabs();`);
  if (withFrame) await frame(page);
}
const panel = (page: Page) => page.locator('#tab-market');
const pop = (page: Page) => page.locator('#mks-pop [role="dialog"]');
const rowOf = (page: Page, id: number) => page.locator(`#tab-market .mks-row[data-mks="${id}"]`);

test.describe('@staff:market Checks (round 2)', () => {
  test('the open requests first, by the day asked for; each status has its number; a done one shows its checklist', async ({ page }) => {
    const calls = rpcCalls(page);
    await staff(page);
    await open(page, 'checks');
    expect(of(calls, 'staff_market_checks').map((c) => c.body)).toEqual([{ p_status: null }]);
    await expect(panel(page).locator('.filter-pill')).toHaveText(['Waiting 3', 'Requested 2', 'Booked 1', 'Done 1', 'Cancelled 1', 'All 5']);
    // requested by the day asked for, then the booked one
    expect(await panel(page).locator('.mks-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-mks')))).toEqual(['3', '1', '2']);
    await expect(rowOf(page, 1)).toContainText('Please look at the brakes');
    await expect(rowOf(page, 1)).toContainText('Seller 1');
    await expect(rowOf(page, 1).locator('.mks-pill')).toHaveText('Requested');
    await expect(rowOf(page, 2).getByRole('button', { name: 'Change day' })).toBeVisible();
    await panel(page).locator('.filter-pill', { hasText: 'Done' }).click();
    await expect(rowOf(page, 4).locator('.mks-ckl li')).toHaveText(['Frame', 'Chain']);
    await expect(rowOf(page, 4).locator('.mks-ckl li.mks-no')).toHaveText('Chain');
    await expect(rowOf(page, 4).getByRole('button')).toHaveCount(1); // the seller's name only: a done check has no steps
  });

  test('Book asks for the day, Done sends the checklist, Cancel sends the note; each answer replaces its row', async ({ page }) => {
    const calls = rpcCalls(page);
    await staff(page);
    await answer(page, 'staff_market_check_set', (b) => {
      const p = (b.p || {}) as Body, id = Number(b.p_request), base = checks.find((c) => c.id === id)!;
      return { request: { ...base, status: b.p_action, booked_for: p.booked_for ?? base.booked_for, checklist: p.checklist ?? [], staff_note: p.note ?? null, done_at: b.p_action === 'done' ? NOW : null, done_by: b.p_action === 'done' ? 'Spec Staff' : null } };
    });
    await open(page, 'checks');
    // Book: the day the seller asked for, changed
    await rowOf(page, 1).getByRole('button', { name: 'Book' }).click();
    await expect(pop(page)).toBeVisible();
    await expect(pop(page).locator('#mks-pop-t')).toHaveText('Workshop check: Road bike 1');
    await expect(pop(page).getByLabel('Day at the workshop')).toHaveValue('2026-12-05');
    await pop(page).getByLabel('Day at the workshop').fill('2026-12-06');
    await pop(page).locator('#mks-ck-go').click();
    await expect(pop(page)).toHaveCount(0);
    expect(of(calls, 'staff_market_check_set')[0].body).toEqual({ p_request: 1, p_action: 'booked', p: { booked_for: '2026-12-06' } });
    await expect(rowOf(page, 1).locator('.mks-pill')).toHaveText('Booked');
    await expect.poll(() => page.evaluate('window.__mkCounts')).toBeGreaterThan(0);
    // Done: the default lines, one marked failed, one removed, one added; an empty list is refused
    await rowOf(page, 2).getByRole('button', { name: 'Done' }).click();
    const d = pop(page);
    await expect(d.locator('.mks-ckrow')).toHaveCount(8);
    await expect(d.locator('#mks-ck-i0')).toHaveValue('Frame');
    await d.getByLabel('Line 4 passed').uncheck();
    await d.getByRole('button', { name: 'Remove line 8' }).click();
    await d.getByRole('button', { name: 'Add a line' }).click();
    await d.locator('#mks-ck-i7').fill('Chain wear');
    await d.getByLabel('Note').fill('Chain worn, told the seller');
    await d.locator('#mks-ck-go').click();
    await expect(d).toHaveCount(0);
    const done = of(calls, 'staff_market_check_set')[1].body as { p: { checklist: { item: string; ok: boolean }[]; note: string } };
    expect(done).toMatchObject({ p_request: 2, p_action: 'done' });
    expect(done.p.note).toBe('Chain worn, told the seller');
    expect(done.p.checklist.map((c) => c.item)).toEqual(['Frame', 'Fork', 'Wheels and tyres', 'Brakes', 'Drivetrain', 'Gears', 'Headset and bearings', 'Chain wear']);
    expect(done.p.checklist.filter((c) => !c.ok).map((c) => c.item)).toEqual(['Brakes']);
    // Cancel
    await rowOf(page, 3).getByRole('button', { name: 'Cancel' }).click();
    await expect(pop(page).locator('.mks-ckrow')).toHaveCount(0);
    await pop(page).getByRole('button', { name: 'Cancel the check' }).click();
    await expect(pop(page)).toHaveCount(0);
    expect(of(calls, 'staff_market_check_set')[2].body).toEqual({ p_request: 3, p_action: 'cancelled', p: {} });
  });

  test('a refusal is said in the pop-up and the list is read again', async ({ page }) => {
    const calls = rpcCalls(page);
    await staff(page);
    await answer(page, 'staff_market_check_set', () => ({ __rpcError: { message: 'MKT_STATE' } }));
    await open(page, 'checks');
    await rowOf(page, 3).getByRole('button', { name: 'Done' }).click();
    for (let i = 7; i >= 0; i--) await pop(page).getByRole('button', { name: `Remove line ${i + 1}` }).click();
    await pop(page).locator('#mks-ck-go').click();
    await expect(pop(page).locator('.mks-err')).toHaveText('Add at least one line, each up to 80 characters.');
    expect(of(calls, 'staff_market_check_set')).toHaveLength(0);
    await pop(page).getByRole('button', { name: 'Add a line' }).click();
    await pop(page).locator('#mks-ck-i0').fill('Frame');
    await pop(page).locator('#mks-ck-go').click();
    await expect(pop(page).locator('.mks-err')).toBeVisible();
    await expect.poll(() => of(calls, 'staff_market_checks').length).toBe(2);
  });

  test('an account that may only read People sees the checks and no steps', async ({ page }) => {
    // the Owner role only reads: the read must be one the read-only desk lets through (_READ_RPC)
    await staff(page, {}, 'owner');
    await page.evaluate(`S._myEdit=[]`);
    expect(await page.evaluate(`_READ_RPC.has('staff_market_checks')`)).toBe(true);
    await open(page, 'checks');
    await expect(rowOf(page, 1)).toBeVisible();
    await expect(panel(page).locator('.mks-acts')).toHaveCount(0);
  });
});

test.describe('@staff:market round 2 settings and Our listings', () => {
  test('the settings: our own listings shown and the workshop check price, written only when changed', async ({ page }) => {
    await staff(page);
    const sc = writes(page, 'site_content');
    await open(page, 'settings');
    const p = panel(page);
    await expect(p.getByLabel("Show MicroMobility's own listings")).not.toBeChecked();
    await expect(p.getByLabel('Workshop check price (SAR, blank = off)')).toHaveValue('');
    await p.getByLabel('Workshop check price (SAR, blank = off)').fill('0');
    await p.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast', { hasText: 'Workshop check price (SAR, blank = off)' })).toHaveCount(1);
    expect(sc).toHaveLength(0);
    await p.getByLabel('Workshop check price (SAR, blank = off)').fill('150');
    await p.getByLabel("Show MicroMobility's own listings").check();
    const before = await page.evaluate('window.__mkCounts');
    await p.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => sc.length).toBe(1);
    const sent = Object.fromEntries((sc[0].body as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
    expect(sent).toEqual({ 'marketplace.company_on': true, 'marketplace.check_price': 150 });
    await expect.poll(() => page.evaluate('window.__mkCounts')).toBeGreaterThan(before as number); // Our listings follows the switch
  });

  test('Our listings is offered only while the count says our listings are shown; Checks carries its number', async ({ page }) => {
    await staff(page, {}, 'admin', false);
    const ok = (counts: unknown) => page.evaluate(`(()=>{S._mkCounts=${JSON.stringify(counts)};return [_mkViewOk('ours'),_mkViewOk('checks'),_gsSubOk('market','ours')];})()`);
    expect(await ok(null)).toEqual([false, true, true]);
    expect(await ok({ on: false, held: 0, reports: 0, shops_pending: 0, commission_due: 0, live: 0, checks: 2, company_on: false })).toEqual([false, true, false]);
    expect(await ok({ on: false, held: 0, reports: 0, shops_pending: 0, commission_due: 0, live: 0, checks: 2, company_on: true })).toEqual([true, true, true]);
    expect(await ok({ on: false, held: 0, reports: 0, shops_pending: 0, commission_due: 0, live: 0 })).toEqual([true, true, true]); // a database before round 2
    expect(await page.evaluate(`[MK_VIEWS.join(),MK_VN.checks,SUB_PATHS.market.checks]`)).toEqual(['needs,listings,held,reports,sellers,stolen,shops,ours,commission,checks,settings,cats', 'checks', 'checks']);
  });
});

// ── The Store ──
const prod = (id: string, x: Body = {}) => ({
  id, slug: id + '-slug', category: 'bikes', brand: 'MM', name_en: 'Product ' + id, name_ar: null, tagline_en: null, tagline_ar: null,
  description_en: null, description_ar: null, specs: [], images: [], price: 2500, compare_at: null, ship_ksa: false, published: true, sort: 0,
  kind: 'item', condition: 'certified', warranty_months: 12, key_specs: [], box: [], fit: null, faq: [], sizes: [], image_meta: {}, goes_with: [], compare_with: [],
  bundle: null, sale_from: null, sale_to: null, catalog_model: null, created_at: NOW, updated_at: NOW,
  preview: false, publish_at: null, unpublish_at: null, badge: null, badge_en: null, badge_ar: null, badge_until: null, seo_title_en: null, seo_title_ar: null,
  seo_desc_en: null, seo_desc_ar: null, max_per_order: null, preorder: false, ships_on: null, weight_g: null, dims_cm: null, tags: [], low_stock_at: null,
  ex_rental: false, grade: null, rentals_count: null, serviced_on: null, checklist: [], rental_type: null, kit: false, ...x,
});
const CATS = [{ slug: 'bikes', parent: null, name_en: 'Bikes', sort: 10, visible: true, template: {} }, { slug: 'accessories', parent: null, name_en: 'Accessories', sort: 20, visible: true, template: {} },
  { slug: 'gift', parent: null, name_en: 'Gift cards', sort: 60, visible: true, template: {} }];
async function storeStaff(page: Page, fx: Fixtures = {}) {
  const ops = [{ name: 'Spec Staff', has_pin: false }];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], staff_options: [], 'rpc:staff_operator_list': ops, 'rpc:staff_store_ready': true,
    store_categories: CATS, store_suppliers: [], store_product_private: [], store_variant_costs: [], store_collection_items: [], site_content: [], site_content_history: [], ...fx });
  await unlockStaff(page);
  await page.goto('/?staff');
  await waitForSb(page);
  await page.evaluate(`S._opPins=${JSON.stringify(ops)};S._opPinsAt=Date.now();S.staffRole='admin';renderStaffTabs();`);
  await page.evaluate(`(()=>{const Q=_spc();Q.cats=${JSON.stringify(CATS)};Q.cAt=Date.now();Q.cGone=false;Q.cErr=false;Q.colls=[];Q.lAt=Date.now();Q.lGone=false;Q.lErr=false;})()`);
}
const pe = (page: Page) => page.locator('#sto-pe [role="dialog"]');

test.describe('@staff:store round 2 product fields and settings', () => {
  test('an ex-rental bike: rental type, kit, grade, rentals, serviced day and the checklist are saved with the product', async ({ page }) => {
    const pw = writes(page, 'store_products');
    await storeStaff(page, { store_products: [prod('pa', { name_en: 'Ex-rental road bike', checklist: [{ en: 'Brakes bled', ar: 'تنفيس المكابح' }] })], store_variants: [] });
    await page.evaluate(`S.stoView='products';setStaffTab('store')`);
    await page.locator('#tab-store .sps-prow', { hasText: 'Ex-rental road bike' }).locator('.sto-prod').click();
    const p = pe(page);
    await p.locator('.sto-pe-sh', { hasText: 'Ex-rental, rental and kit' }).click();
    await expect(p.getByLabel('Line 1 in English')).toHaveValue('Brakes bled');
    await expect(p.getByLabel('Line 1 in Arabic')).toHaveValue('تنفيس المكابح');
    await p.locator('#sps-pe-rental_type').selectOption('Road');
    await p.locator('#sps-pe-ex_rental').check();
    await p.locator('#sps-pe-grade').selectOption('good');
    await p.locator('#sps-pe-rentals_count').fill('-2');
    await p.getByRole('button', { name: 'Add a line' }).click();
    await p.getByLabel('Line 2 in English').fill('New chain');
    await p.locator('button', { hasText: /^Save$/ }).click();
    await expect(p.locator('.sto-err')).toContainText('Rentals done must be a whole number from 0.');
    expect(pw).toHaveLength(0);
    await p.locator('#sps-pe-rentals_count').fill('41');
    await p.locator('#sps-pe-serviced_on').fill('2026-11-28');
    await p.locator('button', { hasText: /^Save$/ }).click();
    await expect.poll(() => pw.length).toBe(1);
    expect(pw[0].body).toMatchObject({ ex_rental: true, grade: 'good', rentals_count: 41, serviced_on: '2026-11-28', rental_type: 'Road', kit: false,
      checklist: [{ en: 'Brakes bled', ar: 'تنفيس المكابح' }, { en: 'New chain' }] });
  });

  test('a database without the round 2 columns: the section is not offered and nothing of it is sent', async ({ page }) => {
    const pw = writes(page, 'store_products');
    const old = prod('pb', { name_en: 'Old bottle', category: 'accessories', condition: 'new', warranty_months: null }) as Body;
    for (const k of ['ex_rental', 'grade', 'rentals_count', 'serviced_on', 'checklist', 'rental_type', 'kit']) delete old[k];
    await storeStaff(page, { store_products: [old], store_variants: [] });
    await page.evaluate(`S.stoView='products';setStaffTab('store')`);
    await page.locator('#tab-store .sps-prow', { hasText: 'Old bottle' }).locator('.sto-prod').click();
    const p = pe(page);
    await expect(p.locator('.sto-pe-sh', { hasText: 'Ex-rental, rental and kit' })).toHaveCount(0);
    await p.locator('#sto-pe-price').fill('120');
    await p.locator('button', { hasText: /^Save$/ }).click();
    await expect.poll(() => pw.length).toBe(1);
    expect(Object.keys(pw[0].body as Body)).not.toContain('kit');
  });

  test('Store settings: the Tabby line (the free delivery lines read the existing free-delivery amount: no second field)', async ({ page }) => {
    const sc = writes(page, 'site_content');
    await storeStaff(page, { store_products: [], store_variants: [], site_content: [{ key: 'store.tabby.on', value: true, updated_at: NOW }] });
    await page.evaluate(`S.stoView='settings';setStaffTab('store')`);
    const tl = page.locator('#ps-tline');
    await expect(page.locator('#ps-fdo')).toHaveCount(0);
    await expect(tl).not.toBeChecked();
    await tl.check();
    await page.locator('#ss-save').click();
    await expect.poll(() => sc.length).toBe(1);
    const sent = Object.fromEntries((sc[0].body as { key: string; value: unknown }[]).map((r) => [r.key, r.value]));
    expect(sent).toEqual({ 'store.tabby_line': true });
  });
});
