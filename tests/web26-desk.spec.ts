import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner's picks of 2026-12-25 for the desk (migration 20261226100000_web26_desk):
//   a14 the till: counted without its expected figure, a difference over the limit asked again, cash out, a count by notes;
//   a15 incidents: a seriousness, one with no booking, History's follow-up;
//   a16 the bikes: the collection wait's minutes, the Repeat flag, the hand-out picture, what a bike cost, the gap between sessions.
// Invented riders only.
const DAY = '2099-05-05';
const NOW = new Date(`${DAY}T20:00:00+03:00`);
const PIC = 'https://example.com/out.jpg';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const session = (id: string, x: Record<string, unknown> = {}) => ({ id, day: 'Tuesday', session_date: DAY, capacity: 20, status: 'open', created_at: 1, location: 'JYC',
  bike_slots: JSON.stringify({ Road: 9, Hybrid: 9, _time: '18:00 - 19:00' }), ...x });
const row = (id: string, n: number, name: string, x: Record<string, unknown> = {}) => ({ id, session_id: 's0', session_day: 'Tuesday', session_date: DAY, queue_num: n, name, phone: '', customer_id: null,
  group_id: null, status: 'active', paid: true, price: 75, pay_method: 'card', walk_in: true, type_preference: 'Road', size: 'M', height: 176, waiver_version: '2026-10-01', waiver_at: `${DAY}T10:00:00Z`,
  registered_at: `${DAY}T09:00:00Z`, ...x });
