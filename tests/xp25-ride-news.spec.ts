import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The shared pieces of "what changed on a ride", "Are you still coming?" and "When will you come?" (20261227145000): the new
// columns, the ask time and the offered times, the calls the riders' and staff's screens use, the one queue of pop-ups, the settings.
// Every moment is given to the helpers, so no spec depends on the day it runs.

const S1 = { id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 9, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _collect: '20:15', Hybrid: 9 }) };
const qe = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, name: 'Rider ' + ['One', 'Two', 'Three'][n - 1], phone: '05000000' + n + n, customer_id: 'c1', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09',
  type_preference: 'Hybrid', size: 'M', queue_num: n, status: 'waiting', paid: false, price: 30, registered_at: '2099-01-01T10:00:00Z', waiver_version: 'v1', coming_at: null, come_time: null, ...o,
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
  await page.evaluate(`_loadStaff()`); // everything is here now, wherever the build put it
}

test.describe('@customer:bookings the ask time and the time a rider comes', () => {
  test('the question opens three hours before, 18 hours for a morning ride, or as Settings say', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    const ask = (s: string, e: string, at: string) => page.evaluate(`_comingAsk({..._sessGet('s1'),...${s}},{..._qGet('e1'),...${e}},Date.parse('${at}'))`);
    // turn up 20:15 Riyadh = 17:15Z: from 14:15Z to the start, 18:00Z
    expect(await ask('{}', '{}', '2099-01-09T14:14:00Z')).toBe(false);
    expect(await ask('{}', '{}', '2099-01-09T14:15:00Z')).toBe(true);
    expect(await ask('{}', '{}', '2099-01-09T17:59:00Z')).toBe(true);
    expect(await ask('{}', '{}', '2099-01-09T18:00:00Z')).toBe(false);
    // the Saturday ride gathers at 06:00: from 12:00 the day before; its list has to be out and the place approved
    const sat = `{event_kind:'community',ride_kind:'saturday',needs_approval:true,hide_queue:false,bike_slots:'{"_time":"06:00 - 06:30"}'}`;
    expect(await ask(sat, `{approval:'approved'}`, '2099-01-08T08:59:00Z')).toBe(false);
    expect(await ask(sat, `{approval:'approved'}`, '2099-01-08T09:00:00Z')).toBe(true);
    expect(await ask(sat, `{approval:null}`, '2099-01-08T09:00:00Z')).toBe(false);
    expect(await ask(sat.replace('hide_queue:false', 'hide_queue:true'), `{approval:'approved'}`, '2099-01-08T09:00:00Z')).toBe(false);
    // booked after the ask time, waiting for a place, answered, a row without the column, a ride that is off; "On as planned" is an ordinary ride
    const on = '2099-01-09T15:00:00Z';
    expect(await ask('{}', `{registeredAt:'2099-01-09T14:30:00Z'}`, on)).toBe(false);
    expect(await ask('{}', `{status:'waitlist'}`, on)).toBe(false);
    expect(await ask('{}', `{comingAt:'2099-01-09T14:20:00Z'}`, on)).toBe(false);
    expect(await ask('{}', `{comingAt:'2099-01-02T10:00:00Z'}`, on)).toBe(true); // a yes for another date
    expect(await ask('{}', `{comingAt:'2099-01-02T10:00:00Z',comeTime:'20:45'}`, on)).toBe(false); // a time chosen then still stands
    expect(await ask('{}', `{comingAt:undefined}`, on)).toBe(false);
    expect(await ask(`{ride_status:'cancelled'}`, '{}', on)).toBe(false);
    expect(await ask(`{ride_status:'on'}`, '{}', on)).toBe(true);
    await page.evaluate(`_BIZ={ask_min:{jcc:60,swim:5}}`);
    expect(await ask('{}', '{}', '2099-01-09T16:14:00Z')).toBe(false);
    expect(await ask('{}', '{}', '2099-01-09T16:15:00Z')).toBe(true);
    expect(await page.evaluate(`_askMin({..._sessGet('s1'),event_kind:'community',ride_kind:'swim'})`)).toBe(180); // out of range: the default
  });

  test('up to five times on quarter hours, only the ones still ahead, circuit nights only', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    const times = (s: string, at = '2099-01-01T00:00:00Z') => page.evaluate(`_comeTimes({..._sessGet('s1'),...${s}},Date.parse('${at}'))`);
    expect(await times('{}')).toEqual(['20:15', '20:45', '21:15', '21:45']);
    expect(await times('{}', '2099-01-09T18:00:00Z')).toEqual(['21:15', '21:45']);
    expect(await times('{}', '2099-01-09T18:46:00Z')).toEqual([]);
    expect(await times(`{bike_slots:'{"_time":"22:30 - 23:59","_collect":"21:40"}'}`)).toEqual(['21:45', '22:15', '22:45', '23:15']); // a later night: up to 45 minutes after its start
    expect(await times(`{event_kind:'community',ride_kind:'swim'}`)).toEqual([]);
    expect(await times(`{ride_status:'cancelled'}`)).toEqual([]);
    await page.evaluate(`_BIZ={come_last:'22:15'}`);
    expect(await times('{}')).toEqual(['20:15', '20:45', '21:15', '21:45', '22:15']);
  });

  test('a time is saved for the whole party, taken back, or refused without a change', async ({ page }) => {
    await rider(page, [qe('e1', 1), qe('e2', 2), qe('e3', 3, { status: 'waitlist' })], { 'rpc:booking_come_time': { ok: true, come_time: '20:45', coming_at: '2099-01-08T10:00:00Z', n: 2 } });
    expect(await page.evaluate(`entryFromDB({}).comeTime===undefined&&entryFromDB({come_time:null}).comeTime===null&&entryFromDB({come_time:'20:15'}).comeTime==='20:15'`)).toBe(true);
    const c = calls(page);
    await page.evaluate(`_comeSave('e1','20:45')`);
    expect(c.find((x) => x.name === 'booking_come_time')!.body).toMatchObject({ p_id: 'c1', p_entry_id: 'e1', p_time: '20:45' });
    expect(await page.evaluate(`['e1','e2','e3'].map(i=>[_qGet(i).comeTime||null,!!_qGet(i).comingAt])`)).toEqual([['20:45', true], ['20:45', true], [null, false]]);
    await page.route('**/rpc/booking_come_time*', (r) => r.abort('internetdisconnected'));
    expect(await page.evaluate(`_comeSave('e1',null)`)).toEqual({ ok: false, error: 'net' });
    expect(await page.evaluate(`_qGet('e1').comeTime`)).toBe('20:45');
  });
});

