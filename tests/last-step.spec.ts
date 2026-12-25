import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, captureBookingRows } from './helpers/supabase';

// The last step (the owner's pick 14, 25 Dec 2026): one card with who rides, where and the total, "Pay at the booth" on a paid
// ride only, the lockers and add-ons as links under the total, and the waiver's tick in the bar above Back and Book. With it:
// what was filled in survives a reload of the tab, and a Confirm whose answer was lost never reads as an error when it stood.

const N1 = '2026-12-29';
const N2 = '2027-01-05';
const night = (id: string, extra: Record<string, unknown> = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Tuesday', status: 'open', capacity: 100, created_at: 1, location: 'JCC',
  bike_slots: '{"_time":"21:00 - 23:00","_total":100}', ...extra,
});
const WATER = { id: 'inv1', name: 'Water', qty: 50, price: 5, category: 'Beverages' };
const offer = { kind: 'jcc', one: 10, both: 15, left: { total: 6, early: 4, late: 0, both: 0, pm: 0 } };
const SAT = { ...night('sat1', { event_kind: 'community', ride_kind: 'saturday', needs_approval: true }), session_date: '2027-01-02', day: 'Saturday' };
const SWIM = { ...night('sw1', { event_kind: 'community', ride_kind: 'swim', location: null }), session_date: '2026-12-31', day: 'Thursday' };
const reg = (page: Page) => page.locator('#tab-register');
const bar = (page: Page) => reg(page).locator('.mm-reg-foot');

