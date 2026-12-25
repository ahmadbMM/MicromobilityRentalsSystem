import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';
import { answerWlAsk } from './helpers/waitlist';

// Each bike type capped on its own (the owner, 2026-11-11: "do it all"; staff round s10, second batch, "caps"; migration
// 20261111180600, _type_full_guard). A ride that counts a type's places in bike_slots holds that type to them: the rider's
// picker shows a full type as Waitlist and picking it joins that type's waitlist (2026-12-15); with every type full the ride is its waitlist; a race the
// server refuses (TYPE_FULL) is said on the review. A staff add of a full type asks "Road is full (2 of 2). Add anyway?",
// Add anyway sends the request header the database lets staff past with and the Log keeps a line, Pick another type sends
// nothing. A ride that counts no type is unchanged. All Supabase traffic is stubbed; invented riders only.

const DAY = '2099-05-05';
const NOW = new Date(`${DAY}T18:00:00+03:00`);
const night = (id: string, slots: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id, day: 'Tuesday', session_date: DAY, capacity: 20, spots: 20, status: 'open', created_at: 1,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', ...slots }), ...extra,
});
const CAPPED = 'n-cap', ALLFULL = 'n-all', PLAIN = 'n-plain';
const sessions = [
  night(CAPPED, { Road: 2, Hybrid: 3 }),
  night(ALLFULL, { Road: 1, Hybrid: 1, Mountain: 1, Kids: 1, 'Road Carbon': 1 }),
  night(PLAIN, { _total: 20 }),
];
const booking = (id: string, sid: string, ty: string, status = 'waiting', qn = 1) => ({
  id, session_id: sid, session_day: 'Tuesday', session_date: DAY, queue_num: qn, name: `Rider ${id}`, phone: '', customer_id: null,
  status, paid: false, price: 75, walk_in: true, registered_at: `${DAY}T10:00:00Z`, height: 175, size: 'M', type_preference: ty,
});
const held = [
  booking('r1', CAPPED, 'Road', 'waiting', 1), booking('r2', CAPPED, 'Road', 'waitlist', 2), // the waitlist counts, as the server counts it
  booking('h1', CAPPED, 'Hybrid', 'waiting', 3), booking('x1', CAPPED, 'Road', 'cancelled', 4), // a cancelled one does not
  ...['Road', 'Hybrid', 'Mountain', 'Kids', 'Road Carbon'].map((ty, i) => booking(`a${i}`, ALLFULL, ty, 'waiting', i + 1)),
  ...[1, 2, 3, 4, 5].map((i) => booking(`p${i}`, PLAIN, 'Road', 'waiting', i)),
];
const pill = (page: Page, ty: string, slot = 0) => page.locator(`#tab-register [data-type-slot="${slot}"][data-type="${ty}"]`);
const atRiders = (sid: string, qty = 1) => `S.lastTickets=[];S.selEvent='jcc';S.selSession='${sid}';S.regQty=${qty};S.regStep=2;setCustTab('register')`;

async function rider(page: Page, fx: Fixtures = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries: held, bikes: [], ...fx }); // open mode (the stub's): a rider reads queue_entries, as queue_public in secure mode
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
}