test.describe('@customer:bookings what changed on a ride', () => {
  const row = { session_id: 's1', was: { time: '20:30 - 23:00' }, now: { time: '21:00 - 23:00' }, off: false, again: false, reason: null, at: '2099-01-02T10:00:00.123456+00:00' };

  test('read, and read up to the change that was shown', async ({ page }) => {
    await rider(page, [qe('e1', 1)], { 'rpc:customer_session_news': { ok: true, rows: [row, { session_id: 's2' }] }, 'rpc:customer_session_news_seen': { ok: true } });
    const c = calls(page);
    expect(await page.evaluate(`_newsLoad().then(d=>{window.__r=d.rows;return d;})`)).toEqual({ ok: true, rows: [row] });
    expect(await page.evaluate(`_newsSeen(window.__r)`)).toEqual({ ok: true });
    expect(c.find((x) => x.name === 'customer_session_news_seen')!.body).toMatchObject({ p_id: 'c1', p_session_ids: ['s1'], p_at: row.at });
    expect(await page.evaluate(`[_newsPlace({place:'JCC'}),_newsPlace({place:'Gate 3',place_ar:'البوابة 3'}),_newsPlace({})]`)).toEqual(['Jeddah Corniche Circuit', 'Gate 3', '']);
    await page.evaluate(`S.lang='ar'`);
    expect(await page.evaluate(`_newsPlace({place:'Gate 3',place_ar:'البوابة 3'})`)).toBe('البوابة 3');
  });

  test('a database without it, a refusal and no signal are no news', async ({ page }) => {
    await rider(page, [qe('e1', 1)], { 'rpc:customer_session_news': absent, 'rpc:customer_session_news_seen': { ok: false, error: 'gone' } });
    expect(await page.evaluate(`_newsLoad()`)).toEqual({ ok: false, error: 'absent' });
    expect(await page.evaluate(`_newsSeen([{session_id:'s1'}])`)).toEqual({ ok: false, error: 'gone' });
    await page.route('**/rpc/customer_session_news*', (r) => r.abort('internetdisconnected'));
    expect(await page.evaluate(`_newsLoad()`)).toEqual({ ok: false, error: 'net' });
  });
});

