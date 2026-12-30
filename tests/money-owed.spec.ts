import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Money owed, handed back and matched (2026-12-30, migration 20261231170400): the riders who still owe from earlier nights, the
// refunds a called-off session leaves, a transfer's reference, a receipt used twice, companies' bills sent and paid, a promo
// code's riders, Analytics' Lockers line and the accountant's file. Every figure here is held against the site's own.
const NOW = new Date('2026-11-18T15:00:00Z'); // 18:00 in Jeddah, a Wednesday
const D1 = '2026-11-08', D2 = '2026-11-15', TD = '2026-11-18';
const DAY: Record<string, string> = { [D1]: 'Sunday', [D2]: 'Sunday', [TD]: 'Wednesday' };
const sess = (id: string, x: Record<string, unknown> = {}) => ({ id, session_date: id, day: DAY[id], status: id === TD ? 'open' : 'closed', capacity: 20, created_at: 1, ...x });
const row = (id: string, day: string, n: number, name: string, x: Record<string, unknown> = {}) => ({
  id, session_id: day, session_day: DAY[day], session_date: day, queue_num: n, name, phone: '055000010' + n, customer_id: 'c' + n,
  type_preference: 'Road', size: 'M', status: 'done', paid: true, pay_method: 'card', price: 75, registered_at: day + 'T10:00:00Z', ...x });
const LOCK = { id: 'locker', qty: 1, p: 20, name: 'Locker' };
const ROWS = [
  row('p1', D1, 1, 'Amal Test', { promo_code: 'WELCOME' }),
  row('p2', D1, 2, 'Badr Test', { paid: false, pay_method: null }),
  row('p3', D1, 3, 'Celia Test', { status: 'noshow', paid: false, pay_method: null }),
  row('p4', D2, 1, 'Amal Test', { pay_method: 'cash', price: 60 }),
  row('p5', D2, 4, 'Dina Test', { pay_method: 'bank', addons: [LOCK] }),
  row('p6', D2, 5, 'Emad Test', { paid: false, pay_method: null, price: 50 }),
  row('p7', D2, 2, 'Badr Test', { promo_code: 'welcome', price: 40 }),
  row('p8', TD, 6, 'Fahd Test', { paid: false, pay_method: null }),
];
const SALE = { session_id: D2, receipt_id: 'r1', qty: 1, pay: 'paid', customer_name: '', item_id: null, created_at: D2 + 'T17:00:00Z' };
const SALES = [
  { ...SALE, id: 's1', name: 'Water', category: 'Drinks', item_id: 'i1', price: 5 },
  { ...SALE, id: 's2', receipt_id: 'r2', name: 'خزانة 12 · 6-8 م', category: 'Other', price: 20 },
];
async function boot(page: Page, fx: Record<string, unknown> = {}, o: { ar?: boolean; init?: string } = {}) {
  await page.clock.install({ time: NOW });
  await stubSupabase(page, { sessions: [sess(D1), sess(D2), sess(TD)], queue_entries: ROWS, cashier_sales: SALES, bikes: [], ...fx });
  await unlockStaff(page);
  if (o.ar) await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`S._staffAuthed=true;_listOk.opts=true;_qWholeAt=_qWholeAt||Date.now();S._dmo=undefined;${o.init || ''}`);
  await page.evaluate('_dmoLoad(true)');
}

