import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// 31 December 2026 (migration 20261231170200): the waiver from a code, who will come and the ticks of Bike prep, the kiosk's
// prices and I need help, and an incident in three taps with its place on the circuit.
const DAY = '2099-05-05', NOW = new Date(`${DAY}T17:30:00+03:00`);
const sess = (id: string, date: string, x: Record<string, unknown> = {}) => ({ id, day: 'Tuesday', session_date: date, capacity: 160, status: 'open', created_at: 1,
  bike_slots: '{"_time":"20:00 - 22:00","_total":160}', event_kind: null, ride_kind: null, ...x });
const u = (n: number) => `aaaa1111-0000-4000-8000-00000000${String(n).padStart(4, '0')}`;
const row = (n: number, sid: string, date: string, x: Record<string, unknown> = {}) => ({ id: u(n), session_id: sid, session_day: 'Tuesday', session_date: date, queue_num: n,
  name: `Rider${n} Example`, phone: '+966500000001', customer_id: null, type_preference: 'Road', size: 'M', height: 176, status: 'waiting', paid: true, price: 75,
  registered_at: '2099-01-01T10:00:00Z', waiver_version: '2026-11-v4', ...x });
const PAST = ['2099-04-14', '2099-04-21', '2099-04-28'];
// Three finished nights of ten each: Road eight of ten came
const past = (n = 3) => PAST.slice(0, n).flatMap((d, k) => Array.from({ length: 10 }, (_, i) => row(200 + k * 50 + i, 'p' + k, d, { status: i < 8 ? 'done' : 'noshow' })));
const tonight = [...Array.from({ length: 10 }, (_, i) => row(i + 1, 's0', DAY)), row(11, 's0', DAY, { type_preference: 'Hybrid', height: null, size: '' })];
const CODE = 'ab'.repeat(24);

