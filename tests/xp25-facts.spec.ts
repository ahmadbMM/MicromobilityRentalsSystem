import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';

// The ticket's facts (2026-12-27): the rider's group with its distance, pace and gathering place; what to bring; the bike staff
// set aside; the rider's note on the Collection list; and a calendar address that names the group. All data is made up.
const SAT = '2099-02-07', TUE = '2099-02-03';
const LVL = { beg: { p: 20, gather: 'Left of the gate, yellow flag', gather_ar: 'يسار البوابة، العلم الأصفر' }, int: { p: 28 } };
const sat = (slots: object = {}, o: object = {}) => ({ id: SAT, day: 'Saturday', session_date: SAT, capacity: 60, spots: 60, status: 'open', created_at: 1, event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: false,
  bike_slots: JSON.stringify({ _time: '05:00 - 05:30', _total: 60, _lvl: LVL, ...slots }), ...o });
const tue = (slots: object = {}) => ({ id: TUE, day: 'Tuesday', session_date: TUE, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20, ...slots }) });
const bk = (o: object = {}) => ({ id: 'q1', session_id: TUE, session_date: TUE, session_day: 'Tuesday', name: 'Omar Rider', customer_id: 'c1', queue_num: 7, status: 'waiting', paid: false, price: 75, height: 176, size: 'M',
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', assigned_bike_id: null, reserved: false, reserved_bike_no: null, ...o });
const sbk = (o: object = {}) => bk({ session_id: SAT, session_date: SAT, session_day: 'Saturday', ride_group: 'beg', approval: 'approved', type_preference: 'Any', price: 0, ...o });
const BIKE = { id: 'b23', name: 'Falcon', type: 'Hybrid', size: 'M', status: 'available', bike_number: 23 };
const biz = (v: object) => [{ key: 'biz.public', value: v }];

async function rider(page: Page, s: unknown, rows: unknown[], now: string, o: { biz?: object; bikes?: unknown[]; lang?: string } = {}) {
  await page.clock.setFixedTime(new Date(now));
  await stubSupabase(page, { sessions: [s], 'rpc:list_sessions': [s], bikes: o.bikes || [], customers: [], queue_entries: rows, 'rpc:my_bookings': rows, site_content: o.biz ? biz(o.biz) : [] } as never);
  await loginCustomer(page, { id: 'c1', name: 'Omar Rider' });
  await page.goto('/'); await waitForSb(page);
  await page.evaluate(`setLang('${o.lang || 'en'}');setCustTab('myrides')`);
  await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
  return page.locator('#tab-myrides .ticket-card').first();
}

test('the group, its distance and pace; where it gathers from 18:00 the evening before', async ({ page }) => {
  const tk = await rider(page, sat(), [sbk()], '2099-02-06T17:59:00+03:00');
  await expect(tk.locator('.tk-grp')).toHaveText('Beginners’ group · 20 km · About 20 km/h');
  await expect(tk).not.toContainText('yellow flag');
  await page.clock.setFixedTime(new Date('2099-02-06T18:00:00+03:00'));
  await page.evaluate('renderMyRides()');
  await expect(tk.locator('.tk-know')).toContainText('Left of the gate, yellow flag');
  // moved by the desk to a group with no text: the words follow and nothing is invented
  await page.evaluate(`S.queue[0].rideGroup='int';renderMyRides()`);
  await expect(tk.locator('.tk-grp')).toHaveText('Intermediates’ group · 40 km · About 28 km/h');
  await expect(tk).not.toContainText('Where to gather');
});

test('checked in: the status line says where the group gathers; not before the place is given', async ({ page }) => {
  const tk = await rider(page, sat(), [sbk({ status: 'active', checked_in_at: '2099-02-07T01:40:00Z' })], '2099-02-07T04:45:00+03:00');
  await expect(tk.locator('.cu-cue-txt')).toHaveText('Checked in. Beginners’ group: Left of the gate, yellow flag');
  await expect(tk.locator('.tk-know')).toHaveCount(0);
  await page.evaluate(`Object.assign(S.queue[0],{status:'waiting',approval:'pending'});renderMyRides()`);
  await expect(tk.locator('.tk-grp')).toBeVisible();
  await expect(tk).not.toContainText('yellow flag');
});

test('Friday: distance and pace; one ride has no group; Home names the group', async ({ page }) => {
  const fri = { ...sat({ _lvl: { f60: { p: 27 } } }), ride_kind: 'fri' };
  const tk = await rider(page, fri, [sbk({ ride_group: 'f60', type_preference: 'Own' })], '2099-02-01T12:00:00+03:00');
  await expect(tk.locator('.tk-grp')).toHaveText('60 km · About 27 km/h');
  await page.evaluate(`S.queue[0].rideGroup='f80';renderMyRides()`);
  await expect(tk.locator('.tk-grp')).toHaveText('80 km · Avg 32 km/h');
  await page.evaluate(`S.sessions[0].bike_slots=JSON.stringify({_time:'05:00 - 05:30',_one:1,_km:{all:75},_lvl:{all:{p:30}}});S.queue[0].rideGroup=null;renderMyRides()`);
  await expect(tk.locator('.tk-grp')).toHaveText('75 km · About 30 km/h');
  await page.evaluate(`S.sessions=[${JSON.stringify(sat())}];S.queue[0].rideGroup='beg';showView('landing');renderLandingAvail()`);
  await expect(page.locator('.land-today-v')).toContainText('Beginners’ group');
});

const ALL = { jcc: ['water', 'shoes', 'lights', 'tube', 'pay'], saturday: ['water', 'pay'] };
test('what to bring fits the booking; nothing set shows nothing', async ({ page }) => {
  const tk = await rider(page, tue(), [bk()], '2099-02-01T12:00:00+03:00', { biz: { bring_usual: ALL } });
  const li = tk.locator('.tk-know li');
  await expect(li).toHaveText(['Water', 'Closed shoes', 'Card or cash']);
  await page.evaluate(`Object.assign(S.queue[0],{typePreference:'Own',price:0});renderMyRides()`);
  await expect(li).toHaveText(['Water', 'Closed shoes', 'Bike lights', 'Spare tube']);
  // a party of two, one on their own bike
  await page.evaluate(`S.queue.push({...S.queue[0],id:'q2',name:'Maya Rider',queueNum:8,typePreference:'Hybrid',price:75});renderMyRides()`);
  await expect(tk.locator('.br-own')).toHaveText(/With your own bike\s*Bike lights\s*Spare tube/);
  // this date's own answer: nothing; and staff's words
  await page.evaluate(`S.sessions[0].bike_slots=JSON.stringify({_time:'21:00 - 23:00',_more:{br:[]}});renderMyRides()`);
  await expect(tk.locator('.tk-know')).toHaveCount(0);
  await page.evaluate(`S.sessions[0].bike_slots=JSON.stringify({_time:'21:00 - 23:00',_more:{br:['towel'],be:'A smile',ie:'Gate 3 only',me:'By the tower'}});renderMyRides()`);
  await expect(tk.locator('.tk-know')).toHaveText([/What to bring\s*Towel\s*A smile/, /Important\s*Gate 3 only/, /Meeting point\s*By the tower/]);
  await page.evaluate(`showSessInfo('${TUE}')`);
  await expect(page.locator('.ev-info-facts')).toContainText('A smile');
  await expect(page.locator('.ev-info-facts .pl-ticks li')).toHaveText(['Towel']);
});

test('a free ride says nothing of paying; the meeting point note stands; a past ticket has no list', async ({ page }) => {
  const s = sat({ _more: { me: 'By the tower' } });
  const tk = await rider(page, s, [sbk({ price: null })], '2099-02-01T12:00:00+03:00', { biz: { bring_usual: ALL } });
  await expect(tk.locator('.tk-know li')).toHaveText(['Water']);
  await expect(tk).toContainText('By the tower');
  await page.evaluate(`document.body.insertAdjacentHTML('beforeend','<div id="t-past">'+renderBookingTicket(S.queue,{bookAgain:true})+'</div>')`);
  await expect(page.locator('#t-past .ticket-card')).toHaveCount(1);
  await expect(page.locator('#t-past .tk-know')).toHaveCount(0);
});

test('set aside for you: follows staff, and goes without signal', async ({ page }) => {
  const row = bk({ assigned_bike_id: 'b23' });
  const tk = await rider(page, tue(), [row, bk({ id: 'q2', name: 'Maya Rider', queue_num: 8, reserved: true, reserved_bike_no: 41 }), bk({ id: 'q3', name: 'Sami Rider', queue_num: 9 })], '2099-02-03T19:00:00+03:00', { bikes: [BIKE] });
  await expect(tk.locator('.cu-tr-row')).toHaveText([/Omar Rider.*Set aside for you: bike 23/s, /Maya Rider.*Set aside for you: bike 41/s, /Sami Rider/]);
  await expect(tk.locator('.tk-sa')).toHaveCount(2);
  // staff give another bike to one and release the other: the ticket's own read brings it
  let answer: unknown = [{ id: 'q1', status: 'waiting', assigned_bike_id: null, reserved: true, reserved_bike_no: 12 }, { id: 'q2', status: 'waiting', assigned_bike_id: null, reserved: false, reserved_bike_no: null }], code = 200;
  await page.route('**/rest/v1/rpc/my_bookings*', (r) => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: code, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(answer) }));
  await page.evaluate('_saGo()');
  await expect(tk.locator('.tk-sa')).toHaveText(['Set aside for you: bike 12']);
  code = 500; answer = { message: 'down' };
  await page.evaluate('_saRead()'); await page.evaluate('_saRead()');
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  // the next good read brings the line back
  code = 200; answer = [{ id: 'q1', status: 'waiting', assigned_bike_id: null, reserved: true, reserved_bike_no: 12 }];
  await page.evaluate('_saGo(1)');
  await expect(tk.locator('.tk-sa')).toHaveText(['Set aside for you: bike 12']);
  // the phone's own copy, and a ride called off, promise no bike
  await page.evaluate('S._cacheOnly=true;renderMyRides()');
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await page.evaluate(`S._cacheOnly=false;S.sessions[0].ride_status='cancelled';renderMyRides()`);
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await page.evaluate(`S.sessions[0].ride_status=null`);
  await page.evaluate(`S._saBad=0;S.bikes=[{...${JSON.stringify(BIKE)},status:'maintenance'}];Object.assign(S.queue[0],{assignedBikeId:'b23',reserved:false});renderMyRides()`);
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await expect(tk).not.toContainText('Falcon');
});