test.describe('@staff:money owed, handed back and matched', () => {
  test('the Dashboard counts the riders who still owe from earlier nights, as History does, and opens exactly those', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('dashboard')`);
    const tile = page.locator('[data-dna="dnaEarlier"]');
    await expect(tile).toContainText('2');                       // not today's rider, not the no-show
    await expect(tile).toContainText('Owed from earlier nights · SAR 125');
    await tile.click();
    await expect(page.locator('#tab-history .hist-name')).toHaveCount(2);
    expect(await page.evaluate(`(()=>{const L=_histRows().sessionFiltered.filter(_histOwes);return[L.length,_dueOf(L)]})()`)).toEqual([2, 125]);
    const badr = page.locator('#tab-history tr', { hasText: 'Badr Test' });
    await expect(badr.locator('.dmo-ago')).toHaveText('10 days ago');
    const wa = decodeURIComponent((await badr.locator('a[href^="https://wa.me/"]').getAttribute('href'))!).replace(/[\u2066-\u2069]/g, '');
    expect(wa).toContain('Hi Badr, this is MicroMobility. SAR 75 is still open for your booking on 08/11/2026.');
    expect(wa).toContain('مرحباً');
  });

  test('nobody owes from an earlier night: no line', async ({ page }) => {
    await boot(page, { queue_entries: ROWS.filter((r) => r.paid || r.session_id === TD) });
    await page.evaluate(`setStaffTab('dashboard')`);
    await expect(page.locator('#tab-dashboard .dash-needs')).toBeVisible();
    await expect(page.locator('[data-dna="dnaEarlier"]')).toHaveCount(0);
  });

  const RF = [{ id: 1, session_id: D2, booking_id: 'p4', amount: 60, card: 0, method: 'cash', created_at: D2 + 'T18:00:00Z', given_at: null, given_by_name: null },
    { id: 2, session_id: D2, booking_id: 'p7', amount: 40, card: 40, method: 'card', created_at: D2 + 'T18:00:00Z', given_at: null, given_by_name: null }];
  const off = { sessions: [sess(D1), sess(D2, { cancelled_at: D2 + 'T18:00:00Z' }), sess(TD)], session_refunds: RF };

  test('refunds of a called-off session stay until each is given back, and never twice', async ({ page }) => {
    await boot(page, { ...off, 'rpc:staff_refund_given': { ok: true, given_at: TD + 'T15:00:00Z', given_by_name: 'Spec Staff' } });
    await page.evaluate(`setStaffTab('dashboard')`);
    const tile = page.locator('[data-dna="dnaRefund"]');
    await expect(tile).toContainText('Refunds to give back · SAR 100');
    await tile.click();
    const m = page.locator('#mny-modal');
    await expect(m.locator('.dmo-row')).toHaveCount(2);
    await m.locator('.dmo-row', { hasText: 'Amal Test' }).getByRole('button', { name: 'Given back' }).click();
    await expect(m.locator('.dmo-row')).toHaveCount(1);          // the list of what is left
    await expect(m.locator('.dmo-sum')).toContainText('SAR 40');
    await expect(tile).toContainText('SAR 40');
    // the session itself keeps both, with who and when
    const now = RF.map((r) => (r.id === 1 ? { ...r, given_at: TD + 'T15:00:00Z', given_by_name: 'Spec Staff' } : r));
    await page.route(/rest\/v1\/session_refunds/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(now) }));
    await page.evaluate(`_mnyClose();setStaffTab('sessions');selectSessionDetail('${D2}')`);
    const b = page.locator('.dmo-sess');
    await expect(b).toContainText('1 of 2 given back');
    await b.click();
    await expect(m.locator('.dmo-done')).toContainText('Spec Staff');
  });

  test('a refund somebody else gave back first is said, not written over', async ({ page }) => {
    await boot(page, { ...off, 'rpc:staff_refund_given': { ok: false, error: 'given', given_at: TD + 'T14:00:00Z', given_by_name: 'Other Desk' } });
    await page.evaluate(`_dmoRfOpen('${D2}')`);
    const r = page.locator('#mny-modal .dmo-row', { hasText: 'Badr Test' });
    await r.getByRole('button', { name: 'Given back' }).click();
    await expect(page.locator('body')).toContainText('Already given back by Other Desk');
    await expect(r.locator('.dmo-done')).toContainText('Other Desk');
  });

  test('an account that may not refund sees the list without the ticks', async ({ page }) => {
    await boot(page, off, { init: `S.staffRole='staff';S._myCaps={can_refund:false};` });
    await page.evaluate(`_dmoRfOpen('${D2}')`);
    await expect(page.locator('#mny-modal .dmo-row')).toHaveCount(2);
    await expect(page.locator('#mny-modal .dmo-row button')).toHaveCount(0);
  });

  test('Transfer opens one optional box, and the reference is on the booking', async ({ page }) => {
    const asked: Record<string, unknown>[] = [];
    await boot(page, { 'rpc:staff_pay_ref': { ok: true, n: 1, ref: 'FT 4471' } });
    page.on('request', (r) => { if (/rpc\/staff_pay_ref/.test(r.url())) asked.push(r.postDataJSON()); });
    await page.evaluate(`setStaffTab('history')`);
    await page.evaluate(`togglePayment('p6','bank')`);
    const box = page.locator('#dmo-ref');
    await box.fill('FT 4471');
    await box.press('Enter');
    await expect(page.locator('#dmo-ref')).toHaveCount(0);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ p_kind: 'booking', p_ids: ['p6'], p_ref: 'FT 4471' });
    await expect.poll(() => page.evaluate(`_payPillTxt({..._qGet('p6'),paid:true,pay_method:'bank'})`)).toContain('FT 4471');
    // card or cash: no box, and Skip writes nothing
    const paid = page.waitForRequest((r) => r.method() !== 'GET' && /queue_entries/.test(r.url()) && /"pay_method":"cash"/.test(r.postData() || ''));
    await page.evaluate(`togglePayment('p2','cash')`);
    await paid;
    await expect(page.locator('#dmo-ref')).toHaveCount(0);
    await page.evaluate(`_dmoRefAsk('booking',['p5'])`);
    await page.locator('#mny-modal').getByRole('button', { name: 'Skip' }).click();
    expect(asked).toHaveLength(1);
  });

  test('no reference on a first-names-only account, nor on a database without the table', async ({ page }) => {
    await boot(page, { pay_refs: [{ id: 'booking:p5', ref: '9911', at: D2 + 'T18:00:00Z' }] });
    expect(await page.evaluate(`_payRef(_qGet('p5'))`)).toBe('9911');
    expect(await page.evaluate(`S._piiMin=true;[_payRef(_qGet('p5')),_payRefOn('booking')]`)).toEqual(['', false]);
    expect(await page.evaluate(`S._piiMin=false;S._dmo.no_refs=true;_payRefOn('booking')`)).toBe(false);
  });

  const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  test('a receipt used twice says where, the two pictures side by side', async ({ page }) => {
    await boot(page, { vl_receipts: [{ entry_id: 'p5', img: PX }], 'rpc:staff_merch_proof': { proof: PX, proof_name: 'x.png' },
      'rpc:staff_receipt_twins': { ok: true, rows: [{ kind: 'merch', id: '7', pic: true, ref: false, name: 'Ghada Test', no: 'MK-2345', status: 'approved', paid: true, has_pic: true }] } });
    await page.evaluate(`setStaffTab('queue');_vtRcptOpen('p5')`);
    const w = page.locator('.dmo-tw');
    await expect(w).toContainText('Also used on');
    await expect(w.locator('.dmo-tw-b')).toContainText('MK-2345');
    await expect(w.locator('.dmo-tw-b')).toContainText('Same picture');
    await expect(w.locator('.dmo-pair img')).toHaveCount(2);
  });

  test('a receipt used once says nothing', async ({ page }) => {
    await boot(page, { vl_receipts: [{ entry_id: 'p5', img: PX }], 'rpc:staff_receipt_twins': { ok: true, rows: [] } });
    await page.evaluate(`setStaffTab('queue');_vtRcptOpen('p5')`);
    await expect(page.locator('.dmo-tw-ref')).toBeVisible();
    await expect(page.locator('.dmo-tw')).toHaveCount(0);
  });

  const bill = (company: string, made: string, x: Record<string, unknown> = {}) => ({ month: '2026-09-01', company, rides: 10, total: 400, made_at: made, sent_at: null, sent_by_name: null, paid_at: null, paid_by_name: null, ...x });
  const BILLS = [bill('Alpha Co', '2026-10-01T03:00:00Z'), bill('Beta Co', '2026-10-01T03:00:00Z', { sent_at: '2026-11-10T09:00:00Z', sent_by_name: 'Admin' }), bill('Gamma Co', '2026-10-01T03:00:00Z', { paid_at: '2026-10-20T09:00:00Z', paid_by_name: 'Admin' })];
  test('a company bill waits by days, is late after 30, and is marked paid with who and when', async ({ page }) => {
    await boot(page, { 'rpc:staff_company_bills': BILLS, 'rpc:staff_company_bill_set': { ok: true, bill: { sent_at: null, paid_at: TD + 'T15:00:00Z', paid_by_name: 'Spec Staff' } },
      report_snapshots: [{ id: 5, kind: 'month_bill', period_from: '2026-09-01', period_to: '2026-09-30', created_at: '2026-10-01T03:00:00Z', data: { companies: [{ name: 'Alpha Co', rides: 10, total: 400 }] } }] });
    await page.evaluate(`setStaffTab('dashboard')`);
    const tile = page.locator('[data-dna="dnaBillLate"]');
    await expect(tile).toContainText('Company bills late · SAR 400'); // Alpha alone: Beta was sent 8 days ago, Gamma is paid
    await tile.click();
    const open = page.locator('.dmo-bl-open');
    await expect(open.locator('li')).toHaveCount(2);
    await expect(open.locator('li').first()).toContainText('48 days waiting');
    await expect(open.locator('li').nth(1)).toContainText('8 days waiting');
    await open.getByRole('button', { name: 'Paid · Alpha Co' }).click();
    await expect(open.locator('li')).toHaveCount(1);
    await page.locator('#tab-reports .rpi-item .rpi-open').first().click();
    await expect(page.locator('#tab-reports .rpi-item .dmo-bills')).toContainText('Spec Staff');
  });

  test('a promo code opens its riders', async ({ page }) => {
    await boot(page, { promo_codes: [{ id: 1, code: 'WELCOME', kind: 'percent', value: 10, active: true, uses: 2 }] });
    await page.evaluate(`_dmoPcOpen('WELCOME')`);
    const m = page.locator('#mny-modal');
    await expect(m.locator('.dmo-row')).toHaveCount(2);
    await expect(m.locator('.dmo-figs')).toContainText('SAR 115');
    expect(await page.evaluate(`_dmoPcData('welcome').map(x=>[x.e.name,x.first,x.paid,x.back])`)).toEqual([['Badr Test', false, 40, false], ['Amal Test', true, 75, true]]);
  });

  test('Analytics: rides, shop sales and lockers add up to what was collected', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('revenue')`);
    const v = (k: string) => page.locator(`.dmo-money [data-mn="${k}"] b`);
    await expect(v('tabLockers')).toHaveText(/SAR\s?40$/);          // 20 inside a booking, 20 at the till
    await expect(v('amAcShop')).toHaveText(/SAR\s?5$/);
    await expect(v('histTabRides')).toHaveText(/SAR\s?250$/);
    const site = await page.evaluate(`_revenueOf(getQueue())+_salesTotals(_cashLinesOf(['${D1}','${D2}','${TD}'])).collected`);
    expect(site).toBe(295);
    await expect(v('anTotal')).toHaveText(/SAR\s?295$/);
  });

  test("the accountant's file: every sheet, and totals the site already shows", async ({ page }) => {
    await boot(page, { ...off, pay_refs: [{ id: 'booking:p5', ref: '9911', at: D2 + 'T18:00:00Z' }], 'rpc:staff_company_bills': [bill('Alpha Co', '2026-12-01T03:00:00Z', { month: '2026-11-01' })],
      till_sessions: [{ id: 1, day: D2, session_id: D2, expected_cash: 60, counted_cash: 55, closed_at: D2 + 'T20:00:00Z', closed_by_name: 'Desk' }] });
    await page.evaluate(`window.__x=null;window._vrbXlsx=(s,f)=>{window.__x={s,f}};_dmoAcOpen();_dmoAcSet('2026-11')`);
    await page.locator('#dmo-ac-go').click();
    await page.waitForFunction('window.__x');
    const x = await page.evaluate('window.__x') as { f: string; s: { name: string; head: string[]; rows: (string | number)[][] }[] };
    expect(x.f).toBe('accountant-2026-11.xlsx');
    expect(x.s.map((s) => s.name)).toEqual(['Sessions', 'Shop sales', 'Refunds', 'Deposits kept', 'Till differences', 'Transfers', 'Part-timer pay', 'Company bills']);
    const last = (i: number) => x.s[i].rows[x.s[i].rows.length - 1], col = (i: number, h: string) => x.s[i].head.findIndex((c) => c.startsWith(h));
    expect(last(0)[col(0, 'Total')]).toBe(await page.evaluate(`_revenueOf(getQueue())`));
    expect(['Card', 'Cash', 'Bank transfer'].map((h) => last(0)[col(0, h)])).toEqual([115, 60, 95]);
    expect(last(0)[col(0, 'VAT')]).toBeCloseTo(270 - 270 / 1.15, 1);
    expect(last(1)[col(1, 'Total')]).toBe(25);
    expect(last(2)[col(2, 'Amount')]).toBe(100);
    expect(last(4)[4]).toBe(-5);
    expect(x.s[5].rows[0]).toContain('9911');
    expect(last(7)[2]).toBe(400);
  });

  test('only an admin has the file', async ({ page }) => {
    await boot(page, {}, { init: `S.staffRole='staff';` });
    await page.evaluate('_dmoAcOpen()');
    await expect(page.locator('#dmo-ac-m')).toHaveCount(0);
  });

  test('Arabic: the Dashboard lines and the refunds list', async ({ page }) => {
    await boot(page, off, { ar: true });
    await page.evaluate(`setStaffTab('dashboard')`);
    await expect(page.locator('[data-dna="dnaEarlier"]')).toContainText('مستحق من الليالي السابقة');
    await page.locator('[data-dna="dnaRefund"]').click();
    await expect(page.locator('#mny-modal')).toContainText('مبالغ بانتظار الإعادة');
    await expect(page.locator('#mny-modal .dmo-row').first().getByRole('button')).toHaveText('تمت الإعادة');
  });
});
