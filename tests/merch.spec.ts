import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// The MMC x KAUST collection (the owner, 2026-12-02: "create a new featured t-shirts and hoodies selling page on both
// website and booking app i want it to be pinned in the home page on loading ... put the micromobility bank account
// details and ask them to transfer the money to it in order to purchase it and ask them to attach the payment proof and
// let staff approve it later in order to reserve them a t-shirt"; migration 20261202120000).
// Riders: the home's pinned card, the once-per-person pop-up, the page (rider-merch.js). Staff: the Merch section
// (/merch-orders). Every function is stubbed here as the migration answers it.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
// Since 20261202220000 (the owner, 2026-12-02): the T-shirt black and white, XS to 2XL; the hoodie black only, S to 3XL.
// The answer's keys come in the database's order (jsonb sorts them), not the page's: the page orders them itself.
const TEE = ['XS', 'S', 'M', 'L', 'XL', '2XL'], HOOD = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const sizes = (zs: string[], out: string[] = []) => Object.fromEntries([...zs].sort().map((z) => [z, !out.includes(z)]));
const items = (o: { teeOut?: string[]; whiteOut?: boolean } = {}) => [
  { id: 'tee', name: 'T-shirt', name_ar: 'تي شيرت', price_full: 165, price_member: 132, sizes: { black: sizes(TEE, o.teeOut), white: sizes(TEE, o.whiteOut ? TEE : []) } },
  { id: 'hoodie', name: 'Hoodie', name_ar: 'هودي', price_full: 275, price_member: 220, sizes: { black: sizes(HOOD) } },
];
const pub = (o: Row = {}) => ({ open: true, ktri_open: true, ktri_until: '2026-12-04', vat_no: null, cr_no: null, size_chart: null, items: items(), ...o });
const BANK = { bank_name: 'Alinma Bank', bank_name_ar: 'مصرف الإنماء', beneficiary: 'Altnql Aldqyq Almhdwdt Company', beneficiary_ar: 'شركة التنقل الدقيق المحدودة', iban: 'SA8205000068206200175000', account_no: '68206200175000' };
type Db = { pub: Row; tier: string; orders: Row[]; order?: Row; dead?: boolean; checks?: boolean; noPage?: boolean; calls: Call[]; staff: Row[]; stock: Row[]; settings: Row; writes: { url: string; body: Row }[] };
const newDb = (o: Partial<Db> = {}): Db => ({ pub: pub(), tier: 'member', orders: [], calls: [], staff: [], writes: [],
  stock: [...['black', 'white'].flatMap((c) => TEE.map((z) => ({ item_id: 'tee', color: c, size: z, qty: 5 }))), ...HOOD.map((z) => ({ item_id: 'hoodie', color: 'black', size: z, qty: 5 }))].reverse(), // any order: the page orders them
  settings: { id: 1, open: true, ...BANK, vat_no: null, cr_no: null, ktri_until: '2026-12-04', size_chart: null }, ...o });
