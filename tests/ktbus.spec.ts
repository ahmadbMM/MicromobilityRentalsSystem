import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// KAUST Triathlon Transport (the user, 2026-12-02): community members book a seat on the bus to the KAUST Triathlon (100),
// their bike on the bike van (50) or both (120). Two sessions since the evening ("the bus can hold 15 and van can hold 15,
// add them as sessions in the staff panel"): the bus (-kb) and the bike van (-kv), 15 places each, told apart by
// bike_slots._veh; riders see the bus card alone and book in one call (customer_book_kt_trans). The bus leaves Thursday
// 3 December at 5 PM from the Saturday ride's meeting point, to KAUST and back. KAUST gate access is asked on the last step.
// Paid by bank transfer with a proof staff approve (the Arena race's flow); no QR code or number until then.

const KB = '2099-12-03-kb';
const KV = '2099-12-03-kv';
const KT = '2099-12-04-kt';
const SAT_MAP = 'https://maps.app.goo.gl/satpoint';
const GATE = 'https://vms.kaust.edu.sa/Public/EventVisitors/VisitorsInformation?UniqueKey=hbEjIKUn1AcTFvUXKuUMevPkFJE767s1A';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==';
const base = {
  session_date: '2099-12-03', day: 'Thursday', status: 'open', capacity: 15, created_at: 1, event_kind: 'community',
  ride_kind: 'ktbus', needs_approval: false, hide_queue: true, spots: 15, open_to_all: false, paid_ride: true, price: 0,
};
const kb = { ...base, id: KB, title: 'KAUST Triathlon Bus', bike_slots: '{"_time":"17:00 - 17:00","_tba":false,"_veh":"bus"}' };
const kv = { ...base, id: KV, title: 'KAUST Triathlon Bike Van', bike_slots: '{"_time":"17:00 - 17:00","_tba":false,"_veh":"van"}' };
const ktri = {
  id: KT, session_date: '2099-12-04', day: 'Friday', status: 'open', capacity: 50, created_at: 1,
  event_kind: 'community', ride_kind: 'ktri', needs_approval: false, hide_queue: true, spots: 50, open_to_all: true,
  paid_ride: false, location: 'KAUST Urban Beach', bike_slots: '{"_time":"06:00 - 11:00"}',
};
const sat = {
  id: '2099-12-05-2', session_date: '2099-12-05', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  meet_url: SAT_MAP, bike_slots: '{"_time":"05:45 - 06:15"}',
};
const JSON_HDR = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const row = (id: string, x: Record<string, unknown> = {}) => ({
  id, session_id: KB, session_day: 'Thursday', session_date: '2099-12-03', queue_num: 3, name: 'Sara Haddad',
  phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 100,
  registered_at: '2099-12-02T10:00:00Z', customer_id: 'c1', kt_trans: 'bus', kt_gate: true, ...x,
});

