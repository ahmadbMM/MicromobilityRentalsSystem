import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Money controls at the desk (2026-10-09; migration 20261009150000): a void or a refund asks why and
// sends it (B3), History's bulk Mark paid asks how they paid (B2), the till opens with a float, is
// counted and closed with expected vs counted (M4), a sale on a day with no ride belongs to no session
// and every sale names its seller (M5), and the printed receipt is a simplified tax invoice (M23).
const TOMORROW = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const sessions = [{ id: 's0', day: 'Friday', session_date: TOMORROW, capacity: 12, status: 'open', created_at: 1 }];
const sale = { id: 'sale1', receipt_id: 'r1', session_id: 's0', item_id: 'it1', name: 'Water', qty: 2, price: 5, pay: 'paid', category: 'drinks', created_at: new Date().toISOString(), customer_name: 'Buyer', sold_by_name: 'Spec Staff' };
const row = (id: string, extra: Record<string, unknown> = {}) => ({ id, session_id: 's0', session_day: 'Friday', session_date: TOMORROW, queue_num: 1, name: 'Rider ' + id, phone: '0500000001', status: 'done', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z', ...extra });
type Call = { name: string; body: Record<string, unknown> };
const one = (b: unknown) => (Array.isArray(b) ? b[0] : b) as Record<string, unknown>;

async function boot(page: Page, fixtures: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, queue_entries: [row('q1')], bikes: [], cashier_sales: [sale], ...fixtures });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`localStorage.setItem('cq_op_name','Spec Staff');S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();`);
}
const rpcs = (page: Page) => {
  const calls: Call[] = [];
  page.on('request', (r) => { const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let body = {}; try { body = r.postDataJSON(); } catch { /* none */ } calls.push({ name: m[1], body }); } });
  return calls;
};
const posts = (page: Page, table: string) => {
  const out: { method: string; body: unknown; url: string }[] = [];
  page.on('request', (r) => { if (['PATCH', 'POST'].includes(r.method()) && r.url().includes(`/rest/v1/${table}`)) { let body: unknown = null; try { body = r.postDataJSON(); } catch { /* none */ } out.push({ method: r.method(), body, url: r.url() }); } });
  return out;
};

// A receipt's Edit, Share, Refund, Void and Changes are tiles in its ⋯ (staff round s10): Print stays on the row.
async function rcMore(page: Page, name: string) {
  await page.locator('#tab-cashier .sl-rc-acts .sh-more').first().click();
  await page.locator('.row-sheet').getByRole('menuitem', { name, exact: true }).click();
}

