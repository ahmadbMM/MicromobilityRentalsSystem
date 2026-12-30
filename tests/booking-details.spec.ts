import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Booking details (the user, 2026-12-30: "add the ability to edit all type of details of a booking in all types of sessions,
// for victory lap allow me to edit if a customer is registered or not and allow me to add a partner to a group if he wasn't
// added and allow me to change the category someone is participating in, apply this to all fields in all sessions").

const VL = '2099-10-26-vl', DF = '2099-11-06-df', KB = '2099-11-07-kb';
const base = { day: 'Monday', status: 'open', capacity: 500, created_at: 1, event_kind: 'community', needs_approval: false, spots: 500, location: 'JCC' };
const vl2 = { ...base, id: VL, session_date: '2099-10-26', ride_kind: 'vlap', open_to_all: false, paid_ride: false, price: null, bike_slots: '{"_time":"16:00"}',
  vl: { divs: ['so', 'op', 'el'], pair: true, ed: 2, pay_url: 'https://www.kaminsports.sa/events/victory-lap-2nd-edition/register' }, title: 'Victory Lap 2nd Edition' };
const defe = { ...base, id: DF, session_date: '2099-11-06', ride_kind: 'defe5k', bike_slots: '{"_time":"06:00"}' };
const bus = { ...base, id: KB, session_date: '2099-11-07', ride_kind: 'ktbus', bike_slots: '{"_time":"04:00","_veh":"van"}' };
const row = (id: string, sid: string, x: Record<string, unknown> = {}) => ({
  id, session_id: sid, session_day: 'Monday', session_date: sid.slice(0, 10), queue_num: Number(id.slice(1)), name: 'Athlete ' + id,
  phone: '055000000' + id.slice(1), email: id + '@example.com', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0,
  registered_at: '2099-10-01T10:00:00Z', customer_id: 'c' + id, ...x,
});

type Write = { method: string; id: string; body: Record<string, unknown> };
async function boot(page: Page, sid: string, q: Record<string, unknown>[]) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await stubSupabase(page, { sessions: [vl2, defe, bus], bikes: [], queue_entries: q });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';renderStaffQueue()`);
  const writes: Write[] = [];
  await page.route(/\/rest\/v1\/queue_entries(\?|$)/, async (route) => {
    const m = route.request().method();
    if (m !== 'PATCH' && m !== 'POST') return route.fallback();
    const u = route.request().url(), id = /id=(?:eq\.|in\.\()([^&)]+)/.exec(u)?.[1] || '';
    const b = route.request().postDataJSON() as Record<string, unknown> | Record<string, unknown>[];
    const one = (Array.isArray(b) ? b[0] : b) || {};
    writes.push({ method: m, id: decodeURIComponent(id), body: one });
    const back = m === 'POST' ? (Array.isArray(b) ? b : [b]) : [{ id, ...one, ...(one.vl && (one.vl as Record<string, unknown>).team === '*' ? { vl: { ...(one.vl as object), team: 'VL-NEW1' } } : {}) }];
    return route.fulfill({ status: m === 'POST' ? 201 : 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(back) });
  });
  return writes;
}

