import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// Waiting for a place (the owner's picks 18, 24 and 57, 2026-12-25): "You have a place", "I would also take", "I'm here" and
// "No place opened" on the rider's side; the list everybody at the desk shares, Here first, No more places and "Hybrid, or Road" on
// the staff's.

type Row = Record<string, unknown>;
const D = '2027-01-08', NEXT = '2027-01-15';
const sess = (id: string, date: string, o: Row = {}): Row => ({ id, day: 'Friday', session_date: date, capacity: 4, status: 'open', created_at: 1, wl_closed_at: null, bike_slots: JSON.stringify({ _time: '19:00 - 21:00', Road: 2, Hybrid: 2 }), ...o });
const qe = (id: string, n: number, o: Row = {}): Row => ({
  id, name: 'Rider ' + ['One', 'Two', 'Three', 'Four', 'Five', 'Six'][n - 1], phone: '050000000' + n, customer_id: 'c1', session_id: 's1', session_day: 'Friday', session_date: D,
  type_preference: 'Hybrid', size: 'M', height: 172, queue_num: n, status: 'waitlist', waitlist_num: n, paid: false, price: 50, registered_at: '2027-01-05T10:00:00Z',
  promoted_at: null, wl_told_at: null, wl_also: null, here_at: null, here_ok: null, wa_at: null, wa_by: null, coming_at: null, ...o,
});
const other = (id: string, n: number, o: Row = {}) => qe(id, n, { customer_id: 'x' + n, status: 'waiting', waitlist_num: null, ...o });
const full = () => [other('h1', 2), other('h2', 3), other('r1', 4, { type_preference: 'Road' }), other('r2', 5, { type_preference: 'Road' })];
const state = (r: Row, o: Row = {}) => ({ id: r.id, session_id: r.session_id, status: r.status, approval: null, queue_num: r.queue_num, type_preference: r.type_preference, size: r.size, price: r.price, promoted_at: r.promoted_at, wl_told_at: r.wl_told_at, here_at: r.here_at, closed: false, offer: null, ...o });
const json = (body: unknown) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
const NOON = `${D}T12:00:00+03:00`, EVE = `${D}T18:30:00+03:00`;

type Call = { name: string; body: Row };
async function rider(page: Page, mine: Row[], o: { at?: string; others?: Row[]; sessions?: Row[]; fx?: Fixtures; rpc?: Record<string, (b: Row) => unknown>; tab?: string } = {}) {
  const calls: Call[] = [];
  await page.clock.install({ time: new Date(o.at || NOON) });
  const st = o.rpc?.customer_booking_state || (() => ({ ok: true, rows: mine.map((r) => state(r)) }));
  const rpc: Record<string, (b: Row) => unknown> = { customer_wl_told: () => ({ ok: true, n: 1 }), ...o.rpc, customer_booking_state: st };
  await stubSupabase(page, { sessions: o.sessions || [sess('s1', D), sess('s2', NEXT)], customers: [], queue_entries: [...mine, ...(o.others ?? full())], bikes: [], 'rpc:my_bookings': mine, ...o.fx });
  for (const [name, f] of Object.entries(rpc)) await page.route(`**/rest/v1/rpc/${name}*`, (r: Route) => {
    if (r.request().method() !== 'POST') return r.fallback();
    const body = (r.request().postDataJSON() || {}) as Row, a = f(body);
    calls.push({ name, body });
    return a === 'none' ? r.fulfill({ ...json({ code: 'PGRST202', message: 'Could not find the function' }), status: 404 }) : a === 'net' ? r.abort('internetdisconnected') : r.fulfill(json(a));
  });
  await loginCustomer(page, { id: 'c1', name: 'Rider One', height: 172 });
  await page.goto('/');
  await waitForSb(page);
  if (mine.length) await page.waitForFunction(`!!_qGet('${mine[0].id}')&&S.dataLoaded`);
  else await page.waitForFunction('S.dataLoaded');
  await page.evaluate(`setCustTab('${o.tab || 'myrides'}')`);
  return calls;
}
const named = (c: Call[], n: string) => c.filter((x) => x.name === n);
const dlg = (page: Page) => page.locator('#confirm-modal .wt-dlg');
const pop = async (page: Page) => { await page.clock.runFor(3000); await expect(dlg(page)).toBeVisible(); };
const PROMOTED = { status: 'waiting', promoted_at: '2027-01-08T06:00:00Z', type_preference: 'Road', price: 75 };

