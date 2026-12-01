import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// A host per date (the user's pick XF11 on the Experiences page, 2026-12-01: "a host per date (with Coach A), staff
// field"): staff type a name in the Host box of both session forms (bike_slots._host, up to 40 characters, beside _time:
// no column, no migration), and a rider reads it where a kind already says who leads it: yoga's lines. The website says
// it on every kind. The editor rebuilds bike_slots, so the name is carried through every way a session is written.

const YG = '2099-11-21-yg';
const SAT = '2099-11-14-2';
const JCC = '2099-11-17';
const yoga = {
  id: YG, session_date: '2099-11-21', day: 'Saturday', status: 'open', capacity: 15, created_at: 1,
  event_kind: 'community', ride_kind: 'yoga', needs_approval: false, hide_queue: true, spots: 15, open_to_all: false,
  paid_ride: false, location: 'SILKDEER', meet_url: 'https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7', bike_slots: '{"_time":"16:00 - 17:30"}',
};
const sat = {
  id: SAT, session_date: '2099-11-14', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  bike_slots: '{"_time":"05:45 - 06:15"}',
};
const jcc = { id: JCC, session_date: '2099-11-17', day: 'Tuesday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' };
const withSlot = (s: Record<string, unknown>, x: Record<string, unknown>) => ({ ...s, bike_slots: JSON.stringify({ ...JSON.parse(String(s.bike_slots)), ...x }) });
const hosted = withSlot(yoga, { _host: 'Noor Saleh' });

