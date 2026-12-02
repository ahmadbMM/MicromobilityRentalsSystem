import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows } from './helpers/supabase';

// KAUST Triathlon Transport (the user, 2026-12-02): community members book a seat on the bus to the KAUST Triathlon (100),
// their bike on the van (50) or both (120); the Saturday Social Ride's meeting point; the gathering time to be announced;
// a round trip. Paid by bank transfer with a proof picture staff approve (the Arena race's machinery); no QR code or number
// until then. Featured in Experiences and offered on the KAUST Triathlon's ticket.

const KB = '2099-12-04-kb';
const KT = '2099-12-04-kt';
const SAT_MAP = 'https://maps.app.goo.gl/satpoint';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==';
const kb = {
  id: KB, session_date: '2099-12-04', day: 'Friday', status: 'open', capacity: 500, created_at: 1,
  event_kind: 'community', ride_kind: 'ktbus', needs_approval: false, hide_queue: true, spots: 500, open_to_all: false,
  paid_ride: true, price: 0, title: 'KAUST Triathlon Transport', bike_slots: '{"_time":"05:00 - 05:30","_tba":true}',
};
const ktri = {
  id: KT, session_date: '2099-12-04', day: 'Friday', status: 'open', capacity: 50, created_at: 1,
  event_kind: 'community', ride_kind: 'ktri', needs_approval: false, hide_queue: true, spots: 50, open_to_all: false,
  paid_ride: false, location: 'KAUST Urban Beach', bike_slots: '{"_time":"06:00 - 11:00"}',
};
const sat = {
  id: '2099-12-05-2', session_date: '2099-12-05', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  meet_url: SAT_MAP, bike_slots: '{"_time":"05:45 - 06:15"}',
};
const JSON_HDR = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const row = (id: string, x: Record<string, unknown> = {}) => ({
  id, session_id: KB, session_day: 'Friday', session_date: '2099-12-04', queue_num: 3, name: 'Sara Haddad',
  phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 100,
  registered_at: '2099-12-02T10:00:00Z', customer_id: 'c1', kt_trans: 'bus', ...x,
});