test.describe('@customer:reserve a bike type whose places are all taken', () => {
  test('says Waitlist and can be picked; the other types stay bookable (2026-12-15)', async ({ page }) => {
    await rider(page);
    await page.evaluate(atRiders(CAPPED));
    await expect(pill(page, 'Road')).toBeEnabled();
    await expect(pill(page, 'Road')).toContainText('Waitlist');
    await expect(pill(page, 'Hybrid')).not.toContainText('Waitlist');
    await expect(pill(page, 'Road')).not.toContainText('75');
    await expect(pill(page, 'Hybrid')).toBeEnabled();         // 1 of 3 taken
    await expect(pill(page, 'Mountain')).toBeEnabled();       // not counted on this ride
    await page.evaluate(`setBikeType(0,'Road')`);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Road');
    expect(await page.evaluate(`_regWlNow(_sessDisp('${CAPPED}'),1)`)).toBe(true);
    await page.evaluate(`setBikeType(0,'Hybrid')`);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Hybrid');
    expect(await page.evaluate(`_regWlNow(_sessDisp('${CAPPED}'),1)`)).toBe(false); // the ride still has places: no waitlist
  });

  test('a rider of the same booking who takes the last place makes it Waitlist for the next', async ({ page }) => {
    await rider(page);
    await page.evaluate(atRiders(CAPPED, 2));
    await expect(pill(page, 'Hybrid', 0)).toBeEnabled();
    await page.evaluate(`setBikeType(0,'Hybrid');setBikeType(1,'Hybrid')`);   // 1 + 2 of 3
    await expect(pill(page, 'Hybrid', 1)).toBeEnabled();
    expect(await page.evaluate('S.regBikeTypes.slice(0,2)')).toEqual(['Hybrid', 'Hybrid']);
    await page.evaluate(`S.regQty=3;renderRegister()`);
    await expect(pill(page, 'Hybrid', 2)).toBeEnabled();
    await expect(pill(page, 'Hybrid', 2)).toContainText('Waitlist');
  });

  test('a party with one rider on a full type: the review marks that rider, and only the other asks for a place', async ({ page }) => {
    await rider(page);
    const sent: { p_entries: Record<string, unknown>[] }[] = [];
    page.on('request', (r: Request) => { if (/rpc\/customer_create_booking/.test(r.url()) && r.method() === 'POST') sent.push(r.postDataJSON() as { p_entries: Record<string, unknown>[] }); });
    await page.evaluate(`S.selEvent='jcc';goCustomer('register');S.selSession='${CAPPED}';S.regQty=2;S.regBikeHeights=['175','170'];S.regBikeTypes=['Road','Hybrid'];S.regRiderNames=['Spec Rider','Second Rider'];S.waiverOk=true;S.regStep=3;renderRegister()`);
    const rows = page.locator('#tab-register .cu-rv-rider');
    await expect(rows.nth(0).locator('.cu-wl-chip')).toHaveText('Waitlist');
    await expect(rows.nth(1).locator('.cu-wl-chip')).toHaveCount(0);
    await expect(page.locator('#reg-book')).not.toHaveText('Join waitlist');
    await page.evaluate('submitReg();0');
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    expect(sent[0].p_entries.map((e) => [e.type_preference, e.status, e.seat_only === true])).toEqual([['Road', 'waitlist', false], ['Hybrid', 'waiting', true]]);
  });

  test('a type that filled meanwhile is said on the review, and that rider now reads Waitlist', async ({ page }) => {
    const late = held.slice();
    await rider(page, { queue_entries: late, 'rpc:customer_create_booking': { __rpcError: { status: 400, code: 'P0001', message: 'PLACE_GONE' } } });
    await page.evaluate(`S.selEvent='jcc';goCustomer('register');S.selSession='${CAPPED}';S.regQty=1;S.regBikeHeights=['175'];S.regBikeTypes=['Hybrid'];S.regRiderNames=['Spec Rider'];S.waiverOk=true;S.regStep=3;renderRegister()`);
    // the count moves only after the tap: the ride's reload brings the two riders who took the last Hybrids
    await page.evaluate(`(()=>{const f=loadDataLight;loadDataLight=async()=>{await f();const b=S.queue.find(e=>e.id==='h1');S.queue=[...S.queue,{...b,id:'h2',queueNum:21},{...b,id:'h3',queueNum:22}];};})();submitReg();0`);
    await expect(page.locator('#tab-register .cu-cap-err')).toBeVisible();
    await expect(page.locator('.pg-dlg')).toHaveCount(0);
    await expect(page.locator('#reg-book')).toHaveText('Join waitlist');
  });

  test('riders waiting for a full type take no place from the other types', async ({ page }) => {
    const s = night('n-over', { _total: 4, Road: 2, Hybrid: 2 }, { capacity: 4, spots: 4 });
    const q = [booking('o1', 'n-over', 'Hybrid', 'waiting', 1), booking('o2', 'n-over', 'Hybrid', 'waiting', 2),
      ...[3, 4, 5].map((i) => booking(`o${i}`, 'n-over', 'Hybrid', 'waitlist', i))];
    await rider(page, { sessions: [s], 'rpc:list_sessions': [s], queue_entries: q });
    expect(await page.evaluate(`spotsLeft('n-over')`)).toBe(2);
    await page.evaluate(atRiders('n-over'));
    await expect(pill(page, 'Road')).not.toContainText('Waitlist');
    await expect(pill(page, 'Hybrid')).toContainText('Waitlist');
  });

  test('the sessions list says Waitlist only when Hybrid, Mountain and Road are all full', async ({ page }) => {
    const two = night('n-two', { Road: 1, Hybrid: 1, Mountain: 1, Kids: 5 }), three = night('n-three', { Road: 1, Hybrid: 1, Mountain: 1, Kids: 5 });
    const q = [...['Road', 'Hybrid'].map((ty, i) => booking(`w${i}`, 'n-two', ty, 'waiting', i + 1)),
      ...['Road', 'Hybrid', 'Mountain'].map((ty, i) => booking(`v${i}`, 'n-three', ty, 'waiting', i + 1))];
    await rider(page, { sessions: [two, three], 'rpc:list_sessions': [two, three], queue_entries: q });
    await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession=null;S.regStep=1;setCustTab('register')`);
    await expect(page.locator('#sc-n-two')).toBeVisible();
    await expect(page.locator('#sc-n-two')).not.toContainText('Waitlist');
    await expect(page.locator('#sc-n-three')).toContainText('Waitlist');
    await page.evaluate(atRiders('n-three'));
    await expect(pill(page, 'Hybrid')).toContainText('Waitlist');
    await expect(pill(page, 'Kids')).toHaveCount(0); // 175 cm is over the Kids limit (2026-12-25)
    await page.evaluate(`S.regBikeHeights=['128'];renderRegister()`);
    await expect(pill(page, 'Kids')).not.toContainText('Waitlist');   // what is left can still be booked
  });

  test('with every type full the ride is its waitlist: the types are preferences again and Confirm says Join waitlist', async ({ page }) => {
    await rider(page);
    await page.evaluate(atRiders(ALLFULL));
    await expect(pill(page, 'Road')).toBeEnabled();
    await expect(pill(page, 'Road')).not.toContainText('Full');
    expect(await page.evaluate(`_regWlNow(_sessDisp('${ALLFULL}'),1)`)).toBe(true);
    await page.evaluate(`S.regBikeHeights=['175'];S.regBikeTypes=['Road'];S.regRiderNames=['Spec Rider'];S.regStep=3;renderRegister()`);
    await expect(page.locator('#tab-register .mm-reg-foot .btn-primary')).toHaveText('Join waitlist');
  });

  test('a ride that counts no type is unchanged', async ({ page }) => {
    await rider(page);
    await page.evaluate(atRiders(PLAIN));
    await expect(pill(page, 'Road')).toBeEnabled();
    await expect(pill(page, 'Road')).not.toContainText('Full');
    expect(await page.evaluate(`_capLeft(_sessDisp('${PLAIN}'),'Road')`)).toBe(null);
  });

  test('the server refusing a type another rider just filled is said on the review step, in words', async ({ page }) => {
    await rider(page, { 'rpc:customer_create_booking': { __rpcError: { status: 400, code: 'P0001', message: 'TYPE_FULL', details: 'Hybrid', hint: '3/3' } } });
    await page.evaluate(`S.selEvent='jcc';goCustomer('register');S.selSession='${CAPPED}';S.regQty=1;S.regBikeHeights=['175'];S.regBikeTypes=['Hybrid'];S.regRiderNames=['Spec Rider'];S.waiverOk=true;S.regStep=3;renderRegister()`);
    await page.evaluate('submitReg()');
    const msg = page.locator('#tab-register .cu-cap-err');
    await expect(msg).toHaveText('That bike type is full on this ride. Please choose another.');
    await expect(msg).toHaveAttribute('role', 'alert');
    await expect(page.locator('#toast-container')).not.toContainText('TYPE_FULL');
    expect(await page.evaluate('S.regStep')).toBe(3);
    await page.evaluate(`setBikeType(0,'Mountain');renderRegister()`);    // another type picked: the message goes
    await expect(msg).toHaveCount(0);
  });
});

// ── Staff ──────────────────────────────────────────────────────────────────────────────────────────
async function desk(page: Page) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, queue_entries: held.slice(), bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue');setSfSession('${CAPPED}')`);
}
function inserts(page: Page) {
  const sent: { body: unknown; cap: string | undefined }[] = [];
  page.on('request', (r: Request) => {
    if (r.method() === 'POST' && /\/rest\/v1\/queue_entries/.test(r.url())) sent.push({ body: r.postDataJSON(), cap: r.headers()['x-mm-type-cap'] });
  });
  return sent;
}
function logLines(page: Page) {
  const sent: Record<string, unknown>[] = [];
  page.on('request', (r: Request) => {
    if (r.method() === 'POST' && /\/rest\/v1\/staff_actions/.test(r.url())) sent.push(r.postDataJSON() as Record<string, unknown>);
  });
  return sent;
}
async function walkIn(page: Page, sid: string, ty: string) {
  await page.evaluate('showWalkinModal()');
  await page.locator('#wi-name').fill('Walk Up');
  await page.locator('#wi-sess').selectOption(sid);
  await page.locator(`#walkin-modal [data-wi-type="${ty}"]`).click();
  await page.locator('#walkin-modal .modal-footer .btn-secondary', { hasText: 'Add walk-in' }).click();
}

test.describe('@staff:walk-in a bike type whose places are all taken', () => {
  test('asks "Road is full (2 of 2). Add anyway?"; Add anyway sends the override and the Log keeps a line', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), log = logLines(page);
    await walkIn(page, CAPPED, 'Road');
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Road is full (2 of 2). Add anyway?');
    await expect(box.getByRole('button', { name: 'Pick another type' })).toBeVisible();
    expect(sent.length).toBe(0);                                              // nothing sent before the answer
    await box.getByRole('button', { name: 'Add anyway' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].cap).toBe('ok');
    expect((sent[0].body as Record<string, unknown>[])[0].type_preference).toBe('Road');
    await expect.poll(() => log.some((l) => /Added over the Road limit: Walk Up/.test(String(l.action)) && l.kind === 'typecap')).toBe(true);
  });

  test('Pick another type sends nothing and keeps the form', async ({ page }) => {
    await desk(page);
    const sent = inserts(page);
    await walkIn(page, CAPPED, 'Road');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Pick another type' }).click();
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
    await expect(page.locator('#walkin-modal #wi-name')).toHaveValue('Walk Up');
    await expect(page.locator('#err-bar-el')).not.toBeVisible();
    expect(sent.length).toBe(0);
  });

  test('a refusal the desk did not see coming asks the same, and Add anyway sends it again with the override', async ({ page }) => {
    await desk(page);
    const sent = inserts(page);
    let first = true;
    await page.route(/\/rest\/v1\/queue_entries/, async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      if (first) {
        first = false;
        return r.fulfill({ status: 400, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ code: 'P0001', message: 'TYPE_FULL', details: 'Hybrid', hint: '3/3' }) });
      }
      return r.fallback();
    });
    await walkIn(page, CAPPED, 'Hybrid');                                    // this desk counts 1 of 3 Hybrid taken
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Hybrid is full (3 of 3). Add anyway?');
    await box.getByRole('button', { name: 'Add anyway' }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[0].cap).toBeUndefined();
    expect(sent[1].cap).toBe('ok');
  });

  test('a rider added in the booking editor is asked about before the booking is written (bug hunt 2026-11-18)', async ({ page }) => {
    // asked at the insert, after the booking's own edit had landed, Pick another type closed the form and the rider was gone
    await desk(page);
    const sent = inserts(page);
    const edits: string[] = [];
    page.on('request', (r: Request) => { if (r.method() === 'PATCH' && /\/rest\/v1\/queue_entries/.test(r.url())) edits.push(r.url()); });
    await page.evaluate(`showBookingEditModal('h1');_beAddRider()`);
    const m = page.locator('#booking-edit-modal');
    await m.locator('#be-nr-name-0').fill('Family One');
    await m.locator('#be-nr-type-0').selectOption('Road');
    await page.evaluate('saveBookingEdit();0');
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Road is full (2 of 2). Add anyway?');
    await box.getByRole('button', { name: 'Pick another type' }).click();
    await expect(box).toHaveCount(0);
    await expect(m.locator('#be-nr-name-0')).toHaveValue('Family One');
    expect(edits).toEqual([]);
    expect(sent.length).toBe(0);
    // asked again on Save, Add anyway: the booking, then the rider with the override, and no second question
    await page.evaluate('saveBookingEdit();0');
    await box.getByRole('button', { name: 'Add anyway' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(edits.length).toBe(1);
    expect(sent[0].cap).toBe('ok');
    expect((sent[0].body as Record<string, unknown>).type_preference).toBe('Road');
  });

  test('a ride that counts no type adds with no question and no override', async ({ page }) => {
    await desk(page);
    const sent = inserts(page);
    await walkIn(page, PLAIN, 'Road');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].cap).toBeUndefined();
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
  });

  test('the kiosk leaves a full type out', async ({ page }) => {
    await desk(page);
    expect(await page.evaluate(`_koTypes(_sessGet('${CAPPED}'))`)).not.toContain('Road');
    expect(await page.evaluate(`_koTypes(_sessGet('${CAPPED}'))`)).toContain('Hybrid');
    expect(await page.evaluate(`_koTypes(_sessGet('${PLAIN}'))`)).toContain('Road');
  });
});

