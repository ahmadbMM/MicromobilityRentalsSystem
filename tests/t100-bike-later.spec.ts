import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows } from './helpers/supabase';

// The T100 race with fewer questions (the owner's pick 61, 2026-12-25): registering says what it gives, then asks the race and
// whether a bike is needed. The bike type and the height wait for the prices ('t100.bikes'), then are chosen on the ticket
// (customer_t100_bike). Once registered the card on Home is My race, with the next session this rider may book under its timer.

const NOW = new Date('2026-12-30T10:00:00+03:00');
const T1 = '2027-04-23-t1';
const S0 = { status: 'open', capacity: 100, spots: 100, created_at: 1 };
const t100 = { ...S0, id: T1, session_date: '2027-04-23', day: 'Friday', event_kind: 'community', ride_kind: 't100r', needs_approval: false, hide_queue: true,
  open_to_all: true, paid_ride: false, location: 'Jeddah', bike_slots: '{"_time":"06:00 - 18:00"}' };
const swim = { ...S0, id: '2026-12-31-sw', session_date: '2026-12-31', day: 'Thursday', event_kind: 'community', ride_kind: 'swim', needs_approval: false, open_to_all: false,
  bike_slots: '{"_time":"19:00 - 20:00"}' };
const night = { ...S0, id: '2027-01-02', session_date: '2027-01-02', day: 'Saturday', bike_slots: '{"_time":"20:00 - 23:00"}' };
const RAILS = [{ key: 't100.on', value: true }, { key: 't100.at', value: '2027-04-23T00:00:00+03:00' }];
const cfg = (bikes: boolean | null, extra: Record<string, unknown>[] = []) => [...RAILS, ...(bikes === null ? [] : [{ key: 't100.bikes', value: bikes }]), ...extra];
const reg = (o: Record<string, unknown> = {}) => ({ id: 'q1', session_id: T1, session_day: 'Friday', session_date: '2027-04-23', queue_num: 4, name: 'Sara Haddad',
  phone: '+966500000001', type_preference: 'Any', size: '', height: null, status: 'waiting', paid: false, price: 0, registered_at: '2026-12-20T10:00:00Z',
  customer_id: 'c1', tri_race: 'sprint', race_reg: 'yes', waiver_version: 'v1', ...o });

async function boot(page: Page, o: { bikes?: boolean | null; mine?: Record<string, unknown>[]; member?: boolean; sessions?: unknown[]; extra?: Record<string, unknown>[]; fx?: Record<string, unknown> } = {}) {
  await page.clock.setFixedTime(NOW);
  const mine = o.mine || [];
  await stubSupabase(page, { sessions: o.sessions || [t100, swim, night], queue_entries: mine, 'rpc:my_bookings': mine,
    site_content: cfg(o.bikes === undefined ? false : o.bikes, o.extra), 'rpc:community_member': o.member !== false, 'rpc:customer_set_tri_race': true, 'rpc:customer_set_race_reg': true, ...o.fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05', height: 170, gender: 'female' });
  await page.goto('/');
  await waitForSb(page);
  await expect.poll(() => page.evaluate('S._t1On')).toBe(true);
}
async function toStep(page: Page) {
  await page.locator('#t1-hero').click();
  await page.locator('#confirm-modal .t1-info-go').click();
  await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
  await expect(page.locator('#tab-register .kt-race[data-race]')).toHaveCount(6);
}
const ticket = async (page: Page) => {
  await page.evaluate(`S._rrLater={q1:true};S._xg=null;renderRaceGate();setCustTab('myrides')`);
  const tk = page.locator('#tab-myrides .ticket-card').first();
  await expect(tk.locator('.t1-know')).toBeVisible();
  return tk;
};
const answer = (page: Page, fn: (b: Record<string, unknown>) => unknown) => {
  const sent: Record<string, unknown>[] = [];
  return page.route(/\/rpc\/customer_t100_bike/, async (r) => {
    const b = r.request().postDataJSON(); sent.push(b); const a = fn(b);
    if (a === null) await r.abort(); else await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(a) });
  }).then(() => sent);
};

