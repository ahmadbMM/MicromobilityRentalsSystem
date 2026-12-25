import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, captureBookingRows } from './helpers/supabase';

// The riders step (the owner's picks 16, 49 and 56, 25 Dec 2026): the bikes as tiles with the easiest first, one sheet that
// sets them side by side, finished riders folded to a line, the names of earlier bookings to tap, and one bike booked in
// the name of who rides. The clock is fixed: a child's height goes stale after six months.

const N1 = '2026-12-29';
const N2 = '2027-01-05';
const night = (id: string, extra: Record<string, unknown> = {}) => ({
  id, session_date: id, day: 'Tuesday', status: 'open', capacity: 100, created_at: 1, location: 'JCC',
  bike_slots: '{"_time":"21:00 - 23:00","_total":100}', ...extra,
});
const row = (id: string, name: string, d: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: d, session_day: 'Tuesday', session_date: d, queue_num: 1, name, phone: '0500000001', customer_id: 'c1',
  type_preference: 'Road', height: 175, status: 'done', paid: true, price: 75, registered_at: `${d}T10:00:00Z`, ...extra,
});
type Opt = { rows?: Record<string, unknown>[]; cust?: Record<string, unknown>; night?: Record<string, unknown>; fx?: Record<string, unknown>; step?: string };
async function open(page: Page, o: Opt = {}) {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
  const rows = o.rows || [], past = [...new Set(rows.map((r) => String(r.session_id)))].filter((d) => d !== N1 && d !== N2);
  const all = [night(N1, o.night), night(N2), ...past.map((d) => night(d, { status: 'closed' }))];
  await stubSupabase(page, { sessions: all, 'rpc:list_sessions': all, queue_entries: rows, 'rpc:my_bookings': rows, ...(o.fx || {}) });
  await loginCustomer(page, { height: 165, type_preference: 'Any', ...(o.cust || {}) });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(o.step || `S.lastTickets=[];S.selEvent='jcc';S.selSession='${N1}';S.regStep=2;setCustTab('register')`);
  await expect(page.locator('#reg-type-wrap-0, .rd-line').first()).toBeVisible();
}
const types = (page: Page, i = 0) => page.locator(`[data-type-slot="${i}"]`).evaluateAll((e) => e.map((b) => (b as HTMLElement).dataset.type));
const tile = (page: Page, ty: string, i = 0) => page.locator(`#tab-register [data-type-slot="${i}"][data-type="${ty}"]`);
const line = (page: Page, i: number) => page.locator('.rd-line').filter({ has: page.locator(`#rd-h-${i}`) });
const state = (page: Page) => page.evaluate('[S.regRiderNames.slice(0,S.regQty).map((x,i)=>_rdName(i)),S.regBikeHeights.slice(0,S.regQty),S.regBikeTypes.slice(0,S.regQty).map(x=>x||null)]');