async function custBoot(page: Page, fx: Record<string, unknown> = {}, member = true) {
  await stubSupabase(page, { sessions: [kb, ktri, sat], queue_entries: [], 'rpc:community_member': member, 'rpc:customer_vl_ticket': true, 'rpc:kt_bus_full': false, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
async function captureRpc(page: Page, fn: string, answer: unknown) {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    try { calls.push(route.request().postDataJSON()); } catch { calls.push({}); }
    return route.fulfill({ status: 200, headers: JSON_HDR, body: JSON.stringify(answer) });
  });
  return calls;
}

test.describe('@customer:ktbus KAUST Triathlon Transport', () => {
  test('a kind of its own: no bike, featured, three steps, the Saturday meeting point, time to be announced', async ({ page }) => {
    await custBoot(page);
    const k = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${KB}');
      return {kind:_rideKind(s),bike:_needsBike(s),approval:_isApprovalRide(s),free:_isFreeRide(s),waiver:_waiverKind(s),
        nc:_ncEntry({sessionId:'2099-12-11-kb'}),feat:_featured(s),steps:_regSteps(s),map:_ownMapUrl(s),where:_venueName(s),
        time:sessionTime(s),from:_sessFromPrice(s),wallet:_walletOk(s,[]),theme:_tkTheme(s)};})()`) as Record<string, unknown>;
    expect(k).toMatchObject({ kind: 'ktbus', bike: false, approval: false, free: false, waiver: 'activity', nc: true, feat: true,
      steps: [1, 2, 3], map: SAT_MAP, where: 'Meeting point', time: 'Gathering time to be announced', wallet: false, theme: 'ktri' });
    expect(String(k.from)).toContain('50');
    // once staff untick To be announced, the gathering time shows
    expect(await page.evaluate(`sessionTime({...allSessions().find(x=>x.id==='${KB}'),bike_slots:'{"_time":"05:00 - 05:30"}'})`)).toBe('Gathering 5 AM');
  });

  test('a member sees its card in Experiences and on the event picker, with the price from 50', async ({ page }) => {
    await custBoot(page);
    const feat = page.locator('#land-events .feat-card.feat-kt', { hasText: 'Transport' });
    await expect(feat).toHaveCount(1);
    await expect(feat).toContainText('to be announced');
    await expect(feat).toContainText('50');
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.ktb-card');
    await expect(card).toBeVisible();
    await expect(card.locator('.kt-k')).toHaveText('KAUST');
    await expect(card).toContainText('Round trip to KAUST Urban Beach');
    await expect(card).toContainText('Gathering time to be announced');
    await expect(card.locator('.ktb-from')).toContainText('50');
    await expect(card.locator('.mo-mark')).toHaveCount(1);
  });

  test('a rider who is not a member does not see it', async ({ page }) => {
    await custBoot(page, {}, false);
    await expect(page.locator('#land-events .landing-events-grid')).toBeVisible();
    await expect(page.locator('#land-events .feat-card', { hasText: 'Transport' })).toHaveCount(0);
    expect(await page.evaluate(`_infoShowSess(allSessions().find(x=>x.id==='${KB}'))`)).toBe(false);
  });

  test('booking: the option step with its prices, the server prices it, the proof goes up, the place waits for the check', async ({ page }) => {
    await custBoot(page);
    const rows = await captureBookingRows(page);
    const sets = await captureRpc(page, 'customer_set_kt_trans', { ok: true, kt_trans: 'both', price: 120 });
    const sent = await captureRpc(page, 'customer_vl_ticket', true);
    const gates = await captureRpc(page, 'customer_set_kt_gate', { ok: true, kt_gate: false });
    await page.evaluate(`selectEvent('community')`);
    await page.locator('#tab-register .sess-card.ktb-card').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(KB);
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
    await expect(page.locator('body')).toHaveClass(/\bktri-skin\b/);
    const opts = page.locator('#ktb-opt-wrap .ktb-opt');
    await expect(opts).toHaveCount(3);
    await expect(opts.nth(0)).toContainText('Bus seat');
    await expect(opts.nth(0).locator('.ktb-price')).toContainText('100');
    await expect(opts.nth(1)).toContainText('Bike on the van');
    await expect(opts.nth(1).locator('.ktb-price')).toContainText('50');
    await expect(opts.nth(2).locator('.ktb-price')).toContainText('120');
    await expect(page.locator('#tab-register .ktb-panel')).toContainText('To be announced');
    await expect(page.locator('#tab-register .ktb-panel a.ktb-map')).toHaveAttribute('href', SAT_MAP);
    // none picked: not on
    await page.locator('#ktb-next').click();
    expect(await page.evaluate('S.regStep')).toBe(2);
    await page.locator('#ktb-opt-wrap .ktb-opt[data-opt="both"]').click();
    await page.locator('#ktb-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register')).toContainText('Bus seat + bike on the van');
    await expect(page.locator('#tab-register .cu-sum-total')).toContainText('120');
    await expect(page.locator('#tab-register #promo-toggle, #tab-register .promo-box')).toHaveCount(0);
    // the last step: KAUST gate access, Yes or No, required; No shows the booking link and still lets the booking through
    const kg = page.locator('#ktb-gate-wrap');
    await expect(kg.locator('.ktb-gate-q')).toHaveText('Do you have KAUST gate access?');
    await expect(kg).toContainText('when you register for the triathlon race, or when you book your hotel at KAUST');
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect(page.locator('.toast').filter({ hasText: 'do you have KAUST gate access?' })).toBeAttached();
    expect(rows.length).toBe(0);
    await kg.locator('[data-gate="yes"]').click();
    await expect(page.locator('#ktb-gate-wrap .ktb-gate-go')).toHaveCount(0);
    await page.locator('#ktb-gate-wrap [data-gate="no"]').click();
    const go = page.locator('#ktb-gate-wrap a.ktb-gate-go');
    await expect(go).toHaveText('Book KAUST gate access');
    await expect(go).toHaveAttribute('href', 'https://vms.kaust.edu.sa/Public/EventVisitors/VisitorsInformation?UniqueKey=hbEjIKUn1AcTFvUXKuUMevPkFJE767s1A');
    await expect(go).toHaveAttribute('target', '_blank');
    await expect(go).toHaveAttribute('rel', 'noopener');
    await expect(page.locator('#ktb-gate-wrap')).toContainText('You need it to enter KAUST.');
    if (!(await page.locator('#reg-waiver-cb').isChecked())) await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ session_id: KB, type_preference: 'None' });
    await expect.poll(() => gates.length).toBe(1);
    expect(gates[0]).toMatchObject({ p_id: 'c1', p_entry: rows[0].id, p_yes: false });
    await expect.poll(() => sets.length).toBe(1);
    expect(sets[0]).toMatchObject({ p_id: 'c1', p_opt: 'both', p_entry: rows[0].id });
    // straight to the bank details: MicroMobility's Alinma account, the server's price, the reference
    const gate = page.locator('#vl-ticket-gate');
    await expect(gate.locator('#vt-title')).toHaveText('Pay by bank transfer');
    await expect(gate).toContainText('Alinma Bank');
    await expect(gate).toContainText('Altnql Aldqyq Almhdwdt Company');
    await expect(gate).toContainText('SA82 0500 0068 2062 0017 5000');
    await expect(gate).toContainText('120');
    await expect(gate).toContainText('KB-');
    await expect(gate.locator('.vt-yn')).toHaveCount(0);
    await gate.locator('input[type=file]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await expect(gate.locator('.vt-prev')).toBeVisible();
    await gate.locator('.pg-btn').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_answer: 'buy', p_entry_id: rows[0].id });
    expect(String(sent[0].p_img)).toMatch(/^data:image\/jpeg;base64,/);
    // the booked page: waiting for the check, no number, no QR code
    const booked = page.locator('#tab-register .ticket-card.th-ktri');
    await expect(booked).toContainText('Payment needed');
    await expect(booked).toContainText('Receipt sent');
    await expect(booked.locator('.ticket-num')).toHaveCount(0);
    await expect(booked.locator('.ticket-qr-wrap canvas, .ticket-qr-wrap img, .ticket-qr-wrap svg')).toHaveCount(0);
  });

  test('My Bookings: waiting until staff approve, then the QR code and the number; the option on the ticket', async ({ page }) => {
    const wait = row('m1', { kt_trans: 'van', price: 50, vl_ticket: 'buy', vl_receipt_at: '2099-12-02T11:00:00Z' });
    await custBoot(page, { queue_entries: [wait], 'rpc:my_bookings': [wait] });
    let html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='m1')],{actions:true})`) as string;
    expect(html).toContain('Payment needed');
    expect(html).toContain('Bike on the van');
    expect(html).toContain('Receipt sent');
    expect(html).toContain('Round trip to KAUST Urban Beach');
    expect(html).toContain('To be announced');
    expect(html).not.toContain('#3');
    expect(html).not.toContain('qr-lazy');
    // approved: paid by transfer
    await page.evaluate(`(()=>{const e=getQueue().find(e=>e.id==='m1');e.paid=true;e.pay_method='transfer';})()`);
    html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='m1')],{actions:true})`) as string;
    expect(html).not.toContain('Payment needed');
    expect(html).toContain('#3');
    expect(html).toContain('Receipt confirmed');
  });

  test('the ticket keeps the gate access link until the rider has it; Yes hides it', async ({ page }) => {
    const no = row('m4', { kt_gate: false });
    await custBoot(page, { queue_entries: [no], 'rpc:my_bookings': [no] });
    const calls = await captureRpc(page, 'customer_set_kt_gate', { ok: true, kt_gate: true });
    await page.evaluate(`setCustTab('myrides')`);
    const box = page.locator('#tab-myrides .ktb-gate-tk');
    await expect(box.locator('a.ktb-gate-go')).toHaveAttribute('href', /vms\.kaust\.edu\.sa\/Public\/EventVisitors/);
    await box.locator('.ktb-gate-have').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_entry: 'm4', p_yes: true });
    await expect(page.locator('#tab-myrides .ktb-gate-tk')).toHaveCount(0);
    // an old row (not asked) shows the box too
    const html = await page.evaluate(`_ktbGateTkHtml({id:'z',ktGate:null})`) as string;
    expect(html).toContain('ktb-gate-go');
    expect(await page.evaluate(`_ktbGateTkHtml({id:'z',ktGate:true})`)).toBe('');
  });

  test('the KAUST Triathlon ticket offers the transport until the account holds one', async ({ page }) => {
    const tri = { id: 'q1', session_id: KT, session_day: 'Friday', session_date: '2099-12-04', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0,
      registered_at: '2099-11-22T10:00:00Z', customer_id: 'c1', tri_race: 'oly', race_reg: 'yes' };
    await custBoot(page, { 'rpc:my_bookings': [tri], queue_entries: [tri] });
    let html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='q1')],{actions:true})`) as string;
    expect(html).toContain('Need a ride to KAUST?');
    expect(html).toContain('ktb-offer-go');
    const held = await page.evaluate(`(()=>{const q=getQueue();if(!q.some(e=>e.id==='m2'))q.push({id:'m2',sessionId:'${KB}',customerId:'c1',status:'waiting',ktTrans:'bus',paid:false,price:100,queueNum:1,name:'Sara Haddad'});return _ktbHeld();})()`);
    expect(held).toBe(true);
    html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='q1')],{actions:true})`) as string;
    expect(html).not.toContain('Need a ride to KAUST?');
  });

  test('a full bus: Bus seat and Bus + van say Full and cannot be picked; the van is still booked', async ({ page }) => {
    await custBoot(page, { 'rpc:kt_bus_full': true });
    await page.evaluate(`selectEvent('community')`);
    await page.locator('#tab-register .sess-card.ktb-card').click();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
    await expect(page.locator('#tab-register .ktb-full-note')).toHaveText('The bus is full. You can still send your bike on the van.');
    for (const o of ['bus', 'both']) {
      const b = page.locator(`#ktb-opt-wrap .ktb-opt[data-opt="${o}"]`);
      await expect(b).toBeDisabled();
      await expect(b.locator('.ktb-full')).toHaveText('Full');
    }
    await expect(page.locator('#ktb-opt-wrap .ktb-opt[data-opt="van"]')).toBeEnabled();
    await expect(page.locator('#tab-register .ktb-panel')).not.toContainText(/\d+ (seats|left)/);
    await page.locator('#ktb-opt-wrap .ktb-opt[data-opt="van"]').click();
    await page.locator('#ktb-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register')).toContainText('Bike on the van');
  });

  test('the server says BUS_FULL: the message, and the options refresh with the bus greyed', async ({ page }) => {
    const open = row('m3', { kt_trans: null, price: 0 });
    await custBoot(page, { queue_entries: [open], 'rpc:my_bookings': [open] });
    await page.route(/\/rest\/v1\/rpc\/customer_set_kt_trans/, (r) => r.fulfill({ status: 400, headers: JSON_HDR,
      body: JSON.stringify({ code: 'P0001', message: 'BUS_FULL', details: 'BUS_FULL', hint: 'The bus is full. The van still takes bikes.' }) }));
    await page.evaluate(`setCustTab('myrides')`);
    const tk = page.locator('#tab-myrides .ktb-pick');
    await expect(tk.locator('.ktb-opt[data-opt="bus"]')).toBeEnabled();
    await tk.locator('.ktb-opt[data-opt="bus"]').click();
    await expect(page.locator('.toast').filter({ hasText: 'The bus is full. You can still send your bike on the van.' })).toBeAttached();
    await expect(page.locator('#tab-myrides .ktb-pick .ktb-opt[data-opt="bus"]')).toBeDisabled();
    await expect(page.locator('#tab-myrides .ktb-pick .ktb-opt[data-opt="van"]')).toBeEnabled();
  });

  test('a booking that holds a bus seat keeps it when the bus is full (Bus <-> Bus + van stays open)', async ({ page }) => {
    await custBoot(page, { 'rpc:kt_bus_full': true });
    const html = await page.evaluate(`_ktbOptsHtml('bus','_ktbSet','x',true,true)`) as string;
    expect(html).not.toContain('disabled');
  });

  test('the bus cap migration: 15 by default from bike_slots._bus, BUS_FULL under a lock, staff may go over, a yes or no for the app', async () => {
    const sql = readFileSync('supabase/migrations/20261202190000_ktbus_bus_cap.sql', 'utf8');
    expect(sql).toMatch(/"_bus".*15\)/s);
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('ktbus:'");
    expect(sql).toContain("raise exception 'BUS_FULL'");
    expect(sql).toContain('if not v_staff and new.kt_trans in (\'bus\', \'both\')');
    expect(sql).toContain('grant execute on function public.kt_bus_full(text) to anon, authenticated;');
    expect(sql).toContain("values ('20261202190000', 'ktbus_bus_cap')");
    // the first migration is as it was applied (no cap there)
    expect(readFileSync('supabase/migrations/20261202160000_ktri_transport.sql', 'utf8')).not.toContain('BUS_FULL');
    expect(readFileSync('supabase/checks/ktri-transport-session-2026-12-04.sql', 'utf8')).toContain('"_bus":15');
    const g = readFileSync('supabase/migrations/20261202230000_ktbus_gate.sql', 'utf8');
    expect(g).toContain('alter table public.queue_entries add column if not exists kt_gate boolean;');
    expect(g).toMatch(/customer_set_kt_gate\(p_id text, p_token text, p_entry text, p_yes boolean\)/);
    expect(g).toContain("raise exception 'NOT_KTBUS'");
    expect(g).toContain("values ('20261202230000', 'ktbus_gate')");
  });

  test('the server sets the price from the option and keeps the transport to members (migration)', async () => {
    const sql = readFileSync('supabase/migrations/20261202160000_ktri_transport.sql', 'utf8');
    expect(sql).toMatch(/when 'bus' then 100::numeric when 'van' then 50::numeric when 'both' then 135::numeric/);
    expect(readFileSync('supabase/migrations/20261202210000_ktbus_both_120.sql', 'utf8')).toMatch(/when 'bus' then 100::numeric when 'van' then 50::numeric when 'both' then 120::numeric/);
    expect(sql).toContain('create trigger trg_enforce_booking_price_kb');
    expect(sql).toMatch(/customer_set_kt_trans\(p_id text, p_token text, p_entry text, p_opt text\)/);
    expect(sql).toContain("raise exception 'NOT_MEMBER'");
    expect(sql).toContain("raise exception 'PAID'");
    expect(sql).toContain("in ('vlap', 'arena', 'ktbus')");
    const chk = readFileSync('supabase/checks/ktri-transport-session-2026-12-04.sql', 'utf8');
    expect(chk).toContain("'2026-12-04-kb'");
    expect(chk).toContain('"_tba":true');
  });
});