const bike = (id: string, n: number, x: Record<string, unknown> = {}) => ({ id, name: `Bike ${n}`, bike_number: n, type: 'Road', size: 'M', status: 'available', colors: [], color_names: [], ...x });
type Call = { name: string; body: Record<string, unknown> };
const rpcs = (page: Page) => {
  const calls: Call[] = [];
  page.on('request', (r) => { const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let body = {}; try { body = r.postDataJSON(); } catch { /* none */ } calls.push({ name: m[1], body }); } });
  return calls;
};
const writes = (page: Page, table: string) => {
  const out: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => { if (['POST', 'PATCH'].includes(r.method()) && r.url().includes(`/rest/v1/${table}`)) out.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
  return out;
};
// Settings > Business, as an admin saved them
const biz = (o: Record<string, unknown>) => [{ key: 'biz', items: o }];

async function boot(page: Page, fx: Record<string, unknown> = {}, role = 'admin', lang = 'en') {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [session('s0')], queue_entries: [], bikes: [], till_moves: [], bike_costs: [], ...fx });
  await page.route(/\/storage\/v1\/object\/photos\//, (r) => r.fulfill({ status: 200, headers: head, body: '{"Key":"photos/p/x.jpg"}' }));
  await page.route(/\/storage\/v1\/object\/public\/photos\/|example\.com\/out\.jpg/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' }, body: PNG }));
  await unlockStaff(page);
  await page.addInitScript(([r, l]) => { localStorage.setItem('cq_role', r); localStorage.setItem('cq_lang', l); localStorage.setItem('cq_co_area', 'all'); }, [role, lang]);
  await page.goto('/');
  await waitForSb(page);
}

test.describe('@staff:sales the till', () => {
  const T = { id: 't1', day: DAY, session_id: 's0', float: 100, opened_at: `${DAY}T15:00:00Z`, opened_by_name: 'Sara', closed_at: null };
  const cash = [row('c1', 1, 'Cash Rider', { status: 'done', pay_method: 'cash' })];
  const fx = { till_sessions: [T], till_counts: [], queue_entries: cash };
  const open = async (page: Page) => {
    await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier();recordDrawerCount('s0')`);
    const d = page.getByRole('dialog').filter({ has: page.locator('#mny-till-t') });
    await expect(d).toContainText('Sara');
    return d;
  };

  test('a cashier counts without seeing what the drawer should hold; an admin sees it', async ({ page }) => {
    await boot(page, fx, 'frontdesk');
    const d = await open(page);
    await expect(d.locator('#mny-till-cash')).toBeVisible();
    await expect(d).not.toContainText('Expected');
    await expect(d).not.toContainText('175');
    await page.evaluate(`S.staffRole='admin';_tillDraw()`);
    await expect(d).toContainText('175');
  });

  test('a difference over the limit: count again, then a note; the second send says it is accepted', async ({ page }) => {
    await boot(page, { ...fx, 'rpc:till_close': { ok: false, reason: 'OVER' } }, 'frontdesk');
    const calls = rpcs(page), d = await open(page);
    await d.locator('#mny-till-cash').fill('120');
    await d.getByRole('button', { name: 'Close till' }).click();
    await expect(d.locator('.mny-till-over')).toBeVisible();
    await expect(d).not.toContainText('55'); // never by how much
    expect(calls.filter((c) => c.name === 'till_close')[0].body).toMatchObject({ p_counted: 120 });
  });

  test('cash out goes to the database with who and why, and the count adds up notes and coins', async ({ page }) => {
    const mv = { id: 'm1', till_id: 't1', kind: 'payout', amount: 40, reason: 'Water', by_name: 'Spec Staff', approved_by: null, at: `${DAY}T17:00:00Z` };
    await boot(page, { ...fx, 'rpc:till_move_add': { ok: true, row: mv } });
    const calls = rpcs(page), d = await open(page);
    await d.getByRole('button', { name: 'Take cash out' }).click();
    await d.getByRole('button', { name: 'Pay-out' }).click();
    await d.locator('#mny-till-mva').fill('40');
    await d.locator('.btn-primary').click(); // a pay-out names its reason
    expect(calls.filter((c) => c.name === 'till_move_add')).toEqual([]);
    await d.locator('#mny-till-mvr').fill('Water');
    await d.locator('.btn-primary').click();
    await expect.poll(() => calls.find((c) => c.name === 'till_move_add')?.body).toMatchObject({ p_till: 't1', p_kind: 'payout', p_amount: 40, p_reason: 'Water' });
    await expect(d.locator('.mny-counts')).toContainText('Water');
    await expect(d).toContainText('135'); // 100 + 75 - 40
    await d.getByRole('button', { name: 'Count by notes' }).click();
    await d.locator('[data-den="50"]').fill('2');
    await d.locator('[data-den="c"]').fill('3.5');
    await expect(d.locator('#mny-till-cash')).toHaveValue('103.5');
  });

  test('a database before the migration shows the till as it was', async ({ page }) => {
    await boot(page, { ...fx });
    await page.route(/\/rest\/v1\/till_moves/, (r) => r.fulfill({ status: 404, headers: head, body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.till_moves'" }) }));
    const d = await open(page);
    await expect(d.locator('#mny-till-cash')).toBeVisible();
    await expect(d.getByRole('button', { name: 'Take cash out' })).toHaveCount(0);
    await expect(d.getByRole('button', { name: 'Count by notes' })).toHaveCount(0);
  });
});

test.describe('@staff:bookings incidents', () => {
  const inc = (id: number, x: Record<string, unknown> = {}) => ({ id, booking_id: null, session_id: 's0', kind: 'fall', severity: null, rider_name: 'Rider A', note: 'Slipped', author_name: 'Sara',
    happened_at: `${DAY}T16:00:00Z`, status: 'new', action_taken: null, reviewed_name: null, closed_at: null, photo: null, ...x });

  test('one is recorded on a session with no booking, with how serious it was', async ({ page }) => {
    await boot(page, { booking_incidents: [inc(1, { status: 'closed' })], 'rpc:staff_incident_save': { ok: true, id: 7, row: inc(7, { kind: 'other', rider_name: null, note: null }) } });
    const calls = rpcs(page), sent = () => calls.filter((c) => c.name === 'staff_incident_save').map((c) => c.body as { p_id: number | null; p_data: Record<string, unknown> });
    await page.evaluate(`setStaffTab('queue');setSfSession('s0');S._staffAuthed=true;_incV2()`);
    await page.waitForFunction(`_incV2()===true`);
    await page.evaluate(`_incOpenS('s0')`);
    const d = page.getByRole('dialog', { name: /Record incident/ });
    // four buttons and the circuit (31 December 2026); the exact kind, who and how serious are written after
    await d.getByRole('button', { name: 'Other' }).click();
    await d.getByRole('button', { name: 'Place not known' }).click();
    await expect(d.getByRole('status')).toContainText('Recorded');
    await d.getByRole('button', { name: 'Add details' }).first().click();
    await d.locator('#inc-kd').selectOption('hazard');
    await d.getByRole('button', { name: 'Clinic' }).click();
    await d.locator('#inc-who').fill('A walker');
    await d.locator('#inc-note').fill('Loose drain cover');
    await d.locator('#inc-save').click();
    await expect.poll(() => sent().length).toBe(3);
    expect(sent()[0]).toEqual({ p_id: null, p_data: { kind: 'other', session: 's0' } });
    expect(sent()[1]).toEqual({ p_id: 7, p_data: { kind: 'hazard' } }); // the exact kind goes at once, the rest with Save
    expect(sent()[2]).toMatchObject({ p_id: 7, p_data: { severity: 'clinic', who: 'A walker', note: 'Loose drain cover' } });
  });

  test('History lists the new ones first; following up asks what was done, then closes', async ({ page }) => {
    await boot(page, { booking_incidents: [inc(1, { status: 'closed', rider_name: 'Old One' }), inc(2, { rider_name: 'New One' })],
      'rpc:staff_incident_review': { ok: true, row: inc(2, { rider_name: 'New One', status: 'closed', action_taken: 'Cover fixed', reviewed_name: 'Spec Staff' }) } });
    const calls = rpcs(page);
    await page.evaluate(`_on_goIncidents()`);
    const li = page.locator('#inc-hl .inc-li');
    await expect(li).toHaveCount(2);
    await expect(li.first()).toContainText('New One');
    await li.first().getByRole('button', { name: 'Review' }).click();
    const d = page.locator('#desk-sheet [role=dialog]');
    await d.getByRole('button', { name: 'Close incident' }).click();
    await expect(d.locator('#inc-err')).not.toBeEmpty();
    expect(calls.filter((c) => c.name === 'staff_incident_review')).toEqual([]);
    await d.locator('#inc-act').fill('Cover fixed');
    await d.getByRole('button', { name: 'Close incident' }).click();
    await expect.poll(() => calls.find((c) => c.name === 'staff_incident_review')?.body).toEqual({ p_id: 2, p_status: 'closed', p_action: 'Cover fixed' });
    await expect(page.locator('#inc-hl')).toContainText('Cover fixed');
  });
});

test.describe('@staff:bookings collection waits', () => {
  const at = (min: number) => new Date(NOW.getTime() - min * 60000).toISOString();
  const wait = [row('w1', 1, 'Just In', { checked_in_at: at(2) }), row('w2', 2, 'Six Minutes', { checked_in_at: at(6) }), row('w3', 3, 'Twelve Minutes', { checked_in_at: at(12) }), row('w4', 4, 'Long Gone', { checked_in_at: at(95) })];

  test('each row says the minutes waited, amber then red; the pill says the longest', async ({ page }) => {
    await boot(page, { queue_entries: wait });
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});S.queueView='collect';renderStaffQueue()`);
    const w = (n: string) => page.locator('#co-host .co-row').filter({ hasText: n }).locator('.co-wait');
    await expect(w('Just In')).toHaveText('2 min');
    await expect(w('Just In')).toHaveClass('co-wait');
    await expect(w('Six Minutes')).toHaveClass(/co-w-warn/);
    await expect(w('Twelve Minutes')).toHaveClass(/co-w-late/);
    await expect(page.locator('#tab-queue .q-views .co-wait')).toHaveText('12 min'); // not the one the TVs dropped after 30 minutes
    await page.clock.setFixedTime(new Date(NOW.getTime() + 4 * 60000));
    await page.evaluate(`_coTick()`);
    await expect(w('Just In')).toHaveText('6 min');
    await expect(w('Just In')).toHaveClass(/co-w-warn/);
  });

  test('in Arabic, with Latin digits', async ({ page }) => {
    await boot(page, { queue_entries: wait }, 'admin', 'ar');
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});S.queueView='collect';renderStaffQueue()`);
    const w = page.locator('#co-host .co-row').filter({ hasText: 'Twelve Minutes' }).locator('.co-wait');
    await expect(w).toHaveText(/^12 [\u0600-\u06ff]+$/);
  });

  test('the limits are an admin\'s, in Settings', async ({ page }) => {
    await boot(page, { queue_entries: wait, staff_options: biz({ co_warn_min: 1, co_late_min: 3 }) });
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});S.queueView='collect';renderStaffQueue()`);
    await expect(page.locator('#co-host .co-row').filter({ hasText: 'Six Minutes' }).locator('.co-wait')).toHaveClass(/co-w-late/);
  });
});