async function boot(page: Page, fx: Record<string, unknown> = {}, cust: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
  const all = [night(N1, { addons: ['inv1'], lockers: true }), night(N2), SAT, SWIM];
  await stubSupabase(page, { sessions: all, 'rpc:list_sessions': all, queue_entries: [], 'rpc:my_bookings': [], inventory: [WATER], 'rpc:customer_comm_access': true, ...fx });
  await loginCustomer(page, { height: 165, type_preference: 'Any', ...cust });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded');
}
const review = (page: Page, o = '') => page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='${N1}';S.regQty=1;S.regRiderNames=[undefined];S.regBikeHeights=['165'];S.regBikeTypes=['Hybrid'];${o};S.regStep=3;setCustTab('register')`);

test.describe('@customer:reserve the last step', () => {
  test('one rider: name, bike, place, total and where it is paid; the tick is in the bar and Book waits for it', async ({ page }) => {
    await boot(page);
    await review(page);
    const card = reg(page).locator('.cu-rv');
    await expect(card.locator('.cu-rv-rider')).toHaveCount(1);
    await expect(card.locator('.cu-rv-rider')).toContainText('Spec Rider');
    await expect(card.locator('.cu-rv-rider')).toContainText('Hybrid · 165 cm');
    await expect(card.locator('.cu-rv-where')).toContainText('Collect bikes from 8:15 PM');
    await expect(card.locator('.cu-sum-total')).toContainText('57.50');
    await expect(card.locator('#reg-booth')).toHaveText('Pay at the booth');
    await expect(card).not.toContainText('Booked by');
    // the bar: the tick, its sentence, Back, Book
    await expect(bar(page).locator('#reg-waiver-cb')).toBeVisible();
    await expect(page.locator('#reg-book')).toBeDisabled();
    const [w, b] = [(await bar(page).locator('#reg-waiver').boundingBox())!, (await page.locator('#reg-book').boundingBox())!];
    expect(w.y + w.height).toBeLessThanOrEqual(b.y + 1);
    await bar(page).locator('#reg-waiver-lbl').click();
    await expect(page.locator('.wv-dlg')).toBeVisible();
    await page.locator('.wv-dlg .btn-secondary').click();
    await expect(page.locator('#reg-waiver-lbl')).toBeFocused();
    await expect(page.locator('#reg-book')).toBeDisabled(); // reading ticks nothing
    await page.locator('#reg-waiver-cb').check();
    await expect(page.locator('#reg-book')).toBeEnabled();
    await expect(page.locator('#reg-book')).toContainText('57.50');
  });

  test('Booked by only when the first rider is somebody else', async ({ page }) => {
    await boot(page);
    await review(page, `S.regRiderNames=['Lina Example']`);
    await expect(reg(page).locator('.cu-rv-by')).toHaveText('Booked by: Spec Rider');
  });

  test('a free ride, a waitlisted place and a change say nothing about paying', async ({ page }) => {
    await boot(page, { 'rpc:customer_community_access': true });
    await page.evaluate(`S.selEvent='community';S.selSession='sw1';S.regQty=1;S.regStep=3;setCustTab('register')`);
    await expect(reg(page).locator('.cu-rv')).toBeVisible();
    await expect(page.locator('#reg-booth')).toHaveCount(0);
    await review(page);
    await expect(page.locator('#reg-booth')).toHaveCount(1);
    await page.evaluate(`S.sessions.forEach(s=>{if(s.id==='${N1}')s.status='full';});renderRegister()`);
    await expect(page.locator('#reg-booth')).toHaveCount(0);
    await expect(reg(page).locator('.cu-rv-date .cu-wl-chip')).toHaveText('Waitlist');
  });

  test('locker and add-ons open from the links under the total, and a pick is a line of the card with its price', async ({ page }) => {
    await boot(page, { 'rpc:customer_locker_offer': offer });
    await review(page);
    const card = reg(page).locator('.cu-rv'), more = reg(page).locator('.cu-rv-more');
    await expect(more.locator('.cu-promo-link')).toHaveText(['Locker', 'Add-ons', 'Promo code', 'Note for the booth']);
    const [c, m] = [(await card.boundingBox())!, (await more.boundingBox())!];
    expect(m.y).toBeGreaterThanOrEqual(c.y + c.height - 1);
    await expect(page.locator('#reg-lk')).toBeHidden();
    await expect(page.locator('#reg-ad-body')).toBeHidden();
    await page.locator('#reg-ad-tog').click();
    await expect(page.locator('#reg-ad-tog')).toBeFocused();
    await page.locator('#reg-ad-chk-inv1').click();
    await expect(card.locator('.cu-rv-addon')).toContainText('Water');
    await expect(card.locator('.cu-sum-total')).toContainText('62.50');
    await page.locator('#reg-lk-tog').click();
    await page.locator('#reg-lk-early').click();
    await expect(card.locator('#reg-rv-lk')).toContainText('Locker');
    await expect(card.locator('#reg-rv-lk')).toContainText('10');
    await expect(card.locator('.cu-sum-total')).toContainText('72.50');
    await expect(page.locator('#reg-book')).toContainText('72.50');
  });

  test('a change that adds nobody asks no waiver; one that adds a rider does', async ({ page }) => {
    const rows = [{ id: 'r1', session_id: N1, session_day: 'Tuesday', session_date: N1, queue_num: 4, name: 'Spec Rider', phone: '0500000001', customer_id: 'c1', type_preference: 'Road', height: 165, status: 'waiting', paid: false, price: 75, registered_at: '2026-12-20T10:00:00Z' }];
    await boot(page, { queue_entries: rows, 'rpc:my_bookings': rows });
    await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='${N1}';S.regStep=3;setCustTab('register')`);
    await expect(page.locator('#reg-book')).toBeEnabled();
    await expect(page.locator('#reg-waiver')).toHaveCount(0);
    await page.evaluate(`changeRegQty(1);S.regRiderNames[1]='Friend Two';S.regBikeHeights[1]='180';S.regBikeTypes[1]='Road';renderRegister()`);
    await expect(bar(page).locator('#reg-waiver')).toBeVisible();
    await expect(page.locator('#reg-book')).toBeDisabled();
  });

  for (const lang of ['en', 'ms', 'ar']) test(`320 px, ${lang}: the bar fits, its parts can be tapped, and the page ends above it`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await boot(page);
    await page.evaluate(`setLang('${lang}')`);
    if (lang !== 'en') await page.waitForFunction(`_langLoaded('${lang}')`);
    await review(page);
    await expect(bar(page)).toBeVisible();
    expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(320);
    for (const id of ['#reg-waiver .cu-waiver-tick', '#reg-waiver-lbl', '#reg-book']) expect((await page.locator(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(44);
    await page.evaluate('window.scrollTo(0,document.body.scrollHeight)');
    await page.waitForTimeout(100);
    const [m, f] = [(await reg(page).locator('.cu-rv-more').boundingBox())!, (await bar(page).boundingBox())!];
    expect(m.y + m.height).toBeLessThanOrEqual(f.y);
  });
});