test.describe('@customer:bookings a place from the waitlist', () => {
  test('one pop-up says the ride, the day, the place and the bike; I’m coming is sent once and it does not come back', async ({ page }) => {
    const c = await rider(page, [qe('e1', 1, PROMOTED)]);
    await pop(page);
    await expect(dlg(page)).toContainText('You have a place');
    await expect(dlg(page)).toContainText('Friday');
    await expect(dlg(page)).toContainText('Road');
    await expect(dlg(page)).toContainText('75');
    await expect(dlg(page)).not.toContainText('#');
    await dlg(page).getByRole('button', { name: 'I’m coming' }).dblclick();
    await expect(dlg(page)).toHaveCount(0);
    expect(named(c, 'customer_wl_told').map((x) => [x.body.p_entry_ids, x.body.p_coming])).toEqual([[['e1'], true]]);
    await page.clock.runFor(5000);
    await expect(dlg(page)).toHaveCount(0);
  });

  test('a rider told on another phone, or seated from the start, is not asked', async ({ page }) => {
    await rider(page, [qe('e1', 1, { ...PROMOTED, wl_told_at: '2027-01-08T07:00:00Z' }), qe('e2', 6, { status: 'waiting', session_id: 's2', session_date: NEXT })]);
    await page.clock.runFor(5000);
    await expect(dlg(page)).toHaveCount(0);
  });

  test('Can’t come frees that rider’s place alone, at once', async ({ page }) => {
    const c = await rider(page, [qe('e1', 1, PROMOTED), qe('e6', 6)], { rpc: { customer_booking_update: () => true } });
    await pop(page);
    await expect(dlg(page)).toContainText('Rider One');
    await dlg(page).getByRole('button', { name: 'Can’t come' }).click();
    await expect.poll(() => named(c, 'customer_booking_update').length).toBe(1);
    expect(named(c, 'customer_booking_update')[0].body).toMatchObject({ p_entry_id: 'e1', p_patch: { status: 'cancelled', cancel_reason: 'cant_come' } });
    expect(named(c, 'customer_wl_told')).toHaveLength(0);
  });

  test('no signal: the pop-up stays and says so, and the next tap works', async ({ page }) => {
    let n = 0;
    await rider(page, [qe('e1', 1, PROMOTED)], { rpc: { customer_wl_told: () => (n++ ? { ok: true, n: 1 } : 'net') } });
    await pop(page);
    await dlg(page).getByRole('button', { name: 'I’m coming' }).click();
    await expect(dlg(page).locator('.wt-err')).not.toBeEmpty();
    await dlg(page).getByRole('button', { name: 'I’m coming' }).click();
    await expect(dlg(page)).toHaveCount(0);
  });

  test('an offer opens the claim page with its bike, its price and the time left', async ({ page }) => {
    const e = qe('e1', 1), tok = 'a'.repeat(32), ends = new Date(Date.parse(NOON) + 18e5).toISOString();
    await rider(page, [e], { rpc: {
      customer_booking_state: () => ({ ok: true, rows: [state(e, { offer: { token: tok, expires_at: ends, second: true, type: 'Road', size: 'M', price: 75 } })] }),
      customer_claim_get: () => ({ ok: true, status: 'open', expires_at: ends, now: NOON, session: { title: 'Open Sports Day', date: D, time: '19:00 - 21:00' }, second: true, type: 'Road', size: 'M', price: 75 }),
    } });
    await page.clock.runFor(4000);
    const box = page.locator('#wl-claim .wlc-box');
    await expect(box.locator('.wlc-bike')).toContainText('Road');
    await expect(box.locator('.wlc-bike')).toContainText('75');
    await expect(box.locator('#wlc-clock')).toHaveText(/^(29|30):\d\d$/);
  });

  test('No place opened: on the ticket once staff close the waitlist, with the next night', async ({ page }) => {
    await rider(page, [qe('e1', 1)], { sessions: [sess('s1', D, { wl_closed_at: '2027-01-08T08:00:00Z', status: 'closed' }), sess('s2', NEXT)] });
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk).toContainText('No place opened');
    await expect(tk).not.toContainText('On the waitlist');
    await expect(tk.locator('.wt-tk')).toContainText('Book Fri 15 Jan');
    await expect(tk.locator('.wt-also')).toHaveCount(0);
  });

  test('a place on offer when staff close the waitlist is still theirs to take, and says so', async ({ page }) => {
    const e = qe('e1', 1), offer = { token: 'a'.repeat(32), expires_at: new Date(Date.parse(NOON) + 18e5).toISOString(), second: true, type: 'Road', size: 'M', price: 75 };
    await rider(page, [e], { sessions: [sess('s1', D, { wl_closed_at: '2027-01-08T08:00:00Z', status: 'closed' }), sess('s2', NEXT)], rpc: { customer_booking_state: () => ({ ok: true, rows: [state(e, { closed: true, offer })] }) } });
    await expect.poll(() => page.evaluate(`!!_wtOffLive(_qGet('e1'))`)).toBe(true);
    await page.evaluate('renderMyRides()');
    await expect(page.locator('#tab-myrides .ticket-card').first()).not.toContainText('No place opened');
    await page.clock.runFor(31 * 6e4); // run out: now there is none
    await page.evaluate('renderMyRides()');
    await expect(page.locator('#tab-myrides .ticket-card').first()).toContainText('No place opened');
  });

  for (const [when, shown] of [['2027-01-10', 1], ['2027-01-15', 1], ['2027-01-16', 0]] as [string, number][])
    test(`No place opened stays a week in Bookings: ${when}`, async ({ page }) => {
      await rider(page, [qe('e1', 1), qe('e6', 6, { status: 'cancelled', session_id: 's0', session_date: '2027-01-07' })], { at: `${when}T12:00:00+03:00`, sessions: [sess('s0', '2027-01-07'), sess('s1', D), sess('s3', '2027-01-22')] });
      await expect(page.locator('#tab-myrides .wt-none')).toHaveCount(shown);
      if (shown) await expect(page.locator('#tab-myrides .wt-none')).toContainText('No place opened');
      if (when === '2027-01-15') await expect(page.locator('#tab-myrides .wt-none button')).toHaveText('Book Fri 22 Jan');
    });
});