async function boot(page: Page, x: Record<string, unknown> = {}, o: { lang?: string; role?: string } = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [sess('s0', DAY), ...PAST.map((d, k) => sess('p' + k, d, { status: 'closed' }))], bikes: [], customers: [], queue_entries: [...tonight, ...past()], ...x } as never);
  await unlockStaff(page);
  await page.addInitScript(([l, r]) => { localStorage.setItem('cq_lang', l); if (r) localStorage.setItem('cq_role', r); }, [o.lang || 'en', o.role || '']);
  await page.goto('/');
  await waitForSb(page);
  if (o.role === 'bikecrew') return;
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.sfSession='s0';renderStaffQueue()`);
}
type Call = { name: string; body: Record<string, unknown> };
const rpcs = (page: Page) => {
  const c: Call[] = [];
  page.on('request', (q) => { const m = q.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let b = {}; try { b = q.postDataJSON(); } catch { /* none */ } c.push({ name: m[1], body: b }); } });
  return c;
};

test.describe('@staff:bookings the waiver from a code', () => {
  const noWv = [row(1, 's0', DAY, { waiver_version: null }), row(2, 's0', DAY)];

  test('the check-in shows a code for that booking; agreed on the phone, the warning leaves by itself', async ({ page }) => {
    await boot(page, { queue_entries: noWv, 'rpc:staff_waiver_code': { ok: true, code: CODE, until: `${DAY}T14:45:00Z` } });
    const calls = rpcs(page);
    await page.evaluate(`showCheckinModal('${u(1)}')`);
    await page.locator('#ci-wvc').click();
    const d = page.getByRole('dialog', { name: 'Waiver · Rider1' });
    await expect(d.locator('.wvc-qr svg')).toBeVisible();
    await expect(d).toContainText('Works once, until');
    await expect(d).not.toContainText('Example'); // the first name only: it stands on a screen others see
    expect(calls.find((c) => c.name === 'staff_waiver_code')?.body).toEqual({ p_entry_id: u(1) });
    await d.getByRole('button', { name: 'Close' }).last().click();
    await expect(page.locator('#checkin-modal .ci-nowv')).toBeVisible();
    // the rider agrees meanwhile: the next look finds it, with the pop-up closed
    await page.route(/\/rest\/v1\/queue_entries\?.*id=in/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify([row(1, 's0', DAY)]) }));
    await page.evaluate('S._staffAuthed=true;_wvcLook()');
    await expect(page.locator('#checkin-modal .ci-nowv')).toHaveCount(0);
    await expect(page.locator('#checkin-modal .ci-wvok')).toContainText('Waiver agreed on their phone');
  });

  test('refused, it says so; a database without it takes the button away; a blood donation has none', async ({ page }) => {
    await boot(page, { queue_entries: [...noWv, row(3, 'b0', DAY, { waiver_version: null, type_preference: 'None' })], sessions: [sess('s0', DAY), sess('b0', DAY, { event_kind: 'community', ride_kind: 'blood', needs_approval: false })], 'rpc:staff_waiver_code': { ok: false, error: 'busy' } });
    await page.evaluate(`_wvcOpen('${u(1)}')`);
    await expect(page.locator('#confirm-modal .wvc-err')).toContainText('Too many codes for this booking');
    await expect(page.locator('#confirm-modal svg.qr, #confirm-modal .wvc-qr')).toHaveCount(0);
    expect(await page.evaluate(`_dkYNoWvLine(_qGet('${u(3)}')).includes('ci-wvc')`)).toBe(false);
    expect(await page.evaluate(`_dkYNoWvLine(_qGet('${u(1)}')).includes('ci-wvc')`)).toBe(true);
    await stubSupabase(page, { queue_entries: noWv } as never);
    await page.evaluate(`_wvcOpen('${u(1)}')`);
    await expect(page.locator('#confirm-modal .wvc-err')).toContainText('Waiting for the database update');
    expect(await page.evaluate(`_dkYNoWvLine(_qGet('${u(1)}')).includes('ci-wvc')`)).toBe(false);
  });
});

test.describe('@staff:bookings bike prep', () => {
  test('booked first, then who will come, for the night and each type, and on the rota', async ({ page }) => {
    await boot(page);
    await page.evaluate(`_n6cPrepOpen('s0')`);
    const b = page.locator('#prp-body');
    await expect(b.locator('.prp-top')).toHaveText('Booked 11 · About 9 will come'); // 0.8 of 11
    await expect(b.locator('table.n6c-prep tbody tr').first()).toContainText(/Road\s*10\s*About 8/);
    expect(await page.evaluate(`_prpLine('s0').replace(/<[^>]+>/g,'')`)).toBe('Booked 11 · About 9 will come');
  });

  test('too few finished nights: nothing is said beside Booked; Arabic', async ({ page }) => {
    await boot(page, { queue_entries: [...tonight, ...past(2)] }, { lang: 'ar' });
    await page.evaluate(`_n6cPrepOpen('s0')`);
    await expect(page.locator('#prp-body .prp-top')).toHaveText('المحجوز 11');
    await expect(page.locator('#prp-body')).toContainText('المتبقي إخراجه');
  });

  test('a tick is kept with who, moves the row under Outside, and a later booking brings it back', async ({ page }) => {
    await boot(page);
    const sent: Record<string, unknown>[] = [];
    await page.route('**/rest/v1/session_checks*', async (r) => {
      const h = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
      if (r.request().method() !== 'POST') return r.fulfill({ status: 200, headers: h, body: '[]' });
      const p = r.request().postDataJSON(), x = Array.isArray(p) ? p[0] : p; sent.push(x);
      return r.fulfill({ status: 201, headers: h, body: JSON.stringify([{ id: 7, ...x, done_by_name: 'Huda', done_at: `${DAY}T14:30:00Z` }]) });
    });
    await page.evaluate(`_n6cPrepOpen('s0')`);
    await expect(page.locator('#prp-left .prp-li').first()).toContainText('Hybrid · No height'); // what needs asking comes first
    await page.getByRole('checkbox', { name: 'Road · M: outside' }).click();
    await expect(page.locator('#prp-out .prp-li')).toContainText('Huda');
    await expect(page.getByRole('checkbox', { name: 'Road · M: outside' })).toBeChecked();
    expect(sent).toEqual([{ session_id: 's0', list: 'open', item_key: 'prep:Road|M:10' }]);
    await page.evaluate(`S.queue=[...S.queue,{...S.queue.find(e=>e.id==='${u(1)}'),id:'late'}];_prpDraw()`);
    await expect(page.locator('#prp-left .prp-li[data-k="Road|M"]')).toContainText('10 outside');
  });

  test('a number opens its riders with call and WhatsApp, and takes a missing height', async ({ page }) => {
    await boot(page);
    const patches: unknown[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /queue_entries/.test(r.url())) patches.push(r.postDataJSON()); });
    await page.evaluate(`_n6cPrepOpen('s0')`);
    await page.locator('#prp-left .prp-li').first().locator('.prp-n').click();
    const li = page.locator('.prp-r');
    await expect(li).toContainText('#11');
    await expect(li.locator('a[href^="tel:"]')).toHaveCount(1);
    await expect(li.locator('a[href^="https://wa.me/"]')).toHaveCount(1);
    await li.getByRole('textbox').fill('300');
    await li.getByRole('button', { name: 'Save' }).click();
    await expect(li.getByRole('alert')).toBeVisible();
    expect(patches).toEqual([]);
    await li.getByRole('textbox').fill('165');
    await li.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#prp-left .prp-li[data-k="Hybrid|S"]')).toBeVisible();
    await expect(page.locator('#prp-left .prp-noh')).toHaveCount(0);
    expect(patches).toEqual([{ height: 165, size: 'S' }]);
  });
});

test.describe('@staff:bookings an incident in three taps', () => {
  const answer = (id: number, x: Record<string, unknown>) => ({ ok: true, id, row: { id, booking_id: null, session_id: 's0', rider_name: null, status: 'new', happened_at: NOW.toISOString(), author_id: 'me', author_name: 'Huda', ...x } });

  test('what happened and the place on the circuit record it; the rest is written after', async ({ page }) => {
    await boot(page, { booking_incidents: [], 'rpc:staff_incident_save': answer(5, { kind: 'fall', spot_x: 0.4, spot_y: 0.7 }) });
    const calls = rpcs(page), saves = () => calls.filter((c) => c.name === 'staff_incident_save').map((c) => c.body);
    await page.evaluate(`showCheckinModal('${u(1)}')`);
    await page.locator('#checkin-modal .ci-inc').click();
    const d = page.getByRole('dialog', { name: /Record incident/ });
    await expect(d.locator('.incq-k')).toHaveText(['Fall', 'Injury', 'Bike damage', 'Other']);
    await d.getByRole('button', { name: 'Fall' }).click();
    await expect(d.getByRole('status')).toContainText('Not recorded yet');
    expect(saves()).toEqual([]);
    const map = d.getByRole('slider', { name: 'Where on the circuit' }), b = (await map.boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height * 0.75);
    await expect(d.getByRole('status')).toContainText('Recorded');
    const first = saves()[0] as { p_id: null; p_data: Record<string, number | string> };
    expect(first).toMatchObject({ p_id: null, p_data: { kind: 'fall', booking: u(1) } });
    // the pin stands on the track, near the tap
    expect(Number(first.p_data.x)).toBeGreaterThan(0.25); expect(Number(first.p_data.x)).toBeLessThan(0.75);
    expect(Math.abs(Number(first.p_data.y) - 0.76)).toBeLessThan(0.08);
    await d.getByRole('button', { name: 'Add details' }).first().click();
    await d.getByRole('button', { name: 'Clinic' }).click();
    await d.locator('#inc-note').fill('Grazed knee');
    await d.locator('#inc-save').click();
    await expect(page.locator('#desk-sheet [role="dialog"]')).toHaveCount(0);
    expect(saves()[1]).toEqual({ p_id: 5, p_data: { severity: 'clinic', note: 'Grazed knee' } });
  });

  test('a session off the circuit has no map and is recorded by the first tap; not saved is said, and tried again; Arabic', async ({ page }) => {
    await boot(page, { booking_incidents: [], sessions: [sess('s0', DAY, { event_kind: 'community', ride_kind: 'swim', needs_approval: false })], 'rpc:staff_incident_save': { ok: false } }, { lang: 'ar' });
    await page.evaluate(`S._incV=true;_incOpenS('s0')`);
    const d = page.locator('#desk-sheet [role=dialog]');
    await expect(d.locator('.incq-map')).toHaveCount(0);
    await d.getByRole('button', { name: 'إصابة' }).click();
    await expect(d.getByRole('alert')).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await stubSupabase(page, { 'rpc:staff_incident_save': answer(6, { kind: 'injury' }) } as never);
    await d.locator('#incq-again').click();
    await expect(d.getByRole('status')).toContainText('تم التسجيل');
  });

  test('History puts the places on the map, several in one corner as a number', async ({ page }) => {
    const inc = (id: number, x: number | null, y: number | null) => ({ id, booking_id: null, session_id: 's0', kind: 'fall', severity: null, rider_name: 'Rider', note: null, author_name: 'Huda', happened_at: `${DAY}T10:00:00Z`, status: 'new', spot_x: x, spot_y: y });
    await boot(page, { booking_incidents: [inc(1, 0.4775, 0.66), inc(2, 0.4775, 0.665), inc(3, 0.9, 0.96), inc(4, null, null)] });
    await page.evaluate(`_on_goIncidents()`);
    const w = page.locator('.incq-hist');
    await expect(w).toContainText('3 of 4 with a place');
    await expect(w.locator('.incq-dot')).toHaveCount(2);
    await expect(w.locator('text')).toHaveText(['2']);
  });
});

test.describe('@staff:bikecrew the crew\'s ticks and incident', () => {
  test('a tick is sent for the type and size, and an incident with its place', async ({ page }) => {
    const r = { id: 'w1', queue_num: 1, name: 'Sara', status: 'waiting', type_preference: 'Road', size: 'M', height: 176, group_id: null, waiver: true, desk_note: null, checked_in_at: null, checked_out_at: null, assigned_bike_id: null, to_reserve: false, reserved: false, reserved_bike_no: null, bikes: [], owes: false };
    await boot(page, { 'rpc:bikecrew_board': { today: DAY, session: 's0', sessions: [{ id: 's0', session_date: DAY, day: 'Tuesday', status: 'open', bike_slots: null, event_kind: null, ride_kind: null }], rows: [r, { ...r, id: 'w2', queue_num: 2 }] },
      'rpc:bikecrew_fleet': [], 'rpc:bikecrew_incident': { ok: false, reason: 'KIND' }, 'rpc:bikecrew_incident_save': { ok: true, id: 9 },
      'rpc:bikecrew_prep': { ok: true, ticks: [{ item_key: 'prep:Road|M:1', done_by_name: 'Huda', done_at: `${DAY}T14:00:00Z` }] } }, { role: 'bikecrew' });
    const calls = rpcs(page);
    await page.locator('#zk-t-prep').click();
    await expect(page.locator('.zk-tbl tbody tr')).toContainText('1 outside · Huda'); // two are booked now
    await page.getByRole('checkbox', { name: 'Road · M: outside' }).click();
    await expect.poll(() => calls.filter((c) => c.name === 'bikecrew_prep').map((c) => c.body)).toContainEqual({ p_session: 's0', p_key: 'prep:Road|M:2', p_on: true });
    await page.locator('#zk-inc button').click();
    const d = page.locator('#bcw-modal');
    await d.getByRole('button', { name: 'Bike damage' }).click();
    await d.getByRole('button', { name: 'Place not known' }).click();
    await expect(d.getByRole('status')).toContainText('Recorded');
    expect(calls.find((c) => c.name === 'bikecrew_incident_save')?.body).toEqual({ p_session: 's0', p_id: null, p_data: { kind: 'bike_damage' } });
  });
});

test.describe('@staff:kiosk prices and I need help', () => {
  const kiosk = async (page: Page, x: Record<string, unknown> = {}) => {
    await boot(page, x);
    await page.evaluate(`localStorage.setItem('cq_kiosk','1');S.staffRole='admin';_kioskOpen()`);
    await expect(page.locator('#kiosk .ko-help-b')).toHaveText('I need help');
  };

  test('each type has its price and the last page says what to pay; a free ride says nothing of it', async ({ page }) => {
    await kiosk(page, { queue_entries: [row(1, 's0', DAY, { paid: false }), row(2, 'f0', DAY, { price: 0, paid: false })], sessions: [sess('s0', DAY), sess('f0', DAY, { event_kind: 'community', ride_kind: 'petromin', needs_approval: false, open_to_all: true })] });
    const step = (st: string, sid: string, n = 1) => page.evaluate(`Object.assign(S._kiosk,{acct:{id:null,name:'Dana Example'},step:'${st}',sid:'${sid}',res:{id:'${u(n)}',qn:12,name:'Dana',sid:'${sid}'}});_koRender()`);
    await step('bike', 's0');
    await expect(page.locator('#kiosk .ko-type').filter({ hasText: /^Road\s*SAR/ }).first()).toContainText(await page.evaluate(`_money(priceForType('Road'),_NOISO)`) as string);
    await step('done', 's0');
    await expect(page.locator('#kiosk .ko-pay')).toHaveText('Pay SAR 75 at the desk');
    await step('bike', 'f0');
    await expect(page.locator('#kiosk .ko-type').first()).toBeVisible();
    await expect(page.locator('#kiosk .ko-type small')).toHaveCount(0);
    await step('done', 'f0', 2);
    await expect(page.locator('#kiosk .ko-done')).not.toContainText(/Pay|SAR|Free/);
  });

  test('the call goes out as Help at the kiosk, lives through a reset, and an answer is said; with no connection it sends to the desk', async ({ page }) => {
    await kiosk(page);
    await page.evaluate(`_n6bPresStop();_koHelpGo()`);
    await expect(page.locator('#ko-help')).toContainText('Please go to the desk');
    const track = await page.evaluate(`(()=>{const o=[];_n6bPresCh={state:'joined',track:x=>{o.push(x);return Promise.resolve();},presenceState:()=>({})};window.__o=o;_koHelpGo();return S._hlpMe.help;})()`) as Record<string, unknown>;
    expect(track).toMatchObject({ where: 'kiosk', note: '' });
    await expect(page.locator('#ko-help')).toContainText('The team has been called');
    await page.evaluate(`_koReset();_koRender()`);
    await expect(page.locator('#ko-help')).toContainText('The team has been called');
    // the answer, as another phone's presence says it
    await page.evaluate(`_hlpSync({other:[{n:'Omar',coming:S._hlpMe.help.id}]},'me')`);
    await expect(page.locator('#ko-help')).toContainText('Someone is coming to help you');
    await expect(page.locator('#ko-help')).not.toContainText('Omar');
    // another device shows it by its own words, and a tablet in kiosk mode shows no colleague's call
    const c = `{other:[{n:'Desk',help:{id:'z1',at:new Date().toISOString(),where:'kiosk',note:'',name:'Kiosk',d:'zz'}}]}`;
    await page.evaluate(`_hlpSync(${c},'me')`);
    await expect(page.locator('#hlp-pop .hlp-box')).toHaveCount(0);
    await page.evaluate(`_kioskClose();_hlpSync(${c},'me')`);
    await expect(page.locator('#hlp-pop')).toContainText('Help at the kiosk');
  });
});