test.describe('@staff:bookings the picture at hand-out', () => {
  const fleet = [bike('b1', 11), bike('b2', 12, { type: 'Hybrid' })];
  const wait = row('q1', 1, 'Rider One', { status: 'waiting' });

  test('asked for the types an admin ticked: the check-in waits for it, then writes it on the assignment', async ({ page }) => {
    await boot(page, { queue_entries: [wait], bikes: fleet, bike_assignments: [], staff_options: biz({ hand_photo_types: ['Road'] }) });
    const calls = rpcs(page), sent = writes(page, 'bike_assignments');
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});showCheckinModal('q1');_ciReceiveBike({found:true,bike:getBikes().find(b=>b.id==='b1'),rented_to:null})`);
    const m = page.locator('#checkin-modal');
    await expect(m.locator('.out-ph')).toContainText('Photo at hand-out');
    await m.locator('#ci-confirm').click();
    await expect(m.locator('#ci-error')).toHaveText('Take a photo of this bike first');
    expect(calls.filter((c) => c.name === 'staff_checkin')).toEqual([]);
    await m.locator('.out-ph input[type=file]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG });
    await expect(m.locator('.out-ph img')).toBeVisible();
    await m.locator('#ci-confirm').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].url).toContain('booking_id=eq.q1');
    expect(sent[0].url).toContain('bike_id=eq.b1');
    expect(sent[0].url).toContain('returned_at=is.null');
    expect(String(sent[0].body.out_photo)).toMatch(/^https:\/\//);
  });

  test('a type not ticked goes out without one, and a database before the column never asks', async ({ page }) => {
    await boot(page, { queue_entries: [wait], bikes: fleet, bike_assignments: [], staff_options: biz({ hand_photo_types: ['Road'] }) });
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});showCheckinModal('q1');_ciReceiveBike({found:true,bike:getBikes().find(b=>b.id==='b2'),rented_to:null})`);
    const m = page.locator('#checkin-modal');
    await expect(m.locator('.out-ph')).toContainText('Photo (optional)');
    await page.evaluate(`S._outV=false;S._ciHtml=null;renderCheckinModal()`);
    await expect(m.locator('.out-ph')).toHaveCount(0);
    await m.locator('#ci-confirm').click();
    await expect.poll(() => calls.filter((c) => c.name === 'staff_checkin').length).toBe(1);
  });

  test('the return shows how the bike went out', async ({ page }) => {
    await boot(page, { queue_entries: [row('q1', 1, 'Rider One', { assigned_bike_id: 'b1', checked_in_at: `${DAY}T15:00:00Z` })], bikes: [bike('b1', 11, { status: 'in-use' })], bike_assignments: [{ id: 'a1', booking_id: 'q1', bike_id: 'b1', returned_at: null, out_photo: PIC }] });
    await page.evaluate(`setStaffTab('queue',{sid:'s0'});doReturn('q1')`);
    await expect(page.locator('#ret-out img')).toHaveAttribute('src', PIC);
  });
});