test.describe('@customer:reserve the riders step', () => {
  test('a new rider sees Hybrid first, each bike with its picture, name and price; a returning rider their last bike', async ({ page }) => {
    await open(page);
    expect(await types(page)).toEqual(['Hybrid', 'Road', 'Mountain', 'Road Carbon']); // 165 cm: no Kids bike
    await expect(tile(page, 'Hybrid')).toContainText('57.50');
    const img = tile(page, 'Hybrid').locator('img');
    expect(await img.getAttribute('src')).toMatch(/^\/assets\/bikes\/hybrid-s\.webp\?v=[0-9a-f]{10}$/);
    await expect(img).toHaveAttribute('width', '320');
    await expect(img).toHaveAttribute('loading', 'lazy');
    // three across, the fourth over the whole width
    const x = await page.locator('.bk-tile').evaluateAll((e) => e.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width)]; }));
    expect(new Set(x.slice(0, 3).map((r) => r[0])).size).toBe(1);
    expect(x[3][0]).toBeGreaterThan(x[0][0]);
    expect(x[3][1]).toBeGreaterThan(x[0][1] * 2.5);
  });

  test('a returning rider sees the bike of their own last circuit night first, not a friend\'s', async ({ page }) => {
    await open(page, { rows: [row('a', 'Spec Rider', '2026-11-03', { type_preference: 'Hybrid' }), row('b', 'Spec Rider', '2026-12-01', { type_preference: 'Mountain' }), row('c', 'Friend Two', '2026-12-08')] });
    expect(await types(page)).toEqual(['Mountain', 'Hybrid', 'Road', 'Road Carbon']);
  });

  test('the Kids bike comes and goes with the height, the caret stays in the field', async ({ page }) => {
    await open(page, { cust: { height: null } });
    expect(await types(page)).toContain('Kids'); // no height yet
    const h = page.locator('#reg-height-0');
    await h.click();
    await page.keyboard.type('130');
    await expect(tile(page, 'Kids')).toHaveAttribute('aria-checked', 'true');
    await h.fill('');
    await page.keyboard.type('170');
    await expect(tile(page, 'Kids')).toHaveCount(0);
    expect(await page.evaluate('S.regBikeTypes[0]||null')).toBe(null);
    expect(await page.evaluate('document.activeElement.id')).toBe('reg-height-0');
  });

  test('a full type keeps its picture and says Waitlist; a closed one is greyed and cannot be picked', async ({ page }) => {
    await open(page, { night: { closed_types: ['Mountain'], bike_slots: '{"_time":"21:00 - 23:00","_total":100,"Road":0,"Hybrid":40}' } });
    await expect(tile(page, 'Road')).toContainText('Waitlist');
    await expect(tile(page, 'Road')).not.toContainText('75');
    await expect(tile(page, 'Road').locator('img')).toHaveCount(1);
    await tile(page, 'Road').click();
    await expect(tile(page, 'Road')).toHaveAttribute('aria-checked', 'true');
    await expect(tile(page, 'Mountain')).toBeDisabled();
    await expect(tile(page, 'Mountain')).toContainText('Closed');
  });

  test('+ folds the finished rider to a line; Change opens it, the x takes off that rider', async ({ page }) => {
    await open(page);
    await tile(page, 'Hybrid').click();
    await page.locator('#reg-qty-inc').click();
    await expect(line(page, 0)).toContainText('Spec Rider');
    await expect(line(page, 0)).toContainText('Hybrid');
    await expect(line(page, 0)).toContainText('165');
    await expect(line(page, 0)).toContainText('57.50');
    await expect(page.locator('#reg-height-0')).toHaveCount(0);
    await page.fill('#reg-rider-name-1', 'Friend Two');
    await page.fill('#reg-height-1', '180');
    await tile(page, 'Road', 1).click();
    await page.locator('#reg-qty-inc').click();
    await expect(page.locator('.rd-line')).toHaveCount(2);
    await line(page, 1).locator('.rd-chg').click();
    await expect(page.locator('#reg-height-1')).toHaveValue('180');
    // the first rider goes; the friend is now rider 1, under their own name, and the open row stays open
    await line(page, 0).locator('.rd-x').click();
    expect(await state(page)).toEqual([['Friend Two', ''], ['180', ''], ['Road', null]]);
    await expect(page.locator('#reg-height-0')).toHaveValue('180');
  });

  test('Review with something missing opens that rider at the empty field', async ({ page }) => {
    await open(page);
    await tile(page, 'Hybrid').click();
    await page.locator('#reg-qty-inc').click();
    await page.evaluate('regNextToReview()');
    await expect(page.locator('#reg-rider-name-1')).toBeFocused();
    await expect(page.locator('#reg-rider-name-1')).toHaveAttribute('aria-invalid', 'true');
    await page.fill('#reg-rider-name-1', 'Friend Two');
    await page.evaluate('regNextToReview()');
    await expect(page.locator('#reg-height-1')).toBeFocused();
    await page.fill('#reg-height-1', '180');
    // the first rider's bike is closed meanwhile: that row opens at its bikes
    await page.evaluate(`setBikeType(1,'Road');S.sessions.forEach(s=>{if(s.id==='${N1}')s.closed_types=['Hybrid'];});regNextToReview()`);
    expect(await page.evaluate('S.regStep')).toBe(2);
    await expect(page.locator('#reg-type-wrap-0')).toContainText('Choose a bike type');
    await tile(page, 'Mountain').click();
    await page.evaluate('regNextToReview()');
    expect(await page.evaluate('S.regStep')).toBe(3);
  });

  const past = [
    row('m', 'Spec Rider', '2026-12-08'), row('o', 'Omar Example', '2026-12-08', { type_preference: 'Mountain', height: 178 }),
    row('l', 'Lina Example', '2026-11-03', { type_preference: 'Kids', height: 128 }), row('y', 'Yousef Example', '2026-03-03', { type_preference: 'Kids', height: 118 }),
    row('p1', 'Pal One', '2026-02-24'), row('p2', 'Pal Two', '2026-02-17'), row('p3', 'Pal Three', '2026-02-10'), row('p4', 'Pal Four', '2026-02-03'),
    row('x', 'Gone Example', '2026-12-15', { status: 'cancelled' }), row('o2', 'omar example', '2026-01-06', { type_preference: 'Road', height: 150 }),
  ];
  test('the names of earlier bookings stand over an empty name box, newest first, six at most; a tap fills the rider', async ({ page }) => {
    await open(page, { rows: past, night: { closed_types: ['Mountain'] } });
    await tile(page, 'Road').click();
    await page.locator('#reg-qty-inc').click();
    await expect(page.locator('.rd-p')).toHaveText(['Omar Example', 'Lina Example', 'Yousef Example', 'Pal One', 'Pal Two', 'Pal Three']);
    // a bike closed on this night is asked again
    await page.locator('.rd-p', { hasText: 'Omar' }).click();
    expect(await state(page)).toEqual([['Spec Rider', 'Omar Example'], ['165', '178'], ['Road', null]]);
    await tile(page, 'Hybrid', 1).click();
    // a child's recent height stands, and the rider folds at once
    await page.locator('#reg-qty-inc').click();
    await expect(page.locator('.rd-p').first()).toHaveText('Lina Example'); // no name twice
    await page.locator('.rd-p', { hasText: 'Lina' }).click();
    await expect(page.locator('.rd-line')).toHaveCount(3);
    await expect(line(page, 2)).toContainText('128');
    // a child's height from March is asked again
    await line(page, 2).locator('.rd-x').click();
    await page.locator('#reg-qty-inc').click();
    await page.locator('.rd-p', { hasText: 'Yousef' }).click();
    expect((await state(page) as string[][])[1][2]).toBe('');
    await expect(page.locator('#reg-height-2')).toBeVisible();
  });

  test('one bike for a child: Change empties the name, height and bike; the booking is in the child\'s name', async ({ page }) => {
    await open(page, { cust: { height: 165, type_preference: 'Road' } });
    const rows = await captureBookingRows(page);
    const set: unknown[] = [];
    await page.route('**/rpc/customer_set_height*', (r) => { set.push(1); return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await expect(page.locator('#rd-h-0')).toHaveText('Spec Rider');
    await expect(page.locator('#reg-height-0')).toHaveValue('165');
    await page.locator('#rd-c-0').click();
    await expect(page.locator('#reg-rider-name-0')).toHaveValue('');
    await expect(page.locator('#reg-height-0')).toHaveValue('');
    await page.evaluate('regNextToReview()');
    await expect(page.locator('#reg-rider-name-0')).toHaveAttribute('aria-invalid', 'true'); // never filed under the parent
    await page.fill('#reg-rider-name-0', 'Lina Example');
    await page.fill('#reg-height-0', '128');
    await expect(tile(page, 'Kids')).toHaveAttribute('aria-checked', 'true');
    await page.evaluate('regNextToReview()');
    await expect(page.locator('.cu-rv-name').first()).toHaveText('Lina Example');
    await page.locator('#reg-waiver-cb').check();
    await page.evaluate('submitReg()');
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ name: 'Lina Example', height: 128, type_preference: 'Kids', phone: '0500000001', customer_id: 'c1' });
    expect(set.length).toBe(0);
  });

  test('a child\'s height never becomes the account\'s, and a free-ride account gives no free bike to somebody else', async ({ page }) => {
    await open(page, { cust: { height: null } });
    const rows = await captureBookingRows(page);
    const set: unknown[] = [];
    await page.route(/rpc\/customer_(set_height|update_profile)/, (r) => { set.push(1); return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    expect(await page.evaluate('_regHouseSelf()')).toBe(true);
    await page.locator('#rd-c-0').click();
    expect(await page.evaluate('_regHouseSelf()')).toBe(false);
    await page.fill('#reg-rider-name-0', 'Lina Example');
    await page.fill('#reg-height-0', '128');
    await page.evaluate('regNextToReview()');
    await page.locator('#reg-waiver-cb').check();
    await page.evaluate('submitReg()');
    await expect.poll(() => rows.length).toBe(1);
    await expect(page.locator('#tab-register .ticket-card')).toBeVisible();
    expect(set.length).toBe(0);
  });

  test('the account holder is one tap away again, and a parent who rides too adds a rider', async ({ page }) => {
    await open(page);
    await page.locator('#rd-c-0').click();
    await page.locator('.rd-p', { hasText: 'Spec Rider' }).click();
    await expect(page.locator('#rd-h-0')).toHaveText('Spec Rider');
    await expect(page.locator('#reg-height-0')).toHaveValue('165');
    await page.locator('#rd-c-0').click();
    await page.fill('#reg-rider-name-0', 'Lina Example');
    await page.fill('#reg-height-0', '128');
    await page.locator('#reg-qty-inc').click();
    await expect(line(page, 0)).toContainText('Lina Example');
    await page.locator('.rd-p', { hasText: 'Spec Rider' }).click();
    expect((await state(page) as string[][])[0]).toEqual(['Lina Example', 'Spec Rider']);
  });

  test('the bike the rider tapped wins when a night is taken by its date, even the account\'s usual one', async ({ page }) => {
    const rows = [row('a', 'Spec Rider', '2026-12-08', { type_preference: 'Mountain' })];
    await open(page, { rows, cust: { type_preference: 'Road' } });
    await tile(page, 'Road').click();
    await page.evaluate(`S.regStep=1;renderRegister();_nightPick('${N2}',true)`);
    await expect.poll(() => page.evaluate('[S.regStep,S.selSession]')).toEqual([3, N2]);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Road');
    // nothing tapped: the bike of the last booking, as before
    await page.evaluate(`regBookAnother();S.regBikeTypes=['Road'];_nightPick('${N1}',true)`);
    await expect.poll(() => page.evaluate('[S.regStep,S.selSession]')).toEqual([3, N1]);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Mountain');
  });

  test('a booking being changed: the x on the first rider cancels that rider\'s row and no other', async ({ page }) => {
    const rows = [row('r1', 'Spec Rider', N1, { status: 'waiting', paid: false, queue_num: 4 }), row('r2', 'Friend Two', N1, { status: 'waiting', paid: false, queue_num: 5, type_preference: 'Hybrid', price: 57.5 })];
    const sent: Record<string, unknown>[] = [];
    await page.route('**/rpc/customer_booking_update*', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await open(page, { rows, fx: { 'rpc:customer_booking_update': true } });
    await page.route('**/rpc/customer_booking_update*', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await expect(page.locator('.rd-line')).toHaveCount(2);
    await line(page, 0).locator('.rd-x').click();
    expect(await state(page)).toEqual([['Friend Two'], ['175'], ['Hybrid']]);
    await page.evaluate('submitModifyBooking()');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_entry_id: 'r1', p_patch: { status: 'cancelled' } });
  });

  test('saved riders: nothing is asked or saved while the switch is off; on, they come first and a booking saves its riders', async ({ page }) => {
    const calls: { fn: string; b: Record<string, unknown> }[] = [];
    const wire = () => page.route(/rpc\/customer_rider/, (r) => {
      const fn = /rpc\/(\w+)/.exec(r.request().url())![1]; calls.push({ fn, b: r.request().postDataJSON() });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fn === 'customer_riders_list' ? [{ id: 'u1', name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' }] : true) });
    });
    await open(page, { rows: past });
    await wire();
    await tile(page, 'Road').click();
    await page.locator('#reg-qty-inc').click();
    await expect(page.locator('.rd-p').first()).toHaveText('Omar Example');
    expect(calls.length).toBe(0);
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};_regDrop();S._rdAt=1;renderRegister()`);
    await expect(page.locator('.rd-p').first()).toHaveText('Pal Two');
    await expect(page.locator('.rd-px')).toHaveCount(1); // only a saved rider can be taken off the list
    const rows = await captureBookingRows(page);
    await page.locator('.rd-p', { hasText: 'Pal Two' }).click();
    expect(await state(page)).toEqual([['Spec Rider', 'Pal Two'], ['165', '171'], ['Road', 'Hybrid']]);
    await page.evaluate('regNextToReview()');
    await page.locator('#reg-waiver-cb').check();
    await page.evaluate('submitReg()');
    await expect.poll(() => rows.length).toBe(2);
    await expect.poll(() => calls.filter((c) => c.fn === 'customer_rider_save').length).toBe(1);
    expect(calls.find((c) => c.fn === 'customer_rider_save')!.b).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_rider: { name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' } });
  });

  test('a saved rider goes with the x and one confirming tap; no signal says so and keeps the name', async ({ page }) => {
    await open(page, { fx: { 'rpc:customer_riders_list': [{ id: 'u1', name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' }] } });
    let down = true, n = 0;
    await page.route('**/rpc/customer_rider_remove*', (r) => { n++; return down ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};S._svr=null;setBikeType(0,'Road');changeRegQty(1)`);
    await page.locator('.rd-px').click();
    expect(n).toBe(0);
    await page.locator('.rd-px-y').click();
    await expect(page.locator('#err-note')).toBeVisible();
    await expect(page.locator('.rd-p', { hasText: 'Pal Two' })).toBeVisible();
    down = false;
    await page.locator('.rd-px').click();
    await page.locator('.rd-px-y').click();
    await expect(page.locator('.rd-p', { hasText: 'Pal Two' })).toHaveCount(0);
    // signed out: nobody's names stay in memory
    await page.evaluate(`S._svr={for:'c1',rows:[{id:'u2',name:'Pal One'}],gone:[]};_regDrop()`);
    expect(await page.evaluate('S._svr')).toBe(null);
  });

  test('Arabic: the tiles, the line and the sheet read right to left', async ({ page }) => {
    await open(page);
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`_langLoaded('ar')`);
    const x = await page.locator('.bk-tile').evaluateAll((e) => e.map((b) => b.getBoundingClientRect().left));
    expect(x[0]).toBeGreaterThan(x[1]);
    await expect(page.locator('#bk-i-0')).toHaveAttribute('aria-label', 'مقارنة الدراجات');
    await tile(page, 'Hybrid').click();
    await page.locator('#reg-qty-inc').click();
    await expect(line(page, 0).locator('.rd-chg')).toHaveText('تغيير');
  });
});

