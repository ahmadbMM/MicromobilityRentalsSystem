import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride's own self check-in window (the user, 2026-12-25: "add the check in window in the session editor and
// adder"; migration 20261225130000). Both session forms carry two times for a Saturday ride, showing the Self check-in
// setting's window until staff type their own. Kept as bike_slots._ciw "HH:MM-HH:MM" only when it is not the setting's;
// the rider's ticket and customer_sat_selfci read the ride's window first. Invented riders only; every call is stubbed.

type Row = Record<string, unknown>;
const SAT = '2099-10-24';
const NEXT = '2099-10-31';
const SETTING = { on: true, pt: true, f: '05:30', t: '06:45' };
const sat = (x: Row = {}, id = SAT) => ({
  id, session_date: id, day: 'Saturday', status: 'open', capacity: 20, spots: 20, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: true, meet_url: 'https://maps.app.goo.gl/meetHere123', bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
const own = (w: string, x: Row = {}, id = SAT) => sat({ bike_slots: JSON.stringify({ _time: '06:00 - 06:30', _ciw: w }), ...x }, id);
const slotsOf = (p: Row) => JSON.parse(String(p.bike_slots || '{}')) as Row;

test.describe('@staff:sessions the self check-in window in the session forms', () => {
  // Every write to sessions, with the ride it is for (id=eq.… on a PATCH).
  function writes(page: Page, method: string) {
    const out: { id: string; body: Row }[] = [];
    page.on('request', (r) => {
      if (r.method() !== method || !/\/rest\/v1\/sessions(\?|$)/.test(r.url())) return;
      const id = (/[?&]id=eq\.([^&]+)/.exec(r.url()) || [])[1] || '';
      try { const b = r.postDataJSON() as Row | Row[]; (Array.isArray(b) ? b : [b]).forEach((x) => out.push({ id, body: x })); } catch { /* not JSON */ }
    });
    return out;
  }
  const slotted = (w: { id: string; body: Row }[]) => w.filter((x) => 'bike_slots' in x.body);
  async function staff(page: Page, sessions: Row[], fx: Fixtures = {}) {
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [], 'rpc:sat_selfci_window': SETTING, ...fx });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.staffRole='admin';setStaffTab('sessions')`);
  }
  const edit = (page: Page, id = SAT) => page.evaluate(`startEditSession('${id}')`);
  const from = (page: Page, p = 'es') => page.locator(`#${p}-cifrom`);
  const to = (page: Page, p = 'es') => page.locator(`#${p}-cito`);
  const save = (page: Page) => page.getByRole('button', { name: 'Save changes' }).click();
  const saved = (page: Page) => expect(from(page)).toHaveCount(0); // the editor closes itself at the end of a save
  async function add(page: Page) {
    await page.evaluate(`_n6rNsOpen('');S.newSessEvent='community';renderSessions()`);
    await page.locator('#ns-date').fill(NEXT);
    await page.locator('#ns-start').fill('07:00');
    await page.locator('#ns-end').fill('07:30');
  }

  test('the editor shows the setting\'s window, saves the ride\'s own, and refuses one that is empty or closes before it opens', async ({ page }) => {
    await staff(page, [sat()]);
    const w = writes(page, 'PATCH');
    await edit(page);
    await expect(from(page)).toHaveValue('05:30');
    await expect(to(page)).toHaveValue('06:45');
    await expect(page.locator('label[for="es-cifrom"]')).toHaveText('Self check-in opens at');
    await expect(page.locator('label[for="es-cito"]')).toHaveText('Self check-in closes at');
    if (process.env.SHOT_DIR) await to(page).scrollIntoViewIfNeeded().then(() => page.screenshot({ path: process.env.SHOT_DIR + '/ciw-edit-' + test.info().project.name + '.png' }));
    // closing before it opens
    await to(page).fill('05:00');
    await save(page);
    await expect(page.locator('#es-cito-err')).toHaveText('Self check-in must close after it opens.');
    await expect(to(page)).toBeFocused();
    // put right from the other box: the refusal goes with it
    await from(page).fill('04:30');
    await expect(page.locator('#es-cito-err')).toHaveCount(0);
    await expect(to(page)).not.toHaveAttribute('aria-invalid', 'true');
    // a time left empty is said, not replaced by the setting's
    await to(page).fill('07:00');
    await from(page).fill('');
    await save(page);
    await expect(page.locator('#es-cifrom-err')).toBeVisible();
    await expect(from(page)).toBeFocused();
    expect(slotted(w)).toHaveLength(0);
    await from(page).fill('05:15');
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotsOf(slotted(w)[0].body)).toMatchObject({ _time: '06:00 - 06:30', _ciw: '05:15-07:00' });
  });

  test('an unrelated edit keeps the ride\'s own window; the setting\'s own times take it off', async ({ page }) => {
    await staff(page, [own('05:15-07:00')]);
    const w = writes(page, 'PATCH');
    await edit(page);
    await expect(from(page)).toHaveValue('05:15');
    await expect(to(page)).toHaveValue('07:00');
    await page.locator('#es-start').fill('06:05');
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotsOf(slotted(w)[0].body)).toMatchObject({ _time: '06:05 - 06:30', _ciw: '05:15-07:00' });
    await saved(page);
    await edit(page);
    // a box emptied, then the form drawn again: the ride's own time is back, not the setting's
    await from(page).fill('');
    await page.evaluate('document.activeElement.blur();renderSessions()');
    await expect(from(page)).toHaveValue('05:15');
    await from(page).fill('05:30');
    await to(page).fill('06:45');
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(2);
    expect(slotsOf(slotted(w)[1].body)._ciw).toBeUndefined(); // the ride follows the setting again
  });

  test('a device that cannot read the setting never drops a ride\'s window', async ({ page }) => {
    // 05:30 to 06:45 is also what the form shows when the setting is not known: it must not read as "the setting's own"
    await staff(page, [own('05:30-06:45')], { 'rpc:sat_selfci_window': { __rpcError: { status: 403, code: '42501', message: 'PII_MIN' } } });
    const w = writes(page, 'PATCH');
    await edit(page);
    await expect(from(page)).toHaveValue('05:30');
    await page.locator('#es-start').fill('06:05');
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotsOf(slotted(w)[0].body)._ciw).toBe('05:30-06:45');
  });

  test('a window the edit did not touch stays, whatever copy of the setting this device holds', async ({ page }) => {
    // the setting was moved on another device; this one still holds 05:30 to 06:45, the very times the ride was given to keep
    await staff(page, [own('05:30-06:45')]);
    const w = writes(page, 'PATCH');
    await edit(page);
    await expect.poll(() => page.evaluate(`(S._sr3mW||{}).f`)).toBe('05:30');
    await page.locator('#es-start').fill('06:05');
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotsOf(slotted(w)[0].body)).toMatchObject({ _time: '06:05 - 06:30', _ciw: '05:30-06:45' });
  });

  test('a page open for long reads the setting again when a form is drawn', async ({ page }) => {
    let win: Row = SETTING;
    await staff(page, [sat()]);
    await page.route('**/rest/v1/rpc/sat_selfci_window', (r) => r.fulfill({ json: win }));
    await edit(page);
    await expect(from(page)).toHaveValue('05:30');
    await expect.poll(() => page.evaluate(`(S._sr3mW||{}).f`)).toBe('05:30');
    win = { ...SETTING, f: '05:10' };
    await edit(page);
    await page.waitForTimeout(300);
    await expect(from(page)).toHaveValue('05:30'); // read moments ago: not asked again
    await page.evaluate('S._ciwAt=Date.now()-7e5');
    await edit(page);
    await expect(from(page)).toHaveValue('05:10');
  });

  test('a setting that arrives after the form is drawn fills the times nobody typed', async ({ page }) => {
    await staff(page, [sat()]);
    await page.evaluate(`S._sr3mW=undefined;window.__go=null;const o=sb.rpc.bind(sb);sb.rpc=(n,a)=>n==='sat_selfci_window'?new Promise(r=>{window.__go=()=>r({data:{on:true,pt:true,f:'05:00',t:'07:10'},error:null});}):o(n,a);`);
    await edit(page);
    await expect(from(page)).toHaveValue('05:30');
    await to(page).fill('06:55');
    await page.waitForFunction('!!window.__go');
    await page.evaluate('window.__go()');
    await expect(from(page)).toHaveValue('05:00'); // nobody typed it
    await expect(to(page)).toHaveValue('06:55'); // typed: left alone
    expect(await page.evaluate(`_ciwSlot({},'es')._ciw`)).toBe('05:00-06:55');
  });

  test('a new ride carries its own window, and says nothing when it is the setting\'s', async ({ page }) => {
    await staff(page, []);
    const w = writes(page, 'POST');
    await add(page);
    await expect(from(page, 'ns')).toHaveValue('05:30');
    await expect(to(page, 'ns')).toHaveValue('06:45');
    if (process.env.SHOT_DIR) await to(page, 'ns').scrollIntoViewIfNeeded().then(() => page.screenshot({ path: process.env.SHOT_DIR + '/ciw-new-' + test.info().project.name + '.png' }));
    expect(await page.evaluate(`_nsSlots('07:00 - 07:30','').slots._ciw===undefined`)).toBe(true);
    await from(page, 'ns').fill('06:30');
    await to(page, 'ns').fill('06:15');
    await page.getByRole('button', { name: 'Create session' }).click();
    await expect(page.locator('#ns-cito-err')).toHaveText('Self check-in must close after it opens.');
    expect(w).toHaveLength(0);
    await to(page, 'ns').fill('07:45');
    await page.getByRole('button', { name: 'Create session' }).click();
    await expect.poll(() => w.length).toBe(1);
    expect(slotsOf(w[0].body)).toMatchObject({ _time: '07:00 - 07:30', _ciw: '06:30-07:45' });
  });

  test('only a Saturday ride asks for it, and a window typed is not left for the next form', async ({ page }) => {
    await staff(page, []);
    await add(page);
    await from(page, 'ns').fill('06:30');
    await page.evaluate(`S.newSessEvent='jcc';renderSessions()`);
    await expect(page.locator('#ns-start')).toBeVisible();
    await expect(from(page, 'ns')).toHaveCount(0);
    expect(await page.evaluate(`_nsSlots('21:00 - 23:00','').slots._ciw===undefined`)).toBe(true);
    await page.evaluate(`_n6rNsOpen('')`); // the form typed in and not saved is asked about first (full review 2026-12-25, app-07#3)
    await page.locator('#confirm-modal').getByRole('button', { name: 'Leave without saving' }).click();
    await page.evaluate(`S.newSessEvent='community';renderSessions()`);
    await expect(from(page, 'ns')).toHaveValue('05:30');
  });

  test('a clone and a template take the window along; a template from before the boxes has none', async ({ page }) => {
    await staff(page, [own('05:15-07:00')]);
    expect(await page.evaluate(`(c=>[c.newSessCiwF,c.newSessCiwT])(_nsCopy(_sessGet('${SAT}'),{}))`)).toEqual(['05:15', '07:00']);
    expect(await page.evaluate(`['newSessCiwF','newSessCiwT'].every(k=>NS_TPL_KEYS.includes(k)&&NS_TPL_BLANK[k]==='')`)).toBe(true);
    expect(await page.evaluate(`[_ciwOf(_sessGet('${SAT}')),_ciwOf({bike_slots:'{"_ciw":"07:00-05:00"}'}),_ciwOf({bike_slots:'{"_ciw":"25:99-26:00"}'}),_ciwOf({bike_slots:'{"_ciw":"06:00"}'}),_ciwOf(null)]`)).toEqual([['05:15', '07:00'], null, null, null, null]);
  });

  test('a template laid over its rides keeps each ride\'s own window unless it has one itself', async ({ page }) => {
    await staff(page, [own('05:15-07:00'), sat({}, NEXT)]);
    const w = writes(page, 'PATCH');
    const push = (form: string) => page.evaluate(`_nsTplPush({id:'t1',label:'Saturday',form:{newSessEvent:'community',newSessStartTime:'06:00',newSessEndTime:'06:30',newSessSpots:'20'${form}}},allSessions().filter(x=>x.status!=='deleted'))`);
    // saved before the boxes existed: what an open form holds is not stamped on the rides either
    await page.evaluate(`S.newSessCiwF='04:00';S.newSessCiwT='04:30'`);
    await push('');
    await expect.poll(() => slotted(w).length).toBe(2);
    const by = (id: string) => slotsOf(slotted(w).filter((x) => x.id === id).pop()!.body);
    expect(by(SAT)).toMatchObject({ _time: '06:00 - 06:30', _ciw: '05:15-07:00' });
    expect(by(NEXT)._ciw).toBeUndefined();
    // a window of the template's own goes to every ride, as its times do
    await push(`,newSessCiwF:'05:45',newSessCiwT:'06:50'`);
    await expect.poll(() => slotted(w).length).toBe(4);
    expect([by(SAT)._ciw, by(NEXT)._ciw]).toEqual(['05:45-06:50', '05:45-06:50']);
    // the template put back to the setting's times: its rides follow the setting again
    await page.evaluate(`S._sr3mW=${JSON.stringify(SETTING)};S._ciwAt=Date.now()`);
    await push(`,newSessCiwF:'05:30',newSessCiwT:'06:45'`);
    await expect.poll(() => slotted(w).length).toBe(6);
    expect([by(SAT)._ciw, by(NEXT)._ciw]).toEqual([undefined, undefined]);
  });

  test('a template that moves a ride\'s gathering time does not leave the old time\'s window on it', async ({ page }) => {
    await staff(page, [sat({ bike_slots: '{"_time":"07:30 - 08:00","_ciw":"07:00-08:15"}' }), own('05:15-07:00', {}, NEXT)]);
    const w = writes(page, 'PATCH');
    await page.evaluate(`_nsTplPush({id:'t1',label:'Saturday',form:{newSessEvent:'community',newSessStartTime:'06:00',newSessEndTime:'06:45',newSessSpots:'20',newSessCiwF:'',newSessCiwT:''}},allSessions().filter(x=>x.status!=='deleted'))`);
    await expect.poll(() => slotted(w).length).toBe(2);
    const by = (id: string) => slotsOf(slotted(w).filter((x) => x.id === id).pop()!.body);
    expect(by(SAT)._time).toBe('06:00 - 06:45');
    expect(by(SAT)._ciw).toBeUndefined();
    expect(by(NEXT)).toMatchObject({ _time: '06:00 - 06:45', _ciw: '05:15-07:00' }); // still gathers at 06:00
  });

  test('"Also apply to the following nights" takes the window with the times, and takes one off', async ({ page }) => {
    await staff(page, [sat({ series_id: 's-1' }), own('05:20-06:50', { series_id: 's-1' }, NEXT), sat({ series_id: 's-1' }, '2099-11-07')]);
    const w = writes(page, 'PATCH');
    const by = (id: string) => slotsOf(slotted(w).filter((x) => x.id === id).pop()!.body);
    await edit(page);
    await page.locator('#es-start').fill('05:00');
    await page.locator('#es-end').fill('05:30');
    await from(page).fill('04:30');
    await to(page).fill('05:45');
    await page.locator('#es-follow').check();
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(3);
    for (const id of [SAT, NEXT, '2099-11-07']) expect(by(id)).toMatchObject({ _time: '05:00 - 05:30', _ciw: '04:30-05:45' });
    // the ride put back to the setting's window: the following ones too
    await staff(page, [own('05:15-07:00', { series_id: 's-1' }), own('05:20-06:50', { series_id: 's-1' }, NEXT)]);
    w.length = 0;
    await edit(page);
    await from(page).fill('05:30');
    await to(page).fill('06:45');
    await page.locator('#es-follow').check();
    await save(page);
    await expect.poll(() => slotted(w).length).toBe(2);
    expect(by(NEXT)._ciw).toBeUndefined();
  });

  test('"Also apply to the following nights" with no window here leaves a later night its own, unless its time moves', async ({ page }) => {
    await staff(page, [sat({ series_id: 's-1' }), own('05:20-06:50', { series_id: 's-1' }, NEXT)]);
    const w = writes(page, 'PATCH');
    const by = (id: string) => slotsOf(slotted(w).filter((x) => x.id === id).pop()!.body);
    const follow = async (n: number) => { await page.locator('#es-follow').check(); await save(page); await expect.poll(() => slotted(w).length).toBe(n); await saved(page); };
    await edit(page);
    await page.locator('#es-end').fill('06:45'); // when the ride sets off: it still gathers at 06:00
    await follow(2);
    expect(by(NEXT)).toMatchObject({ _time: '06:00 - 06:45', _ciw: '05:20-06:50' });
    await edit(page);
    await page.locator('#es-start').fill('05:00');
    await page.locator('#es-end').fill('05:30');
    await follow(4);
    expect(by(NEXT)).toEqual({ _time: '05:00 - 05:30' }); // 05:20 was for the old time
  });

  test('a group edit that changes the gathering time takes the old time\'s window off', async ({ page }) => {
    await staff(page, [sat({ bike_slots: '{"_time":"07:00 - 07:30","_ciw":"06:30-07:45"}' }), own('05:15-07:00', {}, NEXT)]);
    const w = writes(page, 'PATCH');
    await page.evaluate(`S.sessSel=['${SAT}','${NEXT}'];_n6sEditOpen()`);
    await page.locator('#n6e-start').fill('06:00');
    await page.locator('#n6e-end').fill('06:30');
    await page.evaluate('_n6sEditGo()');
    await expect.poll(() => slotted(w).length).toBe(2);
    expect(slotted(w).map((x) => slotsOf(x.body))).toEqual([{ _time: '06:00 - 06:30' }, { _time: '06:00 - 06:30', _ciw: '05:15-07:00' }]); // the second did not move
    // only when the ride sets off: the window stays
    w.length = 0;
    await page.evaluate(`S.sessSel=['${NEXT}'];_n6sEditOpen()`);
    await page.locator('#n6e-end').fill('06:45');
    await page.evaluate('_n6sEditGo()');
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotsOf(slotted(w)[0].body)).toEqual({ _time: '06:00 - 06:45', _ciw: '05:15-07:00' });
  });

  test('Undo puts the ride\'s window back, and a ride moved to another date takes it along', async ({ page }) => {
    await staff(page, [own('05:15-07:00')], { 'rpc:staff_move_session': { ok: true, id: NEXT, day: 'Saturday' } });
    const w = writes(page, 'PATCH');
    await edit(page);
    await to(page).fill('07:20');
    await save(page);
    await saved(page);
    expect(slotsOf(slotted(w)[0].body)._ciw).toBe('05:15-07:20');
    await page.evaluate('S.undoStack[S.undoStack.length-1].fn()');
    await expect.poll(() => slotted(w).length).toBe(2);
    expect(slotsOf(slotted(w)[1].body)).toEqual({ _time: '06:00 - 06:30', _ciw: '05:15-07:00' });
    w.length = 0;
    await edit(page);
    await page.locator('#es-date').fill(NEXT);
    await save(page);
    await page.getByRole('dialog', { name: /Move .* to / }).getByRole('button', { name: 'Move', exact: true }).click();
    await expect.poll(() => slotted(w).length).toBe(1);
    expect(slotted(w)[0].id).toBe(NEXT);
    expect(slotsOf(slotted(w)[0].body)._ciw).toBe('05:15-07:00');
  });

  test('the editor\'s own Clone carries a window typed in the same edit; the poster names the open ride\'s', async ({ page }) => {
    await staff(page, [own('05:15-07:00')]);
    await edit(page);
    await from(page).fill('05:00');
    await page.evaluate(`_esCopyToNew(_sessGet('${SAT}'),'${NEXT}','${SAT}')`);
    await expect(from(page, 'ns')).toHaveValue('05:00');
    await expect(to(page, 'ns')).toHaveValue('07:00');
    const poster = (sid: string) => page.evaluate(`(async()=>{setStaffTab('satride');_sr2S().sid='${sid}';let h='';const o=globalThis._openReport;globalThis._openReport=x=>{h=x;};S._sr3mC={v:{code:'MM-SAT-AB12CD34',f:'05:30',t:'06:45',lat:'',lng:'',r:'500'}};try{await _sr3mPoster();}finally{globalThis._openReport=o;S._sr3mC=null;}return h;})()`) as Promise<string>;
    expect(await poster(SAT)).toContain('24 Oct 2099 · 5:15 AM – 7 AM'); // that ride's alone, so with its date
    expect(await poster('')).toContain('<span>5:30 AM – 6:45 AM</span>');
  });

  test('the setting\'s dialog says when the ride on screen has times of its own', async ({ page }) => {
    await staff(page, [own('05:15-07:00'), sat({}, NEXT)], { 'rpc:staff_sat_selfci_cfg': { code: 'MM-SAT-AB12CD34', f: '05:30', t: '06:45', lat: 21.5, lng: 39.17, r: 500 } });
    const dialog = async (sid: string) => { await page.evaluate(`setStaffTab('satride');_sr2S().sid='${sid}';_sr3mCfgOpen()`); await expect(page.locator('#confirm-modal #sr3m-f')).toHaveValue('05:30'); };
    await dialog(SAT);
    await expect(page.locator('#confirm-modal .sr3m-own')).toHaveText('The ride on 24 Oct 2099 has its own times: 5:15 AM – 7 AM');
    if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/ciw-cfg-' + test.info().project.name + '.png' });
    await dialog(NEXT);
    await expect(page.locator('#confirm-modal .sr3m-own')).toHaveCount(0);
  });

  test('the setting saved by an admin is what the forms show next', async ({ page }) => {
    let win: Row = SETTING;
    await staff(page, [sat()], { 'rpc:staff_sat_selfci_cfg': { code: 'MM-SAT-AB12CD34', f: '05:30', t: '06:45', lat: 21.5, lng: 39.17, r: 500 }, 'rpc:staff_sat_selfci_set': { ok: true } });
    await page.route('**/rest/v1/rpc/sat_selfci_window', (r) => r.fulfill({ json: win }));
    await edit(page);
    await expect(from(page)).toHaveValue('05:30');
    await page.evaluate(`_sr3mCfgOpen()`);
    const pop = page.locator('#confirm-modal .sr3m-pop');
    await pop.locator('#sr3m-f').fill('05:10');
    win = { ...SETTING, f: '05:10' };
    await pop.locator('.sr3m-save').click();
    await expect(pop).toHaveCount(0);
    await edit(page);
    await expect(from(page)).toHaveValue('05:10');
  });
});

