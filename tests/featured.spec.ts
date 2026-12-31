import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Featured (the user, 2026-11-13): a date inside MicroMobility Experiences can be featured. It leads the list of dates
// under a heading of its own, and the event picker shows it as a card that opens it. A special event (yoga) is featured
// as it is made; the switch on the session forms says otherwise for any date (bike_slots._feat, 1 or 0).
// Since 2026-12-01 (the user's pick XF12) a circuit night and a one-off event can be featured too, by the switch alone.

const YG = '2099-11-21-yg';
const SAT = '2099-11-14-2';
const PW = '2099-11-15-pw';
const SW = '2099-11-18-sw';
const JCC = '2099-11-17';
const comm = { status: 'open', created_at: 1, event_kind: 'community', open_to_all: false };
const yoga = {
  ...comm, id: YG, session_date: '2099-11-21', day: 'Saturday', capacity: 15, ride_kind: 'yoga', needs_approval: false, hide_queue: true, spots: 15,
  paid_ride: false, location: 'SILKDEER', meet_url: 'https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7', bike_slots: '{"_time":"16:00 - 17:30"}',
};
const sat = {
  ...comm, id: SAT, session_date: '2099-11-14', day: 'Saturday', capacity: 120, ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120,
  bike_slots: '{"_time":"05:45 - 06:15"}',
};
const petro = {
  ...comm, id: PW, session_date: '2099-11-15', day: 'Sunday', capacity: 40, ride_kind: 'petromin', needs_approval: false, hide_queue: false, paid_ride: true,
  bike_slots: '{"_time":"19:00 - 21:00","_total":40}',
};
const swim = {
  ...comm, id: SW, session_date: '2099-11-18', day: 'Wednesday', capacity: 20, ride_kind: 'swim', needs_approval: true, hide_queue: true, spots: 20,
  bike_slots: '{"_time":"07:00 - 08:00"}',
};
const jcc = { id: JCC, session_date: '2099-11-17', day: 'Tuesday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' };
const EV = '2099-11-19-ev';
const event = {
  ...comm, id: EV, session_date: '2099-11-19', day: 'Thursday', capacity: 50, ride_kind: 'event', needs_approval: false, hide_queue: true, spots: 50,
  paid_ride: true, price: 90, open_to_all: true, title: 'Spring Fair', description: 'A fair.', bike_slots: '{"_time":"18:00 - 21:00"}',
};
const withSlot = (s: Record<string, unknown>, x: Record<string, unknown>) => ({ ...s, bike_slots: JSON.stringify({ ...JSON.parse(String(s.bike_slots)), ...x }) });

