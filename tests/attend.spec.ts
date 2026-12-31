import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, rateGateOn, waitForSb, type Fixtures } from './helpers/supabase';

// Coming, not coming, moved, called off (the owner's picks of 2026-12-25). A party frees the places of the riders who cannot
// come and keeps the others; Move to another night stands above the red button; Home's card asks as the ticket does; a circuit
// night asks when the rider will come; "On tonight" by the time; a change of a booked ride in one pop-up; Book again. Staff:
// why a ride is called off, who has not read a change, arrivals by the half hour, and a no-show list that waits for the time a
// rider gave. One fixed evening, invented names, everything stubbed.

const NOW = '2026-12-27T18:15:00+03:00', T = '2026-12-27', N2 = '2026-12-29', SAT = '2027-01-02', SAT2 = '2027-01-09';
const ses = (id: string, day: string, o: Record<string, unknown> = {}) => ({ id, day, session_date: id, capacity: 20, status: 'open', created_at: 1, ride_status: null, bike_slots: '{"_time":"21:00 - 23:00","_collect":"20:15","_total":20}', ...o });
const sat = (id: string, o: Record<string, unknown> = {}) => ses(id, 'Saturday', { event_kind: 'community', ride_kind: 'saturday', paid_ride: false, needs_approval: true, hide_queue: false, bike_slots: '{"_time":"06:00 - 06:30","_total":40}', ...o });
const sessions = (tonight: Record<string, unknown> = {}) => [ses(T, 'Sunday', tonight), ses(N2, 'Tuesday'), sat(SAT), sat(SAT2)];
type Row = Record<string, unknown> & { id: string; status: string };
const row = (id: string, n: number, name: string, o: Record<string, unknown> = {}): Row => ({
  id, session_id: T, session_date: T, session_day: 'Sunday', customer_id: 'c1', name, queue_num: n, status: 'waiting', paid: false, price: 57.5, type_preference: 'Road', height: 170,
  registered_at: '2026-12-20T10:00:00Z', created_at: n, waiver_version: 'v1', approval: null, coming_at: null, come_time: null, ...o });
const party = (o: Record<string, unknown> = {}) => [row('q1', 4, 'Sara Test', o), row('q2', 5, 'Omar Test', o), row('q3', 6, 'Lina Test', o)];
const satRow = (o: Record<string, unknown> = {}) => row('s1', 9, 'Sara Test', { session_id: SAT, session_date: SAT, session_day: 'Saturday', price: 0, approval: 'approved', ...o });
const json = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });

