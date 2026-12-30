import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';
import { toolTap } from './helpers/phone-tools';

// The shop's round of 2026-12-30 (migration 20261231171100): a merch release line is Paid or To pay, the workshop's month,
// stock lost, an order on its way, the store's low line in the bell, and the website editor's search, many photos at once and
// the languages older than their English. Names and figures are invented.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const NOW = new Date('2026-12-30T12:00:00Z');
type Call = { fn: string; body: Record<string, unknown> };
async function boot(page: Page, fx: Fixtures, lang = 'en') {
  await page.clock.install({ time: NOW });
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: PEOPLE, site_content: [], ...fx });
  await unlockStaff(page);
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  const calls: Call[] = [];
  page.on('request', (r) => {
    const m = /\/rest\/v1\/rpc\/(\w+)/.exec(r.url());
    if (m && r.method() === 'POST') { let body = {}; try { body = r.postDataJSON(); } catch { /* none */ } calls.push({ fn: m[1], body }); }
  });
  return calls;
}
const PEOPLE = [{ id: 'c1', name: 'Lina Haddad', phone: '+966550000001', email: 'lina@example.com' }, { id: 'c2', name: 'Omar Saleh', phone: '+966550000002', email: 'omar@example.com' }];
const TAKE = (id: number, n: number, pay: string | null, o = {}) => ({ id, item_id: 11, customer_id: 'c' + n, name: PEOPLE[n - 1].name, phone: PEOPLE[n - 1].phone, qty: 1, price: 150, note: null, taken_at: '2026-12-29T16:30:00Z', taken_by: 'Spec Staff', void_at: null, void_by: null, pay, paid_at: null, paid_by: null, ...o });
const REL = (takes: unknown[], o = {}) => ({ id: 1, name: 'Winter jersey', session_id: null, session_date: null, session_title: null, note: null, closed: false, created_by: 'Spec Staff', created_at: '2026-12-29T10:00:00Z', pay_marks: true,
  items: [{ id: 11, item: 'Jersey', color: 'Black', size: 'M', qty: 9, price: 150 }], takes, ...o });

test.describe('@staff:merch a release line paid or to pay', () => {
  const go = async (page: Page, rel: unknown, lang = 'en', fx: Fixtures = {}) => {
    const calls = await boot(page, { 'rpc:staff_merch_releases': [rel], 'rpc:staff_merch_release_pay': { ok: true }, 'rpc:staff_merch_release_give': { ok: true, id: 9 }, ...fx }, lang);
    await page.goto('/merch-orders');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'`);
    await page.evaluate('_mrlLoad(true)');
    await page.waitForFunction('(S._mrl||[]).length>0');
    if (lang === 'en') await page.locator('#tab-merch .mrc-seg .filter-pill', { hasText: 'Releases' }).click();
    return calls;
  };
  const open = (page: Page) => page.evaluate('_mrlOpen(1)');

  test('each line says it, an old one is not marked, and the release says how much is to collect', async ({ page }) => {
    const calls = await go(page, REL([TAKE(1, 1, 'due'), TAKE(2, 2, null), TAKE(3, 1, 'cash')]));
    const tab = page.locator('#tab-merch');
    await expect(tab).toContainText('Still to collect');
    await open(page);
    const row = tab.locator('.mrl-row');
    await expect(row).toHaveCount(3);
    await expect(row.nth(0).locator('.mrl-pay-due')).toHaveText('To pay');
    await expect(row.nth(1).locator('.mrl-pay-none')).toHaveText('Not marked');
    await expect(row.nth(2).locator('.mrl-pay-paid')).toBeVisible();
    await row.nth(0).locator('.mrl-paybtn').click();
    await row.nth(0).locator('[data-mrl-pay="transfer"]').click();
    await expect.poll(() => calls.find((c) => c.fn === 'staff_merch_release_pay')?.body).toEqual({ p_id: 1, p_pay: 'transfer' });
  });

  test('a closed release can still be marked paid; without the marks nothing is said', async ({ page }) => {
    await go(page, REL([TAKE(1, 1, 'due')], { closed: true }));
    await page.evaluate('_mrlOpen(1)');
    await expect(page.locator('#tab-merch .mrl-paybtn')).toBeVisible();
    await page.evaluate('(()=>{const r=_mrlGet(1);delete r.pay_marks;renderMerch();})()');
    await expect(page.locator('#tab-merch .mrl-paybtn')).toHaveCount(0);
    await expect(page.locator('#tab-merch')).not.toContainText('Still to collect');
  });

  test('a new line asks how it was paid', async ({ page }) => {
    const calls = await go(page, REL([]));
    await open(page);
    await page.evaluate(`_mrlTakeOpen(1);Object.assign(S._mrlT,{cust:S.customers.find(c=>c.id==='c1'),item:'11',qty:'1',price:'150'});_mrlTakePaint()`);
    await page.evaluate('_mrlTakeSave()');
    await expect(page.locator('body')).toContainText('Choose how it was paid, or To pay');
    expect(calls.some((c) => /release_(give|take)$/.test(c.fn))).toBe(false);
    await page.locator('#mrl-t-pay [data-mrl-pay="due"]').click();
    await page.evaluate('_mrlTakeSave()');
    await expect.poll(() => calls.find((c) => c.fn === 'staff_merch_release_give')?.body).toMatchObject({ p_item: 11, p_customer: 'c1', p_price: 150, p_pay: 'due' });
  });

  test('the account window says what is owed, in Arabic too', async ({ page }) => {
    await go(page, REL([]), 'ar', { 'rpc:staff_merch_person': [{ id: 1, release: 'Winter jersey', item: 'Jersey · Black · M', qty: 1, price: 150, pay: 'due', taken_at: '2026-12-29T16:30:00Z' }, { id: 2, release: 'Cap drop', item: 'Cap', qty: 1, price: 60, pay: null, taken_at: '2026-10-01T16:30:00Z' }] });
    await page.evaluate(`openAccountHistory('c1',null,'stats')`);
    const sec = page.locator('#mra-sec');
    await expect(sec.locator('.mra-owe')).toHaveCount(1); // the unmarked one is not owed
    await expect(sec.locator('.mra-owe')).toContainText('150');
    await expect(sec.locator('.mra-owe')).toContainText('Winter jersey');
  });
});