test.describe('@customer:account one queue for the pop-ups that open by themselves', () => {
  const put = (n: string, order: number, wanted = 'true') => `_popq('${n}',${order},()=>${wanted},()=>{(window.__o=window.__o||[]).push('${n}');confirmDialog({title:'${n}',body:'x',confirmLabel:'OK',onConfirm:()=>{}});})`;
  const seen = (page: Page) => page.evaluate(`window.__o||[]`);
  const shut = (page: Page) => page.evaluate(`closeConfirm()`);

  test('one at a time in their order, asked again right before', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(`${put('race', 30)};${put('news', 20)};${put('news', 20)};${put('gone', 15, '!window.__gone')};${put('place', 10)}`);
    await expect.poll(() => seen(page)).toEqual(['place']);
    await page.evaluate(`window.__gone=true`);
    await page.waitForTimeout(1500);
    expect(await seen(page)).toEqual(['place']); // the first one is still open
    await shut(page);
    await expect.poll(() => seen(page), { timeout: 8000 }).toEqual(['place', 'news']);
    await shut(page);
    await expect.poll(() => seen(page), { timeout: 8000 }).toEqual(['place', 'news', 'race']);
  });

  test('waits behind a forced page, a field being typed in and the booking steps', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(`S._wg={sid:'s1'};${put('news', 20)}`);
    await page.waitForTimeout(1600);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(`S._wg=null;(()=>{const i=document.createElement('input');i.id='typing';document.body.appendChild(i);i.focus();})()`);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(`document.getElementById('typing').remove();S.view='customer';S.custTab='register'`);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(`S.custTab='myrides'`);
    await expect.poll(() => seen(page), { timeout: 8000 }).toEqual(['news']);
  });

  test('another account never gets what waited for the first', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(`${put('news', 20)};S.loggedIn={...S.loggedIn,id:'c2'}`);
    await page.waitForTimeout(1600);
    expect(await seen(page)).toEqual([]);
    expect(await page.evaluate(`_POPQ.length`)).toBe(0);
  });

  // What a pop-up needs first (a rider part) comes before it opens, and everything is asked again after that.
  const slow = (n: string, order = 20, wanted = '!window.__no') => `_popq('${n}',${order},()=>${wanted},()=>{(window.__o=window.__o||[]).push('${n}');confirmDialog({title:'${n}',body:'x',confirmLabel:'OK',onConfirm:()=>{}});},()=>{window.__l=(window.__l||0)+1;return new Promise((a,b)=>{window.__ok=a;window.__bad=b;});})`;
  const loading = (page: Page, n = 1) => expect.poll(() => page.evaluate(`window.__l||0`), { timeout: 8000 }).toBe(n);

  test('what it loads comes first; then it opens once', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(slow('news'));
    await loading(page);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(`window.__ok()`);
    await expect.poll(() => seen(page)).toEqual(['news']);
    await shut(page);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual(['news']);
    expect(await page.evaluate(`[window.__l,_POPQ.length]`)).toEqual([1, 0]);
  });

  test('typing or a dialog begun while it loads is left alone, and it opens after without loading twice', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(slow('news'));
    await loading(page);
    await page.evaluate(`(()=>{const i=document.createElement('input');i.id='typing';document.body.appendChild(i);i.focus();})();window.__ok()`);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(`document.getElementById('typing').remove()`);
    await expect.poll(() => seen(page), { timeout: 8000 }).toEqual(['news']);
    expect(await page.evaluate(`window.__l`)).toBe(1);
  });

  test('signed out or another account while it loads: nothing of the first one is drawn', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(slow('news'));
    await loading(page);
    await page.evaluate(`S.loggedIn={...S.loggedIn,id:'c2'};window.__ok()`);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    expect(await page.evaluate(`_POPQ.length`)).toBe(0);
  });

  test('no longer wanted, dropped or overtaken while it loads', async ({ page }) => {
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(slow('news'));
    await loading(page);
    await page.evaluate(`window.__no=true;window.__ok()`);
    await expect.poll(() => page.evaluate(`_POPQ.length`)).toBe(0);
    await page.evaluate(`window.__no=false;${slow('news')}`);
    await loading(page, 2);
    await page.evaluate(`_popqDrop('news');window.__ok()`);
    await page.waitForTimeout(1300);
    expect(await seen(page)).toEqual([]);
    await page.evaluate(slow('news'));
    await loading(page, 3);
    await page.evaluate(`${put('place', 10)};window.__ok()`);
    await expect.poll(() => seen(page)).toEqual(['place']);
    await shut(page);
    await expect.poll(() => seen(page), { timeout: 8000 }).toEqual(['place', 'news']);
  });

  test('a load that never ends or fails keeps nobody waiting and is tried three times', async ({ page }) => {
    await page.clock.install({ time: new Date('2099-01-02T10:00:00Z') });
    await rider(page, [qe('e1', 1)]);
    await page.evaluate(`${slow('news')};${put('race', 30)}`);
    await page.clock.runFor(500);
    await loading(page);
    await page.clock.runFor(9000);
    expect(await seen(page)).toEqual([]);
    await page.clock.runFor(1500);
    await expect.poll(() => seen(page)).toEqual(['race']);
    await shut(page);
    await page.clock.runFor(32000);
    await loading(page, 2);
    await page.evaluate(`window.__bad(new Error('no signal'))`);
    await page.clock.runFor(32000);
    await loading(page, 3);
    await page.evaluate(`window.__bad(new Error('no signal'))`);
    await page.clock.runFor(3000);
    expect(await seen(page)).toEqual(['race']);
    expect(await page.evaluate(`[_POPQ.length,_popqBusy]`)).toEqual([0, false]);
  });
});