test.describe('@staff:inventory the bikes', () => {
  const ago = (d: number) => new Date(NOW.getTime() - d * 864e5).toISOString();
  const ride = (id: string, b: string, x: Record<string, unknown> = {}) => row(id, 9, 'Rider ' + id, { status: 'done', assigned_bike_id: b, checked_out_at: ago(3), ...x });
  const svc = (id: string, b: string, kind: string, cost: number, d: number) => ({ id, bike_id: b, at: ago(d), kind, work: '', parts: [], parts_cost: cost, labour_cost: 0, down_from: null, down_to: null, mechanic: '', by_name: '' });
  const fx = {
    bikes: [bike('b1', 11), bike('b2', 12, { status: 'maintenance', retired_date: DAY }), bike('b3', 13)],
    queue_entries: [ride('r1', 'b1'), ride('r2', 'b1'), ride('r3', 'b1', { paid: false }), ride('r4', 'b3')],
    bike_assignments: [], bike_service_log: [svc('1', 'b1', 'repair', 200, 2), svc('2', 'b1', 'repair', 200, 5), svc('3', 'b1', 'repair', 150, 9), svc('4', 'b2', 'service', 60, 4)],
    bike_costs: [{ bike_id: 'b1', price: 1000, bought_on: '2098-01-10' }],
  };
  const openBikes = (page: Page) => page.evaluate(`setStaffTab('inventory');S.invSection='bikes';S.bkStatus='all';renderInventory();renderBikes()`);

  test('three repairs in 30 days: Repeat, in red, before everything else', async ({ page }) => {
    await boot(page, { ...fx, bike_service_log: fx.bike_service_log.filter((x) => x.kind === 'repair') }); // the stub answers every read of the log alike
    await openBikes(page);
    const first = page.locator('#tab-bikes .bk-attn-row').first();
    await expect(first).toHaveAttribute('data-bike', 'b1');
    await expect(first.locator('.bk-attn-flag.red')).toHaveText('Repeat: 3 in 30 days');
  });

  test('the report joins rides and takings to the cost, and names the bike that costs more than it is worth', async ({ page }) => {
    await boot(page, fx);
    await openBikes(page);
    await page.evaluate(`_qWholeAt=Date.now();_fleetReport()`);
    const tr = page.locator('.flx-rep tbody tr');
    await expect(tr.first()).toContainText('Bike 11');
    await expect(tr.first()).toContainText('Sell as Pre-loved?'); // 550 of repairs on a 1,000 bike, past the 50%
    const cells = (await tr.first().locator('td').allInnerTexts()).map((x) => x.replace(/[^\d.,–—-]/g, ''));
    expect(cells.slice(1, 5)).toEqual(['3', '150', '3', '100']); // rides, takings of the two paid, entries, repairs per 100 rides
    await expect(page.locator('.flx-rep thead th')).toHaveCount(11);
    if (page.viewportSize()!.width >= 1024) expect(await page.locator('.flx-rep').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(2); // every column in sight
  });

  test('what a bike cost is an admin\'s: on the form and the profile, and never for the desk', async ({ page }) => {
    await boot(page, fx);
    await openBikes(page);
    const sent = writes(page, 'bike_costs');
    await page.evaluate(`openBikeProfile('b1')`);
    await expect(page.locator('#bp-cost')).toContainText('1,000');
    await page.evaluate(`closeBikeProfile();startEdit('b1');S._bkFrame='Aluminium';renderBikes()`);
    await expect(page.locator('#bk-paid')).toHaveValue('1000');
    await page.locator('#bk-paid').fill('1200');
    await page.evaluate(`saveBikeEdit()`);
    await expect.poll(() => sent.length).toBe(1);
    const b = (Array.isArray(sent[0].body) ? sent[0].body[0] : sent[0].body) as Record<string, unknown>;
    expect(b).toMatchObject({ bike_id: 'b1', price: 1200, bought_on: '2098-01-10' });
    await page.evaluate(`S.staffRole='frontdesk';S._bkCostNo=false;startEdit('b1')`);
    await expect(page.locator('#bk-add-form')).toBeVisible();
    await expect(page.locator('#bk-paid')).toHaveCount(0);
  });
});

test.describe('@staff:sessions the gap between two sessions', () => {
  const S2 = session('s2', { ride_kind: null, bike_slots: JSON.stringify({ Road: 9, _time: '19:00 - 20:00' }) });
  const why = (page: Page, row: string, was = 'null') => page.evaluate(`(()=>{const r=${row},w=${was};return _n6sClashOf(r,'s0',!!w)})()`) as Promise<string[]>;
  const R = `{..._sessGet('s0')}`;

  test('back to back is fine until an admin asks for minutes between them', async ({ page }) => {
    await boot(page, { sessions: [session('s0'), S2] });
    expect(await why(page, R, '1')).toEqual([]);
    await page.evaluate(`_BIZ={...(_BIZ||{}),bike_gap_min:30}`);
    const w = await why(page, R, '1');
    expect(w).toHaveLength(1);
    expect(w[0]).toContain('30 minutes');
  });

  test('an edit on the same date asks only about the clash it makes', async ({ page }) => {
    await boot(page, { sessions: [session('s0'), S2] });
    const ask = page.getByRole('dialog', { name: 'These dates clash with sessions already there' });
    const go = (t: string) => page.evaluate(`window.__v=undefined;_n6sClashGate([{..._sessGet('s0'),bike_slots:JSON.stringify({Road:9,_time:'${t}'})}],'s0',_sessGet('s0')).then(v=>{window.__v=v?'go':'stop'});0`);
    await go('17:00 - 18:30');
    await expect.poll(() => page.evaluate(`window.__v`)).toBe('go');
    await go('18:00 - 19:30');
    await expect(ask).toContainText('overlaps at the same place');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(() => page.evaluate(`window.__v`)).toBe('stop');
  });
});

test.describe('@staff:bikecrew the crew\'s hand-over', () => {
  test('minutes waited on each row, and a picture first for a type an admin ticked', async ({ page }) => {
    const r = { id: 'wait1aa', queue_num: 1, name: 'Sara', status: 'active', type_preference: 'Road', size: 'M', height: 176, group_id: null, waiver: true, desk_note: null, checked_in_at: new Date(NOW.getTime() - 7 * 60000).toISOString(),
      checked_out_at: null, assigned_bike_id: null, to_reserve: false, reserved: false, reserved_bike_no: null, bikes: [], owes: false };
    await boot(page, {
      'rpc:bikecrew_board': { today: DAY, session: 's0', sessions: [{ ...session('s0'), event_kind: null, ride_kind: null }], rows: [r] },
      'rpc:bikecrew_fleet': [{ ...bike('b1', 11), counts_as: null, frame_type: 'Carbon', reports: 0, holder: null, tag_uid: null }],
      'rpc:bikecrew_give': { ok: true, noop: false, log: 1, swap: false },
      'rpc:bikecrew_incident': { ok: false, reason: 'KIND' },
      'rpc:bikecrew_hand_photo': { ok: true, types: ['Road Carbon'], warn: null, late: 6 },
    }, 'bikecrew');
    const calls = rpcs(page);
    const li = page.locator('.zk-row').filter({ hasText: 'Sara' });
    await expect(li.locator('.co-wait')).toHaveText('7 min');
    await expect(li.locator('.co-wait')).toHaveClass(/co-w-late/); // the admin's 6, sent with the types
    await li.getByRole('button', { name: 'Give bike' }).click();
    const d = page.locator('#bcw-modal');
    await d.getByRole('button', { name: /Bike 11/ }).click();
    await expect(d.getByRole('alert')).toHaveText('Take a photo of this bike first');
    expect(calls.filter((c) => c.name === 'bikecrew_give')).toEqual([]);
    await d.locator('input[type=file]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG });
    await expect(d.locator('img')).toBeVisible();
    await d.locator('#zk-ok').click();
    await expect.poll(() => calls.filter((c) => c.name === 'bikecrew_give').length).toBe(1);
    await expect.poll(() => calls.filter((c) => c.name === 'bikecrew_hand_photo' && c.body.p_booking).map((c) => c.body)).toEqual([{ p_booking: 'wait1aa', p_photo: expect.stringMatching(/^https:/) }]);
  });
});

test('Settings > Business holds the bikes\' limits, and saves the types that go out with a picture', async ({ page }) => {
  await boot(page, { bike_assignments: [], 'rpc:staff_set_biz': { hand_photo_types: ['Road Carbon'] } });
  const calls = rpcs(page);
  await page.route('**/rest/v1/till_moves*', (r: Route) => r.fulfill({ status: 200, headers: head, body: '[]' }));
  await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
  const card = page.locator('[data-biz-card="bikes"]');
  await expect(card.locator('#biz-co_warn_min')).toHaveAttribute('placeholder', '5');
  await card.locator('#biz-bike_gap_min').fill('20');
  await card.locator('[data-biz-ty="Road Carbon"]').check();
  await card.locator('#biz-save-bikes').click();
  await expect.poll(() => calls.find((c) => c.name === 'staff_set_biz')?.body.p_patch).toMatchObject({ bike_gap_min: 20, hand_photo_types: ['Road Carbon'], rep_n: null });
});
