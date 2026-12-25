import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The waitlist's shared pieces (20261227130000, 20261227140000): the new marks on a booking as the page reads them, the four
// calls a rider's screens use, where a place freed at the desk goes (staff_wl_freed), and the three settings.

const S1 = { id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 2, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '19:00 - 21:00', Road: 1, Hybrid: 1 }) };
const qe = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, name: 'Rider ' + ['One', 'Two', 'Three', 'Four'][n - 1], phone: '05000000' + n + n, customer_id: 'c1', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09',
  type_preference: 'Hybrid', size: 'M', queue_num: n, status: 'waiting', paid: false, price: 30, registered_at: '2099-01-08T10:00:00Z', ...o,
});
type Call = { name: string; body: Record<string, unknown> };
function calls(page: Page) {
  const out: Call[] = [];
  page.on('request', (r) => { const m = r.url().match(/\/rpc\/([^/?]+)/); if (m && r.method() === 'POST') out.push({ name: m[1], body: (r.postDataJSON() || {}) as Record<string, unknown> }); });
  return out;
}
const absent = { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.x in the schema cache' } };

async function rider(page: Page, rows: Record<string, unknown>[], fx: Fixtures = {}) {
  await stubSupabase(page, { sessions: [S1], customers: [], queue_entries: rows, bikes: [], 'rpc:my_bookings': rows, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Rider One' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`!!_qGet('e1')`);
  await page.evaluate(`_loadStaff()`); // the calls ride with whichever half of the app names them: everything is here now, wherever the build put them
}

test.describe('@customer:bookings the waitlist marks', () => {
  test('a row without the columns reads undefined, an empty one null, a full one its values', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    const f = (r: string) => page.evaluate(`(()=>{const e=entryFromDB(${r});return [e.wlToldAt,e.wlAlso,e.hereAt,e.hereOk].map(x=>x===undefined?'undef':x);})()`);
    expect(await f('{}')).toEqual(['undef', 'undef', 'undef', 'undef']);
    expect(await f('{wl_told_at:null,wl_also:null,here_at:null,here_ok:null}')).toEqual([null, null, null, null]);
    expect(await f(`{wl_told_at:'2099-01-01',wl_also:{Road:'M'},here_at:'2099-01-02',here_ok:false}`)).toEqual(['2099-01-01', { Road: 'M' }, '2099-01-02', false]);
    expect(await f(`{wl_also:{}}`)).toEqual(['undef', null, 'undef', 'undef']);
  });

  test('the state call turns a waiting booking into a booked one, and says what changed', async ({ page }) => {
    const st = { id: 'e1', session_id: 's1', status: 'waiting', approval: null, queue_num: 1, type_preference: 'Road', size: 'L', price: 50, promoted_at: '2099-01-09T10:00:00Z', wl_told_at: null, here_at: null, closed: false, offer: null };
    await rider(page, [qe('e1', 1, { status: 'waitlist', wl_also: { Road: 'L' } })], { 'rpc:customer_booking_state': { ok: true, rows: [st] } });
    const c = calls(page);
    const d = await page.evaluate(`_bkState(['e1'])`) as { ok: boolean; changed: boolean };
    expect(d.ok && d.changed).toBe(true);
    expect(c.find((x) => x.name === 'customer_booking_state')!.body).toMatchObject({ p_id: 'c1', p_entry_ids: ['e1'] });
    expect(await page.evaluate(`(e=>[e.status,e.typePreference,e.size,e.price,e.wlAlso,e.wlClosed])(_qGet('e1'))`)).toEqual(['waiting', 'Road', 'L', 50, null, false]);
    expect((await page.evaluate(`_bkState(['e1'])`) as { changed: boolean }).changed).toBe(false); // the second look is not news
  });

  test('told, here and the second choice: sent, and the rows follow', async ({ page }) => {
    await rider(page, [qe('e1', 1), qe('e2', 2, { status: 'waitlist' }), qe('e3', 3, { status: 'waitlist' })], {
      'rpc:customer_wl_told': { ok: true, n: 1 }, 'rpc:booking_here': { ok: true, here_at: '2099-01-09T16:00:00Z' },
      'rpc:booking_wl_also': { ok: true, wl_also: { Road: 'L' }, status: 'waitlist', type_preference: 'Hybrid', size: 'M', price: 30 },
    });
    const c = calls(page);
    await page.evaluate(`_wlTold(['e1'],true)`);
    await page.evaluate(`_wlHere('e2',true,false)`);
    await page.evaluate(`_wlAlsoSave('e2',{Road:'L'})`);
    expect(await page.evaluate(`[!!_qGet('e1').wlToldAt,!!_qGet('e1').comingAt,_qGet('e2').hereAt,_qGet('e3').hereAt,_qGet('e3').hereOk,_qGet('e2').wlAlso]`))
      .toEqual([true, true, '2099-01-09T16:00:00Z', '2099-01-09T16:00:00Z', false, { Road: 'L' }]);
    expect(c.find((x) => x.name === 'booking_here')!.body).toMatchObject({ p_entry_id: 'e2', p_here: true, p_ok: false });
    await page.evaluate(`_wlAlsoSave('e2',{})`);
    expect(c.filter((x) => x.name === 'booking_wl_also').map((x) => x.body.p_also)).toEqual([{ Road: 'L' }, null]);
  });

  test('a refusal, a missing function and no signal each have their word, and change nothing', async ({ page }) => {
    await rider(page, [qe('e1', 1, { status: 'waitlist' })], { 'rpc:booking_here': { ok: false, error: 'early' }, 'rpc:booking_wl_also': absent });
    expect(await page.evaluate(`_wlHere('e1',true)`)).toEqual({ ok: false, error: 'early' });
    expect(await page.evaluate(`_wlAlsoSave('e1',{Road:'M'})`)).toEqual({ ok: false, error: 'absent' });
    await page.route('**/rpc/customer_booking_state*', (r) => r.abort('internetdisconnected'));
    expect(await page.evaluate(`_bkState(['e1'])`)).toEqual({ ok: false, error: 'net' });
    expect(await page.evaluate(`[_qGet('e1').status,_qGet('e1').hereAt||null,_qGet('e1').wlAlso||null]`)).toEqual(['waitlist', null, null]);
    await page.evaluate(`S.loggedIn=null;localStorage.clear();sessionStorage.clear()`);
    expect((await page.evaluate(`_wlTold(['e1'],true)`) as { error: string }).error).toBe('denied');
  });
});

test.describe('@staff:bookings where a freed place goes', () => {
  async function desk(page: Page, fx: Fixtures) {
    const c = calls(page);
    const patches: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('queue_entries')) patches.push(decodeURIComponent(r.url()) + ' ' + r.postData()); });
    await stubSupabase(page, { sessions: [S1], bikes: [], queue_entries: [qe('e1', 1, { type_preference: 'Road' }), qe('e2', 2), qe('e3', 3, { status: 'waitlist', waitlist_num: 1, wl_also: { Road: 'L' } })], ...fx });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`!!_qGet('e3')&&S.staffOptions`);
    return { c, patches };
  }

  test('close to the ride, on the night or after No more places the desk seats nobody by itself', async ({ page }) => {
    const { c, patches } = await desk(page, { 'rpc:staff_wl_freed': { ok: true, plan: 'staff', seated: null, offers: 0, until: null }, 'rpc:staff_give_spot': { ok: true, id: 'e3' } });
    expect(await page.evaluate(`_autoPromoteOldestWaitlist('s1','e1')`)).toBe(false);
    expect(c.find((x) => x.name === 'staff_wl_freed')!.body).toEqual({ p_session_id: 's1', p_seat: true });
    expect(c.some((x) => x.name === 'staff_give_spot')).toBe(false);
    expect(patches).toHaveLength(0);
  });

  test('a second choice given by the database shows its bike, and the undo puts the first one back', async ({ page }) => {
    const { patches } = await desk(page, { 'rpc:staff_wl_freed': { ok: true, plan: 'seat', seated: 'e3', type: 'Road', size: 'L', price: 50, offers: 0, until: null } });
    const e = await page.evaluate(`_autoPromoteOldestWaitlist('s1','e1').then(e=>{window.__p=e;return [e.id,e.status,e.typePreference,e.size,e.price];})`);
    expect(e).toEqual(['e3', 'waiting', 'Road', 'L', 50]);
    await page.evaluate(`_undoPromotion(window.__p,_qGet('e1'))`);
    await expect.poll(() => patches.length).toBe(1);
    expect(JSON.parse(patches[0].slice(patches[0].indexOf(' {') + 1))).toEqual({ status: 'waitlist', type_preference: 'Hybrid', size: 'M', price: 30, wl_also: { Road: 'L' } });
  });

  test('a refusal is said and nobody is promoted', async ({ page }) => {
    await desk(page, { 'rpc:staff_wl_freed': { __rpcError: { status: 403, code: '42501', message: 'STAFF_ONLY' } } });
    expect(await page.evaluate(`_autoPromoteOldestWaitlist('s1','e1')`)).toBe(false);
    expect(await page.evaluate(`_qGet('e3').status`)).toBe('waitlist');
  });

  test('Settings > Business keeps the cut-off and the quiet hours, 0 included', async ({ page }) => {
    const { c } = await desk(page, { 'rpc:staff_set_biz': { wl_cutoff_min: 0, quiet_from_h: 23, quiet_to_h: 6 } });
    await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
    const card = page.locator('[data-biz-card="waitlist"]');
    await expect(card.locator('#biz-wl_cutoff_min')).toHaveAttribute('placeholder', '180');
    await expect(card.locator('#biz-quiet_from_h')).toHaveAttribute('placeholder', '22');
    await expect(card.locator('#biz-quiet_to_h')).toHaveAttribute('placeholder', '7');
    await card.locator('#biz-quiet_from_h').fill('24');
    await card.locator('#biz-save-waitlist').click();
    await expect(card.locator('#biz-err-waitlist')).not.toBeEmpty();
    expect(c.some((x) => x.name === 'staff_set_biz')).toBe(false);
    await card.locator('#biz-wl_cutoff_min').fill('0');
    await card.locator('#biz-quiet_from_h').fill('23');
    await card.locator('#biz-quiet_to_h').fill('6');
    await card.locator('#biz-save-waitlist').click();
    await expect.poll(() => c.find((x) => x.name === 'staff_set_biz')?.body).toMatchObject({ p_patch: { wl_cutoff_min: 0, quiet_from_h: 23, quiet_to_h: 6 } });
  });
});
