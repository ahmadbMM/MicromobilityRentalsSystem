import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The full hunt of 2026-12-30: what was wrong on the riders' and the staff's screens and nothing held yet. Each test names
// the fault as a person met it.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const off = (n: number) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };

type Sent = { method: string; url: string; body: Record<string, unknown> };
function sent(page: Page) {
  const list: Sent[] = [];
  page.on('request', (r) => {
    if (!r.url().includes('/rest/v1/') || r.method() === 'OPTIONS') return;
    let body = {};
    try { body = r.postDataJSON() || {}; } catch { /* a read */ }
    list.push({ method: r.method(), url: r.url(), body });
  });
  return list;
}
const saved = (l: Sent[]) => l.filter((x) => x.method === 'PATCH' && /\/rest\/v1\/sessions\b/.test(x.url));

test.describe('@staff:sessions a session with one time keeps one', () => {
  const VL = '2099-01-02-vl', JCC = '2099-01-09';
  const race = { id: VL, session_date: '2099-01-02', day: 'Friday', status: 'open', capacity: 100, spots: 100, created_at: 1, event_kind: 'community', ride_kind: 'vlap',
    needs_approval: false, hide_queue: true, paid_ride: true, price: 150, location: 'JCC', title: 'The Victory Lap', bike_slots: '{"_time":"16:00"}' };
  const night = { id: JCC, session_date: JCC, day: 'Friday', status: 'open', capacity: 20, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}' };
  async function staff(page: Page) {
    await stubSupabase(page, { sessions: [race, night], queue_entries: [], bikes: [], promo_codes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions')`);
    await page.waitForFunction('S.dataLoaded');
  }

  // "The Victory Lap" had 16:00 alone; opening it and saving wrote a first heat at 23:00 that nobody typed, and every
  // booked rider was told the time had changed.
  test('saving a race whose first heat is not set yet writes the one time back, never an invented second', async ({ page }) => {
    await staff(page);
    const l = sent(page);
    await page.evaluate(`startEditSession('${VL}');renderSessions()`);
    await expect(page.locator('#es-start')).toHaveValue('16:00');
    await expect(page.locator('#es-end')).toHaveValue('');
    await expect(page.locator('label[for="es-start"]')).toHaveText('Doors open');
    await expect(page.locator('label[for="es-end"]')).toHaveText(/^First heat\s+optional$/i);
    await page.fill('#es-spots', '120');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => page.evaluate('S.editSessionId')).toBe(null);
    expect(JSON.parse(String(saved(l)[0].body.bike_slots))._time).toBe('16:00');
  });

  test('the first heat typed is written beside the doors', async ({ page }) => {
    await staff(page);
    const l = sent(page);
    await page.evaluate(`startEditSession('${VL}');renderSessions()`);
    await page.fill('#es-end', '17:15');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => page.evaluate('S.editSessionId')).toBe(null);
    expect(JSON.parse(String(saved(l)[0].body.bike_slots))._time).toBe('16:00 - 17:15');
  });

  // Its one time is the doors. It counted as over the moment they open: no booking, no move, no offer from then on, and
  // closed two hours later (_session_window, 20261230210000).
  test('a race whose first heat is not said yet is on until its day ends, any other session with one time is over at it', async ({ page }) => {
    await staff(page);
    const now = await page.evaluate(`new Date(Date.now()+108e5).toISOString().slice(11,16)`) as string;
    const over = (kind: string, time: string, d = today) => page.evaluate(`_sessEnded(${JSON.stringify({ id: `${d}-x`, session_date: d, event_kind: 'community', ride_kind: kind, bike_slots: JSON.stringify({ _time: time }) })})`);
    expect(await over('vlap', '00:00')).toBe(now >= '23:59');
    expect(await over('defe5k', '00:00')).toBe(true);
    expect(await over('vlap', '00:00 - 00:01')).toBe(now >= '00:01');
    expect(await over('vlap', '16:00', off(-1))).toBe(true);
    expect(await over('vlap', '16:00', off(1))).toBe(false);
    expect(await page.evaluate(`[_coXEnd({ride_kind:'vlap',event_kind:'community',bike_slots:'{"_time":"16:00"}'}),_coXEnd({ride_kind:'defe5k',event_kind:'community',bike_slots:'{"_time":"19:00"}'})]`)).toEqual(['23:59', '19:00']);
  });

  test('a night at the circuit still needs both', async ({ page }) => {
    await staff(page);
    const l = sent(page);
    await page.evaluate(`startEditSession('${JCC}');renderSessions()`);
    await expect(page.locator('#es-end')).toHaveValue('23:00');
    await page.fill('#es-end', '');
    await page.evaluate('_saveSessionEdit()');
    await expect(page.locator('#es-end')).toBeFocused();
    expect(saved(l)).toHaveLength(0);
  });
});