test.describe('@customer:reserve what was filled in, after a reload', () => {
  const fill = async (page: Page) => {
    await page.evaluate(`selectEvent('jcc')`);
    await expect.poll(() => page.evaluate('S.custTab+S.regStep')).toBe('register1');
    await page.evaluate(`S.selSession='${N1}';S.regStep=2;renderRegister();setBikeType(0,'Hybrid');changeRegQty(1)`);
    await page.fill('#reg-rider-name-1', 'Friend Two');
    await page.fill('#reg-height-1', '180');
    await page.locator('[data-type-slot="1"][data-type="Road"]').click();
  };
  const state = (page: Page) => page.evaluate('[S.regStep,S.selSession,S.regQty,S.regRiderNames.map(x=>x||null),S.regBikeHeights.slice(),S.regBikeTypes.map(x=>x||null),S.regNote||"",!!S.waiverOk]');

  test('the same event opened again has the date, the riders and the note, and never the waiver tick', async ({ page }) => {
    await boot(page);
    await fill(page);
    await page.evaluate(`regNextToReview();toggleWaiver(true);S.regNote='First time';renderRegister()`);
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded');
    await page.evaluate(`selectEvent('jcc')`);
    await expect.poll(() => state(page)).toEqual([1, N1, 2, [null, 'Friend Two'], ['165', '180'], ['Hybrid', 'Road'], 'First time', false]);
    // once: another event and back starts clean, as before
    await page.evaluate(`regBookAnother()`);
    expect(((await state(page)) as unknown[])[2]).toBe(1);
  });

  test('a date that can no longer be picked, or another date named by a link, brings nothing back', async ({ page }) => {
    await boot(page);
    await fill(page);
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded');
    await page.evaluate(`selectEvent('jcc',()=>selectSessCard('${N2}'))`);
    await expect.poll(() => page.evaluate('S.selSession')).toBe(N2);
    expect(((await state(page)) as unknown[])[2]).toBe(1);
    await page.evaluate(`S.sessions.forEach(s=>{if(s.id==='${N1}')s.status='closed';});selectEvent('jcc')`);
    await page.waitForTimeout(150);
    expect(await page.evaluate('S.regQty')).toBe(1);
  });

  test('another account, a sign-out and a booking leave nothing in the tab', async ({ page }) => {
    await boot(page);
    const kept = () => page.evaluate(`sessionStorage.getItem('cq_reg_draft')`);
    await fill(page);
    await page.evaluate('renderRegister()');
    expect(await kept()).toContain('Friend Two');
    await page.evaluate(`S.loggedIn={...S.loggedIn,id:'c2',name:'Other Holder'};setSession(S.loggedIn);S.regStep=1;renderRegister()`);
    expect(await kept()).toBeNull();
    await page.evaluate(`S.loggedIn={...S.loggedIn,id:'c1',name:'Spec Rider'};setSession(S.loggedIn)`);
    await fill(page);
    await page.evaluate('renderRegister()');
    expect(await kept()).toContain('Friend Two');
    await page.evaluate('doLogout()');
    expect(await kept()).toBeNull();
  });

  test('a booking clears it', async ({ page }) => {
    await boot(page);
    const rows = await captureBookingRows(page);
    await fill(page);
    await page.evaluate('regNextToReview()');
    expect(await page.evaluate(`sessionStorage.getItem('cq_reg_draft')`)).toContain('Friend Two');
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#reg-book').click();
    await expect.poll(() => rows.length).toBe(2);
    await expect(page.locator('#bk-ok-t')).toBeVisible();
    expect(await page.evaluate(`sessionStorage.getItem('cq_reg_draft')`)).toBeNull();
  });
});