test.describe('@staff:sales money controls at the desk', () => {
  test('a void asks why: a reason is required, Other needs words, and the reason goes to the server and the log', async ({ page }) => {
    await boot(page, { 'rpc:staff_void_receipt': { ok: true, receipt_id: 'r1', count: 1, items: [] } });
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
    await rcMore(page, 'Void');
    const dlg = page.getByRole('dialog', { name: /Why is this sale voided/ });
    await expect(dlg).toBeVisible();
    const go = dlg.getByRole('button', { name: 'Void', exact: true });
    await expect(go).toBeEnabled(); // never greyed out in advance (round two, 2026-11-08): tapped short, it says what is missing
    await go.click();
    await expect(dlg.locator('.mny-err')).toHaveText('Choose a reason above.');
    await dlg.getByRole('button', { name: 'Other' }).click();
    await expect(dlg.getByRole('button', { name: 'Other' })).toHaveAttribute('aria-pressed', 'true');
    await go.click(); // Other needs words
    await expect(dlg.locator('.mny-err')).toHaveText('Write the reason in the box above.');
    expect(calls.filter((c) => c.name === 'staff_void_receipt')).toEqual([]);
    await dlg.locator('textarea').fill('Card machine charged twice');
    await go.click(); // straight from the note: the tap is not lost to the note being left
    await expect.poll(() => calls.filter((c) => c.name === 'staff_void_receipt').length).toBe(1);
    expect(calls.find((c) => c.name === 'staff_void_receipt')!.body).toMatchObject({ p_receipt_id: 'r1', p_reason: 'other: Card machine charged twice' });
    await expect.poll(() => page.evaluate(`((S.fullLog||[]).slice(-1)[0]||{}).label||''`)).toContain('Card machine charged twice'); // logged once the answer is in
    const last = await page.evaluate(`S.fullLog[S.fullLog.length-1]`) as { label: string; m: Record<string, unknown> };
    expect(last.label).toContain('Card machine charged twice');
    expect(last.m).toMatchObject({ kind: 'void', entity: 'receipt', entity_id: 'r1' });
  });

  test('a refund asks why, and an offline one keeps the reason in the outbox', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
    await page.route(/\/rest\/v1\/rpc\/staff_refund_receipt/, (r) => r.abort('internetdisconnected'));
    await rcMore(page, 'Refund');
    const dlg = page.getByRole('dialog', { name: /Why is this receipt refunded/ });
    await dlg.getByRole('button', { name: 'Faulty or damaged' }).click();
    await dlg.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect.poll(() => page.evaluate(`_outbox().filter(o=>o.kind==='refund').map(o=>o.data.p_reason)`)).toEqual(['faulty']);
  });

  test('cancelling the reason voids nothing', async ({ page }) => {
    await boot(page);
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
    await rcMore(page, 'Void');
    await page.getByRole('dialog', { name: /Why is this sale voided/ }).getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(200);
    expect(calls.filter((c) => /void/.test(c.name))).toEqual([]);
    expect(await page.evaluate(`S.cashSales.some(r=>r.id==='sale1')`)).toBe(true);
  });

  test('History bulk Mark paid records card without asking (rentals are card-only)', async ({ page }) => {
    await boot(page, { queue_entries: [row('h1'), row('h2')] });
    const w = posts(page, 'queue_entries');
    await page.evaluate(`setStaffTab('history');renderHistory();S.histSelected=['h1','h2'];void bulkHistMarkPaid()`);
    await expect.poll(() => w.filter((x) => x.method === 'PATCH').length).toBe(2);
    await expect(page.locator('#mny-modal [role="dialog"]')).toHaveCount(0);
    w.forEach((x) => expect(x.body).toMatchObject({ paid: true, pay_method: 'card', card_amount: null }));
    await expect.poll(() => page.evaluate(`S.fullLog[S.fullLog.length-1].label`)).toContain('Card');
  });

  test('the till: open with a float, count, close with expected vs counted, and the Z-report', async ({ page }) => {
    await boot(page, { till_sessions: [], till_counts: [], queue_entries: [row('c1', { paid: true, price: 75, pay_method: 'cash' })] });
    const ts = posts(page, 'till_sessions');
    const tc = posts(page, 'till_counts');
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
    await page.locator('#tab-cashier').getByRole('button', { name: 'Till', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: /^Till/ });
    await expect(dlg).toContainText('No till is open');
    await dlg.locator('#mny-till-float').fill('100');
    await dlg.getByRole('button', { name: 'Open till' }).click();
    await expect.poll(() => ts.filter((x) => x.method === 'POST').length).toBe(1);
    expect(one(ts[0].body)).toMatchObject({ session_id: 's0', float: 100, day: TOMORROW, opened_by_name: 'Spec Staff' });
    // expected cash: the float + the cash rental (75, recorded as cash; with no method it would be "Method not recorded", 2026-10-28) + the cash sale (10)
    await expect(dlg).toContainText('SAR 185');
    await dlg.locator('#mny-till-cash').fill('180');
    await dlg.getByRole('button', { name: 'Count the drawer' }).click();
    await expect.poll(() => tc.length).toBe(1);
    expect(one(tc[0].body)).toMatchObject({ counted_cash: 180, expected_cash: 185 });
    await expect(dlg).toContainText('Short SAR 5');
    await dlg.locator('#mny-till-cash').fill('185');
    await dlg.locator('#mny-till-card').fill('0');
    await dlg.getByRole('button', { name: 'Close till' }).click();
    await expect.poll(() => ts.filter((x) => x.method === 'PATCH').length).toBe(1);
    expect(ts.find((x) => x.method === 'PATCH')!.body).toMatchObject({ counted_cash: 185, expected_cash: 185, card_expected: 0, card_terminal_total: 0 });
    await expect(dlg).toContainText('Till closed');
    await expect(dlg).toContainText('Exact');
    await page.evaluate(`S._rxTap=(h)=>{window.__z=(window.__z||'')+h;return true;}`);
    await dlg.getByRole('button', { name: /Z-report/ }).click();
    await expect.poll(() => page.evaluate(`window.__z||''`)).toContain('Opening float');
    expect(await page.evaluate(`window.__z`)).toContain('SAR 185.00');
    const logged = await page.evaluate(`S.fullLog.slice(-4).map(l=>(l.m||{}).kind)`);
    expect(logged).toEqual(expect.arrayContaining(['till_open', 'till_count', 'till_close']));
  });

  // A shop till left open past midnight (full review 2026-12-22, app67-7): the database counts the sales after midnight for a
  // page that asks (20261225200000); the page shows that very figure and asks the count and the close for it.
  const shopTill = () => { const y = new Date(Date.now() + 3 * 36e5 - 864e5).toISOString().slice(0, 10); return { id: '00000000-0000-4000-8000-0000000000a1', day: y, session_id: null, float: 100, opened_at: `${y}T15:00:00Z`, opened_by_name: 'Spec Staff', closed_at: null }; };
  const shopBoot = async (page: Page, extra: Record<string, unknown>) => {
    const T = shopTill();
    const old = { ...sale, id: 'shop1', receipt_id: 'shop1', session_id: null, qty: 1, price: 10, created_at: `${T.day}T16:00:00Z` };
    await boot(page, { till_sessions: [T], till_counts: [], cashier_sales: [old], 'rpc:till_close': { ok: true, row: { ...T, closed_at: new Date().toISOString(), expected_cash: 150, counted_cash: 150, card_expected: 0 } }, ...extra });
    const calls = rpcs(page), tc = posts(page, 'till_counts');
    await page.evaluate(`setStaffTab('cashier');S._ctSession=SHOP_CTX;renderCashier();recordDrawerCount(SHOP_CTX)`);
    return { calls, tc, dlg: page.getByRole('dialog', { name: /^Till/ }) };
  };
  test('a shop till past midnight shows, counts and closes on the database\'s figure', async ({ page }) => {
    const { calls, tc, dlg } = await shopBoot(page, { 'rpc:_till_expected': [{ cash: 150, card: 0 }] });
    await expect(dlg).toContainText('SAR 150');
    expect(calls.find((c) => c.name === '_till_expected')!.body).toEqual({ p_id: shopTill().id, p_night: true });
    await dlg.locator('#mny-till-cash').fill('150');
    await dlg.getByRole('button', { name: 'Count the drawer' }).click();
    await expect.poll(() => tc.length).toBe(1);
    expect(one(tc[0].body)).toMatchObject({ expected_cash: 150, night: true });
    await dlg.locator('#mny-till-cash').fill('150');
    await dlg.getByRole('button', { name: 'Close till' }).click();
    await expect.poll(() => calls.filter((c) => c.name === 'till_close').length).toBe(1);
    expect(calls.find((c) => c.name === 'till_close')!.body).toMatchObject({ p_counted: 150, p_night: true });
  });
  test('...and on a database that does not count it, the day\'s takings as before on both sides', async ({ page }) => {
    await page.route(/rpc\/_till_expected/, (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public._till_expected(p_id, p_night) in the schema cache' }) }));
    const { calls, tc, dlg } = await shopBoot(page, {});
    await expect(dlg).toContainText('SAR 110');
    await dlg.locator('#mny-till-cash').fill('110');
    await dlg.getByRole('button', { name: 'Count the drawer' }).click();
    await expect.poll(() => tc.length).toBe(1);
    expect(one(tc[0].body)).toMatchObject({ expected_cash: 110 });
    expect(one(tc[0].body)).not.toHaveProperty('night');
    await dlg.locator('#mny-till-cash').fill('110');
    await dlg.getByRole('button', { name: 'Close till' }).click();
    await expect.poll(() => calls.filter((c) => c.name === 'till_close').length).toBe(1);
    expect(calls.find((c) => c.name === 'till_close')!.body).not.toHaveProperty('p_night');
  });

  // The close on the server (bug hunt 2026-11-18, sql14-2; till_close, 20261119000700): the cashier sends what they counted, the
  // database works out what the drawer is checked against, and the summary and the log read its figure.
  test('the money views\' From and To stay as typed: a range moved forward is read as typed, a backwards one in order (full review 2026-12-25, lens-tests#1)', async ({ page }) => {
    await boot(page, { till_sessions: [], audit_log: [], pii_reveals: [], staff_actions: [], part_timer_shifts: [], deposits: [] });
    const asked: string[] = [];
    page.on('request', (r) => { const u = decodeURIComponent(r.url()); const m = u.match(/\/till_sessions\?.*day=gte\.([\d-]+)&day=lte\.([\d-]+)/); if (m) asked.push(m[1] + '~' + m[2]); });
    await page.evaluate(`S.histView='till';setStaffTab('history');_tillH().from='2026-11-01';_tillH().to='2026-11-30';_tillHistLoad()`);
    const box = page.locator('#mny-host .mny-fld input[type="date"]');
    await expect(box.nth(0)).toHaveValue('2026-11-01');
    await box.nth(0).fill('2026-12-10');
    await expect.poll(() => asked.at(-1)).toBe('2026-11-30~2026-12-10'); // not an empty report meanwhile
    await expect(box.nth(0)).toHaveValue('2026-12-10');
    await expect(box.nth(1)).toHaveValue('2026-11-30');
    await box.nth(1).fill('2026-12-20');
    await expect.poll(() => asked.at(-1)).toBe('2026-12-10~2026-12-20');
    await expect(box.nth(0)).toHaveValue('2026-12-10');
    await expect(box.nth(1)).toHaveValue('2026-12-20');
    // Audit, Data access, Exceptions and the Team report go through the same handler
    const kept = await page.evaluate(`[['_auS','_auSearchRun'],['_paS','_paRun'],['_exS','_exLoad'],['_tmS','_tmLoadData']].map(([k,fn])=>{const o=window[k]();o.from='2026-11-01';o.to='2026-11-30';
      _on_mny_rng(null,{value:'2026-12-10'},k,'from',fn);const mid=o.from+'~'+o.to;_on_mny_rng(null,{value:'2026-12-20'},k,'to',fn);return[mid,o.from+'~'+o.to];})`);
    expect(kept).toEqual(Array(4).fill(['2026-12-10~2026-11-30', '2026-12-10~2026-12-20']));
  });

  test('the till closes through till_close: the database\'s expected cash is the one shown and logged', async ({ page }) => {
    await boot(page, { till_sessions: [], till_counts: [], queue_entries: [row('c1', { paid: true, price: 75, pay_method: 'cash' })],
      'rpc:till_close': { ok: true, row: { day: TOMORROW, session_id: 's0', float: 100, opened_by_name: 'Spec Staff', closed_at: new Date().toISOString(), closed_by_name: 'Spec Staff', expected_cash: 190, counted_cash: 185, card_expected: 0, card_terminal_total: 0, notes: '' } } });
    const ts = posts(page, 'till_sessions');
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
    await page.locator('#tab-cashier').getByRole('button', { name: 'Till', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: /^Till/ });
    await dlg.locator('#mny-till-float').fill('100');
    await dlg.getByRole('button', { name: 'Open till' }).click();
    await expect.poll(() => ts.filter((x) => x.method === 'POST').length).toBe(1);
    await expect(dlg).toContainText('SAR 185');
    const id = await page.evaluate(`S._till.row.id`);
    await dlg.locator('#mny-till-cash').fill('185');
    await dlg.locator('#mny-till-card').fill('0');
    await dlg.getByRole('button', { name: 'Close till' }).click();
    await expect.poll(() => calls.filter((c) => c.name === 'till_close').length).toBe(1);
    expect(calls.find((c) => c.name === 'till_close')!.body).toMatchObject({ p_id: id, p_counted: 185, p_card: 0, p_by_name: 'Spec Staff' });
    expect(Object.keys(calls.find((c) => c.name === 'till_close')!.body)).not.toContain('p_expected');
    await expect(dlg).toContainText('Till closed');
    await expect(dlg).toContainText('Short SAR 5');
    expect(ts.filter((x) => x.method === 'PATCH')).toHaveLength(0);
    await expect.poll(() => page.evaluate(`((S.fullLog||[]).slice(-1)[0]||{}).label||''`)).toContain('190');
  });

  test('with no ride at all, the shop sells: no session, the seller named', async ({ page }) => {
    await boot(page, { sessions: [], queue_entries: [], cashier_sales: [] });
    const cs = posts(page, 'cashier_sales');
    await page.evaluate(`setStaffTab('cashier');renderCashier()`);
    await expect(page.locator('#tab-cashier select').first()).toHaveValue('__shop__');
    await page.evaluate(`S._ctCart=[{name:'Gel',cat:'EnergyGels',qty:1,price:12,pay:'paid',item_id:null}];S._ctHow='cash';_ctRecord()`);
    await expect.poll(() => cs.filter((x) => x.method === 'POST').length).toBeGreaterThan(0);
    const body = cs.find((x) => x.method === 'POST')!.body as Record<string, unknown>[];
    const lines = Array.isArray(body) ? body : [body];
    expect(lines[0]).toMatchObject({ session_id: null, sold_by_name: 'Spec Staff', name: 'Gel' });
    await expect(page.locator('#tab-cashier')).toContainText('Gel');
  });

  test('the receipt is a simplified tax invoice: seller, VAT number, number, VAT inside, ZATCA QR', async ({ page }) => {
    await boot(page, { receipt_numbers: [{ receipt_id: 'r1', no: 42 }] });
    await page.evaluate(`S.staffOptions={...S.staffOptions,biz:{vat_no:'300000000000003',seller_name:'MicroMobility Test Co.'}};_bizFromOpts()`);
    const pop = page.waitForEvent('popup');
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier();_ctReprint('r1')`);
    const w = await pop;
    const body = w.locator('body');
    await expect(body).toContainText('MicroMobility Test Co.');
    await expect(body).toContainText('300000000000003');
    await expect(body).toContainText('000042');
    await expect(body).toContainText('VAT 15%');
    await expect(body).toContainText('SAR 1.3'); // 10 incl. 15%: 1.30 VAT
    await expect(body).toContainText('Spec Staff');
    await expect(w.locator('.rc-qr img')).toHaveAttribute('src', /^data:image\/png/);
    // the QR's TLV: tag 1 seller, 2 VAT number, 3 time, 4 total, 5 VAT
    const tlv = await page.evaluate(`(()=>{const b=atob(_zatcaTlv(['A','300000000000003','2026-10-09T18:00:00Z','10.00','1.30']));const out=[];let i=0;while(i<b.length){const tg=b.charCodeAt(i),n=b.charCodeAt(i+1);out.push([tg,b.slice(i+2,i+2+n)]);i+=2+n;}return out;})()`);
    expect(tlv).toEqual([[1, 'A'], [2, '300000000000003'], [3, '2026-10-09T18:00:00Z'], [4, '10.00'], [5, '1.30']]);
  });
});