test.describe('@staff:bookings what the desk reads', () => {
  test.beforeEach(async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
  });

  test('W3 finds the rider who shows W3, not the one who was W3 before a place came', async ({ page }) => {
    const n = (o: string) => page.evaluate(`_rowNum(${o},'W3')`);
    expect(await n(`{status:'waitlist',waitlistNum:3,queueNum:9}`)).toBe('3');
    expect(await n(`{status:'waiting',wGiven:true,waitlistNum:3,queueNum:9}`)).toBe('3'); // the number staff gave stays
    expect(await n(`{status:'waiting',waitlistNum:3,queueNum:9}`)).toBe('');
    expect(await page.evaluate(`_rowNum({status:'waiting',waitlistNum:3,queueNum:9},'9')`)).toBe('9');
  });

  test('a refusal is said in words, never as its code', async ({ page }) => {
    const say = (m: string) => page.evaluate(`[_errMessage({code:'P0001',message:${JSON.stringify(m)}}),t('capNoRefund'),t('mgrNeededMsg'),t('errSomethingWrong')]`) as Promise<string[]>;
    const refund = await say('PII_MIN_MONEY: refund'), code = await say('PII_MIN_MONEY: code'), other = await say('SOME_NEW_RULE: x');
    expect(refund[0]).toBe(refund[1]);
    expect(code[0]).toBe(code[2]);
    expect(other[0]).toBe(other[3]);
    expect((await say('The bike is already with another rider'))[0]).toBe('The bike is already with another rider'); // a sentence the database wrote stays
  });

  test('a place is said in the reader\'s language, and the map is still asked for the place itself', async ({ page }) => {
    await page.evaluate(`setLang('ar')`);
    await expect.poll(() => page.evaluate(`S.lang==='ar'&&!!(LANG.ar&&LANG.ar.venueAlu)`)).toBe(true);
    const r = await page.evaluate(`(()=>{const at=(l,loc)=>{S.lang=l;return _venueName({id:'2099-01-01-x',location:loc,event_kind:'community',ride_kind:'event'});};
      const o=['AlUla','Jeddah','KAUST Urban Beach'].map(p=>[at('ar',p),at('en',p),_own(VENUE_KEY,p)]);S.lang='ar';return o;})()`);
    expect(r).toEqual([['العلا', 'AlUla', false], ['جدة', 'Jeddah', false], ['الشاطئ الحضري في كاوست', 'KAUST Urban Beach', false]]);
  });
});