async function custBoot(page: Page, sessions: Record<string, unknown>[], fx: Record<string, unknown> = {}, lang = '') {
  await stubSupabase(page, { sessions, queue_entries: [], 'rpc:community_member': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/' + (lang ? `?lang=${lang}` : ''));
  await waitForSb(page);
  await page.evaluate('goLanding()');
}

test.describe('@customer:featured Featured dates', () => {
  test('which dates are featured: a special event as made, any other date only once staff switch it, never a test ride', async ({ page }) => {
    await custBoot(page, [yoga, sat, withSlot(swim, { _feat: 1 }), withSlot(jcc, { _feat: 1 }), petro, event]);
    const f = await page.evaluate(`Object.fromEntries(allSessions().map(s=>[s.id,_featured(s)]))`);
    expect(f).toEqual({ [YG]: true, [SAT]: false, [SW]: true, [JCC]: true, [PW]: false, [EV]: false });
    // the switch turned off on a special event, and on for a Saturday ride
    expect(await page.evaluate(`[_featured({event_kind:'community',ride_kind:'yoga',bike_slots:'{"_time":"16:00 - 17:30","_feat":0}'}),
      _featured({event_kind:'community',ride_kind:'saturday',bike_slots:'{"_time":"05:45 - 06:15","_feat":1}'}),_featured(null)]`)).toEqual([false, true, false]);
    // a circuit night and the one-off events: not featured as made, featured by the switch (2026-12-01); a test ride never
    const kinds = ['jcc', 'event', 'runher', 'vlap', 'arena', 'blood', 'workshop', 'snd96', 'testride'];
    const by = await page.evaluate(`${JSON.stringify(kinds)}.map(k=>{const s={event_kind:k==='jcc'?null:'community',ride_kind:k==='jcc'?null:k};
      return [_rideKind(s),_featured({...s,bike_slots:'{"_time":"18:00 - 21:00"}'}),_featured({...s,bike_slots:'{"_time":"18:00 - 21:00","_feat":1}'}),_featured({...s,bike_slots:'{"_feat":0}'})];})`);
    expect(by).toEqual(kinds.map((k) => [k, false, k !== 'testride', false]));
  });

  test('inside Experiences the featured date leads under its heading, the rest follow in date order', async ({ page }) => {
    await custBoot(page, [yoga, sat, petro, swim]);
    await page.evaluate(`selectEvent('community')`);
    const feat = page.locator('#tab-register .sess-feat');
    await expect(feat.locator('.sess-sec-h')).toHaveText('Featured');
    await expect(feat.locator('.sess-card')).toHaveCount(1);
    await expect(feat.locator('.sess-card.yg-card .yg-card-title')).toHaveText('Hatha Yoga for Cyclists');
    await expect(feat.locator('.sess-day-h')).toContainText('21 Nov 2099'); // its day is said above it, as for every date
    await expect(page.locator('#tab-register .sess-sec-rest')).toHaveText('Upcoming');
    // each date once, the featured one first on the page, then the others by date
    const order = await page.locator('#tab-register .session-cards-grid .sess-card').evaluateAll((l) => l.map((b) => b.id));
    expect(order).toEqual([`sc-${YG}`, `sc-${SAT}`, `sc-${PW}`, `sc-${SW}`]);
    // one radio group: the tab stop is the first card on the page, and an arrow moves on to the next
    await expect(page.locator(`[id="sc-${YG}"]`)).toHaveAttribute('tabindex', '0');
    await expect(page.locator('#tab-register .sess-card[tabindex="0"]')).toHaveCount(1);
    await page.locator(`[id="sc-${YG}"]`).click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(YG);
    await expect(page.locator(`[id="sc-${YG}"]`)).toHaveAttribute('aria-checked', 'true');
  });

  test('no featured date: the list as it was, no headings; every date featured: no second heading', async ({ page }) => {
    await custBoot(page, [sat, petro, swim]);
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(3);
    await expect(page.locator('#tab-register .sess-feat')).toHaveCount(0);
    await expect(page.locator('#tab-register .sess-sec-h')).toHaveCount(0);
    await page.evaluate(`S.sessions=S.sessions.map(s=>({...s,bike_slots:JSON.stringify({...JSON.parse(s.bike_slots),_feat:1})}));renderRegister()`);
    await expect(page.locator('#tab-register .sess-feat .sess-card')).toHaveCount(3);
    await expect(page.locator('#tab-register .sess-sec-h')).toHaveCount(1);
  });

  test('the event picker shows it as a card: the day, the name, when and where', async ({ page }) => {
    await custBoot(page, [yoga, sat, petro, jcc]);
    const sec = page.locator('#land-events .hx-fy'); // the For you row holds the featured dates (Home, 2026-12-11)
    await expect(sec.locator('h2')).toHaveText('For you');
    const card = sec.locator('.feat-card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveClass(/\bfeat-yg\b/);
    await expect(card.locator('.feat-date')).toContainText('21');
    await expect(card.locator('.feat-date')).toContainText('Nov');
    await expect(card.locator('.feat-date .feat-wd')).toHaveText('Sat');
    await expect(card.locator('.feat-name')).toHaveText('Hatha Yoga for Cyclists');
    await expect(card.locator('.feat-meta').first()).toContainText('4 PM - 5:30 PM');
    await expect(card.locator('.feat-meta').first()).toContainText('90 min');
    await expect(card.locator('.feat-foot')).toContainText('SILKDEER');
    await expect(card.locator('.feat-foot')).toContainText('with Jassim Alsaady');
    await expect(card).not.toContainText(/ride|bike/i);
    // under the experience rows, which are all still there
    const [f, tiles] = await Promise.all([sec.boundingBox(), page.locator('#land-events .hx-xs').boundingBox()]);
    expect(f && tiles && tiles.y + tiles.height <= f.y).toBeTruthy();
    await expect(page.locator('#land-events #osd-hero')).toHaveCount(1);
  });

  test('a tap goes on with the date inside its event, through the same gates as the event card', async ({ page }) => {
    await custBoot(page, [yoga, sat, petro]);
    await page.locator('#land-events .feat-card').click();
    await expect.poll(() => page.evaluate('[S.view,S.custTab,S.selEvent,S.selSession,S.regStep]')).toEqual(['customer', 'register', 'community', YG, 3]); // a named date goes on to the next question (2026-12-25): yoga's is its review
    await expect(page.locator('#reg-waiver-cb')).toBeVisible();
  });

  test('a featured circuit night: its card on the picker, a tap opens the circuit with the night picked, and the circuit list keeps no heading', async ({ page }) => {
    await custBoot(page, [sat, withSlot(jcc, { _feat: 1 }), { ...jcc, id: '2099-11-10', session_date: '2099-11-10' }]);
    const card = page.locator('#land-events .feat-card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveClass(/\bev-jcc\b/);
    await expect(card).toHaveAttribute('data-feat', JCC);
    await expect(card.locator('.feat-name')).toHaveText('Open Sports Day'); // the night's name on every rider screen (the owner's pick 44, 2026-12-30)
    await expect(card.locator('.feat-date')).toContainText('17');
    await expect(card.locator('.feat-meta').first()).toContainText('9 PM - 11 PM');
    await expect(card.locator('.feat-foot')).toContainText(/from\s.*SAR\s57\.50/); // the cheapest bike of the night, as its own date card says it
    await expect(card.locator('.feat-foot')).toContainText('Jeddah Corniche Circuit'); // the circuit is the night's place, as every featured card says where: said once
    // the tile's colour is the circuit's own, and the card is inside the page at a phone's width
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(async () => { // measured again while the page takes its new width
      const [c, w] = await Promise.all([card.boundingBox(), page.locator('#land-events').boundingBox()]);
      expect(c && w && c.x >= w.x - 0.5 && c.x + c.width <= w.x + w.width + 0.5).toBeTruthy();
    }).toPass({ timeout: 5000 });
    await page.setViewportSize({ width: 1280, height: 900 });
    // the circuit's own row is still among the experiences
    await expect(page.locator('#land-events #osd-hero')).toHaveCount(1);
    await card.click();
    await expect.poll(() => page.evaluate('[S.view,S.custTab,S.selEvent,S.selSession,S.regStep]')).toEqual(['customer', 'register', 'jcc', JCC, 2]); // on to the bike step (2026-12-25); Back opens the dates
    await page.locator('#tab-register .mm-reg-foot').getByRole('button', { name: 'Back' }).click();
    await expect(page.locator(`[id="sc-${JCC}"]`)).toHaveAttribute('aria-checked', 'true');
    // the circuit's dates stay in date order under no Featured heading: that heading is Experiences' own
    await expect(page.locator('#tab-register .sess-feat')).toHaveCount(0);
    await expect(page.locator('#tab-register .sess-sec-h')).toHaveCount(0);
    expect(await page.locator('#tab-register .session-cards-grid .sess-card').evaluateAll((l) => l.map((b) => b.id))).toEqual(['sc-2099-11-10', `sc-${JCC}`]);
  });

  test('a featured one-off event: its card says the event and its price, and a tap opens the event on that date', async ({ page }) => {
    await custBoot(page, [sat, withSlot(event, { _feat: 1 })]);
    const card = page.locator('#land-events .feat-card');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveClass(/\bev-event\b/);
    await expect(card.locator('.feat-name')).toHaveText('Spring Fair');
    await expect(card.locator('.feat-foot')).toContainText('SAR 90');
    await expect(card).not.toContainText(/\d+\s+(spots?|going)/i); // never a count
    await card.click();
    await expect.poll(() => page.evaluate('[S.view,S.custTab,S.selEvent,S.selSession]')).toEqual(['customer', 'register', 'event', EV]);
  });

  test('a featured circuit night in Arabic; an event for members is a member\'s to see', async ({ page }) => {
    await custBoot(page, [withSlot(jcc, { _feat: 1 }), withSlot({ ...event, open_to_all: false }, { _feat: 1 })], { 'rpc:community_member': false }, 'ar');
    const cards = page.locator('#land-events .feat-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.locator('.feat-name')).toHaveText('يوم الرياضة المفتوح'); // the night's name on every rider screen (the owner's pick 44, 2026-12-30)
    await expect(page.locator('#land-events .hx-fy h2')).toHaveText('لك');
  });

  test('a members date is a member’s to see; one open to everyone shows to all', async ({ page }) => {
    await custBoot(page, [yoga, sat], { 'rpc:community_member': false });
    await expect(page.locator('#land-events .hx-xs')).toBeVisible();
    await expect(page.locator('#land-events .hx-fy')).toBeHidden();
    await page.evaluate(`S.sessions=S.sessions.map(s=>s.id==='${YG}'?{...s,open_to_all:true}:s);renderLandingAvail()`);
    await expect(page.locator('#land-events .feat-card')).toHaveCount(1);
  });

  test('only dates still ahead and live, soonest first, four at most; a full one says Waitlist', async ({ page }) => {
    const more = [1, 2, 3, 4, 5].map((n) => withSlot({ ...swim, id: `2099-12-0${n}-sw`, session_date: `2099-12-0${n}` }, { _feat: 1 }));
    await custBoot(page, [{ ...yoga, status: 'full' }, ...more, withSlot({ ...sat, status: 'closed' }, { _feat: 1 }),
      withSlot({ ...swim, id: '2020-01-01-sw', session_date: '2020-01-01' }, { _feat: 1 })]);
    const cards = page.locator('#land-events .feat-card');
    await expect(cards).toHaveCount(4);
    expect(await cards.evaluateAll((l) => l.map((b) => b.getAttribute('data-feat')))).toEqual([YG, '2099-12-01-sw', '2099-12-02-sw', '2099-12-03-sw']);
    await expect(cards.first().locator('.spots-red')).toHaveText('Waitlist');
    await expect(cards.nth(1).locator('.feat-name')).toHaveText('Triathlon Pool Session');
    await expect(cards.nth(1).locator('.feat-foot')).toContainText('Free');
    // several: one row that scrolls sideways on a phone, so the event tiles stay in view
    expect(await page.locator('#land-events .hx-fy-row').evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto');
  });

  test('the card and the rail stay inside a narrow phone, in Arabic too', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await custBoot(page, [yoga, withSlot(sat, { _feat: 1 })], {}, 'ar');
    await expect(page.locator('#land-events .hx-fy h2')).toHaveText('لك');
    const cards = page.locator('#land-events .feat-card');
    await expect(cards).toHaveCount(2);
    // a Latin venue on an Arabic page keeps its whole name: each part of a line sits inside the card's text column
    const cut = await cards.first().evaluate((card) => { const box = card.querySelector('.feat-copy')!.getBoundingClientRect();
      return [...card.querySelectorAll('.feat-meta>span bdi')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < box.left - 0.5 || r.right > box.right + 0.5; }).length; });
    expect(cut).toBe(0);
    // the page itself never scrolls sideways; the rail does
    expect(await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')).toBe(true);
    const rail = page.locator('#land-events .hx-fy-row');
    expect(await rail.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto')).toBe(true);
    // one card alone stays inside the page
    await page.evaluate(`S.sessions=S.sessions.filter(s=>s.id==='${YG}');renderLandingAvail()`);
    const [c, w] = await Promise.all([cards.first().boundingBox(), page.locator('#land-events').boundingBox()]);
    expect(c && w && c.x >= w.x - 0.5 && c.x + c.width <= w.x + w.width + 0.5).toBeTruthy();
  });

  test('the yoga title wears its own lettering on a rider’s page', async ({ page }) => {
    await custBoot(page, [yoga, sat]);
    await expect(page.locator('#land-events .feat-card .feat-name')).toHaveCSS('font-family', /^"?Marcellus/);
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .yg-card-title')).toHaveCSS('font-family', /^"?Marcellus/);
  });
});

test.describe('@staff:sessions Featured', () => {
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
  const jcc2 = { ...jcc, id: '2099-11-24', session_date: '2099-11-24' };

  test('the edit form: on for a yoga date, off for a Saturday ride and for a circuit night; the save writes only a change', async ({ page }) => {
    // the yoga date as the session form makes it (_nsSeats): its places in spots, no bike count beside its times. It is edited
    // by places too (bug hunt 2026-11-18): opened as a bike session with no bikes, every Save was refused with "add bikes".
    const patches = await staffBoot(page, [yoga, sat, jcc]);
    await page.evaluate(`setStaffTab('sessions');startEditSession('${JCC}')`);
    await expect(page.locator('#sess-edit-form')).toBeVisible();
    // a circuit night: the switch is there and off, with no line about Experiences under it (2026-12-01)
    await expect(page.locator('#es-feat')).not.toBeChecked();
    await expect(page.locator('#sess-edit-form .feat-sess')).toHaveText('Featured');
    // yoga: on as made; saved untouched it stores nothing
    await page.evaluate(`startEditSession('${YG}')`);
    await expect(page.locator('#es-feat')).toBeChecked();
    await expect(page.locator('#sess-edit-form .feat-sess')).toContainText('Featured');
    await expect(page.locator('#sess-edit-form .feat-sess')).toContainText('Shown first in MicroMobility Experiences');
    // a switch that can be seen: the staff forms give a bare checkbox no look of its own
    expect(await page.locator('#es-feat').evaluate((el) => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return r.width >= 30 && r.height >= 18 && c.backgroundImage !== 'none'; })).toBe(true);
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(1);
    expect('_feat' in slotsOf(patches[0])).toBe(false);
    // switched off: 0, so the kind's own answer no longer speaks for it
    await page.evaluate(`startEditSession('${YG}')`);
    await page.locator('#es-feat').uncheck();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(2);
    expect(slotsOf(patches[1])).toMatchObject({ _time: '16:00 - 17:30', _feat: 0 });
    expect(patches[1]).toMatchObject({ spots: 15, capacity: 15 });
    expect('_total' in slotsOf(patches[1])).toBe(false);
    // a Saturday ride: off as made, 1 once switched on
    await page.evaluate(`startEditSession('${SAT}')`);
    await expect(page.locator('#es-feat')).not.toBeChecked();
    await page.locator('#es-feat').check();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(3);
    expect(slotsOf(patches[2])._feat).toBe(1);
  });

  test('a circuit night and a one-off event: saved untouched nothing is stored, switched on 1, switched off again nothing', async ({ page }) => {
    const patches = await staffBoot(page, [withSlot(jcc, { _feat: 1 }), jcc2, event]);
    // a night that has it opens on, keeps it through a save, and loses it once switched off
    await page.evaluate(`setStaffTab('sessions');startEditSession('${JCC}')`);
    await expect(page.locator('#es-feat')).toBeChecked();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(1);
    expect(slotsOf(patches[0])).toMatchObject({ _time: '21:00 - 23:00', _total: 40, _feat: 1 });
    await page.evaluate(`startEditSession('${JCC}')`);
    await page.locator('#es-feat').uncheck();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(2);
    expect('_feat' in slotsOf(patches[1])).toBe(false);
    // a night without it: untouched it stores nothing
    await page.evaluate(`startEditSession('${jcc2.id}')`);
    await expect(page.locator('#es-feat')).not.toBeChecked();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(3);
    expect('_feat' in slotsOf(patches[2])).toBe(false);
    // an event: off as made, 1 once switched on
    await page.evaluate(`startEditSession('${EV}')`);
    await expect(page.locator('#es-feat')).not.toBeChecked();
    await expect(page.locator('#sess-edit-form .feat-sess')).toHaveText('Featured');
    await page.locator('#es-feat').check();
    await page.evaluate('_saveSessionEdit()');
    await expect.poll(() => patches.length).toBe(4);
    expect(slotsOf(patches[3])._feat).toBe(1);
    // the Sessions agenda marks it
    expect(await page.evaluate(`_sessExtrasHtml(allSessions().find(x=>x.id==='${JCC}'),{feat:true}).includes('ssx-feat')`)).toBe(true);
  });

  test('the new form: the switch follows the kind until staff touch it, and a clone is featured as its original', async ({ page }) => {
    await staffBoot(page, [yoga, withSlot(sat, { _feat: 1 }), jcc]);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    // a circuit night: there, off, and stored only once switched on (2026-12-01)
    await expect(page.locator('#ns-feat')).not.toBeChecked();
    await expect(page.locator('#tab-sessions .feat-sess')).toHaveText('Featured');
    await page.evaluate(`S.newSessMode='total';S.newSessTotal='40'`); // a plain bike count, so the form has places to store
    expect(await page.evaluate(`'_feat' in _nsSlots('21:00 - 23:00','20:15').slots`)).toBe(false);
    await page.locator('#ns-feat').check();
    expect(await page.evaluate(`_nsSlots('21:00 - 23:00','20:15').slots._feat`)).toBe(1);
    await page.evaluate(`_n6sFormReset();renderSessions()`);
    await expect(page.locator('#ns-feat')).not.toBeChecked();
    await page.locator('#tab-sessions .ev-pick.ev-yoga').click();
    await expect(page.locator('#ns-feat')).toBeChecked();
    expect(await page.evaluate(`'_feat' in _nsSlots('16:00 - 17:30','').slots`)).toBe(false);
    await page.locator('#ns-feat').uncheck();
    expect(await page.evaluate(`_nsSlots('16:00 - 17:30','').slots._feat`)).toBe(0);
    // another kind picked: the switch stays as staff set it, and stores nothing where that is the kind's own answer
    await page.evaluate(`_n6sFormReset();S.newSessEvent='community';renderSessions()`);
    await expect(page.locator('#ns-feat')).not.toBeChecked();
    expect(await page.evaluate(`'_feat' in _nsSlots('05:45 - 06:15','').slots`)).toBe(false);
    await page.locator('#ns-feat').check();
    expect(await page.evaluate(`_nsSlots('05:45 - 06:15','').slots._feat`)).toBe(1);
    // a clone of a featured Saturday ride opens with the switch on
    await page.evaluate(`cloneSession('${SAT}')`);
    await expect(page.locator('#ns-feat')).toBeChecked();
  });

  test('the Sessions list marks a featured date', async ({ page }) => {
    await staffBoot(page, [yoga, sat]);
    // where a list asks for it (the Sessions agenda); the Bookings cards and the pickers stay as short as they were
    expect(await page.evaluate(`(()=>{const y=allSessions().find(x=>x.id==='${YG}'),s=allSessions().find(x=>x.id==='${SAT}');
      return [_sessExtrasHtml(y,{feat:true}).includes('ssx-feat'),_sessExtrasHtml(s,{feat:true}).includes('ssx-feat'),_sessExtrasHtml(y,{}).includes('ssx-feat')];})()`)).toEqual([true, false, false]);
    await page.evaluate(`setStaffTab('sessions')`);
    await expect(page.locator('#tab-sessions .ssx-feat').first()).toContainText('Featured');
  });
});