test('the bike set aside is asked again only where it shows: every 30 seconds on the day, every five minutes before', async ({ page }) => {
  const row = bk({ assigned_bike_id: 'b23' });
  const tk = await rider(page, tue(), [row], '2099-02-01T12:00:00+03:00', { bikes: [BIKE] });
  await expect(tk.locator('.tk-sa')).toHaveCount(1);
  let n = 0;
  await page.route('**/rest/v1/rpc/my_bookings*', (r) => { if (r.request().method() === 'OPTIONS') return r.fallback(); n++; return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([row]) }); });
  const tick = async () => { n = 0; await page.evaluate('_saGo(1)'); await page.waitForTimeout(400); return n; };
  expect(await tick()).toBe(0); // two days ahead, just looked
  await page.clock.setFixedTime(new Date('2099-02-01T12:06:00+03:00'));
  expect(await tick()).toBe(1);
  await page.clock.setFixedTime(new Date('2099-02-03T19:00:00+03:00'));
  expect(await tick()).toBe(1);
  expect(await tick()).toBe(1);
  await page.evaluate(`setCustTab('account')`);
  await expect(page.locator('#tab-myrides [data-sa]')).toHaveCount(1); // still in the page, unseen
  expect(await tick()).toBe(0);
});

test('where to gather waits for a meeting point not told yet, and goes with a ride called off', async ({ page }) => {
  const tk = await rider(page, sat({}, { reveal_at: '2099-02-06T19:00:00Z' }), [sbk()], '2099-02-06T20:00:00+03:00');
  await expect(tk.locator('.tk-grp')).toBeVisible();
  await expect(tk).not.toContainText('yellow flag');
  await page.evaluate(`S.sessions[0].reveal_at=null;renderMyRides()`);
  await expect(tk).toContainText('yellow flag');
  await page.evaluate(`S.sessions[0].ride_status='cancelled';renderMyRides()`);
  await expect(tk).not.toContainText('yellow flag');
});