async function custBoot(page: Page, sessions: Record<string, unknown>[], fx: Record<string, unknown> = {}, lang = '') {
  await stubSupabase(page, { sessions, queue_entries: [], 'rpc:community_member': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/' + (lang ? `?lang=${lang}` : ''));
  await waitForSb(page);
  await page.evaluate('goLanding()');
}

test.describe('@customer:yoga A date\'s host', () => {
  test('the yoga date says its own host on the picker\'s card, its date card, Details and the booking steps', async ({ page }) => {
    await custBoot(page, [hosted, sat]);
    // the event picker's Featured card
    await expect(page.locator('#land-events .feat-card.feat-yg .feat-foot')).toContainText('with Noor Saleh');
    await expect(page.locator('#land-events .feat-card.feat-yg')).not.toContainText('Jassim');
    // the date's card inside Experiences
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.yg-card');
    await expect(card.locator('.yg-card-with')).toHaveText('with Noor Saleh');
    // a kind that names nobody says nothing new
    await expect(page.locator('#tab-register .sess-card:not(.yg-card)')).not.toContainText('Noor');
    // Details: Led by
    await page.evaluate(`showSessInfo('${YG}')`);
    const facts = page.locator('#bike-info-modal .ev-info-facts');
    await expect(facts).toContainText('Led by');
    await expect(facts).toContainText('Noor Saleh');
    await expect(facts).not.toContainText('Jassim');
    await page.evaluate('closeEventInfo()');
    // the booking steps' head
    await card.click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(YG);
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register .yg-flow-head .yg-flow-sub')).toHaveText('with Noor Saleh');
  });

  test('the ticket in My Bookings says the host under Led by', async ({ page }) => {
    const mine = { id: 'q1', session_id: YG, session_day: 'Saturday', session_date: '2099-11-21', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0,
      registered_at: '2099-11-12T10:00:00Z', customer_id: 'c1' };
    await custBoot(page, [hosted, sat], { 'rpc:my_bookings': [mine], queue_entries: [mine] });
    await page.evaluate(`setCustTab('myrides')`);
    const know = page.locator('#tab-myrides .ticket-card').first().locator('.yg-know');
    await expect(know.locator('.yg-know-row').first()).toHaveText(/Led by\s*Noor Saleh/);
    await expect(know).not.toContainText('Jassim');
  });

  test('no host set: the class\'s teacher as before; another kind with a host changes nothing on a rider\'s page', async ({ page }) => {
    await custBoot(page, [yoga, withSlot(sat, { _host: 'Coach Amal' })]);
    await expect(page.locator('#land-events .feat-card.feat-yg .feat-foot')).toContainText('with Jassim Alsaady');
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .yg-card-with')).toHaveText('with Jassim Alsaady');
    await expect(page.locator('#tab-register')).not.toContainText('Coach Amal');
    await page.evaluate(`showSessInfo('${SAT}')`);
    await expect(page.locator('#bike-info-modal .ev-info')).toBeVisible();
    await expect(page.locator('#bike-info-modal .ev-info')).not.toContainText('Coach Amal');
  });

  test('in Arabic the host follows the page\'s own word, and a name is only ever text', async ({ page }) => {
    await custBoot(page, [withSlot(yoga, { _host: '<img src=x onerror="window.__x=1">' }), sat], {}, 'ar');
    await page.evaluate(`selectEvent('community')`);
    const w = page.locator('#tab-register .yg-card-with');
    await expect(w).toHaveText('مع <img src=x onerror="window.__x=1">');
    await expect(w.locator('img')).toHaveCount(0);
    expect(await page.evaluate('window.__x')).toBeUndefined();
    // what is read from a row: trimmed, one space between words, 40 characters, nothing but a name kept
    expect(await page.evaluate(`[_sessHost({bike_slots:'{"_host":"  Coach   Amal \\\\n "}'}),_sessHost({bike_slots:'{"_host":""}'}),_sessHost({bike_slots:'{}'}),_sessHost(null),
      _sessHost({bike_slots:JSON.stringify({_host:'x'.repeat(60)})}).length,_sessHost({bike_slots:'{"_host":7}'})]`)).toEqual(['Coach Amal', '', '', '', 40, '7']);
  });
});

test.describe('@staff:sessions A date\'s host', () => {
  async function staffBoot(page: Page, sessions: Record<string, unknown>[]) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [] });
    await page.route(/\/rest\/v1\/sessions\?/, async (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([{ id: 'x' }]) });
    });
    const patches: Record<string, unknown>[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'PATCH' || !/\/rest\/v1\/sessions(\?|$)/.test(r.url())) return;
      try { const b = r.postDataJSON(); patches.push(Array.isArray(b) ? b[0] : b); } catch { /* none */ }
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`S.dataLoaded&&allSessions().length===${sessions.length}`);
    return patches;
  }
  const slotsOf = (p: Record<string, unknown>) => JSON.parse(String(p.bike_slots)) as Record<string, unknown>;

  test('the edit form: a labelled box, empty on a date with none; a typed name is saved beside everything the date had', async ({ page }) => {
    const patches = await staffBoot(page, [withSlot(yoga, { _ig: 'silkdeer.sa', _few: 1, _fewAt: 4 }), jcc]);
    await page.evaluate(`setStaffTab('sessions');startEditSession('${YG}')`);
    await expect(page.locator('#sess-edit-form')).toBeVisible();
    const box = page.getByLabel('Host', { exact: true });
    await expect(box).toHaveValue('');
    await expect(box).toHaveAttribute('maxlength', '40');
    await expect(page.locator('#es-host')).toHaveCount(1);
    await box.fill('  Coach   Amal ');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(1);
    expect(slotsOf(patches[0])).toMatchObject({ _time: '16:00 - 17:30', _ig: 'silkdeer.sa', _few: 1, _fewAt: 4, _host: 'Coach Amal' });
  });

  test('a date that has one opens on it, keeps it when saved untouched, takes a new name, and loses it once emptied', async ({ page }) => {
    const patches = await staffBoot(page, [hosted, withSlot(jcc, { _host: 'Captain Faisal', _feat: 1 })]);
    await page.evaluate(`setStaffTab('sessions');startEditSession('${YG}')`);
    await expect(page.locator('#es-host')).toHaveValue('Noor Saleh');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(1);
    expect(slotsOf(patches[0])._host).toBe('Noor Saleh');
    await page.evaluate(`startEditSession('${YG}')`);
    await page.locator('#es-host').fill('Jana Omar');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(2);
    expect(slotsOf(patches[1])._host).toBe('Jana Omar');
    await page.evaluate(`startEditSession('${YG}')`);
    await page.locator('#es-host').fill('');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(3);
    expect('_host' in slotsOf(patches[2])).toBe(false);
    // a circuit night has the box too, and its save carries the name with its Featured mark
    await page.evaluate(`startEditSession('${JCC}')`);
    await expect(page.locator('#es-host')).toHaveValue('Captain Faisal');
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(4);
    expect(slotsOf(patches[3])).toMatchObject({ _total: 40, _host: 'Captain Faisal', _feat: 1 });
    // one date's name never follows the form to another date
    await page.evaluate(`startEditSession('${YG}')`);
    await expect(page.locator('#es-host')).toHaveValue('Noor Saleh');
  });

  test('the new form: empty, stores what is typed, and opens clean again', async ({ page }) => {
    await staffBoot(page, [yoga, jcc]);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-yoga').click();
    const box = page.locator('#ns-host');
    await expect(box).toHaveValue('');
    await expect(page.locator('label[for="ns-host"]')).toHaveText('Host');
    expect(await page.evaluate(`'_host' in _nsSlots('16:00 - 17:30','').slots`)).toBe(false);
    await box.fill('Coach Amal');
    expect(await page.evaluate(`_nsSlots('16:00 - 17:30','').slots._host`)).toBe('Coach Amal');
    // the form painted again keeps what was typed
    await page.evaluate('renderSessions()');
    await expect(page.locator('#ns-host')).toHaveValue('Coach Amal');
    await page.evaluate(`_n6sFormReset();renderSessions()`);
    await expect(page.locator('#ns-host')).toHaveValue('');
    // the staff page in Arabic names the box in Arabic
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`t('ssHostLbl')!==LANG.en.ssHostLbl`); // the Sessions part's Arabic words arrive after the switch
    await page.evaluate('renderSessions()');
    await expect(page.locator('label[for="ns-host"]')).toHaveText('مقدِّم الجلسة');
  });

  test('a clone, a fast clone and a copied week carry the name', async ({ page }) => {
    await staffBoot(page, [hosted, jcc]);
    const r = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${YG}'),c=_nsCopy(s,{newSessEvent:'yoga'}),
      w=JSON.parse(_n6sCopyRow(s,7).bike_slots),f=JSON.parse(_fcRow(s,'2099-12-05','open').bike_slots);
      return[c.newSessHost,w._host,f._host,_nsCopy(allSessions().find(x=>x.id==='${JCC}'),{newSessEvent:'jcc'}).newSessHost];})()`);
    expect(r).toEqual(['Noor Saleh', 'Noor Saleh', 'Noor Saleh', '']);
    // the clone's form opens with it in the box
    await page.evaluate(`setStaffTab('sessions');cloneSession('${YG}')`);
    await expect(page.locator('#ns-host')).toHaveValue('Noor Saleh');
  });

  test('a template pushed to its nights leaves each night its own host, and never stamps the open form\'s', async ({ page }) => {
    const a = withSlot(jcc, { _host: 'Captain Faisal' });
    const b = { ...jcc, id: '2099-11-24', session_date: '2099-11-24' };
    const patches = await staffBoot(page, [a, b]);
    await page.evaluate(`setStaffTab('sessions');S.newSessHost='From The Open Form';
      _nsTplPush({id:'t1',label:'Circuit',form:{newSessEvent:'jcc',newSessStartTime:'20:00',newSessEndTime:'22:00',newSessMode:'total',newSessTotal:30}},allSessions().filter(x=>x.status!=='deleted'))`);
    await expect.poll(() => patches.length).toBe(2);
    const by = Object.fromEntries(patches.map((p) => [String(p.capacity) + ':' + String(slotsOf(p)._host ?? ''), slotsOf(p)]));
    expect(Object.keys(by).sort()).toEqual(['30:', '30:Captain Faisal']);
    expect(by['30:Captain Faisal']._time).toBe('20:00 - 22:00');
    expect('_host' in by['30:']).toBe(false);
    expect(await page.evaluate('S.newSessHost')).toBe('From The Open Form');
  });
});