test.describe('@staff:workshop the workshop by month', () => {
  const job = (id: number, o = {}) => ({ id, created_at: '2026-12-01T09:00:00Z', updated_at: '2026-12-20T09:00:00Z', customer_id: null, name: 'Sara Ali', phone: '+966551234567', service: 'full', service_label: 'Full service', parts: [], lane: 'dropoff', bike: 'Road', lang: 'en', status: 'completed', price_quoted: 400, price_final: 400, mechanic: 'Adel', paid_receipt: null, paid_at: null, parts_used: [], ...o });
  const sale = (id: string, rid: string, price: number, at = '2026-12-20T10:00:00Z') => ({ id, session_id: null, receipt_id: rid, category: 'workshop', name: 'Workshop', qty: 1, price, pay: 'paid', created_at: at });
  test('jobs by service and mechanic, the money, parts at cost, and who gave no payment', async ({ page }) => {
    await boot(page, {
      workshop_jobs: [job(1), job(2, { mechanic: null, service: 'wash', service_label: 'Wash', price_final: null }), job(3, { price_final: 200 }), job(4, { price_final: 0 }), job(5, { price_final: 90 })],
      workshop_job_events: [1, 2, 3, 4].map((n) => ({ id: n, job_id: n, at: '2026-12-20T09:00:00Z', status: 'completed' })).concat([{ id: 5, job_id: 5, at: '2026-11-10T09:00:00Z', status: 'completed' }]),
      cashier_sales: [sale('a', 'ws.1.x', 400), sale('b', 'ws.5.y', 90, '2026-11-10T10:00:00Z')],
      inventory: [{ id: 'pad', name: 'Pads', category: 'Tools', qty: 5, cost: 30 }, { id: 'nut', name: 'Nut', category: 'Tools', qty: 5, cost: null }],
      inventory_moves: [{ id: 1, item_id: 'pad', at: '2026-12-20T08:00:00Z', delta: -2, reason: 'workshop_part' }, { id: 2, item_id: 'nut', at: '2026-12-20T08:00:00Z', delta: -3, reason: 'workshop_part' }],
    });
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`(S.cashSales||[]).length===2&&(S.inventory||[]).length===2`);
    await page.evaluate(`setStaffTab('workshop')`);
    await toolTap(page, page.locator('#tab-workshop'), '.ws-rep-btn');
    const m = page.locator('#wsm');
    await expect(m).toContainText('Jobs finished: 4');
    await expect(m.locator('.wsm-sum')).toContainText('400');
    await expect(m.locator('.wsm-sum')).toContainText('60'); // two pads
    await expect(m).toContainText('Pieces with an unknown cost: 3');
    await expect(m.locator('.wsm-t').nth(1)).toContainText('No mechanic set');
    const owe = m.locator('.wsm-owe');
    await expect(owe).toHaveCount(2); // 3 owes 200, 2 has no price; the free one and the paid one are not there
    await expect(m).toContainText('No price set');
    await m.locator('#wsm-m').selectOption('2026-11');
    await expect(m).toContainText('Jobs finished: 1');
    await expect(m.locator('.wsm-owe')).toHaveCount(0);
  });
});