test.describe('@staff:bookings what the desk writes', () => {
  const ride = { id: today, session_date: today, day: 'Friday', status: 'open', capacity: 20, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}' };
  const riding = { id: 'r1', session_id: today, session_day: 'Friday', session_date: today, queue_num: 3, name: 'Rider Three', phone: '', customer_id: 'c3', group_id: null, status: 'active',
    paid: true, price: 75, registered_at: '2099-01-01T10:00:00Z', type_preference: 'Hybrid', size: 'M', assigned_bike_id: null, checked_in_at: new Date(Date.now() - 3600e3).toISOString() };

  // "Your turn ... Please head to the booth" was ready behind the WhatsApp sign for a ride days away, and for a waitlisted rider.
  test('the chat on a booking says "your turn" only to a rider waiting for tonight', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    const chat = (status: string, sessionDate: string) => page.evaluate((e) => {
      const d = document.createElement('div');
      // @ts-expect-error app globals
      d.innerHTML = _contactCell('0550000001', e);
      const a = d.querySelector('a[href*="wa.me"]')!;
      return [decodeURIComponent((a.getAttribute('href') || '').split('?text=')[1] || ''), a.getAttribute('data-wa-t')];
    }, { id: 'x1', status, sessionDate });
    const tonight = await chat('waiting', today);
    expect(tonight[0]).toContain('head to the booth');
    expect(tonight[1]).toBe('wa_turn');
    expect(await chat('waiting', off(3))).toEqual(['', null]);
    expect(await chat('waitlist', today)).toEqual(['', null]);
  });

  // With no bike number on the booking, Damaged said "Goes to maintenance.", took no picture and reached nobody but the log.
  test('a damaged bike with no number still reaches Bike reports, with its type and size', async ({ page }) => {
    const seen = sent(page);
    await stubSupabase(page, { sessions: [ride], queue_entries: [riding], bikes: [], customers: [], 'rpc:staff_return': { ok: true, noop: false, bikes_freed: 0 } });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`_dkYRetNote('r1')`);
    const m = page.locator('#return-modal');
    await expect(m.locator('#ret-hint')).toHaveText('');
    await m.getByRole('button', { name: 'Needs a check' }).click();
    await expect(m.locator('#ret-hint')).toHaveText('Goes to Bike reports in Workshop.');
    await m.getByRole('button', { name: 'Damaged' }).click();
    await expect(m.locator('#ret-hint')).toHaveText('Goes to Bike reports in Workshop.');
    await expect(m.locator('#ret-photo-lbl')).toHaveText('Photo (optional)');
    await m.locator('#ret-notes').fill('Bent wheel');
    await m.locator('#ret-confirm').click();
    const reports = (method: string) => seen.filter((x) => x.method === method && /\/rest\/v1\/bike_reports\b/.test(x.url));
    await expect.poll(() => reports('POST').length).toBe(1);
    expect(reports('POST')[0].body).toEqual([{ bike_type: 'Hybrid', bike_size: 'M', booking_id: 'r1', customer_id: 'c3', session_id: today, fault: 'other', note: 'Return: damaged · Bent wheel' }]);
  });
});

test.describe('@staff:team figures that were wrong', () => {
  const A = '11111111-1111-1111-1111-111111111111';
  const book = { see: true, edit: true, people: [{ id: A, name: 'Amal One' }], days: ['2026-12-29'], rows: [{ day: '2026-12-29', id: A, yes: true, in: '05:30', out: '08:00' }] };

  test('Open Sports Days: an arrival before six with a departure at eight is that morning, two and a half hours', async ({ page }) => {
    await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], 'rpc:staff_sday_book': book });
    await unlockStaff(page);
    await page.goto('/team/sports-days');
    await waitForSb(page);
    await expect(page.locator(`#sdy-stats [data-p="${A}"] dd`)).toHaveText(['05:30', '08:00', '02:30']); // it was 29:30 and minus 21:30
  });

  test('Open Sports Days: a read that failed once is asked again by a later drawing', async ({ page }) => {
    await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], 'rpc:staff_sday_book': book });
    await unlockStaff(page);
    let asked = 0;
    await page.route('**/rest/v1/rpc/staff_sday_book', (r) => (r.request().method() === 'OPTIONS' ? r.fallback() : ++asked === 1 ? r.fulfill({ status: 503, headers: cors, body: '{"message":"down"}' }) : r.fallback()));
    await page.goto('/team');
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded');
    await page.evaluate('renderTeam()');
    await expect.poll(() => page.evaluate('_sdy().err')).toBe(true);
    const first = asked;
    await page.evaluate('renderTeam()');
    expect(asked).toBe(first); // not at once
    await page.evaluate('_sdy().errAt=Date.now()-16000;renderTeam()');
    await expect.poll(() => asked).toBeGreaterThan(first);
    await expect.poll(() => page.evaluate('!!(_sdy().d&&_sdy().d.see)')).toBe(true);
  });

  test('Part-timers: the open form follows a rate changed under it', async ({ page }) => {
    const DESK = '22222222-2222-2222-2222-222222222222';
    await stubSupabase(page, {
      sessions: [], part_timers: [{ user_id: DESK, name: 'Sara Desk', active: true }], part_timer_kinds: [{ id: 1, name: 'Bike handout', rate: 30, active: true }], part_timer_shifts: [], part_timer_payouts: [],
      'rpc:staff_part_timer_accounts': [{ user_id: DESK, email: 'desk@example.com', display_name: 'Sara Desk', role: 'frontdesk' }], 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [],
    });
    await unlockStaff(page);
    await page.goto('/team/part-timers');
    await waitForSb(page);
    await expect(page.locator('#tab-team .pt-owe')).toBeVisible();
    await page.locator('#pt-kind').selectOption('1');
    await expect(page.locator('#pt-rate')).toHaveValue('30');
    await page.evaluate(`Object.assign(_ptKind(1),{rate:42});_ptRateSync();renderTeam()`);
    await expect(page.locator('#pt-rate')).toHaveValue('42');
  });
});