test.describe('@customer:bookings I would also take', () => {
  test('on the ticket: full types to tick, saved with the size, and a refusal puts the tick back', async ({ page }) => {
    let ok = true;
    const c = await rider(page, [qe('e1', 1)], { rpc: { booking_wl_also: (b) => (ok ? { ok: true, wl_also: b.p_also, status: 'waitlist', type_preference: 'Hybrid', size: 'M', price: 50 } : 'net') } });
    const road = page.locator('#tab-myrides .wt-also [data-wt-ty="Road"]');
    await expect(road).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#tab-myrides .wt-also button')).toHaveCount(1); // Hybrid is theirs, Mountain is not on this night
    await road.click();
    await expect(road).toHaveAttribute('aria-pressed', 'true');
    expect(named(c, 'booking_wl_also')[0].body).toMatchObject({ p_entry_id: 'e1', p_also: { Road: expect.stringMatching(/^(XS|S|M|L|XL)$/) } });
    ok = false;
    await road.click();
    await expect.poll(() => named(c, 'booking_wl_also').length).toBe(2);
    await expect(road).toHaveAttribute('aria-pressed', 'true');
  });

  test('from the keyboard: the chip keeps the focus; a place that comes of it is told at once', async ({ page }) => {
    const e = qe('e1', 1); let seat = false;
    await rider(page, [e], { rpc: { booking_wl_also: (b) => {
      if (seat) Object.assign(e, { status: 'waiting', type_preference: 'Road', price: 75, promoted_at: '2027-01-08T09:00:00Z' }); else e.wl_also = b.p_also;
      return { ok: true, wl_also: seat ? null : b.p_also, status: e.status, type_preference: e.type_preference, size: 'M', price: e.price };
    } } });
    const road = page.locator('#tab-myrides .wt-also [data-wt-ty="Road"]');
    await road.focus();
    await page.keyboard.press('Enter');
    await expect(road).toHaveAttribute('aria-pressed', 'true');
    const saved = () => expect.poll(() => page.evaluate('!S._wtAB')).toBe(true); // one save at a time
    await saved();
    await expect(road).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(road).toHaveAttribute('aria-pressed', 'false');
    await saved();
    seat = true;
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(`_qGet('e1').status`)).toBe('waiting');
    await pop(page);
    await expect(dlg(page)).toContainText('Road');
  });

  test('a type with a place now is taken after one question, and the rider is not asked again', async ({ page }) => {
    const e = qe('e1', 1);
    const c = await rider(page, [e], { others: full().slice(0, 3), rpc: {
      customer_booking_update: (b) => { Object.assign(e, b.p_patch, { status: 'waiting', promoted_at: '2027-01-08T09:00:00Z' }); return true; },
    } });
    const b = page.locator('#tab-myrides .wt-b');
    await expect(b).toContainText('take it');
    await expect(b).toContainText('75');
    await b.click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Take it' }).click();
    await expect.poll(() => named(c, 'customer_wl_told').length).toBe(1);
    expect(named(c, 'customer_booking_update').map((x) => x.body.p_patch)).toEqual([expect.objectContaining({ type_preference: 'Road', price: 75 })]);
  });

  test('taken a moment before: the booking waits for its own type again, and the rider is told', async ({ page }) => {
    const e = qe('e1', 1);
    const c = await rider(page, [e], { others: full().slice(0, 3), rpc: { customer_booking_update: (b) => { Object.assign(e, b.p_patch); return true; } } });
    await page.locator('#tab-myrides .wt-b').click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Take it' }).click();
    await expect.poll(() => named(c, 'customer_booking_update').length).toBe(2);
    expect((named(c, 'customer_booking_update')[1].body.p_patch as Row).type_preference).toBe('Hybrid');
    expect(named(c, 'customer_wl_told')).toHaveLength(0);
  });

  test('in the booking step the row stands under a type that says Waitlist only', async ({ page }) => {
    await rider(page, [], { others: full(), tab: 'register' });
    await page.evaluate(`S.selSession='s1';S.regStep=2;S.regQty=1;S.regBikeHeights=['172'];renderRegister()`);
    await expect(page.locator('#reg-also-0')).toBeEmpty();
    await page.locator('[data-type-slot="0"][data-type="Hybrid"]').click();
    const road = page.locator('#reg-also-0 [data-wt-ty="Road"]');
    await expect(road).toBeVisible();
    await expect(page.locator('#reg-also-0 button')).toHaveCount(1);
    await road.click();
    await expect(road).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(`S.regAlso`)).toEqual({ sid: 's1', by: [{ Road: 1 }] });
  });

  test('a type with a place is booked, so it is not in that row', async ({ page }) => {
    await rider(page, [], { others: full().slice(0, 3), tab: 'register' });
    await page.evaluate(`S.selSession='s1';S.regStep=2;S.regQty=1;S.regBikeHeights=['172'];renderRegister()`);
    await page.locator('[data-type-slot="0"][data-type="Hybrid"]').click();
    await page.clock.runFor(500);
    await expect(page.locator('#reg-also-0')).toBeEmpty();
  });

  test('what was ticked is saved for the riders who came out waitlisted, and no others', async ({ page }) => {
    const c = await rider(page, [qe('e1', 1), qe('e6', 6, { status: 'waiting' })], { rpc: { booking_wl_also: () => ({ ok: true, wl_also: null, status: 'waiting', type_preference: 'Road', size: 'M', price: 75 }) } });
    const out = await page.evaluate(`(async()=>{S.regAlso={sid:'s1',by:[{Road:1},{Road:1}]};const L=[{..._qGet('e1')},{..._qGet('e6')}];await _wtAfterBook(L);return L.map(e=>e.status+e.typePreference);})()`);
    expect(out).toEqual(['waitingRoad', 'waitingHybrid']);
    expect(named(c, 'booking_wl_also').map((x) => x.body.p_entry_id)).toEqual(['e1']);
  });

  test('ticked, then a Kids bike: nothing is sent and nothing is said; booked without a signal: said, not dropped', async ({ page }) => {
    const c = await rider(page, [qe('e1', 1)], { rpc: { booking_wl_also: () => ({ ok: false, error: 'bad' }) } });
    const go = (ty: string, q: boolean) => page.evaluate(`(async()=>{S.regAlso={sid:'s1',by:[{Road:1}]};await _wtAfterBook([{..._qGet('e1'),typePreference:'${ty}'}],${q});})()`);
    const said = page.getByText('Your other bike types were not saved');
    await go('Kids', false);
    await go('Kids', true);
    await expect(said).toHaveCount(0);
    await go('Hybrid', true);
    await expect(said.first()).toBeVisible();
    expect(named(c, 'booking_wl_also')).toHaveLength(0);
  });

  test('a rider taken off by the minus leaves no ticks to the next one added', async ({ page }) => {
    await rider(page, [], { tab: 'register' });
    expect(await page.evaluate(`(()=>{S.selSession='s1';S.regAlso={sid:'s1',by:[{Road:1},{Road:1}]};S.regQty=1;ensureBikeSizes();S.regQty=2;ensureBikeSizes();return S.regAlso.by;})()`)).toEqual([{ Road: 1 }]);
  });
});