test.describe('@staff:bookings Booking details', () => {
  test('Victory Lap paid on the organiser’s website: the chip says registered or not, and staff set it for the team', async ({ page }) => {
    const writes = await boot(page, VL, [
      row('r1', VL, { vl: { race: 'xd', div: 'op', team: 'VL-AAAA' } }),
      row('r2', VL, { vl: { race: 'xd', div: 'op', team: 'VL-AAAA' }, vl_ticket: 'buy' }),
      row('r3', VL, { vl: { race: 'ws', div: 'so' }, vl_ticket: 'have' }),
    ]);
    const tq = page.locator('#tab-queue');
    await expect(tq.locator('tr[data-id="r1"] .vk-reg-chip')).toHaveText('Not registered');
    await expect(tq.locator('tr[data-id="r3"] .vk-reg-chip')).toHaveText('Registered');
    await tq.locator('tr[data-id="r1"] .vk-reg-chip').click();
    const box = page.locator('#vl-staff-host .vk-rg-box');
    await expect(box).toContainText('Registered on Kamin Sports’ website');
    await expect(box.locator('.vl-ae-both')).toContainText('Athlete r2');
    await box.locator('.toggle-btn', { hasText: /^Registered$/ }).click();
    await box.locator('.btn-primary').click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes.map((w) => w.id)).toEqual(['r1', 'r2']);
    expect(writes[0].body).toMatchObject({ vl_ticket: 'have' });
    expect(writes[1].body).toMatchObject({ vl_ticket: 'have' });
    await expect(box).toHaveCount(0); // closed by its own save, which would take the next pop-up with it
    // Race details asks the same thing in place of the first edition's ticket, and has no receipt to upload
    await page.evaluate(`_vlAthleteEdit('r3')`);
    const ae = page.locator('#vl-staff-host .vl-ae-box');
    await expect(ae.locator('#vl-ae-reg')).toHaveValue('have');
    await expect(ae.locator('#vl-ae-tk')).toHaveCount(0);
    await expect(ae.locator('.vt-ae-rc')).toHaveCount(0);
    // the category: any race and division
    await ae.locator('#vl-ae-race').selectOption('ms');
    await ae.locator('#vl-ae-div').selectOption('el');
    await page.locator('#vl-staff-host #vl-ae-reg').selectOption('no');
    writes.length = 0;
    await page.locator('#vl-staff-host .vl-ae-box .btn-primary').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].body).toMatchObject({ vl: { race: 'ms', div: 'el' }, vl_ticket: 'buy' });
  });

  test('a partner who never booked is found by account, booked onto the date and put in the team', async ({ page }) => {
    const writes = await boot(page, VL, [
      row('r1', VL, { vl: { race: 'md', div: 'op', team: 'VL-AAAA' } }),
      row('r2', VL, { vl: { race: 'ms', div: 'so' } }),
      row('r3', VL, { vl: null, name: 'No Race Yet' }),
    ]);
    await page.evaluate(`S.customers=[{id:'cr1',name:'Athlete r1',phone:'+966550000001'},{id:'cr2',name:'Athlete r2',phone:'+966550000002'},{id:'c9',name:'Omar Partner',phone:'+966550000009',email:'omar@example.com'}]`);
    await page.evaluate(`_vlPairOpen('r1')`);
    const box = page.locator('#vl-staff-host .vl-ae-box');
    // on the date without a partner: the booking with no race, not the Singles athlete
    await expect(box.locator('.vl-pr-list').first().locator('.vl-pr-row')).toHaveText([/No Race Yet/]);
    await box.locator('#vl-pr-aq').fill('omar');
    await expect(box.locator('.vl-pr-row', { hasText: 'Omar Partner' })).toBeVisible();
    await box.locator('.vl-pr-row', { hasText: 'Omar Partner' }).click();
    await box.locator('.cmy-rej-act .btn-primary').click();
    await expect.poll(() => writes.length).toBe(3);
    expect(writes[0].method).toBe('POST');
    expect(writes[0].body).toMatchObject({ session_id: VL, customer_id: 'c9', name: 'Omar Partner' });
    expect(writes[1]).toMatchObject({ method: 'PATCH', id: 'r1' });
    expect(writes[1].body.vl).toMatchObject({ race: 'md', div: 'op', team: 'VL-AAAA' });
    expect(writes[2].method).toBe('PATCH');
    expect(writes[2].id).toBe(String(writes[0].body.id));
    expect(writes[2].body.vl).toMatchObject({ race: 'md', div: 'op', team: 'VL-AAAA' });
  });

  test('every booking has Booking details, a finished one too: registered for the race and the contact are saved', async ({ page }) => {
    const writes = await boot(page, DF, [row('r1', DF, { status: 'done', run_km: 5, race_reg: 'no' })]);
    const items = await page.evaluate(`(()=>{renderStaffQueue();const m=S._rowMenus||{};return Object.keys(m).flatMap(k=>m[k].map(x=>x.run));})()`) as string[];
    expect(items.some((x) => x.startsWith('_bdxOpen('))).toBe(true);
    await page.evaluate(`_bdxOpen('r1')`);
    const box = page.locator('#vl-staff-host .bdx-box');
    await expect(box.locator('#bdx-reg')).toHaveValue('no');
    await box.locator('#bdx-reg').selectOption('yes');
    await box.locator('#bdx-email').fill('New@Example.com');
    await box.locator('#bdx-name').fill('');
    await box.locator('.cmy-rej-act .btn-primary').click();
    await expect(box.locator('#bdx-name')).toBeFocused(); // a name is needed: nothing is written
    expect(writes.length).toBe(0);
    await box.locator('#bdx-name').fill('sara haddad');
    await box.locator('.cmy-rej-act .btn-primary').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].id).toBe('r1');
    expect(writes[0].body).toMatchObject({ race_reg: 'yes', email: 'new@example.com', name: 'Sara Haddad' });
    expect(typeof writes[0].body.race_reg_at).toBe('string');
    expect('phone' in writes[0].body).toBe(false); // only what changed
  });

  test('the KAUST transport: whose bike and the gate access go to both rows of a bus and van booking', async ({ page }) => {
    const writes = await boot(page, KB, [
      row('r1', KB, { kt_trans: 'van', kt_pair: 'r2', kt_bike: 'own', kt_gate: null }),
      row('r2', KB, { kt_trans: 'bus', kt_pair: 'r1', kt_bike: 'own', kt_gate: null }),
    ]);
    await page.evaluate(`_bdxOpen('r1')`);
    const box = page.locator('#vl-staff-host .bdx-box');
    await box.locator('#bdx-ktb').selectOption('rented');
    await box.locator('#bdx-ktg').selectOption('y');
    await box.locator('.cmy-rej-act .btn-primary').click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes.map((w) => w.id)).toEqual(['r1', 'r2']);
    for (const w of writes) expect(w.body).toEqual({ kt_bike: 'rented', kt_gate: true });
  });
});
