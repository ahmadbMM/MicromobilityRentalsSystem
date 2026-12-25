import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Ramadan and Eid for every rider (the owner, 2026-12-25): the greeting on Home, the circuit's card that steps aside while no
// circuit night is open, the Ramadan hours in the footer, and the mark on a session that starts at iftar. The two dates are
// staff's (customer_season, 20261227210000). The clock is held; all Supabase traffic is stubbed.

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const base = (id: string, o: Record<string, unknown> = {}) => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (d: string, o: Record<string, unknown> = {}) => base(d, { location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), ...o });
const com = (id: string, k: string, tm: string, o: Record<string, unknown> = {}) => base(id, { event_kind: 'community', ride_kind: k, needs_approval: false, bike_slots: JSON.stringify({ _time: tm }), ...o });
const SWIM = com('2027-03-20-sw', 'swim', '21:30 - 22:30');
const DATES = { ok: true, starts_on: '2027-02-08', ends_on: '2027-03-09' };
const HOURS = { hours: { en: 'Sat-Thu 14:00-22:00', ar: 'السبت-الخميس 14:00-22:00' }, hours_ram: { en: 'Daily 21:00-01:00', ar: 'يوميا 21:00-01:00' } };
const at = (ymd: string, hm = '19:00') => new Date(`${ymd}T${hm}:00+03:00`);
const asks = (page: Page) => { const l: unknown[] = []; page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/rpc/customer_season')) l.push(r.postDataJSON()); }); return l; };

async function rider(page: Page, when: Date, fx: Fixtures = {}, path = '/', who: Record<string, unknown> = {}) {
  await page.setViewportSize({ width: 1280, height: 900 }); // the footer is a computer's
  await page.clock.setFixedTime(when);
  await stubSupabase(page, { sessions: [SWIM], bikes: [], queue_entries: [], site_content: [{ key: 'biz.public', value: HOURS }], 'rpc:customer_season': DATES, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', session_token: 'tok', ...who });
  await page.goto(path);
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true`);
}
const greet = (page: Page) => page.locator('#lq-greet');
const hero = (page: Page) => page.locator('#osd-hero');
const foot = (page: Page) => page.locator('#mf-hours');

test.describe('@customer:home Ramadan and Eid', () => {
  test('the greeting follows the days from midnight to midnight: before, the first and last day, three days of Eid, then as before', async ({ page }) => {
    await rider(page, at('2027-02-07', '23:59'));
    await expect(greet(page)).toHaveText('Good evening, Sara');
    await expect(hero(page)).toBeVisible();
    const on = async (ymd: string, hm: string) => { await page.clock.setFixedTime(at(ymd, hm)); await page.evaluate(`renderLandingAvail()`); return greet(page).innerText(); };
    expect(await on('2027-02-08', '00:00')).toBe('Ramadan Kareem, Sara');
    await expect(foot(page)).toHaveText('Office hours: Daily 21:00-01:00');
    await expect(hero(page)).toHaveCount(0);
    expect(await on('2027-03-09', '23:59')).toBe('Ramadan Kareem, Sara');
    expect(await on('2027-03-10', '00:00')).toBe('Eid Mubarak, Sara');
    await expect(foot(page)).toHaveText('Office hours: Sat-Thu 14:00-22:00');
    await expect(hero(page)).toBeVisible();
    expect(await on('2027-03-12', '23:59')).toBe('Eid Mubarak, Sara');
    expect(await on('2027-03-13', '09:00')).toBe('Good morning, Sara');
  });

  test('asked once with the rider\'s own token, kept on the phone, shown at once on the next visit, gone at sign-out', async ({ page }) => {
    const l = asks(page);
    await rider(page, at('2027-02-20'));
    await expect(greet(page)).toHaveText('Ramadan Kareem, Sara');
    expect(l).toEqual([{ p_id: 'c1', p_token: 'tok' }]);
    await page.evaluate(`renderLandingAvail();renderLandingAvail()`);
    await page.reload(); await waitForSb(page);
    await expect(greet(page)).toHaveText('Ramadan Kareem, Sara');
    await expect(foot(page)).toHaveText('Office hours: Daily 21:00-01:00');
    expect(l).toHaveLength(1);
    await page.evaluate(`doLogout()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('mm_sea')`)).toBeNull();
    await expect(foot(page)).toHaveText('Office hours: Sat-Thu 14:00-22:00');
  });

  test('a circuit night open to book keeps its card in the month; a booked one stays on the booking card', async ({ page }) => {
    await rider(page, at('2027-02-20'), { sessions: [SWIM, jcc('2027-02-22')] });
    await expect(greet(page)).toHaveText('Ramadan Kareem, Sara');
    await expect(hero(page)).toBeVisible();
    await expect(page.locator('#osd-hero-go')).toBeVisible();
  });
  test('the only circuit night is this rider\'s: the booking shows, the card steps aside', async ({ page }) => {
    const q = [{ id: 'q1', customer_id: 'c1', session_id: '2027-02-22', session_date: '2027-02-22', status: 'waiting', queue_num: 4, name: 'Sara Haddad', type_preference: 'Road', created_at: 5 }];
    await rider(page, at('2027-02-20'), { sessions: [SWIM, jcc('2027-02-22')], queue_entries: q, 'rpc:my_bookings': q });
    await expect(page.locator('.land-today')).toContainText('#4');
    await expect(hero(page)).toHaveCount(0);
    await expect(page.locator('#land-events .hx-x').first()).toBeVisible(); // the pool keeps its row
  });

  test('no dates kept, no function, no answer: Home, its card and the footer are as they always were', async ({ page }) => {
    for (const a of [{ ok: true, starts_on: null, ends_on: null }, { ok: false, error: 'denied' }, { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_season in the schema cache' } }, { __rpcError: { status: 500, code: 'XX000', message: 'no' } }]) {
      await rider(page, at('2027-02-20'), { 'rpc:customer_season': a });
      await expect(greet(page)).toHaveText('Good evening, Sara');
      await expect(hero(page)).toBeVisible();
      await expect(foot(page)).toHaveText('Office hours: Sat-Thu 14:00-22:00');
      await expect(page.locator('.toast:not(.quiet)')).toHaveCount(0);
    }
  });

  test('without Ramadan hours the footer keeps the everyday ones', async ({ page }) => {
    await rider(page, at('2027-02-20'), { site_content: [{ key: 'biz.public', value: { hours: HOURS.hours } }] });
    await expect(greet(page)).toHaveText('Ramadan Kareem, Sara');
    await expect(foot(page)).toHaveText('Office hours: Sat-Thu 14:00-22:00');
  });

  test('Ramadan hours written in Arabic only: the other languages read the everyday hours of Settings, not the built-in line', async ({ page }) => {
    await rider(page, at('2027-02-20'), { site_content: [{ key: 'biz.public', value: { hours: HOURS.hours, hours_ram: { en: '', ar: HOURS.hours_ram.ar } } }] });
    await expect(greet(page)).toHaveText('Ramadan Kareem, Sara');
    await expect(foot(page)).toHaveText('Office hours: Sat-Thu 14:00-22:00');
    await page.evaluate(`setLang('ar')`);
    await expect(foot(page)).toContainText('يوميا 21:00-01:00');
  });

  test('Arabic, a rider without a name, and every language', async ({ page }) => {
    await rider(page, at('2027-02-20'), {}, '/?lang=ar', { name: '' });
    await expect(greet(page)).toHaveText('رمضان كريم');
    await expect(foot(page)).toContainText('يوميا 21:00-01:00');
    await page.evaluate(`(S.loggedIn||{}).name='سارة';renderLandingAvail()`);
    await expect(greet(page)).toHaveText('رمضان كريم يا سارة');
    for (const l of ['es', 'fr', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      const w = JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8')) as Record<string, string>;
      await page.evaluate(`setLang('${l}')`);
      await expect.poll(() => page.evaluate(`[t('greetRam'),t('greetEid')]`)).toEqual([w.greetRam, w.greetEid]); // once its pack is in
      await expect(greet(page)).toHaveText(w.greetRam.replace('{0}', 'سارة'));
    }
  });

  test('a weekly ride between dates does not promise the hour of the other season', async ({ page }) => {
    await rider(page, at('2027-02-20'));
    const w = (d: string) => page.evaluate(`_hxWkTxt({s:{id:'x',session_date:'${d}',bike_slots:'{"_time":"06:00 - 06:30"}'}})`);
    expect(await w('2027-02-06')).toBe('Every Saturday');
    expect(await w('2027-02-13')).toBe('Every Saturday, 6 AM');
  });
});

test.describe('@staff:sessions a start at iftar', () => {
  const RAM = [{ year: 2027, starts_on: '2027-02-08', ends_on: '2027-03-09', confirmed: false }];
  async function staff(page: Page, fx: Fixtures = {}) {
    await page.clock.setFixedTime(at('2027-01-20'));
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], staff_options: [], hub_ramadan: RAM, places: [{ id: 'p1', name: 'Riyadh pool', lat: 24.75, lng: 46.7 }], ...fx });
    await unlockStaff(page); await page.goto('/'); await waitForSb(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('sessions')`);
  }
  test('a new session is marked in the hour after sunset, in the month only, by its city\'s sun', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S.showAddSession=true;S.newSessEvent='jcc';S.newSessDate='2027-02-10';renderSessions()`);
    const m = page.locator('#ns-iftar'), set = (id: string, v: string) => page.locator(id).fill(v);
    await expect(m).toBeHidden();
    await set('#ns-start', '18:45');
    await expect(m).toHaveText(/^At iftar · sunset 6:1[678] PM$/);
    await set('#ns-start', '19:30'); await expect(m).toBeHidden();
    await set('#ns-start', '18:10'); await expect(m).toBeHidden();
    await page.evaluate(`S._plSt='ok';S.places=[{id:'p1',name:'Riyadh pool',lat:24.75,lng:46.7}];S.newSessPlace='p1';renderSessions()`);
    await expect(m).toHaveText(/sunset 5:4\d PM$/); // Riyadh's sun sets about half an hour earlier
    await page.evaluate(`S.newSessPlace='';renderSessions()`);
    await set('#ns-start', '18:45'); await expect(m).toBeVisible();
    await set('#ns-date', '2027-02-07'); await expect(m).toBeHidden();
    await page.locator('#ns-repeat').selectOption('2'); // the second week is in the month: its date is said
    await expect(m).toHaveText(/14.*At iftar/);
  });
  test('a ride that gathers first is marked under its start, on the edit form too; no dates, no mark', async ({ page }) => {
    const s = com('2027-02-20-wed', 'wed', '18:00 - 18:40');
    await staff(page, { sessions: [s] });
    await page.evaluate(`startEditSession('2027-02-20-wed')`);
    await expect(page.locator('#es-iftar')).toBeHidden();
    await expect(page.locator('#es-iftar2')).toHaveText(/^At iftar · sunset 6:2\d PM$/);
    await page.evaluate(`S._ac={...(S._ac||{}),ramadan:[]};renderSessions()`);
    await expect(page.locator('#es-iftar2')).toBeHidden();
  });
  test('Settings keeps the Ramadan hours beside the everyday ones', async ({ page }) => {
    await staff(page, { 'rpc:staff_set_biz': HOURS });
    let sent: { p_patch?: Record<string, unknown> } = {};
    page.on('request', (r) => { if (r.url().endsWith('/rpc/staff_set_biz')) sent = r.postDataJSON(); });
    await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
    await page.getByLabel('Ramadan hours (footer) · English').fill('Daily 21:00-01:00');
    await page.locator('#biz-hours_ram-ar').fill('يوميا 21:00-01:00');
    await page.locator('#biz-save-details').click();
    await expect.poll(() => sent.p_patch?.hours_ram).toEqual(HOURS.hours_ram);
    await expect.poll(() => page.evaluate(`(_bizPubOf(_BIZ).hours_ram||{}).en`)).toBe('Daily 21:00-01:00');
  });
});