test.describe('@staff:inventory losses and orders on their way', () => {
  const INV = [{ id: 'gel', name: 'Energy gel', brand: 'Maurten', category: 'EnergyGels', qty: 1, price: 12, cost: 6, low_threshold: 4 }, { id: 'bar', name: 'Protein bar', brand: 'Grenade', category: 'ProteinCookies', qty: 2, price: 9, cost: null, low_threshold: 5 }];
  const go = async (page: Page, fx: Fixtures, lang = 'en') => {
    const calls = await boot(page, { inventory: INV, 'rpc:staff_inventory_extras': [{ id: 'gel', cost: 6, supplier: 'Desert Sports', expires_on: null }], ...fx }, lang);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.inventory||[]).length>1');
    await page.evaluate("S.invView='table';setStaffTab('inventory');setInvSection('supplements')");
    return calls;
  };
  test('losses by reason and item; an unknown cost is said, never 0', async ({ page }) => {
    await go(page, { inventory_moves: [{ id: 1, item_id: 'gel', at: '2026-12-10T08:00:00Z', delta: -4, reason: 'expired' }, { id: 2, item_id: 'gel', at: '2026-12-11T08:00:00Z', delta: 1, reason: 'expired' }, { id: 3, item_id: 'bar', at: '2026-11-10T08:00:00Z', delta: -5, reason: 'damaged' }] });
    await toolTap(page, page.locator('#tab-inventory'), 'Losses');
    const d = page.locator('#inv-loss');
    await expect(d.locator('.flx-sum')).toContainText('Pieces: 8');
    await expect(d.locator('.flx-sum')).toContainText('18');
    const items = d.locator('table').last().locator('tbody tr');
    await expect(items.nth(0)).toContainText('Energy gel');
    await expect(items.nth(1)).toContainText('Cost unknown');
    await d.locator('#inv-loss-m').selectOption('2026-11');
    await expect(d.locator('.flx-sum')).toContainText('Pieces: 5');
    await d.locator('#inv-loss-m').selectOption('2026-05');
    await expect(d).toContainText('Nothing lost in this period.');
  });
  const LINE = { batch: '11111111-1111-4111-8111-111111111111', item: 'gel', qty: 12, got: 4, supplier: 'Desert Sports', at: '2026-12-28T09:00:00Z', by: 'Spec Staff' };
  test('what is ordered reads so and is left out of the next list; the list counts only once staff say it was sent', async ({ page }) => {
    const calls = await go(page, { 'rpc:staff_stock_orders': [LINE], 'rpc:staff_stock_order_add': { ok: true, n: 1 } });
    await expect(page.locator('.ino-tag').first()).toContainText('Ordered on 28 Dec · 8');
    await page.evaluate(`window.open=(u)=>{window.__wa=decodeURIComponent(u);return null}`);
    await page.locator('.iv-ro-share').click();
    const wa = await page.evaluate('window.__wa');
    expect(wa).toContain('Protein bar');
    expect(wa).not.toContain('Energy gel');
    expect(calls.some((c) => c.fn === 'staff_stock_order_add')).toBe(false);
    await page.locator('#ino-n-0').fill('24');
    await page.getByRole('button', { name: 'List sent' }).click();
    await expect.poll(() => calls.find((c) => c.fn === 'staff_stock_order_add')?.body).toMatchObject({ p_lines: [{ item: 'bar', qty: 24 }] });
  });
  test('a delivery starts from the order; one another device received first is read again', async ({ page }) => {
    const calls = await go(page, { 'rpc:staff_stock_orders': [LINE], 'rpc:staff_stock_order_receive': { ok: false, error: 'changed' } });
    await expect(page.locator('.ino-card')).toContainText('4 of 12 came');
    await page.getByRole('button', { name: 'Receive delivery' }).click();
    await expect(page.locator('#ino-q-0')).toHaveValue('8');
    await page.locator('#ino-q-0').fill('5');
    await page.locator('.ws-dlg-save').click();
    await expect.poll(() => calls.find((c) => c.fn === 'staff_stock_order_receive')?.body).toMatchObject({ p_batch: LINE.batch, p_lines: [{ item: 'gel', qty: 5, seen: 4 }] });
    await expect(page.locator('body')).toContainText('This order changed on another device');
  });
  test('before the migration the list opens as it did and nothing more is asked', async ({ page }) => {
    await boot(page, { inventory: INV });
    await page.route(/\/rpc\/staff_stock_orders/, (r) => r.fulfill({ status: 404, headers: J, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) }));
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.inventory||[]).length>1');
    await page.evaluate("setStaffTab('inventory');setInvSection('supplements');window.open=()=>null");
    await expect(page.locator('.iv-ro-need').first()).toBeVisible();
    await page.locator('.iv-ro-share').click();
    await expect(page.locator('.ino-lines')).toHaveCount(0);
    await expect(page.locator('.ino-card')).toHaveCount(0);
  });
});