async function custBoot(page: Page, fx: Record<string, unknown> = {}, member = true) {
  await stubSupabase(page, { sessions: [kb, kv, ktri, sat], queue_entries: [], 'rpc:community_member': member, 'rpc:customer_vl_ticket': true,
    'rpc:kt_trans_full': { bus: false, van: false }, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
async function captureRpc(page: Page, fn: string, answer: unknown, status = 200) {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    try { calls.push(route.request().postDataJSON()); } catch { calls.push({}); }
    return route.fulfill({ status, headers: JSON_HDR, body: JSON.stringify(answer) });
  });
  return calls;
}
async function toOptions(page: Page) {
  await page.evaluate(`selectEvent('community')`);
  await page.locator('#tab-register .sess-card.ktb-card').click();
  await expect.poll(() => page.evaluate('S.selSession')).toBe(KB);
  await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
  await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
}

test.describe('@customer:ktbus KAUST Triathlon Transport', () => {
  test('two sessions, one card: the bus and the bike van told apart, the van left out of the rider lists; the bus leaves Thursday at 5 PM', async ({ page }) => {
    await custBoot(page);
    const k = await page.evaluate(`(()=>{const b=allSessions().find(x=>x.id==='${KB}'),v=allSessions().find(x=>x.id==='${KV}');
      return {kind:_rideKind(b),bike:_needsBike(b),veh:[_ktbVeh(b),_ktbVeh(v)],pair:[_ktbPairSess(b).id,_ktbPairSess(v).id],
        list:[_evMatch(b,'community'),_evMatch(v,'community')],nc:[_ncEntry({sessionId:'2099-12-10-kb'}),_ncEntry({sessionId:'2099-12-10-kv'})],
        steps:_regSteps(b),map:_ownMapUrl(b),where:_venueName(b),time:sessionTime(b),when:_ktbWhen(b),from:_sessFromPrice(b),wallet:_walletOk(b,[]),theme:_tkTheme(b),
        prices:[_ktbRowPrice('bus','bus'),_ktbRowPrice('both','bus'),_ktbRowPrice('van','van'),_ktbRowPrice('both','van')]};})()`) as Record<string, unknown>;
    expect(k).toMatchObject({ kind: 'ktbus', bike: false, veh: ['bus', 'van'], pair: [KV, KB], list: [true, false], nc: [true, true],
      steps: [1, 2, 3], map: SAT_MAP, where: 'Meeting point', time: 'Bus leaves 5 PM', wallet: false, theme: 'ktri', prices: [100, 120, 50, 0] });
    expect(String(k.when)).toMatch(/^5 PM · Thursday 3 Dec/);
    expect(String(k.from)).toContain('50');
    // To be announced, when staff turn it on
    expect(await page.evaluate(`sessionTime({...allSessions().find(x=>x.id==='${KB}'),bike_slots:'{"_time":"17:00 - 17:00","_tba":true}'})`)).toBe('Bus departure time to be announced');
  });

  test('a member sees one transport card in Experiences and on the event picker, with the price from 50', async ({ page }) => {
    await custBoot(page);
    await expect(page.locator('#land-events .feat-card.feat-kt', { hasText: 'Transport' })).toHaveCount(1);
    await expect(page.locator('#land-events .feat-card', { hasText: 'Bike Van' })).toHaveCount(0);
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.ktb-card');
    await expect(card).toHaveCount(1);
    await expect(card.locator('.kt-k')).toHaveText('KAUST');
    await expect(card).toContainText('Round trip to KAUST Urban Beach');
    await expect(card).toContainText('Bus leaves 5 PM');
    await expect(card.locator('.ktb-from')).toContainText('50');
    await expect(card.locator('.mo-mark')).toHaveCount(1);
  });

  test('a rider who is not a member does not see it, gets no transport card on the KAUST Triathlon ticket, and no way into the booking', async ({ page }) => {
    const tri = { id: 'q1', session_id: KT, session_day: 'Friday', session_date: '2099-12-04', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0,
      registered_at: '2099-11-22T10:00:00Z', customer_id: 'c1', tri_race: 'oly', race_reg: 'yes' };
    await custBoot(page, { 'rpc:my_bookings': [tri], queue_entries: [tri] }, false);
    await expect(page.locator('#land-events .landing-events-grid')).toBeVisible();
    await expect(page.locator('#land-events .feat-card', { hasText: 'Transport' })).toHaveCount(0);
    expect(await page.evaluate(`_infoShowSess(allSessions().find(x=>x.id==='${KB}'))`)).toBe(false);
    await expect.poll(() => page.evaluate(`!!(S._infoMem&&!S._infoMem.busy)`)).toBe(true);
    const html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='q1')],{actions:true})`) as string;
    expect(html).not.toContain('Need a ride to KAUST?');
    expect(await page.evaluate(`_ktbOfferHtml()`)).toBe('');
    await page.evaluate(`_featOpen('${KB}')`);
    await expect(page.locator('#confirm-modal')).toContainText(/Community members/);
    expect(await page.evaluate('S.regStep||1')).toBe(1);
    await expect(page.locator('#ktb-opt-wrap')).toHaveCount(0);
  });

  test('booking both: the options, the gate question on the last step, one call that makes the pair, the transfer at 120, the place waits for the check', async ({ page }) => {
    await custBoot(page);
    const books = await captureRpc(page, 'customer_book_kt_trans', { ok: true, entries: [
      { id: 'bb1', session_id: KB, kt_trans: 'both', kt_pair: 'vv1', kt_gate: false, price: 120, queue_num: 1, status: 'waiting' },
      { id: 'vv1', session_id: KV, kt_trans: 'both', kt_pair: 'bb1', kt_gate: false, price: 0, queue_num: 1, status: 'waiting' }] });
    const created = await captureRpc(page, 'customer_create_booking', []);
    const sent = await captureRpc(page, 'customer_vl_ticket', true);
    await toOptions(page);
    await expect(page.locator('body')).toHaveClass(/\bktri-skin\b/);
    const opts = page.locator('#ktb-opt-wrap .ktb-opt');
    await expect(opts).toHaveCount(3);
    await expect(opts.nth(0).locator('.ktb-price')).toContainText('100');
    await expect(opts.nth(1).locator('.ktb-price')).toContainText('50');
    await expect(opts.nth(2).locator('.ktb-price')).toContainText('120');
    await expect(page.locator('#tab-register .ktb-panel')).toContainText('Bus leaves');
    await expect(page.locator('#tab-register .ktb-panel a.ktb-map')).toHaveAttribute('href', SAT_MAP);
    await page.locator('#ktb-next').click();
    expect(await page.evaluate('S.regStep')).toBe(2);
    await page.locator('#ktb-opt-wrap .ktb-opt[data-opt="both"]').click();
    // whose bike goes on the van: required for van and both
    await expect(page.locator('#ktb-bike-wrap .kt-sub')).toHaveText('Whose bike goes on the van?');
    await expect(page.locator('#ktb-bike-wrap .ktb-bk')).toHaveText(['My own bike', 'A bike I rented from MicroMobility']);
    await page.locator('#ktb-next').click();
    await expect(page.locator('#err-note').filter({ hasText: 'whose bike goes on the van?' })).toBeAttached();
    expect(await page.evaluate('S.regStep')).toBe(2);
    await page.locator('#ktb-bike-wrap .ktb-bk[data-bike="rented"]').click();
    await page.locator('#ktb-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register')).toContainText('Rented from MicroMobility');
    await expect(page.locator('#tab-register .cu-sum-total')).toContainText('120');
    // the last step: KAUST gate access, Yes or No, required; No shows the link and still books
    const kg = page.locator('#ktb-gate-wrap');
    await expect(kg.locator('.ktb-gate-q')).toHaveText('Do you have KAUST gate access?');
    await expect(kg).toContainText('when you register for the triathlon race, or when you book your hotel at KAUST');
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect(page.locator('#ktb-gate-wrap [data-group-err]')).toContainText('do you have KAUST gate access?'); // said at the question itself
    expect(books.length).toBe(0);
    await kg.locator('[data-gate="yes"]').click();
    await expect(page.locator('#ktb-gate-wrap .ktb-gate-go')).toHaveCount(0);
    await page.locator('#ktb-gate-wrap [data-gate="no"]').click();
    const go = page.locator('#ktb-gate-wrap a.ktb-gate-go');
    await expect(go).toHaveText('Book KAUST gate access');
    await expect(go).toHaveAttribute('href', GATE);
    await expect(go).toHaveAttribute('target', '_blank');
    await expect(go).toHaveAttribute('rel', 'noopener');
    if (!(await page.locator('#reg-waiver-cb').isChecked())) await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => books.length).toBe(1);
    expect(books[0]).toMatchObject({ p_id: 'c1', p_bus: KB, p_van: KV, p_opt: 'both', p_gate: false, p_bike: 'rented' });
    expect(String(books[0].p_waiver)).toMatch(/^activity-/);
    expect(created.length).toBe(0); // the one call does it all
    const gate = page.locator('#vl-ticket-gate');
    await expect(gate.locator('#vt-title')).toHaveText('Pay by bank transfer');
    await expect(gate).toContainText('Alinma Bank');
    await expect(gate).toContainText('SA82 0500 0068 2062 0017 5000');
    await expect(gate).toContainText('120');
    await expect(gate).toContainText(/KB[A-Z0-9]{1,6}/); // no hyphen: banks refuse one in the transfer note (2026-12-03)
    await expect(gate).not.toContainText('KB-');
    await gate.locator('input[type=file]').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await gate.locator('.pg-btn').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_answer: 'buy', p_entry_id: 'bb1' });
    // the booked page: two tickets (bus and van), no number, no QR; the van one is paid with the bus seat
    const booked = page.locator('#tab-register .ticket-card.th-ktri');
    await expect(booked).toHaveCount(2);
    await expect(booked.first()).toContainText('Payment needed');
    await expect(booked.first()).toContainText('Receipt sent');
    await expect(booked.nth(1)).toContainText('Paid together with it');
    await expect(page.locator('#tab-register .ticket-card .ticket-num')).toHaveCount(0);
  });

  test('full: a full bus greys Bus seat and Bus + van, a full van greys Van and Bus + van; the rest still books', async ({ page }) => {
    await custBoot(page, { 'rpc:kt_trans_full': { bus: true, van: false } });
    await toOptions(page);
    await expect(page.locator('#tab-register .ktb-full-note')).toHaveText('The bus is full. You can still send your bike on the van.');
    for (const o of ['bus', 'both']) {
      await expect(page.locator(`#ktb-opt-wrap .ktb-opt[data-opt="${o}"]`)).toBeDisabled();
      await expect(page.locator(`#ktb-opt-wrap .ktb-opt[data-opt="${o}"] .ktb-full`)).toHaveText('Full');
    }
    await expect(page.locator('#ktb-opt-wrap .ktb-opt[data-opt="van"]')).toBeEnabled();
    await expect(page.locator('#tab-register .ktb-panel')).not.toContainText(/\d+ (seats|places|left)/);
    await page.locator('#ktb-opt-wrap .ktb-opt[data-opt="van"]').click();
    await page.locator('#ktb-bike-wrap .ktb-bk[data-bike="own"]').click();
    await page.locator('#ktb-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    // the van full instead
    expect(await page.evaluate(`_ktbOptsHtml(null,'_ktbPick',null,{bus:false,van:true})`)).toMatch(/data-opt="van"[^]*Full[^]*data-opt="both"/);
    expect(await page.evaluate(`[_ktbOff('bus',{bus:false,van:true}),_ktbOff('van',{bus:false,van:true}),_ktbOff('both',{bus:false,van:true})]`)).toEqual([false, true, true]);
  });

  test('the server says BUS_FULL: the message, back to the options with the bus greyed', async ({ page }) => {
    await custBoot(page);
    await captureRpc(page, 'customer_book_kt_trans', { code: 'P0001', message: 'BUS_FULL', details: 'BUS_FULL' }, 400);
    await toOptions(page);
    await page.locator('#ktb-opt-wrap .ktb-opt[data-opt="bus"]').click();
    await expect(page.locator('#ktb-bike-wrap')).toHaveCount(0); // a bus seat alone: no bike question
    await page.locator('#ktb-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await page.locator('#ktb-gate-wrap [data-gate="yes"]').click();
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect(page.locator('#err-note').filter({ hasText: 'The bus is full. You can still send your bike on the van.' })).toBeAttached();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
    await expect(page.locator('#ktb-opt-wrap .ktb-opt[data-opt="bus"]')).toBeDisabled();
    await expect(page.locator('#ktb-opt-wrap .ktb-opt[data-opt="van"]')).toBeEnabled();
  });

  test('My Bookings: waiting until staff approve, then the QR code and the number; no change of option; the gate box until Yes', async ({ page }) => {
    const wait = row('m1', { vl_ticket: 'buy', vl_receipt_at: '2099-12-02T11:00:00Z', kt_gate: false });
    await custBoot(page, { queue_entries: [wait], 'rpc:my_bookings': [wait] });
    const gates = await captureRpc(page, 'customer_set_kt_gate', { ok: true, kt_gate: true });
    let html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='m1')],{actions:true})`) as string;
    expect(html).toContain('Payment needed');
    expect(html).toContain('Bus seat');
    expect(html).toContain('Receipt sent');
    expect(html).toContain('To change, cancel and book again.');
    expect(html).toContain('Round trip to KAUST Urban Beach');
    expect(html).not.toMatch(/#3(?!9;)/); // no number (an escaped apostrophe is &#39;)
    await page.evaluate(`setCustTab('myrides')`);
    const box = page.locator('#tab-myrides .ktb-gate-tk');
    await expect(box.locator('a.ktb-gate-go')).toHaveAttribute('href', GATE);
    await box.locator('.ktb-gate-have').click();
    await expect.poll(() => gates.length).toBe(1);
    expect(gates[0]).toMatchObject({ p_entry: 'm1', p_yes: true });
    await expect(page.locator('#tab-myrides .ktb-gate-tk')).toHaveCount(0);
    await page.evaluate(`(()=>{const e=getQueue().find(e=>e.id==='m1');e.paid=true;e.pay_method='transfer';})()`);
    html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='m1')],{actions:true})`) as string;
    expect(html).not.toContain('Payment needed');
    expect(html).toContain('#3');
    expect(html).toContain('Receipt confirmed');
  });

  test('the driver and bus documents: a bus seat sees the gate pass box and the pictures (read on demand, never cached); a van seat does not', async ({ page }) => {
    const bus = row('m5', { kt_trans: 'both', kt_pair: 'm6', price: 120 });
    const van = row('m6', { session_id: KV, kt_trans: 'van', price: 50, queue_num: 2 });
    await custBoot(page, { queue_entries: [bus, van], 'rpc:my_bookings': [bus, van] });
    const docs = await captureRpc(page, 'customer_kt_bus_docs', []);
    const html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='m5')],{actions:true})`) as string;
    expect(html).toContain('KAUST gate pass');
    expect(html).toContain('You must apply for your KAUST gate pass through your hotel, with your own details and the driver&#39;s details below.');
    expect(html).toContain('ktb-docs-soon');
    await expect.poll(() => docs.length).toBeGreaterThan(0);
    expect(docs[0]).toMatchObject({ p_id: 'c1' });
    expect(await page.evaluate(`_ktbTkHtml(getQueue().find(e=>e.id==='m6'),false)`)).not.toContain('KAUST gate pass');
    // the pictures, from the call (a tiny generated picture, never a real document)
    await page.unroute(/\/rest\/v1\/rpc\/customer_kt_bus_docs/);
    await captureRpc(page, 'customer_kt_bus_docs', [{ label: 'reg', img: 'data:image/png;base64,' + PNG }, { label: 'driver', img: 'data:image/png;base64,' + PNG }]);
    await page.evaluate(`_ktbDocsLoad(true)`);
    await expect.poll(() => page.evaluate(`(S._ktbDocs&&S._ktbDocs.v||[]).length`)).toBe(2);
    await page.evaluate(`setCustTab('myrides')`);
    const pics = page.locator('#tab-myrides .ktb-docs .ktb-doc img');
    await expect(pics).toHaveCount(2);
    await expect(pics.first()).toHaveAttribute('alt', 'Bus registration');
    await expect(pics.nth(1)).toHaveAttribute('alt', 'Driver ID and licence');
    await pics.first().click();
    await expect(page.locator('#photo-lightbox img')).toHaveAttribute('src', /^data:image\/png;base64,/);
    // kept in memory only: nothing on the device holds the pictures
    expect(await page.evaluate(`(()=>{let n=0;for(let i=0;i<localStorage.length;i++){const v=localStorage.getItem(localStorage.key(i))||'';if(v.includes('${PNG.slice(0, 24)}'))n++;}return n;})()`)).toBe(0);
  });

  test('the KAUST Triathlon ticket offers the transport to a member, found by its kind, until it leaves or the account holds one', async ({ page }) => {
    const tri = { id: 'q1', session_id: KT, session_day: 'Friday', session_date: '2099-12-04', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0,
      registered_at: '2099-11-22T10:00:00Z', customer_id: 'c1', tri_race: 'oly', race_reg: 'yes' };
    await custBoot(page, { 'rpc:my_bookings': [tri], queue_entries: [tri] });
    await expect.poll(() => page.evaluate(`_infoMember()`)).toBe(true);
    let html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='q1')],{actions:true})`) as string;
    expect(html).toContain('Need a ride to KAUST?');
    expect(html).toContain(`_ktbOfferGo`);
    expect(await page.evaluate(`(()=>{const s=_sessGet('${KB}'),o={...s};s.session_date='2000-12-03';const a=_ktbSess();Object.assign(s,o);s.status='closed';const b=_ktbSess();Object.assign(s,o);return [a,b,_ktbSess()&&_ktbSess().id];})()`)).toEqual([null, null, KB]);
    const held = await page.evaluate(`(()=>{const q=getQueue();q.push({id:'m2',sessionId:'${KV}',customerId:'c1',status:'waiting',ktTrans:'van',paid:false,price:50,queueNum:1,name:'Sara Haddad'});return _ktbHeld();})()`);
    expect(held).toBe(true);
    html = await page.evaluate(`renderBookingTicket([getQueue().find(e=>e.id==='q1')],{actions:true})`) as string;
    expect(html).not.toContain('Need a ride to KAUST?');
  });

  test('the migrations: two sessions, one booking call, full as yes or no, the pair moving together, the gate, the session script', async () => {
    const sql = readFileSync('supabase/migrations/20261202230000_ktbus_two_sessions.sql', 'utf8');
    expect(sql).toContain("then case p_opt when 'van' then 50::numeric when 'both' then 0::numeric end");
    expect(sql).toContain("else case p_opt when 'bus' then 100::numeric when 'both' then 120::numeric end");
    expect(sql).toMatch(/customer_book_kt_trans\(p_id text, p_token text, p_bus text, p_van text, p_opt text,\s+p_gate boolean, p_waiver text default null, p_bike text default null\)/);
    expect(sql).toContain("raise exception 'NOT_MEMBER'");
    expect(sql).toContain("detail = 'ONE_PER_SESSION'");
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('ktbus:' || v_sid))");
    expect(sql).toContain("'VAN_FULL' else 'BUS_FULL'");
    expect(sql).toContain('create or replace function public.kt_trans_full(p_bus text, p_van text)');
    expect(sql).toContain('create trigger trg_kt_pair_follow');
    expect(sql).toContain('alter table public.queue_entries add column if not exists kt_gate boolean;');
    expect(sql).toContain("raise exception 'NO_CHANGE'");
    expect(sql).toContain("raise exception 'BIKE_REQUIRED'");
    expect(sql).toContain("check (kt_bike is null or kt_bike in ('own', 'rented'))");
    expect(sql).toContain("values ('20261202230000', 'ktbus_two_sessions')");
    const d = readFileSync('supabase/migrations/20261202235000_ktbus_bus_docs.sql', 'utf8');
    expect(d).toContain('alter table public.kt_bus_docs enable row level security;');
    expect(d).toContain('revoke all on table public.kt_bus_docs from public, anon, authenticated;');
    expect(d).toContain("_staff_mod('sessions', true)");
    expect(d).toContain("and q.kt_trans in ('bus', 'both')");
    expect(d).toContain("cron.schedule('mm-kt-bus-docs'");
    expect(d).toContain("(now() at time zone 'Asia/Riyadh')::date - 2");
    expect(d).toContain("values ('20261202235000', 'ktbus_bus_docs')");
    for (const f of ['20261202160000_ktri_transport.sql', '20261202190000_ktbus_bus_cap.sql']) expect(readFileSync(`supabase/migrations/${f}`, 'utf8')).not.toContain('kt_pair');
    const chk = readFileSync('supabase/checks/ktri-transport-sessions-2026-12-03.sql', 'utf8');
    expect(chk).toContain("('2026-12-03-kb', 'Thursday', '2026-12-03', 15, 'open', '{\"_time\":\"17:00 - 17:00\",\"_tba\":false,\"_veh\":\"bus\"}'");
    expect(chk).toContain("('2026-12-03-kv', 'Thursday', '2026-12-03', 15, 'open', '{\"_time\":\"17:00 - 17:00\",\"_tba\":false,\"_veh\":\"van\"}'");
  });
});