type Sent = { fn: string; body: Record<string, unknown> };
async function rider(page: Page, rows: Row[], o: { fx?: Fixtures; tab?: string | null; lang?: string; ses?: Record<string, unknown>[]; gate?: boolean; refuse?: string } = {}) {
  const sent: Sent[] = [];
  await page.clock.setFixedTime(new Date(NOW));
  if (o.lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang);
  await stubSupabase(page, { sessions: o.ses || sessions(), customers: [], queue_entries: rows, bikes: [], 'rpc:my_bookings': rows, 'rpc:community_member': true, 'rpc:customer_session_news': { ok: true, rows: [] }, 'rpc:customer_session_news_seen': { ok: true }, ...o.fx });
  if (o.gate) await rateGateOn(page);
  // the rider's own writes: the fixture's rows change, so the read after them sees it
  await page.route('**/rest/v1/rpc/customer_booking_update*', async (r) => {
    const b = r.request().postDataJSON() as { p_entry_id: string; p_patch: Record<string, unknown> };
    sent.push({ fn: 'update', body: { id: b.p_entry_id, ...b.p_patch } });
    if (o.refuse) return r.fulfill({ ...json({ code: 'P0001', message: o.refuse }), status: 400 });
    const x = rows.find((y) => y.id === b.p_entry_id);
    if (x) { Object.assign(x, b.p_patch); if (b.p_patch.status === 'cancelled') Object.assign(x, { cancelled_by: 'customer', cancelled_at: new Date(NOW).toISOString() }); }
    await r.fulfill(json(true));
  });
  await page.route('**/rest/v1/rpc/booking_come_time*', async (r) => {
    const b = r.request().postDataJSON() as { p_entry_id: string; p_time: string };
    sent.push({ fn: 'time', body: { id: b.p_entry_id, time: b.p_time } });
    if (o.refuse) return r.fulfill(json({ ok: false, error: o.refuse }));
    rows.forEach((x) => { if (x.session_id === T && x.status === 'waiting') Object.assign(x, { come_time: b.p_time, coming_at: '2026-12-27T15:15:00Z' }); });
    await r.fulfill(json({ ok: true, come_time: b.p_time, coming_at: '2026-12-27T15:15:00Z' }));
  });
  page.on('request', (r) => { const m = r.url().match(/rpc\/(customer_session_news_seen|booking_coming)/); if (m && r.method() === 'POST') sent.push({ fn: m[1], body: r.postDataJSON() as Record<string, unknown> }); });
  await loginCustomer(page, { id: 'c1', name: 'Sara Test', gender: 'female' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
  if (o.tab !== null) await page.evaluate(`setCustTab('${o.tab || 'myrides'}')`);
  return sent;
}
const box = (page: Page) => page.locator('#confirm-modal [role="dialog"]');
const dlg = (page: Page) => page.locator('#cancel-reason-modal [role="dialog"]');
const tk = (page: Page) => page.locator('#tab-myrides .ticket-card').first();
const stc = (page: Page) => page.locator('#tab-myrides .ticket-card .stc-row');
const tick = (page: Page, name: string) => page.locator('.cr-who label:visible', { hasText: name });
const cantCome = (page: Page) => stc(page).locator('button', { hasText: 'Can’t come' }).click();

test.describe('@customer:bookings who of a party is not coming', () => {
  test('nothing is ticked, Everyone is last, and only the ticked place is freed; the others keep theirs', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await cantCome(page);
    await expect(box(page).locator('.cr-who label')).toHaveText(['Sara Test', 'Omar Test', 'Lina Test', 'Everyone']);
    await expect(box(page).locator('.cr-who input:checked')).toHaveCount(0);
    await expect(box(page).locator('.cr-acts button')).toHaveText(['Move to another date', 'Cancel booking', 'Keep booking']); // one name for the move (the owner's pick 47, 2026-12-30)
    for (const b of await box(page).locator('.cr-who label, .cr-acts button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await box(page).locator('.cr-go').click(); // nobody ticked: said, nothing sent
    await expect(box(page).locator('.cr-err')).not.toBeEmpty();
    expect(sent).toEqual([]);
    await tick(page, 'Omar Test').click();
    await expect(box(page).locator('.cr-err')).toBeEmpty();
    await expect(box(page).locator('.cr-go')).toHaveText('Free 1 place');
    await box(page).locator('.cr-go').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body).toMatchObject({ id: 'q2', status: 'cancelled', cancel_reason: 'cant_come' });
    await expect(box(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(`getQueue().filter(e=>e.status==='waiting').map(e=>[e.id,e.queueNum,Number(e.price)])`)).toEqual([['q1', 4, 57.5], ['q3', 6, 57.5]]);
    await expect(page.locator('.toast')).toHaveCount(0); // the booking itself still stands
    await expect(tk(page)).toContainText('Lina Test');
    expect(sent).toHaveLength(1);
  });

  test('Everyone ticks and clears all; a double tap on the red button sends each place once', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await cantCome(page);
    await tick(page, 'Everyone').click();
    await expect(box(page).locator('.cr-who input:checked')).toHaveCount(4);
    await expect(box(page).locator('.cr-go')).toHaveText('Cancel booking');
    await tick(page, 'Lina Test').click();
    await expect(box(page).locator('.cr-who input:checked')).toHaveCount(2);
    await expect(box(page).locator('.cr-go')).toHaveText('Free 2 places');
    await tick(page, 'Everyone').click();
    await box(page).locator('.cr-go').dblclick();
    await expect.poll(() => rows.filter((r) => r.status === 'cancelled').length).toBe(3);
    await expect(stc(page)).toHaveCount(0);
    expect(sent.map((x) => x.body.id).sort()).toEqual(['q1', 'q2', 'q3']);
  });

  test('the account holder drops out: numbers, the code, the ticket and Home stay with the riders who come', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await cantCome(page);
    await tick(page, 'Sara Test').click();
    await box(page).locator('.cr-go').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body.id).toBe('q1');
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card')).toHaveCount(1);
    await expect(tk(page)).toContainText('Omar Test');
    await expect(tk(page)).toContainText('Lina Test');
    await expect(stc(page).locator('button')).toHaveText(['I’m coming', 'Can’t come']); // the two who are left are still asked
    expect(await page.evaluate(`getQueue().filter(e=>e.status==='waiting').map(e=>e.queueNum)`)).toEqual([5, 6]);
    await page.evaluate(`goLanding()`);
    await expect(page.locator('.land-today')).toContainText('9 PM');
    await expect(page.locator('.land-today .stc-row button')).toHaveText(['I’m coming', 'Can’t come']);
    // the box now names the two who are left
    await page.locator('.land-today .stc-no').click();
    await expect(box(page).locator('.cr-who label')).toHaveText(['Omar Test', 'Lina Test', 'Everyone']);
  });

  test('an address opened while the app loads is let go once a page is chosen by hand: Home stays Home', async ({ page }) => {
    await rider(page, party(), { tab: null });
    expect(await page.evaluate(`(async()=>{sessionStorage.setItem(_TABLINK_KEY,'myrides');setCustTab('myrides');goLanding();await loadData();await new Promise(r=>setTimeout(r,1500));return [S.view,sessionStorage.getItem(_TABLINK_KEY)];})()`)).toEqual(['landing', null]);
    await expect(page.locator('.land-today .stc-no')).toBeVisible();
  });

  test('the waiver after the account holder drops out: signed riders are not asked again, an unsigned one is, for those who come', async ({ page }) => {
    const rows = party();
    rows[0].waiver_version = null; // a desk booking: only the account holder had not signed
    await rider(page, rows, { gate: true, tab: null });
    expect(await page.evaluate(`_pendingWaiver()`)).toBe(T);
    Object.assign(rows[0], { status: 'cancelled', cancelled_by: 'customer', cancel_reason: 'cant_come' });
    await page.evaluate(`loadData()`);
    expect(await page.evaluate(`_pendingWaiver()`)).toBeNull();
    // the other way round: the holder had signed and left, a rider who comes has not
    rows[0].waiver_version = 'v1'; rows[1].waiver_version = null;
    await page.evaluate(`loadData()`);
    expect(await page.evaluate(`_pendingWaiver()`)).toBe(T);
    await page.evaluate(`S._wg=null;_forceWaiverPrompt()`);
    await expect(page.locator('#waiver-gate .wg-riders li')).toHaveText([/Omar Test/, /Lina Test/]);
  });

  test('after the ride a rider who dropped out is not asked to rate it; the ones who rode are', async ({ page }) => {
    const past = { session_id: '2026-12-22', session_date: '2026-12-22', session_day: 'Tuesday', done_at: '2026-12-22T20:00:00Z', checked_in_at: '2026-12-22T17:30:00Z' };
    const rows = [row('p1', 1, 'Sara Test', { ...past, status: 'cancelled', cancelled_by: 'customer', cancel_reason: 'cant_come', done_at: null, checked_in_at: null }), row('p2', 2, 'Omar Test', { ...past, status: 'done' })];
    await rider(page, rows, { ses: [ses('2026-12-22', 'Tuesday', { status: 'closed' }), ...sessions()], gate: true, tab: null });
    expect(await page.evaluate(`_pendingRatingId()`)).toBe('p2');
    rows[1].status = 'cancelled';
    await page.evaluate(`loadData()`);
    await expect.poll(() => page.evaluate(`_pendingRatingId()||''`)).toBe('');
  });

  test('a refusal says so and keeps the place; without a signal nothing is sent and the box stays', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows, { refuse: 'not_allowed' });
    await cantCome(page);
    await tick(page, 'Omar Test').click();
    await page.context().setOffline(true);
    await box(page).locator('.cr-go').click();
    await expect(box(page).locator('.cr-err')).not.toBeEmpty();
    expect(sent).toEqual([]);
    await page.context().setOffline(false);
    await box(page).locator('.cr-go').click();
    await expect.poll(() => sent.length).toBe(1);
    await expect.poll(() => page.evaluate(`getQueue().filter(e=>e.status==='waiting').length`)).toBe(3);
    expect(rows.every((r) => r.status === 'waiting')).toBe(true);
  });

  test('the Saturday ride keeps the whole-booking box, with no move', async ({ page }) => {
    await page.clock.setFixedTime(new Date(NOW));
    await rider(page, [satRow(), satRow({ id: 's2', queue_num: 10, name: 'Omar Test' })]);
    await page.evaluate(`_stcNo('s1')`);
    await expect(box(page).locator('#dlgt-confirm')).toHaveText('Not coming?');
    await expect(box(page).locator('.cr-who, .cr-mv')).toHaveCount(0);
    await expect(box(page).locator('.chrome-dbody')).toContainText('all 2 riders');
  });
});