const unit = (tier: string, it: Row) => (tier === 'full' ? it.price_full : tier === 'member' ? it.price_member : Number(it.price_full) / 2);
async function merchDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/(merch_public|customer_merch|customer_merch_order|customer_merch_cancel|staff_merch_orders|staff_merch_proof|staff_merch_decide|staff_merch_pickup)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* no body */ }
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'merch_public') return ok(db.pub);
    if (fn === 'customer_merch') return ok(db.dead ? null : { ...db.pub, tier: db.tier, ...(db.checks ? { checks_total: true } : {}), bank: BANK, orders: db.orders, items: (db.pub.items as Row[]).map((it) => ({ ...it, unit: unit(db.tier, it) })) });
    if (fn === 'customer_merch_order') {
      const out = db.order ?? { ok: true, ref: body.p_ref, total: 0 };
      if ((out as Row).ok === true) db.orders = [{ ref: (out as Row).ref, lines: body.p_lines, total: (out as Row).total, pickup: body.p_pickup, status: 'pending', created_at: '2026-12-02T10:00:00Z', reply: null }, ...db.orders];
      return ok(out);
    }
    if (fn === 'customer_merch_cancel') { const o = db.orders.find((x) => x.ref === body.p_ref); if (!o || o.status !== 'pending') return ok({ ok: false, error: 'state' }); o.status = 'cancelled'; return ok({ ok: true }); }
    if (fn === 'staff_merch_orders') { // 1,000 at a time; a database before 20261225200200 has no p_offset
      if (db.noPage && 'p_offset' in body) return route.fulfill({ status: 404, headers: J, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.staff_merch_orders(p_offset, p_status) in the schema cache' }) });
      return ok(db.staff.filter((x) => !body.p_status || x.status === body.p_status).slice(Number(body.p_offset || 0)).slice(0, 1000));
    }
    if (fn === 'staff_merch_proof') return ok({ proof: PNG_URL, proof_kind: 'image', proof_name: 'receipt.png' });
    const x = db.staff.find((y) => y.id === body.p_id);
    if (!x) return ok({ ok: false, error: 'gone' });
    if (fn === 'staff_merch_pickup') { if (x.status !== 'pending' && x.status !== 'approved') return ok({ ok: false, error: 'state', status: x.status }); x.pickup = body.p_pickup; return ok({ ok: true, pickup: x.pickup, by: 'Spec Staff' }); }
    x.status = body.p_action === 'approve' ? 'approved' : body.p_action === 'handed' ? 'handed' : 'rejected';
    if (body.p_action === 'reject') x.reply = body.p_reply;
    return ok({ ok: true, status: x.status, by: 'Spec Staff' });
  });
  await page.route(/\/rest\/v1\/merch_(stock|settings)\b/, async (route) => {
    const req = route.request(), url = req.url();
    if (req.method() === 'PATCH') {
      const body = req.postDataJSON() as Row;
      db.writes.push({ url, body });
      return route.fulfill({ status: 200, headers: J, body: JSON.stringify(url.includes('merch_settings') ? [{ ...db.settings, ...body }] : [{ qty: body.qty }]) });
    }
    if (url.includes('merch_settings')) return route.fulfill({ status: 200, headers: J, body: JSON.stringify(req.headers()['accept']?.includes('vnd.pgrst.object') ? db.settings : [db.settings]) });
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify(db.stock) });
  });
}
const PNG_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG = Buffer.from(PNG_URL.split(',')[1], 'base64');
const calls = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn);
const OLD = { id: 'q-old', customer_id: 'c1', session_id: 's-old', name: 'Spec Rider', status: 'done', type_preference: 'Hybrid', joined_at: '2026-11-01T10:00:00Z' };
async function rider(page: Page, db: Db, signedIn = true) {
  await stubSupabase(page, { bikes: [], customers: [], sessions: [], queue_entries: [OLD], 'rpc:my_bookings': [OLD] }); // a rider who has booked before: the pop-up waits for that (2026-12-27)
  await merchDb(page, db);
  if (signedIn) await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
}
const box = (page: Page) => page.locator('#mch-page .mch-box');