test.describe('@staff:bookings KAUST Triathlon Transport', () => {
  test('staff see the option, the pair, the gate and the proof; Confirm approves; each session counts its own places', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [kb, kv, sat], bikes: [], queue_entries: [
      row('q4', { kt_trans: 'both', price: 120, kt_pair: 'q7', vl_ticket: 'buy', vl_receipt_at: '2099-12-02T10:00:00Z', customer_id: 'c4', name: 'Nora Saleh', kt_gate: null }),
      row('q7', { session_id: KV, kt_trans: 'both', price: 0, kt_pair: 'q4', customer_id: 'c4', name: 'Nora Saleh', kt_gate: null }),
      row('q5', { session_id: KV, kt_trans: 'van', price: 50, customer_id: 'c5', name: 'Omar Ali', queue_num: 4, kt_gate: false, kt_bike: 'rented' }),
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
    await expect(page.locator('#tab-queue .ktb-sum')).toContainText('Bus: 2 of 15');
    expect(await page.evaluate(`_ktbSumHtml(getQueue())`)).toContain('Bike van: 2 of 15');
    const cell = await page.evaluate(`_ktbStCell(getQueue().find(e=>e.id==='q4'))`) as string;
    expect(cell).toContain('Bus + van');
    expect(cell).toContain('with van');
    expect(cell).toMatch(/KB[A-Z0-9]{1,6}/);
    expect(cell).not.toContain('KB-');
    expect(cell).toContain('Receipt to check');
    expect(cell).toContain('Gate: —');
    const vcell = await page.evaluate(`_ktbStCell(getQueue().find(e=>e.id==='q7'))`) as string;
    expect(vcell).toContain('with bus');
    expect(vcell).not.toContain('Receipt');
    const c5 = await page.evaluate(`_ktbStCell(getQueue().find(e=>e.id==='q5'))`) as string;
    expect(c5).toContain('Gate: No');
    expect(c5).toContain('Rented from MicroMobility');
    // the ticket line
    expect(await page.evaluate(`_ktbTkHtml(getQueue().find(e=>e.id==='q5'),false)`)).toMatch(/Your bike[^]*Rented from MicroMobility/);
    expect(await page.evaluate(`[_sfTheme(_sessGet('${KB}')),KIND_IC.ktbus,_editSeats(_sessGet('${KV}')),_noGroupAdd(_sessGet('${KV}')),_paidToOrg({paid:true,pay_method:'transfer',sessionId:'${KB}'})]`)).toEqual(['ktri', 'bus', true, true, false]);
    await page.evaluate(`_vtRcptOpen('q4')`);
    await page.locator('#vl-staff-host').getByRole('button', { name: 'Confirm receipt' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_entry_id: 'q4', p_ok: true });
  });

  test('the transport editor offers every option and moves the pair on the server (staff_set_kt_trans); a database without it keeps the pair whole', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [kb, kv, sat], bikes: [], queue_entries: [
      row('q4', { kt_trans: 'both', price: 120, kt_pair: 'q7', customer_id: 'c4', name: 'Nora Saleh' }),
      row('q7', { session_id: KV, kt_trans: 'both', price: 0, kt_pair: 'q4', customer_id: 'c4', name: 'Nora Saleh' }),
      row('q6', { kt_trans: 'bus', price: 100, customer_id: 'c6', name: 'Lina Omar', queue_num: 5 }),
    ] });
    const calls = await captureRpc(page, 'staff_set_kt_trans', { ok: true, entries: [
      { id: 'q7', session_id: KV, status: 'waiting', paid: false, price: 50, kt_trans: 'van', kt_pair: null },
      { id: 'q4', session_id: KB, status: 'cancelled', paid: false, price: 120, kt_trans: 'both', kt_pair: null }] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`setStaffTab('queue');_ktbStEdit('q7')`);
    await expect(page.locator('#kbst-opt option')).toHaveCount(3);
    await page.locator('#kbst-opt').selectOption('van');
    await page.locator('#kbst-save').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_entry: 'q7', p_opt: 'van' });
    await expect.poll(() => page.evaluate(`['q7','q4'].map(id=>{const e=getQueue().find(x=>x.id===id);return [e.ktTrans,e.ktPair,e.price,e.status];})`))
      .toEqual([['van', null, 50, 'waiting'], ['both', null, 120, 'cancelled']]);
    // the server refuses a paid row in words
    await page.unroute(/\/rest\/v1\/rpc\/staff_set_kt_trans/);
    await page.route(/\/rest\/v1\/rpc\/staff_set_kt_trans/, (r) => r.fulfill({ status: 400, headers: JSON_HDR, body: JSON.stringify({ code: 'P0001', message: 'PAID: A paid transport booking is not changed. Mark it unpaid first.' }) }));
    await page.evaluate(`_ktbStEdit('q6')`);
    await page.locator('#kbst-opt').selectOption('both');
    await page.locator('#kbst-save').click();
    await expect(page.locator('body')).toContainText('Mark it unpaid first');
    // a database before the function: only what keeps a pair whole is offered
    await page.unroute(/\/rest\/v1\/rpc\/staff_set_kt_trans/);
    await page.route(/\/rest\/v1\/rpc\/staff_set_kt_trans/, (r) => r.fulfill({ status: 404, headers: JSON_HDR, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.staff_set_kt_trans' }) }));
    await page.locator('#kbst-save').click();
    await expect.poll(() => page.evaluate('S._ktbRpcGone')).toBe(true);
    await expect(page.locator('#kbst-opt option')).toHaveCount(1);
    await expect(page.locator('#kbst-opt option')).toHaveAttribute('value', 'bus');
  });

  test('the bus session editor: the driver and bus documents, listed, uploaded and deleted; none on the van session', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [kb, kv, sat], bikes: [], queue_entries: [] });
    const list = await captureRpc(page, 'staff_kt_bus_docs', [{ id: 'd1', label: 'reg', img: 'data:image/png;base64,' + PNG, sort: 0 }]);
    const puts = await captureRpc(page, 'staff_kt_bus_docs_put', 'd2');
    const dels = await captureRpc(page, 'staff_kt_bus_docs_del', true);
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions');startEditSession('${KB}')`);
    const box = page.locator('.ktb-docs-st');
    await expect(box).toContainText('Driver and bus documents');
    await expect.poll(() => list.length).toBeGreaterThan(0);
    expect(list[0]).toEqual({ p_session: KB });
    await expect(box.locator('.ktb-doc-row')).toHaveCount(1);
    await expect(box.locator('.ktb-doc-row')).toContainText('Bus registration');
    await box.locator('#ktb-doc-kind').selectOption('driver');
    await box.locator('.ktb-doc-pick input[type=file]').setInputFiles({ name: 'd.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
    await expect.poll(() => puts.length).toBe(1);
    expect(puts[0]).toMatchObject({ p_session: KB, p_label: 'driver' });
    expect(String(puts[0].p_img)).toMatch(/^data:image\/jpeg;base64,/);
    // Delete asks twice
    await box.locator('.ktb-doc-row button').first().click();
    expect(dels.length).toBe(0);
    await box.locator('.ktb-doc-row button').first().click();
    await expect.poll(() => dels.length).toBe(1);
    expect(dels[0]).toEqual({ p_id: 'd1' });
    await page.evaluate(`startEditSession('${KV}')`);
    await expect(page.locator('.ktb-docs-st')).toHaveCount(0);
  });

  test('the new session form makes a Bus or a Bike van session: 15 places, 5 PM, members only, -kb / -kv', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [sat], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-ktbus').click();
    await expect(page.locator('#tab-sessions .ev-pick.ev-ktbus')).toHaveText('KAUST Triathlon Transport');
    await expect(page.locator('#ns-spots')).toHaveValue('15');
    await expect(page.locator('#ns-tba')).not.toBeChecked();
    expect(await page.evaluate(`[S.newSessStartTime,_nsComm(),_nsSeats(),_nsKind(),_sessIdSuffix('ktbus')]`)).toEqual(['17:00', true, true, 'ktbus', '-kb']);
    await page.locator('#tab-sessions .ktb-veh [data-veh="van"]').click();
    expect(await page.evaluate(`[S.newSessVeh,_sessIdSuffix('ktbus'),S.newSessTitle]`)).toEqual(['van', '-kv', 'KAUST Triathlon Bike Van']);
  });
});