// ── Add to waitlist: the full type's third answer (the user, 2026-12-24: "yes add the waitlist option to the staff
// prompt") ── The riders over their type's places are booked waitlisted (no W number sent: the server gives the next, no
// override header), after the bike pop-up Move to waitlist asks, and go on the Waitlist's bike pages with those choices.
function posts(page: Page, table: string) {
  const sent: Record<string, unknown>[][] = [];
  page.on('request', (r: Request) => {
    if (r.method() === 'POST' && new RegExp(`/rest/v1/${table}(\\?|$)`).test(r.url())) sent.push([].concat(r.postDataJSON()) as Record<string, unknown>[]);
  });
  return sent;
}
const rowsOf = (x: { body: unknown }) => ([] as Record<string, unknown>[]).concat(x.body as Record<string, unknown>[]);

test.describe('@staff:walk-in Add to waitlist on a full bike type', () => {
  test('the walk-in offers it between the two; it asks the bike pop-up, books the rider waitlisted and parks them', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist'), log = logLines(page);
    const patches: Record<string, unknown>[] = [];
    page.on('request', (r: Request) => { if (r.method() === 'PATCH' && /\/rest\/v1\/queue_entries/.test(r.url())) patches.push(r.postDataJSON() as Record<string, unknown>); });
    await walkIn(page, CAPPED, 'Road');
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Road is full (2 of 2). Add anyway?');
    await expect(box.locator('.chrome-dact button')).toHaveText(['Pick another type', 'Add to waitlist', 'Add anyway']);
    await box.getByRole('button', { name: 'Add to waitlist' }).click();
    await expect(box).toHaveCount(0);
    const ask = page.locator('#wl-ask-modal');
    await expect(ask.locator('.wla-ty.on')).toHaveText(/Road/);                // the type on the form, already picked
    expect(sent.length).toBe(0);                                              // nothing sent before the pop-up is answered
    await answerWlAsk(page, ['Road', 'Hybrid'], '172');
    await expect.poll(() => sent.length).toBe(1);
    const row = rowsOf(sent[0])[0];
    expect(row).toMatchObject({ name: 'Walk Up', status: 'waitlist', type_preference: 'Road', session_id: CAPPED });
    expect('waitlist_num' in row).toBe(false);                                // the server gives the next W number
    expect(sent[0].cap).toBeUndefined();                                      // not Add anyway
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0][0]).toMatchObject({ booking_id: row.id, kind: 'managed', status: 'waiting', bike_type: 'Road', bike_types: ['Road', 'Hybrid'], height: 172 });
    expect(patches.some((p) => p.height === 172)).toBe(true);                 // the booking takes the height given in the pop-up
    await expect.poll(() => log.some((l) => /^Add to waitlist: Walk Up \(Road \/ Hybrid\)$/.test(String(l.action)))).toBe(true);
    expect(log.some((l) => l.kind === 'typecap')).toBe(false);                // nobody was added over the limit
    await expect(page.locator('#toast-container')).toContainText('Walk-in added · Waitlist');
    await expect(page.locator('#walkin-modal #wi-name')).toHaveCount(0);      // the form closed
  });

  test('closing the bike pop-up adds nobody and keeps the form', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    await walkIn(page, CAPPED, 'Road');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect(page.locator('#wl-ask-modal .wla-r')).toHaveCount(1);
    await page.evaluate('_wlaDone(false)');
    await expect(page.locator('#wl-ask-modal .wla-r')).toHaveCount(0);
    await expect(page.locator('#walkin-modal #wi-name')).toHaveValue('Walk Up');
    await expect(page.locator('#err-bar-el')).not.toBeVisible();
    expect(sent.length).toBe(0);
    expect(parked.length).toBe(0);
  });

  test('add and check in: a rider put on the waitlist is not taken into the check-in', async ({ page }) => {
    await desk(page);
    const sent = inserts(page);
    await page.evaluate('showWalkinModal()');
    await page.locator('#wi-name').fill('Walk Up');
    await page.locator('#wi-sess').selectOption(CAPPED);
    await page.locator('#walkin-modal [data-wi-type="Road"]').click();
    await page.evaluate('window.__ci=0;const _sc=showCheckinModal;window.showCheckinModal=function(){window.__ci++;return _sc.apply(this,arguments);};saveWalkinCheckin();0');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await answerWlAsk(page, ['Road'], '170');
    await expect.poll(() => sent.length).toBe(1);
    expect(rowsOf(sent[0])[0].status).toBe('waitlist');
    await expect(page.locator('#toast-container')).toContainText('Walk-in added · Waitlist');
    expect(await page.evaluate('window.__ci')).toBe(0);
    await expect(page.locator('#checkin-modal .modal-box')).toHaveCount(0);
  });

  test('a refusal the desk did not see coming offers it too: the rider is sent again waitlisted, with no override', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    let first = true;
    await page.route(/\/rest\/v1\/queue_entries/, async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      if (first) {
        first = false;
        return r.fulfill({ status: 400, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
          body: JSON.stringify({ code: 'P0001', message: 'TYPE_FULL', details: 'Hybrid', hint: '3/3' }) });
      }
      return r.fallback();
    });
    await walkIn(page, CAPPED, 'Hybrid');                                    // this desk counts 1 of 3 Hybrid taken
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Hybrid is full (3 of 3). Add anyway?');
    await box.getByRole('button', { name: 'Add to waitlist' }).click();
    await answerWlAsk(page, ['Hybrid'], '168');
    await expect.poll(() => sent.length).toBe(2);
    expect(rowsOf(sent[0])[0].status).toBe('waiting');
    expect(rowsOf(sent[1])[0]).toMatchObject({ status: 'waitlist', type_preference: 'Hybrid' });
    expect(sent[1].cap).toBeUndefined();
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0][0]).toMatchObject({ booking_id: rowsOf(sent[1])[0].id, bike_types: ['Hybrid'], height: 168 });
  });

  test('a group: only the riders past the type\'s places wait, each asked by name, and the toast says how many', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    await page.evaluate('showJccGroupModal()');
    const m = page.locator('#jcc-group-modal');
    await m.locator('#jg-name').fill('Spec Group');
    await m.locator('#jg-sess').selectOption(CAPPED);
    await page.evaluate('_jgAddRider()');                                     // three riders: Hybrid has 2 of its 3 places left
    for (const i of [0, 1, 2]) {
      await m.locator(`#jg-r-name-${i}`).fill(['Ada One', 'Bea Two', 'Cy Three'][i]);
      await m.locator(`#jg-r-type-${i}`).selectOption('Hybrid');
    }
    await page.evaluate('saveJccGroup();0');
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Hybrid is full (3 of 3). Add anyway?');
    await box.getByRole('button', { name: 'Add to waitlist' }).click();
    const ask = page.locator('#wl-ask-modal');
    await expect(ask.locator('.wla-r')).toHaveCount(1);                       // only the third rider is asked about
    await expect(ask).toContainText('Cy Three');
    await answerWlAsk(page, ['Hybrid', 'Mountain'], '181');
    await expect.poll(() => sent.length).toBe(1);
    expect(rowsOf(sent[0]).map((r) => [r.name, r.status])).toEqual([['Ada One', 'waiting'], ['Bea Two', 'waiting'], ['Cy Three', 'waitlist']]);
    expect(sent[0].cap).toBeUndefined();
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0].map((r) => r.name)).toEqual(['Cy Three']);
    expect(parked[0][0]).toMatchObject({ booking_id: rowsOf(sent[0])[2].id, bike_types: ['Hybrid', 'Mountain'], height: 181 });
    await expect(page.locator('#toast-container')).toContainText('Spec Group added as a group · Waitlist 1/3');
  });

  test('a rider added in the booking editor: the booking is written, the rider goes in waitlisted and onto the Waitlist', async ({ page }) => {
    await desk(page);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    const edits: string[] = [];
    page.on('request', (r: Request) => { if (r.method() === 'PATCH' && /\/rest\/v1\/queue_entries\?id=eq\.h1/.test(r.url())) edits.push(r.url()); });
    await page.evaluate(`showBookingEditModal('h1');_beAddRider()`);
    const m = page.locator('#booking-edit-modal');
    await m.locator('#be-nr-name-0').fill('Family One');
    await m.locator('#be-nr-type-0').selectOption('Road');
    await page.evaluate('saveBookingEdit();0');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect(page.locator('#wl-ask-modal')).toContainText('Family One');
    expect(edits).toEqual([]);                                                // nothing written before the answers
    await answerWlAsk(page, ['Road'], '160');
    await expect.poll(() => sent.length).toBe(1);
    expect(edits.length).toBe(1);
    expect(rowsOf(sent[0])[0]).toMatchObject({ name: 'Family One', status: 'waitlist', type_preference: 'Road' });
    expect(sent[0].cap).toBeUndefined();
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0][0]).toMatchObject({ booking_id: rowsOf(sent[0])[0].id, bike_types: ['Road'], height: 160 });
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0); // asked once
  });

  // The bike pop-up's host comes before the group, Add rider and booking editor forms in the page: at their layer it opened
  // behind them, where staff could not answer it.
  const askOnTop = (page: Page) => page.evaluate(`(()=>{const b=document.querySelector('#wl-ask-modal .wla-ok');if(!b)return false;
    const r=b.getBoundingClientRect(),el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!(el&&el.closest('#wl-ask-modal'));})()`);

  test('the bike pop-up opens over the form that asked it: the group and the booking editor', async ({ page }) => {
    await desk(page);
    await page.evaluate('showJccGroupModal()');
    const g = page.locator('#jcc-group-modal');
    await g.locator('#jg-name').fill('Spec Group');
    await g.locator('#jg-sess').selectOption(CAPPED);
    for (const i of [0, 1]) { await g.locator(`#jg-r-name-${i}`).fill(['Ada One', 'Bea Two'][i]); await g.locator(`#jg-r-type-${i}`).selectOption('Road'); }
    await page.evaluate('saveJccGroup();0');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect(page.locator('#wl-ask-modal .wla-r')).toHaveCount(2);
    await expect.poll(() => askOnTop(page)).toBe(true);
    await page.locator('#wl-ask-modal').getByRole('button', { name: 'Cancel' }).click();   // a real tap: it must reach the pop-up
    await expect(page.locator('#wl-ask-modal .wla-r')).toHaveCount(0);
    await expect(g.locator('#jg-name')).toHaveValue('Spec Group');
    await page.evaluate(`closeJccGroupModal();showBookingEditModal('h1');_beAddRider()`);
    const m = page.locator('#booking-edit-modal');
    await m.locator('#be-nr-name-0').fill('Family One');
    await m.locator('#be-nr-type-0').selectOption('Road');
    await page.evaluate('saveBookingEdit();0');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect(page.locator('#wl-ask-modal .wla-r')).toHaveCount(1);
    await expect.poll(() => askOnTop(page)).toBe(true);
    await page.locator('#wl-ask-modal').getByRole('button', { name: 'Cancel' }).click();
    await expect(m.locator('#be-nr-name-0')).toHaveValue('Family One');
  });

  test('Add rider and an invitation offer it too, on a ride with no Road place at all (0): booked waitlisted and parked', async ({ page }) => {
    // Add rider is not offered on a circuit night (_noAddRider): a public ride with bikes that counts its types, Road given 0
    await page.clock.setFixedTime(NOW);
    const RIDE = 'n-ride';
    const ride = night(RIDE, { Road: 0, Hybrid: 3 }, { event_kind: 'community', ride_kind: 'snd96', needs_approval: false, hide_queue: false, paid_ride: true, open_to_all: true, title: 'Spec Ride' });
    const member = { id: 'c9', name: 'Member Nine', phone: '0500000009', email: '', height: 171, type_preference: 'Road', created_at: `${DAY}T00:00:00Z` };
    const guest = { id: 'c8', name: 'Guest Eight', phone: '0500000008', email: '', height: 166, type_preference: 'Road', created_at: `${DAY}T00:00:00Z` };
    await stubSupabase(page, { sessions: [...sessions, ride], queue_entries: held.slice(), bikes: [], customers: [member, guest] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('queue');setSfSession('${RIDE}')`);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    // Add rider
    await page.evaluate(`showCommAddModal();0`);
    expect(await page.evaluate('S._caSess')).toBe(RIDE);
    await page.evaluate(`S._caSel='c9';_saveCommAdd();0`);
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Road is full (0 of 0). Add anyway?');
    await box.getByRole('button', { name: 'Add to waitlist' }).click();
    await expect.poll(() => askOnTop(page)).toBe(true);                     // over the Add rider form
    await expect(page.locator('#wl-ask-modal .wla-h')).toHaveValue('171');   // the account's height, already there
    await page.locator('#wl-ask-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(rowsOf(sent[0])[0]).toMatchObject({ customer_id: 'c9', status: 'waitlist', type_preference: 'Road', session_id: RIDE });
    expect(sent[0].cap).toBeUndefined();
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0][0]).toMatchObject({ booking_id: rowsOf(sent[0])[0].id, bike_types: ['Road'], height: 171 });
    await expect(page.locator('#toast-container')).toContainText('Member Nine added · Waitlist');
    // an invitation (its dialog shares the question's host: it comes back once the rider is in)
    await page.evaluate(`closeCommAddModal();_ivtOpen('c8','')`);
    const dlg = page.locator('#confirm-modal .ivt-box');
    await dlg.locator(`.ivt-opt[data-ivt="${RIDE}"]`).click();
    await dlg.locator('.ivt-add').click();
    await expect(box).toContainText('Road is full (0 of 0). Add anyway?');
    await box.getByRole('button', { name: 'Add to waitlist' }).click();
    await page.locator('#wl-ask-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(rowsOf(sent[1])[0]).toMatchObject({ customer_id: 'c8', status: 'waitlist', type_preference: 'Road' });
    await expect.poll(() => parked.length).toBe(2);
    await expect(dlg).toBeVisible();
  });

  test('offline, the walk-in waits in the desk outbox waitlisted and goes on the Waitlist once it has landed', async ({ page }) => {
    await desk(page);
    await page.evaluate(`window.__off=true;Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!window.__off})`);
    const sent = inserts(page), parked = posts(page, 'desk_waitlist');
    await walkIn(page, CAPPED, 'Road');
    await page.locator('#confirm-modal').getByRole('button', { name: 'Add to waitlist' }).click();
    await answerWlAsk(page, ['Road'], '169');
    await expect.poll(() => page.evaluate(`_DQ.map(o=>o.kind+':'+o.rows[0].status+':'+(o.wl||[]).length+':'+(o.cap||0)).join()`)).toBe('walkin:waitlist:1:0');
    expect(await page.evaluate(`getQueue().filter(e=>e.name==='Walk Up').map(e=>e.status).join()`)).toBe('waitlist'); // on the roster, waitlisted, while it waits
    expect(sent.length + parked.length).toBe(0);
    await page.evaluate(`window.__off=false;S._netDown=false;_dqFlush()`);
    await expect.poll(() => page.evaluate(`_DQ.length`)).toBe(0);
    expect(sent.length).toBe(1);
    expect(rowsOf(sent[0])[0]).toMatchObject({ name: 'Walk Up', status: 'waitlist', type_preference: 'Road' });
    expect(sent[0].cap).toBeUndefined();
    await expect.poll(() => parked.length).toBe(1);
    expect(parked[0][0]).toMatchObject({ booking_id: rowsOf(sent[0])[0].id, bike_types: ['Road'], height: 169 });
  });

  test('a bike handed over from the Waitlist section is not offered it: that rider waits there already', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    const w1 = { id: 'w1', name: 'Desk Walkup', phone: '', bike_type: 'Road', bike_types: ['Road'], height: 170, status: 'waiting', kind: 'managed', sort_order: 1, booking_id: null, paid: false, created_at: `${DAY}T15:00:00Z` };
    await stubSupabase(page, { sessions, queue_entries: held.slice(), bikes: [], desk_waitlist: [w1] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('waitlist');S._mwSess='${CAPPED}';window.showCheckinModal=()=>{};giveDeskBike('w1');0`);
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Road is full (2 of 2). Add anyway?');
    await expect(box.locator('.chrome-dact button')).toHaveText(['Pick another type', 'Add anyway']);
  });
});