// The check of the riders step after it was built (25 Dec 2026): what one rider typed never reaches another's booking, and the step is never empty.
test.describe('@customer:reserve the riders step, whose answers they are', () => {
  test('a child named on a circuit night is not the account holder on a ride that asks no name', async ({ page }) => {
    const pm = { ...night('pm1'), session_date: '2026-12-30', day: 'Wednesday', event_kind: 'community', ride_kind: 'petromin', bike_slots: '{"_time":"20:00 - 22:00","_total":40}' };
    const all = [night(N1), night(N2), pm];
    await open(page, { fx: { sessions: all, 'rpc:list_sessions': all } });
    await page.locator('#rd-c-0').click();
    await page.fill('#reg-rider-name-0', 'Lina Example');
    await page.fill('#reg-height-0', '130');
    await expect(tile(page, 'Kids')).toHaveAttribute('aria-checked', 'true');
    await page.evaluate(`S.selEvent='community';S.selSession='pm1';renderRegister()`);
    expect(await state(page)).toEqual([['Spec Rider'], ['165'], [null]]);
    // the account holder's own answers stay with them
    await page.evaluate(`S.selEvent='jcc';S.selSession='${N1}';setBikeType(0,'Road');S.regBikeHeights[0]='170';S.selEvent='community';S.selSession='pm1';renderRegister()`);
    expect(await state(page)).toEqual([['Spec Rider'], ['170'], ['Road']]);
  });

  test('another account on the same phone starts with an empty form', async ({ page }) => {
    await open(page);
    await tile(page, 'Road').click();
    await page.locator('#reg-qty-inc').click();
    await page.fill('#reg-rider-name-1', 'Friend Two');
    await page.fill('#reg-height-1', '180');
    await page.evaluate(`S.loggedIn={...S.loggedIn,id:'c2',name:'Other Holder',height:172};setSession(S.loggedIn);renderRegister()`);
    expect(await state(page)).toEqual([['Other Holder'], ['172'], [null]]);
    await expect(page.locator('#tab-register')).not.toContainText('Friend Two');
  });

  test('a change left unsaved leaves nobody taken off when the booking is opened again', async ({ page }) => {
    const rows = [row('r1', 'Spec Rider', N1, { status: 'waiting', paid: false, queue_num: 4 }), row('r2', 'Friend Two', N1, { status: 'waiting', paid: false, queue_num: 5 })];
    await open(page, { rows });
    await line(page, 1).locator('.rd-x').click();
    expect(await page.evaluate('S.regQty')).toBe(1);
    await page.evaluate(`S.selSession=null;S.regStep=1;renderRegister();S.selSession='${N1}';S.regStep=2;renderRegister()`);
    await expect(page.locator('.rd-line .rd-x')).toHaveCount(2);
  });

  test('the riders step says it could not load, with Try again, and is drawn once it can', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __riderPartsNow: boolean }).__riderPartsNow = false; });
    let down = true;
    await page.route('**/rider-parts/riders.js*', (r) => (down ? r.abort() : r.continue()));
    await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
    const all = [night(N1), night(N2)];
    await stubSupabase(page, { sessions: all, 'rpc:list_sessions': all, queue_entries: [] });
    await loginCustomer(page, { height: 165 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.selEvent='jcc';S.selSession='${N1}';S.regStep=2;setCustTab('register')`);
    const err = page.locator('#tab-register .es-err');
    await expect(err).toBeVisible();
    await expect(page.locator('#tab-register .rd-wait')).toHaveCount(0);
    down = false;
    await err.locator('button').click();
    await expect(page.locator('#reg-type-wrap-0')).toBeVisible();
    await expect(err).toHaveCount(0);
  });

  test('a seat booked before the saved riders are read empties nothing that is saved', async ({ page }) => {
    await open(page);
    let go: () => void = () => {};
    const held = new Promise<void>((r) => { go = r; });
    const saved: Record<string, unknown>[] = [];
    await page.route('**/rpc/customer_riders_list*', async (r) => { await held; await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'u1', name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' }]) }); });
    await page.route('**/rpc/customer_rider_save*', (r) => { saved.push(r.request().postDataJSON().p_rider); return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};S._svr=null;renderRegister();void _svrKeep([{name:'Pal Two',height:null,typePreference:'None'}])`);
    await page.waitForTimeout(150);
    expect(saved).toEqual([]);
    go();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({ name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' });
  });
});