test.describe('@customer:reserve a Confirm whose answer was lost', () => {
  // The server keeps the booking when `lands`; the phone never hears so.
  async function lossy(page: Page, lands: boolean) {
    const held: Record<string, unknown>[] = [];
    let calls = 0;
    await page.addInitScript(() => localStorage.setItem('cq_secure_auth', '1')); // a rider's phone reads its bookings from my_bookings
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded');
    await page.route(/\/rest\/v1\/rpc\/my_bookings/, (r: Route) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(held) }));
    await page.route(/\/rest\/v1\/rpc\/customer_create_booking/, (r: Route) => {
      calls++;
      const rows = (r.request().postDataJSON().p_entries as Record<string, unknown>[]).map((e, i) => ({ ...e, queue_num: 31 + i, customer_id: 'c1' }));
      if (calls === 1) { if (lands) held.push(...rows); return r.abort(); }
      held.push(...rows);
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
    });
    return { held, calls: () => calls };
  }
  const confirm = async (page: Page) => { await page.locator('#reg-waiver-cb').check(); await page.locator('#reg-book').click(); };

  test('it stood: the next Confirm says booked with that booking, and books nothing twice', async ({ page }) => {
    await boot(page);
    const net = await lossy(page, true);
    await review(page);
    await confirm(page);
    await expect(page.locator('#err-note')).toBeVisible();
    await expect(page.locator('#bk-ok-t')).toHaveCount(0);
    await page.evaluate('loadDataLight().then(()=>renderRegister())'); // the bookings read meanwhile do not turn the step into a change
    expect(await page.evaluate('S.modifyEntryId||null')).toBeNull();
    await page.locator('#reg-book').click();
    await expect(page.locator('#bk-ok-t')).toHaveText(/booked/i);
    await expect(page.locator('#already-booked-banner')).toHaveCount(0);
    expect(net.calls()).toBe(1);
    expect(await page.evaluate('S.lastTickets.map(e=>e.queueNum)')).toEqual([31]);
  });

  test('it stood, and the bike was changed since: the ride is said to be booked, with Change booking, never the new bike', async ({ page }) => {
    await boot(page);
    const net = await lossy(page, true);
    await review(page);
    await confirm(page);
    await expect(page.locator('#err-note')).toBeVisible();
    await page.evaluate(`S.regBikeTypes=['Road'];S.regBikeHeights=['180'];renderRegister()`);
    await page.locator('#reg-book').click();
    await expect(page.locator('#already-booked-banner')).toBeVisible();
    await expect(page.locator('#bk-ok-t')).toHaveCount(0);
    expect(net.calls()).toBe(1);
    expect(net.held.map((e) => e.type_preference)).toEqual(['Hybrid']);
  });

  test('it did not: the next Confirm books it', async ({ page }) => {
    await boot(page);
    const net = await lossy(page, false);
    await review(page);
    await confirm(page);
    await expect(page.locator('#err-note')).toBeVisible();
    await page.locator('#reg-book').click();
    await expect(page.locator('#bk-ok-t')).toBeVisible();
    expect(net.calls()).toBe(2);
    expect(net.held).toHaveLength(1);
  });

  test('a first Confirm on a ride already booked elsewhere says so, as before', async ({ page }) => {
    await boot(page);
    const net = await lossy(page, false);
    await review(page);
    net.held.push({ id: 'other', session_id: N1, session_day: 'Tuesday', session_date: N1, queue_num: 9, name: 'Spec Rider', customer_id: 'c1', type_preference: 'Road', height: 165, status: 'waiting', paid: false, price: 75, registered_at: '2026-12-25T11:00:00Z' });
    await confirm(page);
    await expect(page.locator('#already-booked-banner')).toBeVisible();
    await expect(page.locator('#bk-ok-t')).toHaveCount(0);
    expect(net.calls()).toBe(0);
  });
});