// ── Places per bike type on the session form (2026-11-11) ──────────────────────────────────────────
// No session since September counted its types: the form wrote _time and _total only. It now asks, optionally, the places
// of each bike type the session offers, saved as bike_slots[type] beside _total (what _type_places and the desk read).
const TOTAL = 'n-total';
const totalNight = night(TOTAL, { _total: 20 }, { closed_types: ['Kids'] });

test.describe('@staff:sessions places per bike type', () => {
  async function sessionsDesk(page: Page, list: Record<string, unknown>[], queue: Record<string, unknown>[] = []) {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: list, queue_entries: queue, bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('allSessions().length>0');
  }

  test('the edit form asks each offered type (not a closed one), says a sum over the total, and saves beside _total', async ({ page }) => {
    await sessionsDesk(page, [totalNight]);
    const patches: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions/.test(r.url())) patches.push(r.postDataJSON() as Record<string, unknown>); });
    await page.evaluate(`setStaffTab('sessions');startEditSession('${TOTAL}')`);
    const form = page.locator('#sess-edit-form');
    await expect(form.locator('.ss-tcap legend')).toHaveText('Places per bike type');
    await expect(form.locator('#es-tcap-Road')).toHaveValue('');                 // empty: no limit of its own, as before
    await expect(form.locator('#es-tcap-Road')).toHaveAttribute('placeholder', 'No limit');
    await expect(form.locator('#es-tcap-Kids')).toHaveCount(0);                  // closed on this session
    await form.locator('#es-tcap-Road').fill('15');
    await form.locator('#es-tcap-Hybrid').fill('8');
    await expect(form.locator('#es-tcap-over')).toHaveText('These add up to 23, more than the 20 bikes on the session. The total still caps it.');
    await form.locator('#es-tcap-Hybrid').fill('');
    await expect(form.locator('#es-tcap-over')).toBeHidden();
    await form.locator('#es-tcap-Road').fill('2');
    await page.evaluate('saveSessionEdit()');
    await expect.poll(() => patches.find((p) => typeof p.bike_slots === 'string')).toBeTruthy();
    const slots = JSON.parse(String(patches.find((p) => typeof p.bike_slots === 'string')!.bike_slots));
    expect(slots).toMatchObject({ _total: 20, _time: '21:00 - 23:00', Road: 2 });
    expect(slots.Hybrid).toBeUndefined();
  });

  test('a clone and a template keep them; the Sessions detail says them', async ({ page }) => {
    const capped = night(TOTAL, { _total: 20, Road: 2, Hybrid: 4 });
    await sessionsDesk(page, [capped]);
    await page.evaluate(`setStaffTab('sessions');cloneSession('${TOTAL}')`);
    expect(await page.evaluate('[S.newSessMode,S.newSessTypeCaps]')).toEqual(['total', { Road: '2', Hybrid: '4' }]);
    await expect(page.locator('#ns-tcap-Road')).toHaveValue('2');
    expect(await page.evaluate(`NS_TPL_KEYS.includes('newSessTypeCaps')&&NS_FILL_BIKES.includes('newSessTypeCaps')`)).toBe(true);
    expect(await page.evaluate(`_nsSlots('21:00 - 23:00','').slots`)).toMatchObject({ _total: 20, Road: 2, Hybrid: 4 });
    await page.evaluate(`S.showAddSession=false;selectSessionDetail('${TOTAL}')`);
    await expect(page.locator('#tab-sessions .sess-detail-tcap')).toHaveText('Places per bike type: Road 2 · Hybrid 4');
  });

  // the user, 2026-12-22: "when writing 0 in a bike type limit that means it's waitlisted not unlimited"
  test('0 for a type is saved, kept on edit, said as waitlist, and leaves the type no place', async ({ page }) => {
    const zero = night(TOTAL, { _total: 20, Road: 0, Hybrid: 4 });
    await sessionsDesk(page, [zero]);
    const patches: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions/.test(r.url())) patches.push(r.postDataJSON() as Record<string, unknown>); });
    expect(await page.evaluate(`[_n6rTypePlaces(_sessGet('${TOTAL}'),'Road'),_capLeft(_sessGet('${TOTAL}'),'Road'),_capLeft(_sessGet('${TOTAL}'),'Mountain')]`)).toEqual([0, 0, null]);
    await page.evaluate(`setStaffTab('sessions');selectSessionDetail('${TOTAL}')`);
    await expect(page.locator('#tab-sessions .sess-detail-tcap')).toHaveText('Places per bike type: Road waitlist · Hybrid 4');
    await page.evaluate(`startEditSession('${TOTAL}')`);
    const form = page.locator('#sess-edit-form');
    await expect(form.locator('#es-tcap-Road')).toHaveValue('0');
    await expect(form.locator('.ss-tcap .ss-hint')).toHaveText('Empty: no limit. 0: waitlist only.');
    await form.locator('#es-tcap-Mountain').fill('0');
    await page.evaluate('saveSessionEdit()');
    await expect.poll(() => patches.find((p) => typeof p.bike_slots === 'string')).toBeTruthy();
    const slots = JSON.parse(String(patches.find((p) => typeof p.bike_slots === 'string')!.bike_slots));
    expect(slots).toMatchObject({ _total: 20, Road: 0, Hybrid: 4, Mountain: 0 });
  });

  test('a new circuit session opens with the standing numbers and saves them, whatever the last night had (2026-12-15)', async ({ page }) => {
    await sessionsDesk(page, [night(TOTAL, { _total: 20, Road: 2 })]);
    await page.evaluate(`setStaffTab('sessions');_n6rNsOpen('2099-05-12')`);
    await expect(page.locator('#ns-total')).toHaveValue('168');
    for (const [ty, n] of [['Road', '50'], ['RoadCarbon', '8'], ['Hybrid', '70'], ['Mountain', '30'], ['Kids', '10']]) await expect(page.locator(`#ns-tcap-${ty}`)).toHaveValue(n);
    await expect(page.locator('#ns-tcap-over')).toHaveText('');
    expect(await page.evaluate(`_nsSlots('21:00 - 23:00','').slots`)).toMatchObject({ _total: 168, Road: 50, 'Road Carbon': 8, Hybrid: 70, Mountain: 30, Kids: 10 });
    await page.evaluate(`S.newSessEvent='petromin';_nsFill();renderSessions()`);   // another kind does not take them
    expect(await page.evaluate('S.newSessTypeCaps')).toEqual({});
    await page.evaluate(`cloneSession('${TOTAL}')`);                               // a clone keeps its own
    expect(await page.evaluate('[S.newSessTotal,S.newSessTypeCaps]')).toEqual([20, { Road: '2' }]);
  });

  test('Road 2 with two Road bookings: Waitlist in the rider picker and "Road 0 left" on the desk', async ({ page }) => {
    const capped = night(TOTAL, { _total: 20, Road: 2 });
    const two = [booking('t1', TOTAL, 'Road', 'waiting', 1), booking('t2', TOTAL, 'Road', 'waiting', 2)];
    await sessionsDesk(page, [capped], two);
    await page.evaluate(`setStaffTab('queue');setSfSession('${TOTAL}')`);
    await expect(page.locator('#q-live-count .tyl-row')).toContainText('Road 0 left');
    // the same night on a rider's device
    const rp = await page.context().newPage();
    await rp.clock.setFixedTime(NOW);
    await stubSupabase(rp, { sessions: [capped], 'rpc:list_sessions': [capped], queue_entries: two, bikes: [] });
    await loginCustomer(rp, { id: 'c1', name: 'Spec Rider', height: 175 });
    await rp.goto('/');
    await waitForSb(rp);
    await rp.evaluate(atRiders(TOTAL));
    await expect(pill(rp, 'Road')).toBeEnabled();
    await expect(pill(rp, 'Road')).toContainText('Waitlist');
    await expect(pill(rp, 'Hybrid')).toBeEnabled();
  });
});