test.describe('@customer:bookings Move to another night, and the wrong date', () => {
  test('the list of nights opens over the box with none chosen, for the ticked riders; closing it comes back to the box', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await cantCome(page);
    await box(page).locator('.cr-mv').click(); // nobody ticked
    await expect(box(page).locator('.cr-err')).not.toBeEmpty();
    await tick(page, 'Omar Test').click();
    await tick(page, 'Lina Test').click();
    await box(page).locator('.cr-mv').click();
    const mv = page.locator('#reschedule-modal');
    await expect(mv).toContainText('Omar Test');
    await expect(mv).not.toContainText('Sara Test');
    await expect(mv.locator('.dk-rs-opt')).toHaveCount(1); // the other circuit night; never the Saturday ride
    await expect(mv.locator('input:checked')).toHaveCount(0);
    await expect(box(page)).not.toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box(page)).toBeVisible();
    await expect(box(page).locator('.cr-who input:checked')).toHaveCount(2); // as it was
    expect(sent).toEqual([]);
  });

  test('only the ticked riders move', async ({ page }) => {
    const rows = party();
    const moved: string[] = [];
    await rider(page, rows);
    page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes(N2) === false && (r.postData() || '').includes(N2)) moved.push(r.postData()!); });
    await cantCome(page);
    await tick(page, 'Omar Test').click();
    await box(page).locator('.cr-mv').click();
    await page.locator('#reschedule-modal .dk-rs-opt').click();
    await expect.poll(() => moved.length).toBeGreaterThan(0);
    const all = moved.join(' ');
    expect(all).toContain('q2');
    expect(all).not.toContain('"q1"');
    expect(all).not.toContain('"q3"');
    await expect(box(page)).toHaveCount(0); // the box does not come back after a move
  });

  test('the Cancel dialog asks who too, with the dates to move to first; the reasons come after Cancel', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await page.evaluate(`showCancelReasonModal('q1','')`);
    await expect(dlg(page).locator('.cr-who label')).toHaveText(['Sara Test', 'Omar Test', 'Lina Test', 'Everyone']);
    // since 2026-12-30 (the owner's pick 46) the dialog opens on the dates to move to and Cancel under them; the reasons come
    // after Cancel, and the move's own button under the reasons (with its lead on "wrong date", 2026-12-25) went with it
    await expect(dlg(page).locator('#cr-mvt')).toHaveText('Move to another date');
    await expect(dlg(page).locator('#cr-mvl .dk-rs-opt')).toHaveCount(1); // the other circuit night; never the Saturday ride
    await expect(dlg(page).locator('.cancel-reason-opt')).toHaveCount(0);
    await dlg(page).locator('#cr-mvl .dk-rs-opt').click(); // nobody ticked: who is asked before anything moves
    await expect(dlg(page).locator('.cr-err').last()).not.toBeEmpty();
    expect(sent).toEqual([]);
    await dlg(page).locator('.cr-go').click();
    await expect(dlg(page).locator('.cancel-reason-opt').first()).toBeVisible();
    await expect(dlg(page).locator('.cr-mv')).toHaveCount(0);
    await dlg(page).locator('.cancel-reason-opt').nth(0).click();
    await dlg(page).locator('.cr-go').click();
    await expect(dlg(page).locator('.cr-err').last()).not.toBeEmpty(); // who is asked before anything is sent
    expect(sent).toEqual([]);
    await tick(page, 'Lina Test').click();
    await dlg(page).locator('.cr-go').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body.id).toBe('q3');
  });

  test('the phone\'s Back closes the list of nights, then the box, and never cancels; a reload in the middle keeps the booking', async ({ page }) => {
    const rows = party(), sent = await rider(page, rows);
    await cantCome(page);
    await tick(page, 'Omar Test').click();
    await box(page).locator('.cr-mv').click();
    await expect(page.locator('#reschedule-modal .dk-rs-opt').first()).toBeVisible();
    await page.goBack();
    await expect(page.locator('#reschedule-modal .dk-rs-opt')).toHaveCount(0);
    await expect(box(page).locator('.cr-who')).toBeVisible();
    await page.goBack();
    await expect(box(page)).toHaveCount(0);
    await cantCome(page);
    await tick(page, 'Omar Test').click();
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
    expect(await page.evaluate(`getQueue().filter(e=>e.status==='waiting').length`)).toBe(3);
    expect(sent).toEqual([]);
  });

  test('no other night open: no Move button', async ({ page }) => {
    await rider(page, party(), { ses: [ses(T, 'Sunday'), sat(SAT)] });
    await cantCome(page);
    await expect(box(page).locator('.cr-who')).toBeVisible();
    await expect(box(page).locator('.cr-mv')).toHaveCount(0);
  });
});