test.describe('@staff:store low products in the bell', () => {
  for (const open of [true, false])
    test(open ? 'an open store: one line with the products' : 'a closed store: silent', async ({ page }) => {
      await boot(page, {
        site_content: [{ key: 'store.open', value: open }, { key: 'store.lowStock', value: 3 }],
        store_products: [{ id: 'p1', published: true, kind: 'item', low_stock_at: null }, { id: 'p2', published: true, kind: 'item', low_stock_at: 1 }],
        store_variants: [{ id: 'v1', product_id: 'p1', stock: 2, active: true }, { id: 'v2', product_id: 'p1', stock: 0, active: true }, { id: 'v3', product_id: 'p2', stock: 2, active: true }],
      });
      await page.goto('/');
      await waitForSb(page);
      await page.waitForFunction(`typeof _slbTick==='function'`);
      await page.evaluate('S._storeReady=true;S._slbAt=0;S._slbB=0;_slbTick()');
      const L = await page.evaluate(`(()=>{const x=_ntKinds().find(k=>k.k==='stolow');return x?{n:x.ids.length,txt:(x.items[0]||{}).txt||'',go:x.go}:null})()`) as { n: number; txt: string } | null;
      if (open) { expect(L!.n).toBe(1); expect(L!.txt).toBe('Store products low or sold out: 1'); } else expect(L ? L.n : 0).toBe(0);
    });
});