test.describe('@customer:merch the MMC x KAUST collection, the rider', () => {
  test('the card is pinned at the top of the home; the pop-up shows once per account and opens the page', async ({ page }) => {
    const db = newDb();
    await rider(page, db);
    const card = page.locator('#land-events .mch-card');
    await expect(card).toBeVisible();
    await expect(page.locator('#land-events .hx-fy-row > .mch-card')).toHaveCount(1); // in the For you row, under the experiences (Home, 2026-12-11)
    await expect(card).toContainText('MMC x KAUST');
    await expect(card).toContainText('KAUST Triathlon on Fri 4 Dec');
    const pop = page.locator('#mch-pop .mch-pop');
    await expect(pop).toBeVisible();
    expect(await page.evaluate(`localStorage.getItem('mm_merch_pop:c1')`)).toBe('1');
    await pop.locator('.mch-pop-go').click();
    await expect(box(page)).toBeVisible();
    await expect(page.locator('#mch-pop .mch-pop')).toHaveCount(0);
    await box(page).locator('.mch-x').click();
    await expect(box(page)).toHaveCount(0);
    await page.reload();
    await waitForSb(page);
    await expect(page.locator('#land-events .mch-card')).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(page.locator('#mch-pop .mch-pop')).toHaveCount(0); // seen once on this account
  });

  test('closed, or a database without the functions: no card and no pop-up', async ({ page }) => {
    const db = newDb({ pub: pub({ open: false }) });
    await rider(page, db);
    await expect.poll(() => calls(db, 'merch_public').length).toBeGreaterThan(0);
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(page.locator('.mch-card')).toHaveCount(0);
    await expect(page.locator('#mch-pop .mch-pop')).toHaveCount(0);
  });

  test('member prices, sold-out sizes, the cart, collection, bank details with the reference, the required proof, Send and My orders', async ({ page }) => {
    const db = newDb({ pub: pub({ items: items({ teeOut: ['XL'] }) }), order: { ok: true, ref: 'MK-ABCD', total: 484 } });
    await rider(page, db);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page), tee = b.locator('.mch-item[data-item="tee"]');
    await expect(tee.locator('.mch-was')).toContainText('165');
    await expect(tee.locator('.mch-price b')).toContainText('132');
    await expect(tee.locator('.mch-tier')).toHaveText('Member price');
    await expect(tee.locator('.mch-price small')).toHaveText('incl. VAT');
    // each item's colours and sizes are the data's, in the canonical order: the T-shirt XS to 2XL in black and white,
    // the hoodie S to 3XL in black only
    await expect(tee.locator('.mch-size')).toHaveText(['XS', 'S', 'M', 'L', 'XLSold out', '2XL']);
    await expect(tee.locator('.mch-colors .mch-tog')).toHaveText(['Black', 'White']);
    await expect(tee.locator('.mch-size').nth(4)).toBeDisabled(); // XL sold out in black
    const hd = b.locator('.mch-item[data-item="hoodie"]');
    await expect(hd.locator('.mch-size')).toHaveText(['S', 'M', 'L', 'XL', '2XL', '3XL']);
    await expect(hd.locator('.mch-colors .mch-tog')).toHaveText(['Black']);
    await expect(hd.locator('.mch-colors .mch-tog')).toHaveAttribute('aria-pressed', 'true');
    await expect(hd.locator('.mch-size').first()).toBeEnabled();
    await hd.locator('.mch-sides .mch-tog').nth(1).click();
    await expect(hd.locator('img')).toHaveAttribute('src', '/assets/merch/hoodie-black-back.webp');
    // the T-shirt in white: every size sold out
    await tee.locator('.mch-colors .mch-tog').nth(1).click();
    await expect(tee.locator('img')).toHaveAttribute('src', '/assets/merch/tee-white-front.webp');
    await tee.locator('.mch-colors .mch-tog').nth(0).click();
    // two tees in M, one hoodie in L
    await tee.locator('.mch-size').nth(2).click();
    await tee.locator('.mch-step').nth(1).click();
    await tee.locator('.mch-add').click();
    await hd.locator('.mch-size').nth(2).click();
    await hd.locator('.mch-add').click();
    await expect(b.locator('.mch-cart .mch-line')).toHaveCount(2);
    await expect(b.locator('.mch-order .mch-total b')).toContainText('484');
    // the bank details: the IBAN in groups of four, its copy without spaces; the reference to write in the note
    await expect(b.locator('.mch-bank')).toContainText('SA82 0500 0068 2062 0017 5000');
    await expect(b.locator('.mch-bank')).toContainText('Altnql Aldqyq Almhdwdt Company');
    await expect(b.locator('.mch-bank')).toContainText('Alinma Bank');
    const ref = await page.evaluate(`localStorage.getItem('mm_merch_ref')`);
    expect(ref).toMatch(/^MK[2-9A-HJ-NP-Z]{4}$/); // no hyphen: banks refuse one in the transfer note (2026-12-03)
    await expect(b.locator('.mch-refnote')).toContainText(`Write ${ref} in the transfer note`);
    // Send waits for the collection and the proof
    await expect(b.locator('.mch-send')).toBeDisabled();
    await expect(b.locator('.mch-pickup input[value="ktri"]')).toHaveCount(1);
    await b.locator('.mch-pickup input[value="ktri"]').check();
    await expect(b.locator('.mch-send')).toBeDisabled();
    await b.locator('#mch-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await expect(b.locator('.mch-file')).toContainText('receipt.png');
    await expect(b.locator('.mch-send')).toBeEnabled();
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-sent')).toContainText('MK-ABCD');
    const sent = calls(db, 'customer_merch_order')[0].body;
    expect(sent.p_lines).toEqual([{ item: 'tee', color: 'black', size: 'M', qty: 2 }, { item: 'hoodie', color: 'black', size: 'L', qty: 1 }]); // no price: the server's
    expect(sent.p_pickup).toBe('ktri');
    expect(sent.p_ref).toBe(ref);
    expect(String(sent.p_proof)).toMatch(/^data:image\/jpeg;base64,/);
    expect(await page.evaluate(`localStorage.getItem('mm_merch_ref')`)).toBeNull(); // a new reference for the next order
    // My orders: waiting, and a cancel on the second tap
    const o = b.locator('.mch-mine .mch-o[data-ref="MK-ABCD"]');
    await expect(o.locator('.mch-st')).toHaveText('Waiting for check');
    await o.locator('.mch-cancel').click();
    await expect(o.locator('.mch-cancel')).toHaveText('Tap again to cancel');
    await o.locator('.mch-cancel').click();
    await expect(o.locator('.mch-st')).toHaveText('Cancelled');
    expect(calls(db, 'customer_merch_cancel')[0].body.p_ref).toBe('MK-ABCD');
    // the returns policy and the seller
    await expect(b.locator('.mch-legal')).toContainText('Size exchange only');
    await expect(b.locator('.mch-legal')).not.toContainText('VAT number');
  });

  test('a refusal is said: sizes sold out meanwhile are marked; a receipt already used is refused; a fourth order waiting is refused; KAUST Triathlon gone after its day', async ({ page }) => {
    const db = newDb({ tier: 'participant', order: { ok: false, error: 'stock', lines: [{ item: 'tee', color: 'black', size: 'S' }] }, pub: pub({ ktri_open: false, vat_no: '300000000000003' }) });
    await rider(page, db);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page), tee = b.locator('.mch-item[data-item="tee"]');
    await expect(tee.locator('.mch-price b')).toContainText('82.50');
    await expect(tee.locator('.mch-tier')).toHaveText('Event price');
    await expect(b.locator('.mch-pickup input[value="ktri"]')).toHaveCount(0);
    await expect(b.locator('.mch-legal')).toContainText('300000000000003');
    await tee.locator('.mch-size').nth(1).click();
    await tee.locator('.mch-add').click();
    await b.locator('.mch-pickup input[value="branch"]').check();
    await b.locator('#mch-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('just sold out');
    await expect(b.locator('.mch-line.short')).toHaveCount(1);
    db.order = { ok: false, error: 'reused' };
    db.pub = pub({ ktri_open: false });
    await b.locator('.mch-line .mch-rm').click();
    await tee.locator('.mch-size').nth(2).click();
    await tee.locator('.mch-add').click();
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('already attached to another order');
    // three orders already waiting for the check: a fourth is refused until one is answered or cancelled
    db.order = { ok: false, error: 'limit' };
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('You have 3 orders waiting for our check');
    // the reference shown is already another order's (bug hunt 2026-12-09 mod8-5): refused, said, and a new one is shown
    const before = calls(db, 'customer_merch_order')[2].body.p_ref as string;
    db.order = { ok: false, error: 'ref' };
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('already taken by another order');
    db.order = undefined;
    await b.locator('.mch-send').click();
    await expect.poll(() => calls(db, 'customer_merch_order').length).toBe(5);
    const after = calls(db, 'customer_merch_order')[4].body.p_ref as string;
    expect(after).toMatch(/^MK[2-9A-HJ-NP-Z]{4}$/);
    expect(after).not.toBe(before);
  });

  // bug hunt 2026-12-09 mod8-3, mod8-2, mod8-1
  test('a line found short frees Send once its count changes; an item switched off shows sold out; sign-out forgets the page', async ({ page }) => {
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    const db = newDb({ order: { ok: false, error: 'stock', lines: [{ item: 'tee', color: 'black', size: 'M' }] } });
    await rider(page, db);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page), tee = b.locator('.mch-item[data-item="tee"]'), hd = b.locator('.mch-item[data-item="hoodie"]');
    await tee.locator('.mch-size').nth(2).click();
    await tee.locator('.mch-step').nth(1).click();
    await tee.locator('.mch-add').click();
    await hd.locator('.mch-size').nth(2).click();
    await hd.locator('.mch-add').click();
    await b.locator('.mch-pickup input[value="branch"]').check();
    await b.locator('#mch-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-line.short')).toHaveCount(1);
    await expect(b.locator('.mch-send')).toBeDisabled();
    await b.locator('.mch-cart .mch-line').first().locator('.mch-step').first().click(); // two to one: the server checks again
    await expect(b.locator('.mch-line.short')).toHaveCount(0);
    await expect(b.locator('.mch-send')).toBeEnabled();
    // staff switch the hoodie off: its line says sold out, the page still draws
    db.pub = pub({ items: items().filter((x) => x.id === 'tee') });
    await page.evaluate(`_mchFetch()`);
    await expect(b.locator('.mch-item[data-item="hoodie"]')).toHaveCount(0);
    await expect(b.locator('.mch-line.short')).toHaveCount(1);
    await expect(b.locator('.mch-send')).toBeDisabled();
    expect(errs).toEqual([]);
    // signing out leaves nothing of the account's: no orders, cart or receipt, and no transfer reference
    expect(await page.evaluate(`localStorage.getItem('mm_merch_ref')`)).not.toBeNull();
    await page.evaluate(`doLogout(true)`);
    expect(await page.evaluate(`[!S._mch||(!S._mch.d&&!S._mch.cart.length&&!S._mch.proof),localStorage.getItem('mm_merch_ref')===null].join(',')`)).toBe('true,true');
  });

  // full review 2026-12-22 mod8-1, mod8-4, mod8-2
  test('a tap keeps the page where it was and the focus on its control; a retry of an order already saved shows it sent', async ({ page }) => {
    const db = newDb();
    await rider(page, db);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page), hd = b.locator('.mch-item[data-item="hoodie"]');
    await expect(hd.locator('.mch-size').first()).toBeEnabled();
    await hd.locator('.mch-size').nth(2).focus(); // the focus scrolls it into view: the place is read after
    // on a screen tall enough to show the hoodie's sizes without a scroll, the page is moved by hand: the tap must keep that place too
    let y0 = await page.evaluate(`(()=>{const b=document.querySelector('#mch-page .mch-body');if(!b.scrollTop)b.scrollTop=Math.min(60,b.scrollHeight-b.clientHeight);return b.scrollTop;})()`);
    expect(y0).toBeGreaterThan(0);
    // still while nobody touches it, or the scroll into view was not over
    await expect.poll(async () => { const y = await page.evaluate(`document.querySelector('#mch-page .mch-body').scrollTop`), still = y === y0; y0 = y; return still; }, { intervals: [150] }).toBe(true);
    await page.keyboard.press('Enter');
    await expect(hd.locator('.mch-size').nth(2)).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(`document.querySelector('#mch-page .mch-body').scrollTop`)).toBe(y0);
    await expect(hd.locator('.mch-size').nth(2)).toBeFocused();
    await hd.locator('.mch-add').click();
    await b.locator('.mch-pickup input[value="branch"]').check();
    await b.locator('#mch-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    await expect(b.locator('.mch-proof p')).toHaveCount(0); // no hint line (mod8-9)
    // the first answer was lost after the order was saved: the retry is refused as the same receipt, and the order is found
    const ref = await page.evaluate(`localStorage.getItem('mm_merch_ref')`) as string;
    db.orders = [{ ref, lines: [{ item: 'hoodie', color: 'black', size: 'L', qty: 1 }], total: 220, pickup: 'branch', status: 'pending', created_at: '2026-12-02T10:00:00Z', reply: null }];
    db.order = { ok: false, error: 'reused' };
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-sent')).toContainText(ref);
    await expect(b.locator('.mch-err')).toHaveCount(0);
    expect(calls(db, 'customer_merch_order')).toHaveLength(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('#mch-page .mch-box')).toHaveCount(0);
  });

  // full review 2026-12-25 mods-2#1: the sign-out dropped the page's state and nothing read the collection again
  test('a session no longer valid: the open page stays with the collection, and Sign in to order reaches the sign-in form', async ({ page }) => {
    const db = newDb();
    await rider(page, db);
    await page.route(/\/rest\/v1\/rpc\/customer_token_ok\b/, (r) => r.fulfill({ status: 200, headers: J, body: 'false' }));
    db.dead = true; // the password was reset on another device
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page);
    await expect(b.locator('.mch-signin-btn')).toBeVisible();
    await expect.poll(() => page.evaluate(`!!(S.loggedIn||getSession())`)).toBe(false); // the app's own check, just behind the page's
    await expect(b.locator('.mch-item')).toHaveCount(2);
    await expect(b.locator('.mch-skel')).toHaveCount(0);
    // signed out behind the open page by another check: a tap that draws it again reads it again too
    await page.evaluate(`S._mch=null;_mchPaint()`);
    await expect(b.locator('.mch-item')).toHaveCount(2);
    await b.locator('.mch-signin-btn').click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.locator('#a-identifier')).toBeFocused();
  });

  // full review 2026-12-25 mod8-6, mod8-2
  test('the total on the screen goes with the order once the database compares it; another price is said with the new amount; a cancelled order is never shown as sent', async ({ page }) => {
    const db = newDb({ checks: true });
    await rider(page, db);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page), hd = b.locator('.mch-item[data-item="hoodie"]');
    const fill = async () => {
      await hd.locator('.mch-size').nth(2).click();
      await hd.locator('.mch-add').click();
      await b.locator('.mch-pickup input[value="branch"]').check();
      await b.locator('#mch-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
    };
    await fill();
    db.order = { ok: false, error: 'price', total: 275 };
    db.tier = 'full'; // the member price ended meanwhile
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('The price of your order has changed');
    await expect(b.locator('.mch-bank')).toContainText('275');
    expect(calls(db, 'customer_merch_order')[0].body.p_total).toBe(220); // what the screen said
    // the reference of an order they cancelled: refused as another order's, never "Order sent"
    const ref = await page.evaluate(`localStorage.getItem('mm_merch_ref')`) as string;
    db.orders = [{ ref, lines: [{ item: 'hoodie', color: 'black', size: 'L', qty: 1 }], total: 275, pickup: 'branch', status: 'cancelled', created_at: '2026-12-02T10:00:00Z', reply: null }];
    db.order = { ok: false, error: 'ref' };
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-err')).toContainText('already taken by another order');
    await expect(b.locator('.mch-sent')).toHaveCount(0);
    db.order = { ok: true, ref: 'MKWXYZ', total: 275 };
    await b.locator('.mch-send').click();
    await expect(b.locator('.mch-sent')).toContainText('MKWXYZ');
    expect(calls(db, 'customer_merch_order')[2].body.p_total).toBe(275);
    // a database that does not say it compares the total is never sent one: it would refuse the whole call
    await expect.poll(() => page.evaluate(`!S._mch.load`)).toBe(true); // the read after the order sent is in
    db.checks = false;
    db.order = undefined;
    await page.evaluate(`_mchPage()`); // opened again: the page of the order just sent goes
    await expect.poll(() => page.evaluate(`!S._mch.load&&!S._mch.d.checks_total`)).toBe(true);
    await fill();
    await b.locator('.mch-send').click();
    await expect.poll(() => calls(db, 'customer_merch_order').length).toBe(4);
    expect('p_total' in calls(db, 'customer_merch_order')[3].body).toBe(false);
  });

  test('signed out: the sign-in page carries the card and no pop-up, full and member prices, and Sign in to order', async ({ page }) => {
    const db = newDb();
    await rider(page, db, false);
    await expect(page.locator('#mch-auth .mch-card')).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(page.locator('#mch-pop .mch-pop')).toHaveCount(0); // never before sign-in (the owner, 2026-12-25)
    await page.locator('#mch-auth .mch-card').click();
    const b = box(page), tee = b.locator('.mch-item[data-item="tee"]');
    await expect(tee.locator('.mch-price b')).toContainText('165');
    await expect(tee.locator('.mch-price-mem')).toContainText('132');
    await expect(b.locator('.mch-bank')).toHaveCount(0);
    await expect(b.locator('#mch-file')).toHaveCount(0);
    expect(calls(db, 'customer_merch')).toHaveLength(0);
    await b.locator('.mch-signin-btn').click();
    await expect(box(page)).toHaveCount(0);
    expect(await page.evaluate(`S._mchAfter`)).toBe(true);
  });
});