test.describe('@customer:bookings "I\'m coming" on Home, and the time the rider will come', () => {
  test('Home\'s card asks; the chip after a yes opens the choice again and takes a time', async ({ page }) => {
    const rows = party();
    const sent = await rider(page, rows, { tab: null, fx: { 'rpc:booking_coming': { ok: true, coming_at: '2026-12-27T15:15:00Z', n: 3 } } });
    const card = page.locator('.land-today');
    await expect(card.locator('.stc-row button')).toHaveText(['I’m coming', 'Can’t come']);
    await card.locator('.stc-yes').click();
    await expect(card.locator('.stc-ok')).toHaveText('Coming');
    expect(sent.filter((x) => x.fn === 'booking_coming')).toHaveLength(1);
    await card.locator('.stc-ok').click();
    await expect(box(page).locator('#dlgt-come')).toHaveText('When will you come?');
    await expect(box(page).locator('.come-t button')).toHaveText(['8:15 PM', '8:45 PM', '9:15 PM', '9:45 PM']);
    await expect(box(page).locator('.come-t [aria-pressed="true"]')).toHaveCount(0);
    await box(page).locator('.come-t button', { hasText: '8:45 PM' }).dblclick();
    await expect(card.locator('.stc-ok')).toHaveText('Coming at 8:45 PM');
    expect(sent.filter((x) => x.fn === 'time')).toEqual([{ fn: 'time', body: { id: 'q1', time: '20:45' } }]);
    await card.locator('.stc-ok').click();
    await expect(box(page).locator('.come-t [aria-pressed="true"]')).toHaveText('8:45 PM');
    await box(page).locator('.come-no').click(); // from the chip on to Can't come
    await expect(box(page).locator('.cr-who')).toBeVisible();
  });

  test('a rider added after the yes, too late to be asked alone, leaves the chip and its way to Can\'t come', async ({ page }) => {
    const rows = [row('q1', 4, 'Sara Test', { coming_at: '2026-12-27T15:05:00Z', come_time: '20:45' }), row('q2', 5, 'Omar Test', { registered_at: '2026-12-27T15:10:00Z' })];
    await page.clock.setFixedTime(new Date(NOW));
    await rider(page, rows);
    // the question opened at 17:15; Omar was added at 18:10
    await expect(stc(page).locator('.stc-ok')).toHaveText('Coming at 8:45 PM');
    await stc(page).locator('.stc-ok').click();
    await box(page).locator('.come-no').click();
    await expect(box(page).locator('.cr-who label')).toHaveText(['Sara Test', 'Omar Test', 'Everyone']);
  });

  test('a time that has passed is refused in words and changes nothing; a database without it hides the times', async ({ page }) => {
    await rider(page, party({ coming_at: '2026-12-27T15:00:00Z' }), { refuse: 'late' });
    await stc(page).locator('.stc-ok').click();
    await box(page).locator('.come-t button').first().click();
    await expect(page.locator('.err-note, .toast.error, [role="alert"]').filter({ hasText: /\S/ }).first()).toBeVisible();
    await expect(stc(page).locator('.stc-ok')).toHaveText('Coming');
    await page.unroute('**/rest/v1/rpc/booking_come_time*');
    await page.route('**/rest/v1/rpc/booking_come_time*', (r) => r.fulfill({ ...json({ code: 'PGRST202', message: 'Could not find the function public.booking_come_time in the schema cache' }), status: 404 }));
    await page.evaluate(`closeConfirm();_comePick('q1','20:45')`);
    await expect.poll(() => page.evaluate(`!!S._comeOff`)).toBe(true);
    await page.evaluate(`_stcOpen('q1')`);
    await expect(box(page).locator('.come-t')).toHaveCount(0);
    await expect(box(page).locator('.cr-acts button')).toHaveText(['I’m coming', 'Can’t come']);
  });

  test('You\'re booked asks once in one row, and the ticket carries the answer', async ({ page }) => {
    const sent = await rider(page, party());
    await page.evaluate(`S.selSession='${T}';S.selEvent='jcc';S.lastTickets=getQueue().filter(e=>e.sessionId==='${T}');setCustTab('register');renderRegister()`);
    const r = page.locator('#bk-come');
    await expect(r.locator('button')).toHaveText(['8:15 PM', '8:45 PM', '9:15 PM', '9:45 PM']);
    const h = (await r.boundingBox())!.height;
    await r.locator('button', { hasText: '9:15 PM' }).click();
    await expect(r.locator('[aria-pressed="true"]')).toHaveText('9:15 PM');
    expect((await r.boundingBox())!.height).toBe(h); // nothing moves
    expect(sent.filter((x) => x.fn === 'time')).toHaveLength(1);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(stc(page).locator('.stc-ok')).toHaveText('Coming at 9:15 PM');
  });

  test('a waitlisted booking is never asked, on Home or on You\'re booked', async ({ page }) => {
    await rider(page, party({ status: 'waitlist' }), { tab: null });
    await expect(page.locator('.stc-row')).toHaveCount(0);
    await page.evaluate(`S.selSession='${T}';S.selEvent='jcc';S.lastTickets=getQueue().filter(e=>e.sessionId==='${T}');setCustTab('register');renderRegister()`);
    await expect(page.locator('#bk-come')).toHaveCount(0);
  });
});