const bi = (en: string, ar: string) => ({ en, ar });
const SCHEMA = { version: 1, pages: [
  { page: 'home', label: bi('Home', 'الرئيسية'), sections: [{ id: 'hero', label: bi('Hero', 'الواجهة'), fields: [{ id: 'title', type: 'text', max: 70, label: bi('Title', 'العنوان'), def: bi('Carbon speed', 'سرعة الكربون') }] }] },
  { page: 'gallery', label: bi('Gallery', 'المعرض'), sections: [{ id: 'top', label: bi('Top', 'الأعلى'), fields: [{ id: 'note', type: 'longtext', max: 400, label: bi('Note', 'ملاحظة'), def: bi('Moments from the road by the sea', 'لحظات من الطريق بجانب البحر') }] },
    { id: 'photos', label: bi('Photos', 'الصور'), fields: [{ id: 'items', type: 'list', maxItems: 8, label: bi('Photos', 'الصور'),
      item: [{ id: 'image', type: 'image', label: bi('Photo', 'الصورة'), def: '' }, { id: 'caption', type: 'text', max: 80, label: bi('Caption', 'التعليق'), def: bi('', '') }],
      def: [1, 2, 3, 4, 5].map((n) => ({ image: { url: `/site/home/g${n}.jpg` }, caption: bi('Old ' + n, '') })) }] }] },
] };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
test.describe('@staff:website the editor', () => {
  const go = async (page: Page, fx: Fixtures = {}, lang = 'en') => {
    await boot(page, { site_content_history: [], ...fx }, lang);
    await page.route('https://micromobility.sa/api/site-schema', (r) => r.fulfill({ status: 200, headers: J, body: JSON.stringify(SCHEMA) }));
    await page.route('https://micromobility.sa/{site,media}/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await page.route(/\/storage\/v1\/object\/site/, (r) => r.fulfill({ status: 200, headers: J, body: '{"Key":"x"}' }));
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('website')`);
    await expect(page.locator('#web-find')).toBeVisible();
  };
  test('a sentence is found in English or Arabic and its field opens; the Coming soon card is below the editor', async ({ page }) => {
    await go(page);
    const cards = page.locator('#tab-website .web-card > .section-label');
    await expect(cards.first()).toHaveText('Page content');
    await page.fill('#web-find', 'by the sea');
    await expect(page.locator('.web-find-r')).toHaveCount(1);
    await expect(page.locator('.web-find-r')).toContainText('Gallery · Top · Note');
    await page.fill('#web-find', 'البحر');
    await page.locator('.web-find-r').click();
    await expect(page.locator('#we-gallery-top-note-ar')).toBeFocused();
    await page.fill('#web-find', 'nothing like it');
    await expect(page.locator('#web-find-out')).toContainText('Nothing matches.');
  });
  test('a whole selection goes in front; one that is no photo and one with no room are named', async ({ page }) => {
    await go(page);
    await page.evaluate(`_webGo('gallery.photos.items',0,'caption','en',false)`);
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add photos' }).click()]);
    expect(ch.isMultiple()).toBe(true);
    await ch.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }, { name: 'late.png', mimeType: 'image/png', buffer: PNG }]);
    await expect(page.locator('.web-ph-bad li')).toHaveCount(2);
    await expect(page.locator('.web-ph-bad')).toContainText('notes.txt');
    await expect(page.locator('.web-ph-bad')).toContainText('late.png: The list is full');
    await expect(page.locator('.web-ed-item')).toHaveCount(7);
    await expect(page.locator('#we-gallery-photos-items-2-caption')).toHaveValue('Old 1'); // two new ones first
    await page.locator('.web-ed-item').nth(4).getByRole('button', { name: 'Move to the top' }).click();
    await expect(page.locator('#we-gallery-photos-items-0-caption')).toHaveValue('Old 3');
  });
  test('a language written for an older English is marked with its day; the page lists it; an unknown one is left alone', async ({ page }) => {
    const now = { en: 'New speed', ar: 'سرعة قديمة', fr: 'Vieille vitesse', de: 'Neue Geschwindigkeit' };
    await go(page, {
      site_content: [{ key: 'home.hero.title', value: now }, { key: 'gallery.top.note', value: { en: 'A', ar: 'ب', fr: 'C' } }],
      site_content_history: [
        { id: 3, key: 'home.hero.title', old_value: { en: 'New speed', ar: 'سرعة قديمة', fr: 'Vieille vitesse' }, new_value: now, changed_at: '2026-12-22T10:00:00Z', changed_by: 'x' },
        { id: 2, key: 'home.hero.title', old_value: { en: 'Old speed', ar: 'سرعة قديمة', fr: 'Vieille vitesse' }, new_value: { en: 'New speed', ar: 'سرعة قديمة', fr: 'Vieille vitesse' }, changed_at: '2026-12-12T10:00:00Z', changed_by: 'x' },
      ],
    });
    const L = page.locator('.web-old-list');
    await expect(L.locator('summary')).toContainText('Older than the English: 2');
    await L.locator('summary').click();
    await expect(L.locator('.web-find-r')).toHaveCount(2);
    await expect(L).toContainText('Français');
    await expect(L).not.toContainText('Deutsch');
    await L.locator('.web-find-r', { hasText: 'Français' }).click();
    await expect(page.locator('#we-home-hero-title-fr')).toBeFocused();
    await expect(page.locator('label[for="we-home-hero-title-fr"]')).toContainText('English changed');
    await page.locator('#tab-website .web-ed-tabs .filter-pill', { hasText: 'Gallery' }).click();
    await expect(page.locator('.web-old-list')).toHaveCount(0);
  });
});