test.describe('@customer:t100r T100: fewer questions, then the next session', () => {
  test('registering: the code first, the race, whether a bike is needed; no type, no height, no team', async ({ page }) => {
    await boot(page);
    const rows = await captureBookingRows(page);
    await toStep(page);
    const step = page.locator('#tab-register');
    await expect(step.locator('.t1-flow-head')).toContainText('23');
    await expect(step.locator('.t1-code-v')).toHaveText('MICROMOBILITY15');
    expect(await page.evaluate(`!!(document.querySelector('#tab-register .t1-code').compareDocumentPosition(document.getElementById('kt-race-wrap'))&4)`)).toBe(true);
    await step.locator('.kt-race[data-race="run5k"]').click();
    await expect(page.locator('#kt-bike-wrap')).toHaveCount(0);
    await step.locator('.kt-race[data-race="sprint"]').click();
    await expect(page.locator('#kt-bike-wrap')).toContainText('Do you need a bike from us?');
    await expect(step.locator('.kt-bk')).toHaveCount(2);
    await page.locator('#kt-must').check();
    await page.locator('#kt-next').click();
    expect(await page.evaluate('S.regStep')).toBe(2); // the bike is not answered
    await step.locator('.kt-bk[data-bike="rent"]').click();
    await expect(step.locator('.kt-types, #kt-h, #kt-team-wrap')).toHaveCount(0);
    await page.locator('#kt-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(step).toContainText('Bike from MicroMobility, type not chosen');
    await page.locator('#reg-waiver-cb').check();
    await step.locator('.mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ session_id: T1, type_preference: 'Any', price: 0 });
    expect(rows[0].height ?? null).toBeNull();
  });

  test('a relay registers before its team exists; the bike leg may be a teammate\'s', async ({ page }) => {
    await boot(page);
    await toStep(page);
    await page.locator('#tab-register .kt-race[data-race="t100_relay"]').click();
    await expect(page.locator('#kt-team-wrap')).toHaveCount(0);
    await page.locator('#tab-register .kt-bk[data-bike="mate"]').click();
    expect(await page.evaluate('_ktBikeOf().type')).toBe('None');
    await page.locator('#kt-must').check();
    // that answer does not follow to a race one person does alone
    await page.locator('#tab-register .kt-race[data-race="t100"]').click();
    await expect(page.locator('#tab-register .kt-bk.active')).toHaveCount(0);
    await page.locator('#tab-register .kt-race[data-race="t100_relay"]').click();
    await page.locator('#tab-register .kt-bk[data-bike="own"]').click();
    await page.locator('#kt-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    expect(await page.evaluate('[_ktBikeOf().type,S.regKtTeam]')).toEqual(['Own', null]);
  });

  test('a database without the bike switch: the step asks the type as before', async ({ page }) => {
    await boot(page, { bikes: null });
    await toStep(page);
    await page.locator('#tab-register .kt-race[data-race="sprint"]').click();
    await page.locator('#tab-register .kt-bk[data-bike="rent"]').click();
    await expect(page.locator('#tab-register .kt-types [data-ty]').first()).toBeVisible();
  });

  test('Home once registered: My race opens the ticket, the row names the next session and opens it', async ({ page }) => {
    await boot(page, { mine: [reg()] });
    const card = page.locator('#land-events .t1-mine');
    await expect(card.locator('.t1-hero-cta')).toHaveText('My race');
    await expect(card).not.toContainText('Register with MicroMobility');
    await expect(card.locator('.t1-tr')).toContainText('Triathlon Pool Session');
    await expect(card.locator('.t1-tr')).toContainText('Tomorrow · 7 PM');
    await card.locator('#t1-hero').click({ position: { x: 30, y: 30 } });
    await expect.poll(() => page.evaluate('S.custTab')).toBe('myrides');
    await page.evaluate(`S._rrLater={q1:true};goLanding()`);
    await page.locator('#land-events .t1-tr').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(swim.id);
  });

  test('the row never names a session this rider may not book, one they hold, or a kind staff left out', async ({ page }) => {
    await boot(page, { mine: [reg()], member: false });
    await expect(page.locator('#land-events .t1-tr')).toContainText('Open Sports Day'); // the pool is the members'
    const next = (js: string) => page.evaluate(`(()=>{${js};const n=_t1TrNext();return n&&n.id;})()`);
    expect(await next(`S._t1Tr=['swim']`)).toBeNull();
    expect(await next(`S._t1Tr=[]`)).toBeNull();
    expect(await next(`S._t1Tr=['jcc']`)).toBe(night.id);
    expect(await next(`S._t1Tr=['jcc'];getQueue().push({...getQueue()[0],id:'q9',sessionId:'${night.id}',sessionDate:'2027-01-02'})`)).toBeNull(); // they hold it
    await page.evaluate(`S._t1Tr=['swim'];renderLandingAvail()`);
    await expect(page.locator('#land-events .t1-mine')).toBeVisible();
    await expect(page.locator('#land-events .t1-tr')).toHaveCount(0); // no date, no row
  });

  test('a women-only date is not named to an account that has not said its gender', async ({ page }) => {
    await boot(page, { mine: [reg()], sessions: [t100, { ...swim, gender_only: 'female' }] });
    expect(await page.evaluate(`(_t1TrNext()||{}).id`)).toBe(swim.id);
    expect(await page.evaluate(`(()=>{const c=S.loggedIn,g=c.gender;c.gender=null;const r=_t1TrNext();c.gender=g;return r})()`)).toBeNull();
  });

  test('once the prices are out nothing says they come later', async ({ page }) => {
    await boot(page, { bikes: true });
    await page.evaluate(`showSessInfo('${T1}')`);
    await expect(page.locator('.ev-info')).toContainText('MICROMOBILITY15');
    await expect(page.locator('.ev-info')).not.toContainText('announced later');
    await page.evaluate(`closeEventInfo();S.selEvent='community';S.regKind='t100r';goCustomer('register')`);
    await page.waitForFunction(`typeof _rdTopHtml==='function'`);
    const said = await page.evaluate(`(()=>{S._rdOpen='t100r';return _rdTopHtml('t100r',[_sessGet('${T1}')],false)})()`);
    expect(said).toContain('their prices are on your T100 ticket');
    expect(said).not.toContain('announced later');
  });

  test('not registered: the card keeps Register, and the row is inside the pop-up it opens', async ({ page }) => {
    await boot(page);
    await expect(page.locator('#t1-hero .t1-hero-cta')).toHaveText('Register with MicroMobility');
    await expect(page.locator('#land-events .t1-tr')).toHaveCount(0);
    await page.locator('#t1-hero').click();
    await page.locator('#confirm-modal .t1-info .t1-tr').click();
    await expect(page.locator('#confirm-modal .t1-info')).toHaveCount(0);
    await expect.poll(() => page.evaluate('S.selSession')).toBe(swim.id);
  });

  test('the ticket before the prices: a bike is noted, nothing to choose', async ({ page }) => {
    await boot(page, { mine: [reg()] });
    const tk = await ticket(page);
    await expect(tk.locator('.t1-know')).toContainText('Bike from MicroMobility, type not chosen');
    await expect(tk.locator('.t1-know')).toContainText('once the prices are out');
    await expect(tk.getByRole('button', { name: 'Choose your bike' })).toHaveCount(0);
  });

  test('the prices are out: the type with its price and the height, saved once; then Change', async ({ page }) => {
    await boot(page, { bikes: true, mine: [reg()], extra: [{ key: 't100.prices', value: { Road: 180 } }] });
    const sent = await answer(page, (b) => ({ ok: true, type_preference: b.p_type, size: b.p_size, height: b.p_height }));
    const tk = await ticket(page);
    await tk.getByRole('button', { name: 'Choose your bike' }).click();
    const box = page.locator('#confirm-modal .t1-bp');
    await box.locator('#t1b-save').click();
    await expect(box.locator('[role="alert"]')).toBeVisible(); // nothing picked
    await expect(box.locator('[data-ty="Any"]')).toHaveCount(0);
    await expect(box.locator('[data-ty="Road"]')).toContainText('180');
    await box.locator('[data-ty="Road"]').click();
    await box.locator('#t1b-h').fill('90');
    await box.locator('#t1b-save').click();
    await expect(box.locator('[role="alert"]')).toHaveText('Enter a height between 100 and 250 cm.');
    expect(sent.length).toBe(0);
    await box.locator('#t1b-h').fill('175');
    await page.evaluate(`_t1BikeSave();_t1BikeSave()`); // a second tap
    await expect(page.locator('#confirm-modal .t1-bp')).toHaveCount(0);
    expect(sent).toEqual([{ p_id: 'c1', p_token: sent[0].p_token, p_entry_id: 'q1', p_type: 'Road', p_height: 175, p_size: 'M' }]);
    await expect(tk.locator('.t1-know')).toContainText('Road');
    await expect(tk.locator('.t1-know')).toContainText('180');
    await expect(tk.locator('.t1-know')).not.toContainText('announced later');
    await tk.locator('.t1-bk-ch').click();
    await expect(box.locator('.kt-race.active')).toHaveAttribute('data-ty', 'Road');
    await box.locator('[data-ty="Own"]').click();
    await expect(box.locator('#t1b-h')).toBeHidden();
    await box.locator('#t1b-save').click();
    await expect(page.locator('#confirm-modal .t1-bp')).toHaveCount(0);
    expect(sent[1]).toMatchObject({ p_type: 'Own', p_height: null, p_size: '' });
  });

  test('refused, no signal: said in the pop-up, the choice stays and the ticket is unchanged', async ({ page }) => {
    await boot(page, { bikes: true, mine: [reg()] });
    let a: unknown = { ok: false, error: 'full' };
    await answer(page, () => a);
    const tk = await ticket(page);
    await tk.getByRole('button', { name: 'Choose your bike' }).click();
    const box = page.locator('#confirm-modal .t1-bp');
    await box.locator('[data-ty="Hybrid"]').click();
    await box.locator('#t1b-save').click();
    await expect(box.locator('[role="alert"]')).toContainText('full on this ride');
    a = null;
    await box.locator('#t1b-save').click();
    await expect(box.locator('[role="alert"]')).toHaveText(await page.evaluate(`t('errConnection')`) as string);
    a = { ok: false, error: 'late' };
    await box.locator('#t1b-save').click();
    await expect(box.locator('[role="alert"]')).toHaveText('Your bike can no longer be changed here.');
    await expect(box.locator('.kt-race.active')).toHaveAttribute('data-ty', 'Hybrid');
    await expect(box.locator('#t1b-save')).toBeEnabled();
    expect(await page.evaluate(`_qGet('q1').typePreference`)).toBe('Any');
  });

  test('a bike handed over, a run, a swim leg: nothing to choose on the ticket', async ({ page }) => {
    await boot(page, { bikes: true, mine: [reg()] });
    const tk = await ticket(page);
    const pick = tk.getByRole('button', { name: 'Choose your bike' });
    await expect(pick).toHaveCount(1);
    for (const js of [`e.assignedBikeId='B1'`, `e.assignedBikeId=null;e.triRace='run5k'`, `e.triRace='t100_relay';e.triTeam='KT-7QX4';e.triLegs='swim'`]) {
      await page.evaluate(`(()=>{const e=_qGet('q1');${js};renderMyRides();})()`);
      await expect(pick).toHaveCount(0);
    }
  });

  test('Arabic at 320 px: the step, the card and the pop-up fit', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await boot(page, { bikes: true, mine: [reg()] });
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate('goLanding()');
    await expect(page.locator('#land-events .t1-hero-cta')).toHaveText('سباقي');
    const fits = () => page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`);
    expect(await fits()).toBe(true);
    const tk = await ticket(page);
    await tk.getByRole('button', { name: 'اختيار الدراجة' }).click();
    await page.locator('#confirm-modal .t1-bp [data-ty="Road Carbon"]').click();
    // its note, "subject to availability", is on the screen whole, above the height
    expect(await page.evaluate(`document.querySelector('#confirm-modal .t1-cb-note').getBoundingClientRect().bottom<=document.querySelector('#confirm-modal .t1-bp-h').getBoundingClientRect().top+1`)).toBe(true);
    expect(await page.evaluate(`(()=>{const b=document.querySelector('#confirm-modal .t1-bp'),r=b.getBoundingClientRect(),s=document.getElementById('t1b-save').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&s.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth+1;})()`)).toBe(true);
  });
});

test.describe('@staff T100: the bikes needed and the switch', () => {
  const rows = [reg({ id: 'q1', customer_id: 'c1' }), reg({ id: 'q2', customer_id: 'c2', name: 'Omar Test', queue_num: 5, type_preference: 'Road', size: 'M', height: 175 }),
    reg({ id: 'q3', customer_id: 'c3', name: 'Lina Test', queue_num: 6, type_preference: 'Own' }), reg({ id: 'q4', customer_id: 'c4', name: 'Adam Test', queue_num: 7, type_preference: 'None', tri_race: 'run5k' }),
    reg({ id: 'q5', customer_id: 'c5', name: 'Noor Test', queue_num: 8, status: 'cancelled' })];
  async function staff(page: Page, bikes: boolean | null) {
    await page.clock.setFixedTime(NOW);
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [t100, night], bikes: [], queue_entries: rows, site_content: cfg(bikes) });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await expect.poll(() => page.evaluate('S._t1On')).toBe(true);
  }
  test('Bookings counts the bikes needed, says a type not chosen, and Race and team keeps or sets it', async ({ page }) => {
    await staff(page, false);
    const saved: Record<string, unknown>[] = [];
    await page.route(/\/rpc\/staff_tri_save/, async (r) => { saved.push(r.request().postDataJSON()); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await page.evaluate(`S.sfSession='${T1}';setStaffTab('queue');S.sfSession='${T1}';renderStaffQueue()`);
    const sum = page.locator('#tab-queue .t1-sum');
    await expect(sum).toContainText('Bikes needed from MicroMobility: 2');
    await expect(sum).toContainText('Type not chosen: 1');
    await expect(sum).toContainText('Road: 1');
    await expect(sum).toContainText('Own bike: 1');
    await expect(page.locator('#q-results')).toContainText('Bike from MicroMobility, type not chosen');
    expect(await page.evaluate(`[_t1BikeRep(_qGet('q1')),_t1BikeRep(_qGet('q2')),_t1BikeRep(_qGet('q4'))]`)).toEqual(['Bike from MicroMobility, type not chosen', 'Road · M · 175 cm', '']);
    // a save elsewhere on the row keeps the need
    expect(await page.evaluate(`entryToDB(_qGet('q1')).type_preference`)).toBe('Any');
    await page.evaluate(`_ktStEdit('q2')`);
    await page.locator('#kst-type').selectOption('Any');
    await page.locator('#kst-save').click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({ p_type: 'Any', p_height: null });
  });

  test('the switch asks with the prices riders will read, then saves it with the kinds to train at', async ({ page }) => {
    await staff(page, false);
    const sent: { key: string; value: unknown }[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/site_content/.test(r.url())) sent.push(...[JSON.parse(r.postData() || '{}')].flat()); });
    await page.evaluate(`setStaffTab('sessions')`);
    await page.locator('#tab-sessions .t1-sw-btn').click();
    const box = page.locator('#booking-edit-modal .t1-sw');
    await expect(box.locator('#t1sw-save')).toBeEnabled();
    await expect(box.locator('.t1-sum')).toContainText('Bikes needed from MicroMobility: 2');
    await box.locator('#t1sw-p0').fill('190');
    await box.locator('#t1sw-bk').check();
    await box.locator('#t1sw-tr-saturday').uncheck();
    await box.locator('#t1sw-tr-wed').check();
    await box.locator('#t1sw-save').click();
    await expect(page.locator('#confirm-modal .t1-sw-pl')).toContainText('190');
    expect(sent.length).toBe(0);
    await page.locator('#confirm-modal .btn-primary').click();
    await expect.poll(() => sent.length).toBe(6);
    expect(sent.find((x) => x.key === 't100.bikes')!.value).toBe(true);
    expect(sent.find((x) => x.key === 't100.train')!.value).toEqual(['swim', 'jcc', 'wed']);
    await expect.poll(() => page.evaluate('[S._t1Bk,S._t1Tr]')).toEqual([true, ['swim', 'jcc', 'wed']]);
  });

  test('without the database\'s switch it is not offered, nor written', async ({ page }) => {
    await staff(page, null);
    await page.evaluate(`_t1SwOpen()`);
    await expect(page.locator('#t1sw-save')).toBeEnabled();
    await expect(page.locator('#t1sw-bk')).toHaveCount(0);
  });
});