test.describe('@customer:bookings I’m here', () => {
  test('from bike collection, not before; one tap, and only yes or no about the place leaves the phone', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 0, longitude: 0 });
    const c = await rider(page, [qe('e1', 1)], { at: `${D}T17:40:00+03:00`, rpc: { booking_here: () => ({ ok: true, here_at: '2027-01-08T15:31:00Z' }) } });
    await expect(page.locator('#tab-myrides .wt-also')).toBeVisible();
    await expect(page.locator('#tab-myrides .wt-here')).toHaveCount(0);
    await page.clock.fastForward('50:00');
    const b = page.locator('#tab-myrides .wt-here');
    await expect(b).toHaveText('I’m here');
    await b.click();
    await expect(page.locator('#tab-myrides .wt-ok')).toHaveText('You’re here');
    await expect.poll(() => named(c, 'booking_here').length).toBe(2);
    expect(named(c, 'booking_here').map((x) => x.body)).toEqual([null, false].map((ok) => expect.objectContaining({ p_entry_id: 'e1', p_here: true, p_ok: ok })));
    expect(JSON.stringify(named(c, 'booking_here'))).not.toMatch(/lat|lng|coords/i);
  });

  test('here, the open page asks every 20 seconds and turns into Go to the desk; signed out it stops', async ({ page }) => {
    const e = qe('e1', 1, { here_at: '2027-01-08T15:20:00Z' });
    const c = await rider(page, [e], { at: EVE });
    await expect.poll(() => named(c, 'customer_booking_state').length).toBe(1);
    await page.clock.runFor(21000);
    await expect.poll(() => named(c, 'customer_booking_state').length).toBe(2);
    Object.assign(e, { status: 'waiting', promoted_at: '2027-01-08T15:31:00Z' });
    await page.clock.runFor(21000);
    await expect(page.locator('#tab-myrides .wt-go')).toHaveText('You have a place. Go to the desk');
    const n = named(c, 'customer_booking_state').length;
    await page.clock.runFor(60000);
    expect(named(c, 'customer_booking_state')).toHaveLength(n); // a rider with a place waits for nothing
  });

  test('signed out, nothing is asked', async ({ page }) => {
    const c = await rider(page, [qe('e1', 1, { here_at: '2027-01-08T15:20:00Z' })], { at: EVE });
    await expect.poll(() => named(c, 'customer_booking_state').length).toBe(1);
    await page.evaluate('doLogout(true)');
    await page.clock.runFor(90000);
    expect(named(c, 'customer_booking_state')).toHaveLength(1);
  });

  test('Home’s card has the same button', async ({ page }) => {
    await rider(page, [qe('e1', 1)], { at: EVE });
    await page.evaluate('goLanding()');
    await expect(page.locator('.land-today .wt-here')).toBeVisible();
  });

  test('a database without the columns shows none of it', async ({ page }) => {
    const e = qe('e1', 1); ['wl_told_at', 'wl_also', 'here_at', 'here_ok'].forEach((k) => delete e[k]);
    await rider(page, [e], { at: EVE, rpc: { customer_booking_state: () => 'none' } });
    await page.clock.runFor(3000);
    await expect(page.locator('#tab-myrides .ticket-card')).toContainText('On the waitlist');
    await expect(page.locator('#tab-myrides :is(.wt-here,.wt-also)')).toHaveCount(0);
  });

  test('Arabic', async ({ page }) => {
    await rider(page, [qe('e1', 1)], { at: EVE });
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('#tab-myrides .wt-here')).toHaveText('أنا هنا');
    await expect(page.locator('#tab-myrides .wt-l')).toHaveText('يناسبني أيضًا');
  });
});