test('a free yoga session with card or cash alone ticked keeps its own line of what to bring', async ({ page }) => {
  await rider(page, tue(), [bk()], '2099-02-01T12:00:00+03:00');
  const y = (br: string[]) => page.evaluate(`_ygKnowHtml(${JSON.stringify({ ...sat({ _more: { br } }), ride_kind: 'yoga' })}).includes(t('ygBringV'))`);
  expect(await y(['pay'])).toBe(true);
  expect(await y(['mat'])).toBe(false);
});

test('a Saturday bike set aside is told only once the place is given', async ({ page }) => {
  const tk = await rider(page, sat({}, { hide_queue: true }), [sbk({ assigned_bike_id: 'b23' })], '2099-02-01T12:00:00+03:00', { bikes: [BIKE] });
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await expect(tk).not.toContainText('Falcon');
  await page.evaluate(`S.sessions[0].hide_queue=false;renderMyRides()`);
  await expect(tk.locator('.tk-sa')).toHaveText('Set aside for you: bike 23');
});

test('no signal: the list stays, the bike set aside does not; a waitlisted rider has no bike; the group in its colour', async ({ page, context }) => {
  const tk = await rider(page, tue({ _more: { br: ['water'] } }), [bk({ assigned_bike_id: 'b23' })], '2099-02-01T12:00:00+03:00', { bikes: [BIKE] });
  await expect(tk.locator('.tk-sa')).toHaveText('Set aside for you: bike 23');
  await context.setOffline(true);
  await page.evaluate('renderMyRides()');
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await expect(tk.locator('.tk-know li')).toHaveText(['Water']);
  await context.setOffline(false);
  await page.evaluate(`S.queue[0].status='waitlist';renderMyRides()`);
  await expect(tk.locator('.tk-sa')).toHaveCount(0);
  await expect(tk).not.toContainText('Falcon');
  await page.evaluate(`S.sessions=[${JSON.stringify(sat())}];Object.assign(S.queue[0],{status:'waiting',sessionId:'${SAT}',sessionDate:'${SAT}',rideGroup:'beg',approval:'approved'});renderMyRides()`);
  const col = () => tk.locator('.tk-grp b').evaluate((e) => getComputedStyle(e).color);
  const beg = await col();
  await page.evaluate(`S.queue[0].rideGroup='int';renderMyRides()`);
  expect(await col()).not.toBe(beg);
});