// ── staff ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const O = (id: number, o: Row = {}) => ({ id, ref: 'MK-' + 'ABCDEFGH'.slice(id - 1, id + 3), customer_id: 'c' + id, name: 'Rider ' + id, phone: '+966500000' + String(id).padStart(3, '0'), email: null,
  lines: [{ item: 'tee', color: 'black', size: 'M', qty: 2, unit: 132 }], tier: 'member', total: 264, pickup: 'ktri', proof_kind: 'image', proof_name: 'r.png', has_proof: true,
  status: 'pending', created_at: '2026-12-02T09:00:00Z', decided_at: null, decided_by: null, reply: null, handed_at: null, handed_by: null, ...o });
async function staff(page: Page, db: Db) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [] });
  await merchDb(page, db);
  await unlockStaff(page);
  await page.goto('/merch-orders');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'`);
}
const tab = (page: Page) => page.locator('#tab-merch');
const row = (page: Page, id: number) => tab(page).locator(`.mrc-row[data-mrc="${id}"]`);

test.describe('@staff:merch the Merch section', () => {
  test('orders: waiting ones first, the bank-app line beside Approve, two taps to approve, a reject with its note, handed over, the rail’s number', async ({ page }) => {
    const db = newDb({ staff: [O(1), O(2), O(3, { status: 'approved' }), O(4, { status: 'rejected', reply: 'No transfer' })] });
    await staff(page, db);
    await expect(tab(page).locator('h1.page-title')).toHaveText('Merch');
    await expect(tab(page).locator('.mrc-row')).toHaveCount(2); // the Waiting pill
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveText('2');
    const r1 = row(page, 1);
    await expect(r1.locator('.mrc-check')).toContainText('A screenshot is not proof');
    await expect(r1.locator('.mrc-check')).toContainText('SAR 264');
    await expect(r1.locator('.mrc-check')).toContainText('MK-ABCD');
    await r1.locator('.mrc-approve').click();
    await expect(r1.locator('.mrc-approve')).toContainText('Tap again');
    expect(calls(db, 'staff_merch_decide')).toHaveLength(0);
    await r1.locator('.mrc-approve').click();
    await expect.poll(() => calls(db, 'staff_merch_decide').length).toBe(1);
    expect(calls(db, 'staff_merch_decide')[0].body).toEqual({ p_id: 1, p_action: 'approve', p_reply: null });
    await expect(row(page, 1)).toHaveCount(0); // left the Waiting pill
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveText('1');
    const r2 = row(page, 2);
    await r2.locator('.mrc-reject').click();
    await r2.locator('#mrc-reply-2').fill('We could not find the transfer');
    await r2.locator('.mrc-reject').click();
    await expect.poll(() => calls(db, 'staff_merch_decide').length).toBe(2);
    expect(calls(db, 'staff_merch_decide')[1].body).toEqual({ p_id: 2, p_action: 'reject', p_reply: 'We could not find the transfer' });
    // Reserved: Handed over
    await tab(page).locator('.filter-pill', { hasText: 'Reserved' }).click();
    await expect(tab(page).locator('.mrc-row')).toHaveCount(2);
    const r3 = row(page, 3);
    await expect(r3.locator('.mrc-check')).toHaveCount(0);
    await r3.locator('.mrc-handed').click();
    await r3.locator('.mrc-handed').click();
    await expect.poll(() => calls(db, 'staff_merch_decide').length).toBe(3);
    expect(calls(db, 'staff_merch_decide')[2].body.p_action).toBe('handed');
    // the proof opens as a picture
    await tab(page).locator('.filter-pill', { hasText: 'All' }).click();
    await row(page, 4).locator('.mrc-proof').click();
    await expect(page.locator('#confirm-modal .mrc-pf img')).toBeVisible();
    await page.locator('#confirm-modal .mrc-pf .chrome-x').click();
    // the filters sit behind the Filters button
    await expect(tab(page).locator('.filter-more')).not.toHaveClass(/open/);
  });

  // the user, 2026-12-03: "allow staff to edit the collection place of the merch"
  // full review 2026-12-22 app30-3, 2026-12-25
  test('past 1,000 orders every page is read; a database without pages still brings the ones that wait', async ({ page }) => {
    const many = Array.from({ length: 1205 }, (_, i) => O(i + 1, { ref: 'MK' + String(1000 + i), status: i === 1200 ? 'pending' : i === 1201 ? 'approved' : 'handed' }));
    const db = newDb({ staff: many });
    await staff(page, db);
    await expect(row(page, 1201)).toBeVisible(); // it waits on the second page
    expect(await page.evaluate(`S._mrc.length`)).toBe(1205);
    expect(calls(db, 'staff_merch_orders').map((c) => c.body)).toEqual([{ p_status: null }, { p_status: null, p_offset: 1000 }]);
    db.noPage = true; db.calls.length = 0;
    await page.reload();
    await waitForSb(page);
    await expect(row(page, 1201)).toBeVisible();
    expect(await page.evaluate(`S._mrc.length`)).toBe(1002);
    expect(calls(db, 'staff_merch_orders').map((c) => c.body)).toEqual([{ p_status: null }, { p_status: null, p_offset: 1000 }, { p_status: 'pending' }, { p_status: 'approved' }]);
  });

  test('collection: staff move a waiting or reserved order to another place; a handed-over one and a read-only account read it', async ({ page }) => {
    const db = newDb({ staff: [O(1), O(2, { status: 'approved', pickup: 'jcc' }), O(3, { status: 'handed' })] });
    await staff(page, db);
    const pk = (id: number) => row(page, id).locator('select.mrc-pk');
    await expect(pk(1)).toHaveValue('ktri');
    await pk(1).selectOption('branch');
    await expect.poll(() => calls(db, 'staff_merch_pickup').length).toBe(1);
    expect(calls(db, 'staff_merch_pickup')[0].body).toEqual({ p_id: 1, p_pickup: 'branch' });
    await expect(pk(1)).toHaveValue('branch');
    expect(await page.evaluate(`_mrcGet(1).pickup`)).toBe('branch');
    await tab(page).locator('.filter-pill', { hasText: 'All' }).click();
    await pk(2).selectOption('ktri'); // reserved: still movable, the KAUST Triathlon too
    await expect.poll(() => calls(db, 'staff_merch_pickup').length).toBe(2);
    expect(calls(db, 'staff_merch_pickup')[1].body).toEqual({ p_id: 2, p_pickup: 'ktri' });
    await expect(pk(3)).toHaveCount(0); // handed over: text only
    await expect(row(page, 3)).toContainText('KAUST Triathlon');
    // an order that changed meanwhile is said, and the list read again
    db.staff[0].status = 'handed';
    await pk(1).selectOption('jcc');
    await expect(page.locator('#err-bar-el, .toast.error').first()).toContainText('This order changed meanwhile');
    await expect(pk(1)).toHaveCount(0);
    // a read-only account reads it
    await page.evaluate(`window._editOk=()=>false;renderMerch()`);
    await expect(tab(page).locator('select.mrc-pk')).toHaveCount(0);
  });

  test('stock: only the changed counts, each over the count staff saw; settings: the switch, VAT and the size chart', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Stock' }).click();
    const qty = tab(page).locator('.mrc-qty');
    await expect(qty).toHaveCount(18); // the rows that exist: T-shirt black and white XS-2XL, hoodie black S-3XL
    await expect(tab(page).locator('.mrc-stock tbody th')).toHaveText(['T-shirt · Black', 'T-shirt · White', 'Hoodie · Black']);
    await expect(tab(page).locator('.mrc-stock thead th[dir]')).toHaveText(['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL']);
    await qty.nth(2).fill('12');
    await tab(page).locator('.mrc-stock-save').click();
    await expect.poll(() => db.writes.length).toBe(1);
    expect(db.writes[0].body).toEqual({ qty: 12 });
    expect(db.writes[0].url).toContain('item_id=eq.tee');
    expect(db.writes[0].url).toContain('size=eq.M');
    expect(db.writes[0].url).toContain('qty=eq.5');
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Settings' }).click();
    await expect(tab(page).locator('#mrc-s-iban')).toHaveValue('SA8205000068206200175000');
    await tab(page).locator('#mrc-s-vat_no').fill('300000000000003');
    await expect(tab(page).locator('input[aria-label="T-shirt XS"]')).toHaveCount(1);
    await expect(tab(page).locator('input[aria-label="T-shirt 3XL"]')).toHaveCount(0);
    await expect(tab(page).locator('input[aria-label="Hoodie 3XL"]')).toHaveCount(1);
    await expect(tab(page).locator('input[aria-label="Hoodie XS"]')).toHaveCount(0);
    await tab(page).locator('input[aria-label="T-shirt M"]').fill('Chest 104 cm');
    await tab(page).locator('#mrc-s-open').uncheck();
    await tab(page).locator('.mrc-set-save').click();
    await expect.poll(() => db.writes.length).toBe(2);
    const w = db.writes[1].body;
    expect(w.vat_no).toBe('300000000000003');
    expect(w.open).toBe(false);
    expect(w.size_chart).toEqual({ tee: { M: 'Chest 104 cm' } });
  });

  test('typed and not saved stays through a tab tap, and leaving the section would ask; a reject that fails keeps its note (full review 2026-12-22)', async ({ page }) => {
    const db = newDb({ staff: [O(1)] });
    await staff(page, db);
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Stock' }).click();
    const qty = tab(page).locator('.mrc-qty');
    await expect(qty).toHaveCount(18);
    expect(await page.evaluate(`_draftsOn('merch').length`)).toBe(0);
    await qty.nth(2).fill('12');
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Settings' }).click();
    await tab(page).locator('#mrc-s-vat_no').fill('300000000000003');
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Stock' }).click();
    await expect(qty.nth(2)).toHaveValue('12');
    await page.evaluate(`_mrcCfgLoad(true)`);                               // a fresh read under the draft keeps it
    await expect.poll(() => page.evaluate(`!S._mrcCfgBusy`)).toBe(true);
    await expect(qty.nth(2)).toHaveValue('12');
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Settings' }).click();
    await expect(tab(page).locator('#mrc-s-vat_no')).toHaveValue('300000000000003');
    expect(await page.evaluate(`_draftsOn('merch').length`)).toBe(1);
    // a Save that reached no row is a refusal: nothing is said to be saved and the draft stays
    await page.route(/\/rest\/v1\/merch_settings\b/, async (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 200, headers: J, body: '[]' }) : route.fallback()));
    await tab(page).locator('.mrc-set-save').click();
    await expect(page.locator('#toast-container .toast', { hasText: 'Read-only' })).not.toHaveCount(0);
    expect(await page.evaluate(`S._mrcSetD&&S._mrcSetD.vat_no`)).toBe('300000000000003');
    await expect(tab(page).locator('#mrc-s-vat_no')).toHaveValue('300000000000003');
    // the reject note survives a call that fails
    await page.evaluate(`_mrcDrop();_mrcTab('orders')`);
    await page.route(/\/rest\/v1\/rpc\/staff_merch_decide\b/, (route) => route.fulfill({ status: 500, headers: J, body: JSON.stringify({ message: 'boom' }) }));
    await page.evaluate(`(async()=>{await _mrcDecide(1,'reject');document.getElementById('mrc-reply-1').value='No transfer found';_mrcReplyIn(1,document.getElementById('mrc-reply-1'));await _mrcDecide(1,'reject');})()`);
    await expect(tab(page).locator('#mrc-reply-1')).toHaveValue('No transfer found');
  });

  test('the section is its own: admin, manager and owner open it, the front desk does not; the Team page may send it', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    const opens = (role: string) => page.evaluate(`(()=>{setStaffRole('${role}');const ok=_deskTabOk('merch');setStaffRole('admin');return ok;})()`);
    expect(await opens('manager')).toBe(true);
    expect(await opens('owner')).toBe(true);
    expect(await opens('frontdesk')).toBe(false);
    expect(await page.evaluate(`JSON.stringify(_modSend(['cashier','merch']))`)).toBe('["cashier","merch"]'); // staff_set_access knows it (20261202120000)
    expect(await page.evaluate(`_sectionName('merch')`)).toBe('Merch');
  });
});

test.describe('@build merch', () => {
  test('rider-merch.js carries every word in eleven languages and is stamped into the page; the privacy notice names the proof', async ({ page }) => {
    await stubSupabase(page, {});
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate(`MCH_V`)).toMatch(/^[0-9a-f]{10}$/);
    expect(await page.evaluate(`_mchLoad()`)).toBe(true);
    const bad = await page.evaluate(`Object.entries(MCH_T).filter(([,r])=>r.length!==11||r.some(w=>!w)).map(([k])=>k)`);
    expect(bad).toEqual([]);
    expect(await page.evaluate(`PRIVACY_VERSION`)).toBe('2026-12-27');
    expect(await page.evaluate(`JSON.stringify(PRIVACY_NOTICE.en)`)).toContain('MMC x KAUST collection order');
    expect(await page.evaluate(`JSON.stringify(PRIVACY_NOTICE.ar)`)).toContain('MMC x KAUST');
  });
});