test.describe('@customer:bookings "On tonight"', () => {
  test('beside the time on the ticket and on Home; "On today" before 17:00, nothing without it', async ({ page }) => {
    await rider(page, party(), { ses: sessions({ ride_status: 'on' }) });
    await expect(tk(page).locator('.tk-rs-on')).toHaveText('On tonight');
    await page.evaluate(`goLanding()`);
    await expect(page.locator('.land-today .tk-rs-on')).toHaveText('On tonight');
    const txt = (o: string) => page.evaluate(`_rsTxt({..._sessGet('${T}'),...${o}})`);
    expect(await txt(`{bike_slots:'{"_time":"16:00 - 19:00"}'}`)).toBe('On today');
    expect(await txt(`{session_date:'${N2}'}`)).toBe('On as planned');
    expect(await txt(`{session_date:'2026-12-20'}`)).toBe('');
    expect(await txt(`{ride_status:null}`)).toBe('');
    await page.evaluate(`S.sessions.find(s=>s.id==='${T}').ride_status=null;renderLandingAvail()`);
    await expect(page.locator('.land-today .tk-rs')).toHaveCount(0);
  });
});

test('@customer:members the Community card says On as planned too', async ({ page }) => {
  const feed = { ok: true, today: '2026-12-27', me: { kind: 'first', levels: [1], target: 1, chosen: false, n: 0, ends_on: '2026-12-31', sats: 4 }, club: null, goals: [], numbers: null, post: null, announce: [], volunteer: null, birthday: false, awarded: [], year: null };
  await rider(page, [satRow()], { tab: 'members', fx: { 'rpc:hub_feed': feed }, ses: [ses(T, 'Sunday'), sat(SAT, { ride_status: 'on' }), sat(SAT2)] });
  await expect(page.locator('#hub-body .hub-rs-on').first()).toHaveText('On as planned');
});