test('Arabic', async ({ page }) => {
  const tk = await rider(page, sat({ _more: { br: ['water'] } }), [sbk({ assigned_bike_id: 'b23' })], '2099-02-06T20:00:00+03:00', { bikes: [BIKE], lang: 'ar' });
  await expect(tk).toContainText('يسار البوابة، العلم الأصفر');
  await expect(tk).toContainText('محجوزة لك: الدراجة 23');
  await expect(tk.locator('.tk-know li')).toHaveText(['ماء']);
});

async function staff(page: Page, tables: object) {
  await page.clock.setFixedTime(new Date('2099-02-03T20:40:00+03:00'));
  await stubSupabase(page, { sessions: [tue(), sat()], bikes: [BIKE], customers: [], queue_entries: [], ...tables } as never);
  await unlockStaff(page); await page.goto('/'); await waitForSb(page);
  await page.waitForFunction('S.dataLoaded');
}
test('the session form: ticks start from the usual list, a date keeps its own; copies carry them', async ({ page }) => {
  await staff(page, {});
  await page.evaluate(`_BIZ={bring_usual:{jcc:['water','shoes'],saturday:['water']}};setStaffTab('sessions');S.showAddSession=true;S.newSessEvent='community';S._moreOpen='newSessMore';S._lvlOpen='newSessLvl';renderSessions()`);
  const br = page.locator('#newSessMore-br'), usual = br.locator('[data-br-usual]');
  await expect(br.locator('[aria-pressed=true]')).toHaveText(['Water']);
  await expect(usual).toBeHidden();
  await br.getByRole('button', { name: 'Snack' }).click();
  await expect(br.locator('[aria-pressed=true]')).toHaveText(['Water', 'Snack']);
  await expect(usual).toBeVisible();
  await page.locator('#newSessLvl-beg-ga').fill('Left of the gate');
  const slots = await page.evaluate(`(()=>{const o={};_moreSlot(o,'newSessMore');_lvlSlot(o,'newSessLvl',_nsLvlGroups());return o})()`);
  expect(slots).toEqual({ _more: { br: ['water', 'snack'] }, _lvl: { beg: { gather: 'Left of the gate' } } });
  // a gathering place alone is no level: nothing on the cards or in Details, and Same as Beginners leaves it behind
  expect(await page.evaluate(`[_lvlCardTxt({ride_kind:'saturday',event_kind:'community',bike_slots:${JSON.stringify(JSON.stringify(slots))}}),(_lvlCopy('newSessLvl','beg','int'),S.newSessLvl.int.gather||'')]`)).toEqual(['', '']);
  await usual.click();
  expect(await page.evaluate(`_moreSlot({},'newSessMore')`)).toEqual({});
  const s = sat({ _more: { br: [] } });
  const out = await page.evaluate(`(()=>{const s=${JSON.stringify(s)},T={};_nsCopy(s,T);const wk=JSON.parse(_n6sCopyRow(s,7).bike_slots),o={_lvl:{int:{p:30}}};_brKeep(o,JSON.parse(s.bike_slots));return[T.newSessMore.br,T.newSessLvl.beg.gather,wk._more.br,wk._lvl.beg.gather,o]})()`);
  expect(out).toEqual([[], LVL.beg.gather, [], LVL.beg.gather, { _more: { br: [] }, _lvl: { int: { p: 30 }, beg: { gather: LVL.beg.gather, gather_ar: LVL.beg.gather_ar } } }]);
});