test.describe('@customer:bookings the ticket', () => {
  const jcc = (id: string, date: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: date, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...o });
  const bk = (sid: string, date: string, o: Record<string, unknown> = {}) => ({ id: 'qa1bcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Sunday', session_date: date, queue_num: 4, status: 'waiting', paid: false, price: 75,
    type_preference: 'Road', size: 'M', registered_at: '2026-12-01T10:00:00Z', ...o });
  async function open(page: Page, sessions: unknown[], queue: unknown[], o: { fx?: Record<string, unknown>; cust?: Record<string, unknown>; lang?: string } = {}) {
    await page.addInitScript((l) => {
      localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
      (window as unknown as Record<string, unknown>).__noRateGate = true;
    }, o.lang || 'en');
    await stubSupabase(page, { bikes: [], sessions, queue_entries: queue, 'rpc:community_member': true, ...o.fx });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175, birth_date: '1995-05-05', gender: 'male', ...o.cust });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`goCustomer('myrides')`);
    await expect(page.locator('#tab-myrides .page-title')).toBeVisible();
  }
  // The file the page writes itself; an iPhone and an iPad ask the server for theirs (_icsPost), with the same two moments.
  const ics = (page: Page, sid: string, id: string) => page.evaluate(`(async()=>{await _loadRiderPart('place').catch(()=>{});let t='';window._icsSave=x=>{t=x;};_isAppleTouch=()=>false;downloadBookingICS('${sid}','${id}');return t.replace(/\\r\\n /g,'');})()`) as Promise<string>;
  const asked = (page: Page, sid: string, id: string) => page.evaluate(`(()=>{let o=null;_icsPost=x=>{o=x;};_isAppleTouch=()=>true;downloadBookingICS('${sid}','${id}');return o&&[o.st,o.en];})()`) as Promise<string[] | null>;

  // It fell to the top of the page: the pop-up takes the focus itself as it opens, and nothing remembered where it came from.
  test('closing More puts a keyboard reader back on More, however quickly it is closed', async ({ page }) => {
    await open(page, [jcc('u5', off(5))], [bk('u5', off(5))]);
    const more = page.locator('#tab-myrides .cu-tk-more').first(), dlg = page.locator('#confirm-modal .tk-acts-dlg');
    for (const wait of [0, 1]) {
      await more.focus();
      await page.keyboard.press('Enter');
      await expect(dlg).toBeVisible();
      if (wait) await expect.poll(() => page.evaluate('_mfStack.length')).toBe(1);
      await page.keyboard.press('Escape');
      await expect(dlg).toHaveCount(0);
      await expect(more).toBeFocused();
    }
  });

  test('a session with one time goes into the calendar at that time, for two hours', async ({ page }) => {
    const vl = jcc('2099-01-02-vl', '2099-01-02', { event_kind: 'community', ride_kind: 'vlap', needs_approval: false, title: 'The Victory Lap', bike_slots: '{"_time":"16:00"}' });
    await open(page, [vl], [bk('2099-01-02-vl', '2099-01-02', { type_preference: 'None', size: '' })]);
    const f = await ics(page, '2099-01-02-vl', 'qa1bcdefg');
    expect(f).toContain('DTSTART:20990102T130000Z'); // it was 9 AM
    expect(f).toContain('DTEND:20990102T150000Z');
    expect(await asked(page, '2099-01-02-vl', 'qa1bcdefg')).toEqual(['20990102T130000Z', '20990102T150000Z']);
  });

  const AL = off(20) + '-al', OUT = off(22);
  const trip = jcc(AL, off(20), { event_kind: 'community', ride_kind: 'alula', needs_approval: true, hide_queue: true, paid_ride: true, price: 900, location: 'AlUla', gender_only: 'male', title: 'AlUla Trail Race Trip', bike_slots: `{"_time":"15:00 - 15:00","_out":"${OUT}"}` });
  const stay = (o: Record<string, unknown> = {}) => bk(AL, off(20), { type_preference: 'None', size: '', approval: 'pending', price: 900, race_reg: null, al_race: null, villa: null, ...o });

  test('the AlUla trip goes in as whole days, from its check-in to its check-out', async ({ page }) => {
    await open(page, [trip], [stay({ al_race: '23' })]);
    const f = await ics(page, AL, 'qa1bcdefg');
    expect(f).toContain('DTSTART;VALUE=DATE:' + off(20).replace(/-/g, ''));
    expect(f).toContain('DTEND;VALUE=DATE:' + off(23).replace(/-/g, '')); // the day after the check-out, as the format writes an end
    expect(f).toContain('TRIGGER:-PT4H');
    expect(await asked(page, AL, 'qa1bcdefg')).toEqual([off(20).replace(/-/g, ''), off(23).replace(/-/g, '')]);
  });

  test('a trip booked without its distance asks for it on the ticket, and offers only the ones the runner is old enough for', async ({ page }) => {
    const calls: Record<string, unknown>[] = [];
    const born = `${Number(off(20).slice(0, 4)) - 16}-01-01`; // 16 on the trip's first day
    await open(page, [trip], [stay()], { cust: { birth_date: born }, fx: { 'rpc:customer_set_race_reg': true } });
    await page.locator('#race-gate .rr-box.al-gate').getByRole('button', { name: 'Yes' }).click(); // the race's own page is asked about on every visit
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    await page.route('**/rest/v1/rpc/customer_set_al_race', (r) => { if (r.request().method() === 'OPTIONS') return r.fallback(); calls.push(r.request().postDataJSON()); return r.fulfill({ status: 200, headers: cors, body: 'true' }); });
    const pick = page.locator('#tab-myrides .al-late select').first();
    await expect(pick).toBeVisible();
    const offered = await pick.locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
    expect(offered).toContain('23');
    expect(offered).toContain('none');
    expect(offered).not.toContain('100');
    expect(offered).not.toContain('50');
    await pick.selectOption('23');
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_id: 'c1', p_token: 'tok-spec', p_entry: 'qa1bcdefg', p_race: '23' });
    await expect(page.locator('#tab-myrides .al-late')).toHaveCount(0);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toContainText('23');
  });
});