test.describe('@customer:bookings what changed on a booked ride', () => {
  const chg = { session_id: T, was: { time: '20:00 - 22:00' }, now: { time: '21:00 - 23:00' }, off: false, again: false, at: '2026-12-27T10:00:00Z' };
  const off = { session_id: SAT, was: {}, now: { status: 'cancelled' }, off: true, again: false, reason: 'wind', at: '2026-12-27T11:00:00Z' };
  const news = (...rows: unknown[]) => ({ 'rpc:customer_session_news': { ok: true, rows } });
  const pop = (page: Page) => page.locator('.nw-dlg');

  test('only what changed, old beside new; Got it reads it once and it does not come back in this visit', async ({ page }) => {
    const sent = await rider(page, party(), { fx: news(chg), tab: null });
    await expect(pop(page).locator('#dlgt-news')).toHaveText('Your ride has changed');
    await expect(pop(page).locator('.nw-r')).toHaveCount(1);
    await expect(pop(page).locator('.nw-r')).toContainText('9 PM – 11 PM');
    await expect(pop(page).locator('.nw-was')).toContainText('8 PM – 10 PM');
    await expect(pop(page).locator('.nw-tk')).toHaveText('Show my ticket');
    await pop(page).locator('.nw-ok').click();
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => sent.filter((x) => x.fn === 'customer_session_news_seen').length).toBe(1);
    await page.evaluate(`S._newsAt=0;_newsAsk()`);
    await page.waitForTimeout(1500);
    await expect(pop(page)).toHaveCount(0);
  });

  test('called off: the reason and the next open date of the same ride; two rides share one pop-up', async ({ page }) => {
    await rider(page, [satRow()], { fx: news(off), tab: null, ses: [ses(T, 'Sunday'), ses(N2, 'Tuesday'), sat(SAT, { ride_status: 'cancelled' }), sat(SAT2)] });
    await expect(pop(page).locator('.nw-why')).toHaveText('Strong wind');
    await expect(pop(page).locator('.nw-nx')).toContainText('9 Jan');
    await expect(pop(page).locator('.nw-tk')).toHaveCount(0);
    await page.evaluate(`S._news={cid:'c1',rows:[${JSON.stringify(off)},${JSON.stringify(chg)}]};_newsOpen()`);
    await expect(pop(page).locator('.nw-b')).toHaveCount(2);
    await page.evaluate(`S._news={cid:'c1',rows:[${JSON.stringify({ ...off, reason: 'other' })}]};_newsOpen()`);
    await expect(pop(page).locator('.nw-why')).toHaveCount(0); // Other says nothing to a rider
  });

  test('the cross leaves it for the next visit; it waits while another box is open; without the function nothing is said', async ({ page }) => {
    const sent = await rider(page, party(), { fx: news(chg), tab: null });
    await expect(pop(page)).toBeVisible();
    await pop(page).locator('.x-close').click();
    await expect(pop(page)).toHaveCount(0);
    expect(sent.filter((x) => x.fn === 'customer_session_news_seen')).toHaveLength(0);
    await page.evaluate(`_stcNo('q1');S._newsAt=0;_newsAsk()`);
    await page.waitForTimeout(1500);
    await expect(box(page).locator('.cr-who')).toBeVisible();
    await page.evaluate(`closeConfirm()`);
    await expect(pop(page)).toBeVisible({ timeout: 15000 });
  });

  test('a ride called off, read, and on again says so', async ({ page }) => {
    const on = { session_id: T, was: { status: 'cancelled' }, now: { status: 'normal' }, off: false, again: false, reason: null, at: '2026-12-27T12:00:00Z' };
    const sent = await rider(page, party(), { fx: news(on), tab: null });
    await expect(pop(page).locator('#dlgt-news')).toHaveText('On as planned');
    await pop(page).locator('.nw-ok').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'customer_session_news_seen').length).toBe(1);
  });

  test('a change that came while the pop-up stood open is not read by its Got it: it comes next', async ({ page }) => {
    const rows = [chg] as Record<string, unknown>[];
    const sent = await rider(page, party(), { fx: news(chg), tab: null });
    await expect(pop(page)).toBeVisible();
    rows[0] = { ...chg, now: { time: '22:00 - 23:30' }, at: '2026-12-27T15:00:00Z' };
    await page.route('**/rest/v1/rpc/customer_session_news', (r) => r.fulfill(json({ ok: true, rows })));
    await page.evaluate(`S._newsAt=0;_newsAsk()`); // the phone comes back on screen, the box still up
    await expect.poll(() => page.evaluate(`S._news&&S._news.rows[0]&&S._news.rows[0].at`)).toBe('2026-12-27T15:00:00Z');
    await expect(pop(page)).toContainText('9 PM – 11 PM');
    await pop(page).locator('.nw-ok').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'customer_session_news_seen').map((x) => x.body.p_at)).toEqual(['2026-12-27T10:00:00Z']);
    await expect(pop(page)).toContainText('10 PM – 11:30 PM', { timeout: 15000 });
  });

  test('Arabic: the change, the party and the chip are in the page\'s language', async ({ page }) => {
    await rider(page, party(), { fx: news(chg), tab: null, lang: 'ar', ses: sessions({ ride_status: 'on' }) });
    await expect(pop(page).locator('#dlgt-news')).toHaveText(/[\u0600-\u06ff]/);
    await expect(pop(page)).not.toContainText(/[A-Za-z]{3,}/);
    await pop(page).locator('.nw-ok').click();
    await page.evaluate(`setCustTab('myrides')`);
    await expect(tk(page).locator('.tk-rs-on')).toHaveText(/[\u0600-\u06ff]/);
    await stc(page).locator('.stc-no').click();
    await expect(box(page).locator('.cr-who label').last()).toHaveText(/[\u0600-\u06ff]/);
    await expect(box(page).locator('.cr-mv')).toHaveText(/[\u0600-\u06ff]/);
    await expect(box(page)).toHaveCSS('direction', 'rtl');
  });
});