test('Settings: the usual list per kind is saved, own-bike things only where people ride', async ({ page }) => {
  let sent: unknown = null;
  await staff(page, {});
  await page.route('**/rest/v1/rpc/staff_set_biz*', (r) => { if (r.request().method() === 'OPTIONS') return r.fallback(); sent = r.request().postDataJSON(); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify((sent as { p_patch: object }).p_patch) }); });
  await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
  const c = page.locator('[data-biz-card=bring]');
  await expect(c.locator('[data-biz-br="swim:lights"]')).toHaveCount(0);
  await c.locator('details', { hasText: 'Saturday' }).first().locator('summary').click();
  await c.locator('[data-biz-br="saturday:water"]').check();
  await c.locator('[data-biz-br="saturday:lights"]').check();
  await page.locator('#biz-save-bring').click();
  await expect.poll(() => sent).toEqual({ p_patch: { bring_usual: { saturday: ['water', 'lights'] } } });
});

test('the Collection list shows the note once, under the rider who wrote it', async ({ page }) => {
  const at = '2099-02-03T17:30:00Z', on = { status: 'active', checked_in_at: at, handed_at: null, collect_area: null };
  await staff(page, { queue_entries: [bk({ ...on, rider_note: 'Bike 23 please, softer seat' }), bk({ ...on, id: 'q2', name: 'Maya Rider', queue_num: 8 })] });
  await page.waitForFunction('getQueue().length>1');
  await page.evaluate(`setStaffTab('queue',{sid:'${TUE}'});S.queueView='collect';S.coArea='all';renderStaffQueue()`);
  await expect(page.locator('.co-note')).toHaveText(['Bike 23 please, softer seat']);
  await expect(page.locator('.co-row[data-id=q1] .co-note')).toBeVisible();
  // the first is handed: the note goes on to the rider of the booking who still waits
  await page.evaluate(`Object.assign(_qGet('q1'),{handedAt:'${at}'});renderCollect()`);
  await expect(page.locator('.co-row[data-id=q2] .co-note')).toBeVisible();
  expect(readFileSync('display.js', 'utf8')).not.toContain('rider_note');
});

test('the calendar address names the group and its distance', async () => {
  const mod = await freshModule('functions/api/ics.js') as { onRequestGet: (c: unknown) => Promise<Response> };
  const real = globalThis.fetch;
  const item = (id: string, o: object) => ({ id, date: SAT, time: '05:00 - 05:30', ek: 'community', rk: 'saturday', appr: true, title: null, title_ar: null, gender_only: null, meet: null, loc: null, held: false, ...o });
  globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, lang: 'en', items: [item('a', { rg: 'beg', km: '22.5' }), item('b', { rg: 'int', km: null }), item('c', { rk: 'fri', rg: 'f80' }), item('d', {}), item('e', { rk: 'wed', rg: 'beg', km: null })] }), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
  try {
    const r = await mod.onRequestGet({ request: new Request('https://x.test/api/ics?k=' + 'a1'.repeat(32)), env: { SUPABASE_ANON_KEY: 'k', SUPABASE_URL: 'https://x.supabase.co' }, waitUntil() {} });
    const txt = (await r.text()).replace(/\r\n /g, '');
    const ev = txt.split('BEGIN:VEVENT').slice(1);
    expect(ev[0]).toContain('Beginners’ group · 22.5 km');
    expect(ev[1]).toContain('Intermediates’ group · 40 km');
    expect(ev[2]).toContain('\\n80 km');
    expect(ev[3]).not.toMatch(/group|\d km/);
    expect(ev[4]).not.toMatch(/group|\d km/); // a group left from another kind of ride
  } finally { globalThis.fetch = real; }
});