test.describe('@customer:bookings the ride\'s own self check-in window on the ticket', () => {
  const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
  const TODAY = ksa(new Date());
  const at = (hm: string) => new Date(`${TODAY}T${hm}:00+03:00`);
  const booking = { id: 'b0000001-0000-4000-8000-000000000001', name: 'Sara Haddad', customer_id: 'c1', phone: '0550000001', session_id: TODAY, session_day: 'Saturday', session_date: TODAY, queue_num: 1,
    status: 'waiting', paid: false, price: 0, registered_at: '2099-01-01T10:00:00Z', approval: 'approved', type_preference: 'Own', height: 170, waiver_version: '2026-10-v3', checked_in_at: null };
  async function rider(page: Page, ride: Row, hm: string) {
    await page.clock.setFixedTime(at(hm));
    await stubSupabase(page, { sessions: [{ ...ride, hide_queue: false }], // the list is out: a rider is told of an approved place only then
      customers: [], queue_entries: [booking], bikes: [], 'rpc:my_bookings': [booking], 'rpc:community_member': true, 'rpc:sat_selfci_window': SETTING });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect.poll(() => page.evaluate(`!!(S._sr3mW&&S._sr3mW.on)`)).toBe(true); // asked once the account is known as a member
  }
  const btn = (page: Page) => page.locator('#tab-myrides .sr3m-ci');
  const seen = async (page: Page, hm: string) => { await page.clock.setFixedTime(at(hm)); await page.evaluate('renderMyRides()'); return btn(page).count(); };

  test('Check in shows in the ride\'s window, not the setting\'s, on a closed ride too', async ({ page }) => {
    await rider(page, own('07:00-08:15', { status: 'closed' }, TODAY), '05:45');
    expect(await seen(page, '05:45')).toBe(0); // inside the setting's window, before the ride's
    expect(await seen(page, '06:59')).toBe(0);
    expect(await seen(page, '07:01')).toBe(1);
    expect(await seen(page, '08:14')).toBe(1);
    expect(await seen(page, '08:16')).toBe(0);
  });
  test('a ride with none, or one that cannot be read, keeps the setting\'s window', async ({ page }) => {
    await rider(page, own('08:15-07:00', {}, TODAY), '05:45');
    expect(await seen(page, '05:45')).toBe(1);
    expect(await seen(page, '07:10')).toBe(0);
  });
  test('a closing time staff moved while the page was open: the page asks once when the old one passes', async ({ page }) => {
    await rider(page, own('05:30-06:45', {}, TODAY), '06:20');
    expect(await seen(page, '06:44')).toBe(1);
    await page.waitForLoadState('networkidle'); // a read still out would answer with the old times
    let reads = 0;
    page.on('request', (r) => { if (/\/rpc\/list_sessions(\?|$)|\/rest\/v1\/sessions(\?|$)/.test(r.url())) reads++; });
    // staff keep the desk open longer; this phone has not read since
    const ride = { ...own('05:30-07:15', {}, TODAY), hide_queue: false } as Row;
    await page.route(/\/rest\/v1\/(rpc\/list_sessions|sessions)(\?|$)/, (r) => r.fulfill({ json: [ride] }));
    await page.evaluate('window.__noWiden=false');
    expect(await seen(page, '06:50')).toBe(0); // by the copy in hand it is over
    await expect(btn(page)).toHaveCount(1); // read again: open until 07:15
    // over for good: one more read, then none however often the page is drawn
    await page.evaluate('_rtCustAt=0');
    const n = reads;
    expect(await seen(page, '07:20')).toBe(0);
    await expect.poll(() => reads).toBeGreaterThan(n);
    await page.waitForTimeout(700);
    const m = reads;
    await page.evaluate('_rtCustAt=0');
    for (let i = 0; i < 3; i++) await seen(page, '07:25');
    await page.waitForTimeout(700);
    expect(reads).toBe(m);
    await expect(btn(page)).toHaveCount(0);
  });
  test('the poster\'s link outside the ride\'s window says the times the server named, not the setting\'s', async ({ page }) => {
    await page.clock.setFixedTime(at('05:45'));
    await stubSupabase(page, { sessions: [own('06:30-07:45', { hide_queue: false }, TODAY)], customers: [], queue_entries: [booking], bikes: [], 'rpc:my_bookings': [booking], 'rpc:community_member': true,
      'rpc:sat_selfci_window': SETTING, 'rpc:customer_sat_selfci': { ok: false, error: 'window', f: '06:30', t: '07:45' } });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female' });
    await page.goto('/my-bookings?satci=MM-SAT-AB12CD34');
    await expect(page.locator('#confirm-modal #sr3m-msg')).toHaveText('Self check-in is open from 6:30 AM to 7:45 AM. Please see the staff at the table.');
  });
  test('two rides today: the poster checks in the one that is open now', async ({ page }) => {
    const EVE = TODAY + '-2', b2 = { ...booking, id: 'b0000002-0000-4000-8000-000000000001', session_id: EVE, queue_num: 1 };
    const run = async (hm: string, first: Row) => {
      const q = [{ ...booking, ...first }, b2];
      await page.clock.setFixedTime(at(hm));
      await stubSupabase(page, { sessions: [own('05:30-06:45', { hide_queue: false }, TODAY), { ...own('16:30-17:45', { hide_queue: false }, EVE), session_date: TODAY }],
        customers: [], queue_entries: q, bikes: [], 'rpc:my_bookings': q, 'rpc:community_member': true, 'rpc:sat_selfci_window': SETTING, 'rpc:customer_sat_selfci': { ok: true, at: at(hm).toISOString() } });
      await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female' });
      const sent = page.waitForRequest((r) => /\/rpc\/customer_sat_selfci/.test(r.url()));
      await page.goto('/my-bookings?satci=MM-SAT-AB12CD34');
      return ((await sent).postDataJSON() as Row).p_booking;
    };
    expect(await run('16:40', {})).toBe(b2.id); // the morning's place was never used
    expect(await run('16:41', { status: 'active', checked_in_at: at('05:50').toISOString() })).toBe(b2.id); // or was
    expect(await run('05:45', {})).toBe(booking.id);
  });
  test('two rides today wake the page at the earlier opening', async ({ page }) => {
    await rider(page, own('07:00-08:15', {}, TODAY), '05:00');
    const r = await page.evaluate(`(()=>{const s=_sessGet('${TODAY}'),g=getQueue().filter(e=>e.customerId==='c1'),with_=w=>({...s,bike_slots:JSON.stringify({_time:'06:00 - 06:30',_ciw:w})}),hm=x=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit',hour12:false}).format(x);
      clearTimeout(S._sr3mTm);S._sr3mTm=0;const out=[];for(const w of ['07:00-08:00','05:40-06:00','06:30-07:00']){_sr3mTkHtml(with_(w),g);out.push(hm(S._sr3mTmAt));}return out;})()`);
    expect(r).toEqual(['07:00', '05:40', '05:40']);
  });
});