test.describe('@customer:bookings Book again', () => {
  const gone = (o: Record<string, unknown> = {}) => party({ status: 'cancelled', cancelled_by: 'customer', cancel_reason: 'cant_come', cancelled_at: '2026-12-27T12:00:00Z', ...o });
  test('the rider\'s own cancel is taken back, rider by rider, once', async ({ page }) => {
    const rows = gone(), sent = await rider(page, rows);
    const b = page.locator('.mr-cx-back');
    await expect(b).toHaveText('Book again');
    await b.dblclick();
    await expect.poll(() => rows.filter((r) => r.status === 'waiting').length).toBe(3);
    await expect(tk(page)).toContainText('Omar Test');
    await expect(page.locator('.mr-cx-back')).toHaveCount(0);
    expect(sent.filter((x) => x.fn === 'update').map((x) => x.body.id)).toEqual(['q1', 'q2', 'q3']);
  });
  test('never on one staff cancelled, one money was paid on, or a ride that is off', async ({ page }) => {
    const rows = gone({ cancelled_by: 'staff' });
    await rider(page, rows);
    await expect(page.locator('.mr-cx-back')).toHaveCount(0);
    const can = (e: string, s = '{}') => page.evaluate(`_cxCan(getQueue().filter(e=>e.sessionId==='${T}').map(e=>({...e,cancelledBy:'customer',...${e}})),{..._sessGet('${T}'),...${s}})`);
    expect(await can('{}')).toBe(true);
    expect(await can('{walletPaid:10}')).toBe(false);
    expect(await can('{paid:true}')).toBe(false);
    expect(await can('{}', `{ride_status:'cancelled'}`)).toBe(false);
    expect(await can('{}', `{status:'closed'}`)).toBe(false);
  });
});