test.describe('@staff:settings who is coming', () => {
  test('the ask times by kind, the last time and the minutes a place is kept', async ({ page }) => {
    const c = calls(page);
    await stubSupabase(page, { sessions: [S1], bikes: [], queue_entries: [], 'rpc:staff_set_biz': {}, 'rpc:staff_session_news_left': { ok: true, rows: [{ session_id: 's1', booking_ids: ['e1', 'e2'] }] } });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`S.staffOptions`);
    await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
    const card = page.locator('[data-biz-card="coming"]');
    await expect(card.locator('#biz-ask_min-saturday')).toHaveAttribute('placeholder', '1080');
    await expect(card.locator('#biz-ask_min-jcc')).toHaveAttribute('placeholder', '180');
    await expect(card.locator('#biz-come_last')).toHaveValue('21:45');
    await expect(card.locator('#biz-come_keep_min')).toHaveAttribute('placeholder', '15');
    await card.locator('#biz-ask_min-jcc').fill('5');
    await card.locator('#biz-save-coming').click();
    await expect(card.locator('#biz-err-coming')).not.toBeEmpty();
    expect(c.some((x) => x.name === 'staff_set_biz')).toBe(false);
    await card.locator('#biz-ask_min-jcc').fill('120');
    await card.locator('#biz-come_last').fill('22:00');
    await card.locator('#biz-come_keep_min').fill('20');
    await card.locator('#biz-save-coming').click();
    await expect.poll(() => c.find((x) => x.name === 'staff_set_biz')?.body).toMatchObject({ p_patch: { ask_min: { jcc: 120 }, come_last: '22:00', come_keep_min: 20 } });
    expect(await page.evaluate(`_newsLeft(['s1']).then(m=>[...m])`)).toEqual([['s1', ['e1', 'e2']]]);
    await page.route('**/rpc/staff_session_news_left*', (r) => r.abort('internetdisconnected'));
    expect(await page.evaluate(`_newsLeft(['s1'])`)).toBeNull();
  });

  test('riders read the three public settings from the same list as the database', async () => {
    const sql = readFileSync(resolve(__dirname, '../supabase/migrations/20261227145000_xp25_ride_news.sql'), 'utf8');
    const src = readFileSync(resolve(__dirname, '../app.src.html'), 'utf8');
    expect(sql).toContain(`'vat_no','ask_min','come_last','saved_riders'];`);
    expect(src).toMatch(/const BIZ_PUB_KEYS=\[[^\]]*'ask_min','come_last','saved_riders'[^\]]*\]/);
    for (const k of ['calloff', 'calloff:why', 'calloff:bk', 'newdate', 'changes', 'rideon', 'rideon:n', 'rideon:d', 'appr', 'apprno', 'commyes', 'commno', 'kind:off_wind', 'kind:off_venue'])
      expect([...sql.matchAll(new RegExp(`\\('${k}', '[a-z]{2}', '[^']`, 'g'))].length, k).toBe(11);
  });
});