test.describe('@staff:bookings KAUST Triathlon Transport', () => {
  test('staff see the option, the reference and the proof; Confirm approves; the session counts seats and bikes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [kb, sat], bikes: [], queue_entries: [
      row('q4', { kt_trans: 'both', price: 120, vl_ticket: 'buy', vl_receipt_at: '2099-12-02T10:00:00Z', customer_id: 'c4', name: 'Nora Saleh' }),
      row('q5', { kt_trans: 'van', price: 50, customer_id: 'c5', name: 'Omar Ali', queue_num: 4, kt_gate: false }),
      row('q6', { kt_trans: 'bus', price: 100, customer_id: 'c6', name: 'Lina Omar', queue_num: 5 }),
    ] });
    await page.route(/\/rest\/v1\/vl_receipts/, (r) => r.fulfill({ status: 200, headers: JSON_HDR, body: JSON.stringify({ img: 'data:image/png;base64,' + PNG }) }));
    const calls: Record<string, unknown>[] = [];
    await page.route(/\/rpc\/staff_vl_receipt/, async (r) => { calls.push(r.request().postDataJSON()); return r.fulfill({ status: 200, headers: JSON_HDR, body: JSON.stringify('confirmed') }); });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${KB}';renderStaffQueue()`);
    await expect(page.locator('#tab-queue .ktb-sum')).toContainText('Bus seats 2 of 15 · Bikes on van 2');
    const cell = await page.evaluate(`_ktbStCell(getQueue().find(e=>e.id==='q4'))`) as string;
    expect(cell).toContain('Bus + van');
    expect(cell).toContain('KB-');
    expect(cell).toContain('Receipt to check');
    expect(cell).toContain('Gate: —');
    expect(await page.evaluate(`_ktbStCell(getQueue().find(e=>e.id==='q5'))`)).toContain('Gate: No');
    expect(await page.evaluate(`[_sfTheme(_sessGet('${KB}')),KIND_IC.ktbus,_editSeats(_sessGet('${KB}')),_noGroupAdd(_sessGet('${KB}')),_paidToOrg({paid:true,pay_method:'transfer',sessionId:'${KB}'})]`)).toEqual(['ktri', 'bus', true, true, false]);
    await page.evaluate(`_vtRcptOpen('q4')`);
    await page.locator('#vl-staff-host').getByRole('button', { name: 'Confirm receipt' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_entry_id: 'q4', p_ok: true });
  });

  test('the new session form offers it: 500 places, members only, time to be announced, its own id', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [sat], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-ktbus').click();
    await expect(page.locator('#tab-sessions .ev-pick.ev-ktbus')).toHaveText('KAUST Triathlon Transport');
    await expect(page.locator('#ns-spots')).toHaveValue('500');
    await expect(page.locator('#ns-tba')).toBeChecked();
    await expect(page.locator('#ns-bus')).toHaveValue('15');
    await page.locator('#ns-bus').fill('20');
    expect(await page.evaluate(`[S.newSessBus,_ktbBusVal(S.newSessBus),_ktbBusVal(''),_ktbCap({bike_slots:'{"_bus":12}'}),_ktbCap({bike_slots:'{}'})]`)).toEqual(['20', 20, 15, 12, 15]);
    expect(await page.evaluate(`[_nsComm(),_nsSeats(),_nsKind(),_sessIdSuffix('ktbus')]`)).toEqual([true, true, 'ktbus', '-kb']);
  });
});