test.describe('@staff:bookings coming, moved and called off at the desk', () => {
  const five = () => [1, 2, 3, 4, 5].map((n) => row('b' + n, n, ['Amal', 'Badr', 'Cala', 'Dana', 'Eid'][n - 1] + ' Test', { customer_id: 'k' + n, phone: `05500000${n}0`, come_time: [null, '20:15', '20:45', '21:45', null][n - 1], coming_at: n > 1 && n < 5 ? '2026-12-27T14:00:00Z' : null }));
  async function desk(page: Page, at = NOW, fx: Fixtures = {}, tonight: Record<string, unknown> = {}) {
    await page.clock.setFixedTime(new Date(at));
    await page.setViewportSize({ width: 1440, height: 1000 });
    const rows = five();
    await stubSupabase(page, { sessions: sessions({ off_reason: null, ...tonight }), bikes: [], staff_options: [], customers: rows.map((r) => ({ id: r.customer_id, name: r.name, phone: r.phone })), queue_entries: rows, ...fx });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${T}';renderStaffQueue()`);
  }

  test('arrivals by the half hour with how many gave no time, and the order by that time', async ({ page }) => {
    await desk(page);
    await expect(page.locator('.come-line .come-n')).toHaveText([/8 PM\s*1/, /8:30 PM\s*1/, /9:30 PM\s*1/, /2$/]);
    await expect(page.locator('#tab-queue tr[data-id="b3"] .stc-mk-t')).toHaveText('8:45 PM');
    await page.evaluate(`S.queueSort='come';renderStaffQueue()`);
    expect(await page.evaluate(`!!document.querySelector('.come-line')`)).toBe(true);
  });

  test('the no-show list waits for a rider\'s own time and 15 minutes more', async ({ page }) => {
    await desk(page, '2026-12-27T21:20:00+03:00');
    // 21:20: b1 and b5 gave no time, b2 (20:15) and b3 (20:45) are over it; b4 said 21:45
    expect(await page.evaluate(`_nsrRows('${T}').map(e=>e.id)`)).toEqual(['b1', 'b2', 'b3', 'b5']);
    await page.clock.setFixedTime(new Date('2026-12-27T21:59:00+03:00'));
    expect(await page.evaluate(`_nsrRows('${T}').map(e=>e.id).includes('b4')`)).toBe(false);
    await page.clock.setFixedTime(new Date('2026-12-27T22:00:00+03:00'));
    expect(await page.evaluate(`_nsrRows('${T}').map(e=>e.id).includes('b4')`)).toBe(true);
  });

  test('Not seen: N counts accounts and lists only those riders with a WhatsApp message in either language', async ({ page }) => {
    await desk(page, NOW, { 'rpc:staff_session_news_left': { ok: true, rows: [{ session_id: T, n: 2, booking_ids: ['b1', 'b3'] }] } });
    const b = page.locator('#tab-queue .nl-open');
    await expect(b).toHaveText(/Not seen: 2/);
    await b.click();
    const d = page.locator('.nl-dlg');
    await expect(d.locator('.nl-list li b')).toHaveText(['Amal Test', 'Cala Test']);
    const href = async () => decodeURIComponent((await d.locator('.nl-list a').first().getAttribute('href'))!);
    expect(await href()).toMatch(/^https:\/\/wa\.me\/966550000010\?text=.*9 PM/);
    await d.locator('[lang="ar"]').click();
    expect(await href()).toMatch(/[\u0600-\u06ff]/);
    await d.locator('#nl-t').fill('Changed by hand');
    expect(await href()).toContain('Changed by hand');
  });

  test('a database without the news function shows no button', async ({ page }) => {
    await desk(page, NOW, { 'rpc:staff_session_news_left': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function' } } });
    await expect.poll(() => page.evaluate(`!!S._newsNoDb`)).toBe(true);
    await expect(page.locator('.nl-open')).toHaveCount(0);
  });

  test('Cancel session sends the reason, and once more without it on a database that does not take one', async ({ page }) => {
    await desk(page);
    const sent: Record<string, unknown>[] = [];
    await page.route('**/rpc/staff_cancel_session*', async (r) => {
      const b = r.request().postDataJSON() as Record<string, unknown>;
      sent.push(b);
      if ('p_off' in b) return r.fulfill({ ...json({ code: 'PGRST202', message: 'Could not find the function public.staff_cancel_session in the schema cache' }), status: 404 });
      await r.fulfill(json({ ok: true, cancelled: 5, refunds: [], codes: 0, credits: 0 }));
    });
    await page.evaluate(`showCancelNight('${T}')`);
    const off = page.locator('#cn-off button');
    await expect(off).toHaveText(['Strong wind', 'Dust', 'Rain', 'Heat', 'Venue closed', 'Other']);
    await expect(page.locator('#cn-off [aria-pressed="true"]')).toHaveCount(0);
    await off.nth(1).click();
    await expect(off.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#cancel-night-modal').getByRole('button', { name: /Cancel 5 booking/ }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[0]).toMatchObject({ p_id: T, p_off: 'dust' });
    expect('p_off' in sent[1]).toBe(false);
  });

  test('the code of a rider who dropped out opens the booking of those who came', async ({ page }) => {
    await desk(page);
    await page.evaluate(`S.queue=getQueue().map(e=>e.id==='b2'?{...e,customerId:'k1'}:e.id==='b1'?{...e,status:'cancelled',cancelledBy:'customer'}:e)`);
    expect(await page.evaluate(`(_scanTodayTwin(_qGet('b1'))||{}).id`)).toBe('b2');
    await page.evaluate(`S.queue=getQueue().map(e=>e.id==='b2'?{...e,status:'cancelled'}:e)`);
    expect(await page.evaluate(`!!_scanTodayTwin(_qGet('b1'))`)).toBe(false); // nobody left: the cancelled booking itself
  });

  test('Edit session offers On as planned, and the six reasons only on Called off', async ({ page }) => {
    await desk(page);
    await page.evaluate(`S.editSessRideStatus='on';S.editSessOff=''`);
    expect(await page.evaluate(`ES_RS.map(x=>t(x[1]))`)).toEqual(expect.arrayContaining(['On as planned']));
    expect(await page.evaluate(`_offRow('x','rain','_esOffSet')`)).toContain('data-off="rain"');
  });
});