test.describe('@customer:reserve the pages around a booking', () => {
  async function rider(page: Page, fx: Record<string, unknown>, lang = 'en') {
    await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); (window as unknown as Record<string, unknown>).__noRateGate = true; }, lang);
    await stubSupabase(page, { bikes: [], queue_entries: [], ...fx });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  }

  test('the List / Calendar switch stands over the dates, not out at the page\'s edge', async ({ page }) => {
    test.skip((page.viewportSize()?.width || 0) < 900, 'a wide window');
    await page.setViewportSize({ width: 1440, height: 900 });
    await rider(page, { sessions: [2, 3, 4, 5].map((n) => ({ id: off(n), day: 'Sunday', session_date: off(n), capacity: 20, status: 'open', created_at: n, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}' })) });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`selectEvent('jcc')`);
    const tools = page.locator('#tab-register .reg-tools'), card = page.locator('#tab-register .sess-card').first();
    await expect(tools).toBeVisible();
    await expect(card).toBeVisible();
    const [t, c] = await Promise.all([tools.boundingBox(), card.boundingBox()]);
    expect(Math.abs(t!.x + t!.width - (c!.x + c!.width))).toBeLessThanOrEqual(2);
  });

  test('Home says when the sessions did not come, and Try again brings them', async ({ page }) => {
    let down = true;
    await rider(page, { sessions: [{ id: off(2), day: 'Sunday', session_date: off(2), capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}' }] });
    await page.route('**/rest/v1/rpc/list_sessions*', (r) => (down && r.request().method() !== 'OPTIONS' ? r.fulfill({ status: 500, headers: cors, body: '{"code":"XX000","message":"down"}' }) : r.fallback()));
    await page.goto('/');
    await page.waitForFunction(`typeof S!=='undefined'&&S.dataLoaded&&S._sessErr===true`);
    await page.evaluate('goLanding()');
    const err = page.locator('#land-events .es-err');
    await expect(err).toBeVisible({ timeout: 20000 });
    down = false;
    await err.getByRole('button').click();
    await expect(err).toHaveCount(0, { timeout: 20000 });
  });

  test('a booking refused with a word only the database knows is said in plain words', async ({ page }) => {
    await rider(page, { sessions: [] });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setLang('ar')`);
    await expect.poll(() => page.evaluate(`!!(LANG.ar&&LANG.ar.errSomethingWrong)`)).toBe(true);
    const said = await page.evaluate(`(()=>{S.lang='en';const o=[];const was=window._errNote;window._errNote=m=>o.push(m);try{_bookRefused({code:'P0001',message:'NEW_RULE_NOBODY_KNOWS: 7'},null,'tok-spec');S.lang='ar';_bookRefused({code:'P0001',message:'Nothing here in Arabic'},null,'tok-spec');}finally{window._errNote=was;S.lang='en';}return [o,LANG.en.errSomethingWrong,(LANG.ar||{}).errSomethingWrong];})()`) as [string[], string, string];
    expect(said[0][0]).toBe(said[1]);
    expect(said[0][1]).toBe(said[2]);
  });

  test('what an in-app browser\'s own script fails at is not shown to the rider as our error', async ({ page }) => {
    await rider(page, { sessions: [] });
    await page.goto('/');
    await waitForSb(page);
    const noise = ["Can't find variable: SCDynimacBridge", '__firefox__ is not defined', "Can't create duplicate variable: 'x'", 'ResizeObserver loop limit exceeded'];
    expect(await page.evaluate(`${JSON.stringify(noise)}.map(m=>_errNoise(m,'https://site.test/app.js'))`)).toEqual([true, true, true, true]);
    expect(await page.evaluate(`_errNoise('Cannot read properties of undefined',"https://site.test/app.js")`)).toBe(false);
  });
});

// A name nothing draws leaves a blank where the icon was meant: the saved views' delete button was an empty square, and a
// session's settings, the check-in's folds, a product with no picture and the riders' safety form had a hole in them.
test('@staff:settings every icon the code asks for by name is drawn', async ({ page }) => {
  const files = ['app.src.html', ...readdirSync('.').filter((f) => /^(member|rider|route|lap|learn|helper|company|distance|badge|bike|calendar|staff-results)[\w-]*\.js$/.test(f)), ...readdirSync('src/js/staff').map((f) => 'src/js/staff/' + f)];
  const want: Record<'_artIcon' | '_cuIc', Record<string, string>> = { _artIcon: {}, _cuIc: {} };
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    // the riders' own files reach the same set by a name of their own
    for (const m of s.matchAll(/(?<![\w$])(_artIcon|_cuIc|_sfrIc|_tstIc|_rsfIc|_calfIc)\(\s*([^)]{0,90})/g)) {
      const first = /^(?:[^,()]|\([^()]*\))*/.exec(m[2])![0];
      for (const n of first.matchAll(/(?:^|[?:]|\|\|)\s*'([\w-]+)'/g)) want[m[1] === '_artIcon' ? '_artIcon' : '_cuIc'][n[1]] ??= `${f}:${s.slice(0, m.index).split('\n').length}`;
    }
  }
  expect(Object.keys(want._artIcon).length).toBeGreaterThan(40);
  expect(Object.keys(want._cuIc).length).toBeGreaterThan(30);
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
  await page.goto('/');
  await waitForSb(page);
  const blank = await page.evaluate((w) => {
    const draw = { _artIcon: (0, eval)('_artIcon'), _cuIc: (0, eval)('_cuIc') } as Record<string, (n: string, px: number) => string>;
    return Object.entries(w).flatMap(([fn, names]) => Object.entries(names).filter(([n]) => { const d = document.createElement('div'); d.innerHTML = draw[fn](n, 16); return !d.querySelector('svg > *'); }).map(([n, at]) => `${fn}('${n}') at ${at}`));
  }, want);
  expect(blank).toEqual([]);
});

test('@customer:account the drawn ticks and the picked locker are read on the green, not lost in it', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
  await page.goto('/');
  await waitForSb(page);
  const ratio = await page.evaluate(() => {
    const lum = (c: string) => { const v = c.match(/[\d.]+/g)!.slice(0, 3).map((x) => +x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const con = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const host = document.createElement('div');
    host.innerHTML = '<div id="auth-modal"><label class="cu-rm-row"><input type="checkbox" class="cu-rm-cb" checked><span class="cu-rm-box"></span></label></div><button class="lk-door on"><b>7</b></button><button class="addon-check on"></button>';
    document.body.appendChild(host);
    return [...host.querySelectorAll('.cu-rm-box,.lk-door,.addon-check')].map((e) => { const c = getComputedStyle(e); return Math.round(con(c.color, c.backgroundColor) * 10) / 10; });
  });
  for (const r of ratio) expect(r).toBeGreaterThanOrEqual(4.5);
  expect(readFileSync('app.src.html', 'utf8')).not.toMatch(/d="M1 4l3\.5 3\.5L11 1" stroke="#000"/);
});

// Cloudflare rewrites an address it finds in a page and adds a script of its own to put it back: with no script it read
// "[email protected]". Between these two comments it leaves the address alone, so the build must keep them.
test('@customer:account the address on the pages without a script stays an address', () => {
  const html = readFileSync('index.html', 'utf8');
  const links = [...html.matchAll(/<a href="?mailto:[^>]*>/g)];
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const m of links) {
    const before = html.slice(0, m.index);
    expect(before.lastIndexOf('<!--email_off-->'), html.slice(m.index, m.index! + 60)).toBeGreaterThan(before.lastIndexOf('<!--/email_off-->'));
  }
});

// What the database says and refuses, held against the app's own words and rules (supabase/migrations/20261230210000).
test('@staff:sessions the AlUla trip: the messages name it as the app does, and the ages are the same on both sides', () => {
  const sql = readFileSync('supabase/migrations/20261230210000_hunt_dec30.sql', 'utf8'), app = readFileSync('app.src.html', 'utf8');
  const L14 = ['bn', 'de', 'es', 'fr', 'hi', 'id', 'ja', 'ms', 'ne', 'pt', 'ru', 'tl', 'ur', 'zh'];
  const rows = (key: string) => Object.fromEntries([...sql.matchAll(new RegExp(`\\('${key}', '([a-z]{2})', '([^']*)', '([^']*)'\\)`, 'g'))].map((m) => [m[1], [m[2], m[3]]]));
  const names = rows('kind:alula'), own = [...app.matchAll(/evAlName:"([^"]+)"/g)].map((m) => m[1]);
  expect(Object.keys(names).sort()).toEqual([...L14, 'ar', 'en'].sort());
  expect([names.en[0], names.ar[0]]).toEqual(own);
  for (const l of L14) expect(names[l][0], l).toBe(JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8')).evAlName ?? null);
  for (const key of ['appr:pay', 'remind:al']) {
    const w = rows(key);
    expect(Object.keys(w).sort(), key).toEqual([...L14, 'ar', 'en'].sort());
    for (const [l, [title, body]] of Object.entries(w)) { expect(title.length, `${key} ${l}`).toBeGreaterThan(3); expect(body, `${key} ${l}`).toContain('{0}'); expect(body).not.toContain('{1}'); }
  }
  const floors = JSON.parse(/const AL_RACES=(\[\[.*?\]\]);/.exec(app)![1].replace(/'/g, '"')) as [string, number][];
  const line = /case v_r when '100' then (\d+) when '50' then (\d+) when '23' then (\d+) else (\d+) end/.exec(sql)!.slice(1).map(Number);
  expect(floors).toEqual([['100', line[0]], ['50', line[1]], ['23', line[2]], ['10', line[3]], ['3', line[3]], ['none', 0]]);
});