test.describe('@staff:bookings the waitlist on the night', () => {
  async function desk(page: Page, rows: Row[], o: { at?: string; session?: Row; rpc?: Record<string, (b: Row) => unknown> } = {}) {
    const log: { u: string; b: Row }[] = [], calls: Call[] = [], S1 = o.session || sess('s1', D);
    await page.clock.install({ time: new Date(o.at || EVE) });
    await stubSupabase(page, { sessions: [S1], bikes: [], customers: [], queue_entries: rows });
    await page.route('**/rest/v1/{queue_entries,sessions}?*', (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      const u = new URL(r.request().url()), b = r.request().postDataJSON() as Row, list = u.pathname.endsWith('sessions') ? [S1] : rows;
      const hit = list.filter((x) => ['id', 'status'].every((k) => { const v = u.searchParams.get(k); return !v || v === 'eq.' + x[k] || v === `in.(${x[k]})`; }));
      log.push({ u: u.pathname.split('/').pop()!, b }); hit.forEach((x) => Object.assign(x, b));
      return r.fulfill(json(hit));
    });
    for (const [name, f] of Object.entries(o.rpc || {})) await page.route(`**/rest/v1/rpc/${name}*`, (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      const body = r.request().postDataJSON() as Row, a = f(body); calls.push({ name, body });
      return a === 'full' ? r.fulfill({ ...json({ code: 'P0001', message: 'NO_PLACE' }), status: 400 }) : r.fulfill(json(a));
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`S.dataLoaded&&!!_qGet('${rows[0].id}')&&S.staffOptions`);
    await page.evaluate(`S.sfSession='s1';setStaffTab('queue');renderStaffQueue()`);
    return { log, calls };
  }
  const waiting = () => [other('h1', 2), other('w1', 1, { status: 'waitlist', waitlist_num: 1 }), other('w3', 3, { status: 'waitlist', waitlist_num: 2, here_at: '2027-01-08T15:10:00Z', here_ok: true }), other('w4', 4, { status: 'waitlist', waitlist_num: 3, wl_also: { Road: 'M' } })];
  const box = (page: Page) => page.locator('#confirm-modal .rem-dlg');

  test('Here first with the time, the others folded, and a tick for a rider without a phone', async ({ page }) => {
    const { log } = await desk(page, waiting());
    await page.evaluate(`openWlOffers('s1')`); // a phone keeps the button in the Desk tools
    await expect(box(page).locator('.rem-row')).toHaveCount(1);
    await expect(box(page).locator('.rem-row')).toContainText('Rider Three');
    await expect(box(page).locator('.wt-since')).toContainText('at the circuit');
    await box(page).locator('.wt-fold').click();
    await expect(box(page).locator('.rem-row')).toHaveCount(3);
    await expect(box(page).locator('.rem-row').nth(2)).toContainText('Hybrid M, or Road');
    await box(page).getByRole('button', { name: 'Here · Rider One' }).click();
    await expect(box(page).locator('.rem-row').first()).toContainText('Rider One'); // their usual order among those here
    expect(log.map((x) => Object.keys(x.b))).toEqual([['here_at', 'here_ok']]);
  });

  test('no place of their own type: Give Road is one write of type and place, or none; its Undo puts both back', async ({ page }) => {
    let full1 = true;
    const rows = [other('h1', 2), other('h2', 5), other('w4', 4, { status: 'waitlist', waitlist_num: 3, wl_also: { Road: 'M' }, here_at: '2027-01-08T15:10:00Z' })];
    const { log, calls } = await desk(page, rows, { rpc: { staff_give_also: () => {
      if (full1) return 'full';
      Object.assign(rows[2], { status: 'waiting', type_preference: 'Road', size: 'M', price: 75, wl_also: null, promoted_at: '2027-01-08T15:31:00Z' });
      return { ok: true, id: 'w4', type: 'Road', size: 'M', price: 75 };
    } } });
    await page.evaluate(`openWlOffers('s1')`); // a phone keeps the button in the Desk tools
    await box(page).getByRole('button', { name: 'Give Road' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].body).toEqual({ p_session_id: 's1', p_booking_id: 'w4', p_type: 'Road' });
    await expect(box(page).getByRole('button', { name: 'Give Road' })).toBeEnabled();
    expect(log).toHaveLength(0); // still waiting for a Hybrid: nothing was written on the way
    full1 = false;
    await box(page).getByRole('button', { name: 'Give Road' }).click();
    await expect(box(page).locator('.rem-row.done')).toContainText('Rider Four');
    expect(log).toHaveLength(0);
    await page.evaluate('doUndo()');
    await expect.poll(() => rows[2].status).toBe('waitlist');
    expect(rows[2]).toMatchObject({ type_preference: 'Hybrid', price: 50, wl_also: { Road: 'M' } });
  });

  test('No more places is asked once, closes the waitlist and the session, and Re-open brings both back', async ({ page }) => {
    const S1 = sess('s1', D);
    const { log } = await desk(page, waiting(), { session: S1 });
    await page.evaluate(`openWlOffers('s1')`); // a phone keeps the button in the Desk tools
    await box(page).getByRole('button', { name: 'No more places' }).click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'No more places' }).click();
    await expect.poll(() => log.length).toBe(1);
    expect(S1.status).toBe('closed');
    expect(S1.wl_closed_at).toBeTruthy();
    expect(JSON.parse(String(S1.bike_slots))._fbk).toBe(1);
    await page.evaluate(`openWlOffers('s1')`); // a phone keeps the button in the Desk tools
    await expect(box(page).locator('.wt-shut')).toBeVisible();
    await box(page).locator('.wt-shut').getByRole('button').click();
    await expect.poll(() => S1.wl_closed_at).toBeNull();
    expect(S1.status).toBe('open');
  });

  test('No more places keeps what another desk changed while the question stood', async ({ page }) => {
    const S1 = sess('s1', D);
    await desk(page, waiting(), { session: S1 });
    await page.evaluate(`openWlOffers('s1')`);
    await box(page).getByRole('button', { name: 'No more places' }).click();
    S1.bike_slots = JSON.stringify({ _time: '20:00 - 22:00', Road: 3, Hybrid: 2 });
    await page.locator('#confirm-modal').getByRole('button', { name: 'No more places' }).click();
    await expect.poll(() => S1.status).toBe('closed');
    expect(JSON.parse(String(S1.bike_slots))).toMatchObject({ _time: '20:00 - 22:00', Road: 3, _fbk: 1 });
  });

  test('many sessions opened at once: Undo closes the waitlist again', async ({ page }) => {
    const S1 = sess('s1', D, { status: 'closed', wl_closed_at: '2027-01-08T08:00:00Z' });
    await desk(page, waiting(), { session: S1, at: NOON });
    await page.evaluate(`_ssBulkDo(['s1'],'open')`);
    expect(S1.status).toBe('open');
    S1.wl_closed_at = null; // the database's part (_wl_reopen_guard)
    await page.evaluate('doUndo()');
    await expect.poll(() => S1.status).toBe('closed');
    expect(S1.wl_closed_at).toBe('2027-01-08T08:00:00Z');
  });

  test('who still has to be told is read off the bookings: the same on every phone, gone once told or answered', async ({ page }) => {
    const p = (id: string, n: number, o: Row = {}) => other(id, n, { promoted_at: '2027-01-08T09:00:00Z', ...o });
    await desk(page, [p('a1', 1), p('a2', 2, { wl_told_at: '2027-01-08T09:10:00Z' }), p('a3', 3, { wa_at: '2027-01-08T09:10:00Z' }), p('a4', 4, { wa_at: '2027-01-08T08:00:00Z' }), other('a5', 5)]);
    expect(await page.evaluate('_ptList()')).toEqual(['a1', 'a4']);
    expect(await page.evaluate(`localStorage.getItem('cq_promo_owed')`)).toBeNull();
    await expect(page.locator('#tab-queue .rq-tell').filter({ visible: true })).toHaveCount(2);
  });

  test('a place that was only offered is said so', async ({ page }) => {
    await desk(page, [other('h1', 2), other('w1', 1, { status: 'waitlist', waitlist_num: 1 })], { at: NOON, rpc: { staff_wl_freed: () => ({ ok: true, plan: 'offer', seated: null, offers: 1, offer_ids: ['o1'], until: null }) } });
    await page.evaluate(`doNoShow('h1')`);
    await expect(page.getByText('place offered to the waitlist')).toBeVisible();
  });
});
