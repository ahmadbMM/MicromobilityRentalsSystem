import { readFileSync } from 'fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows } from './helpers/supabase';

// The Saudi Arabia T100 race registration (the user, 2026-12-09): a date inside MicroMobility Experiences that every rider
// sees once staff turn its switch on, registered by everyone signed in (2026-12-10; members and T100 tag holders until then). A timer and a card lead
// the home page. The race step is the KAUST Triathlon's with T100's races; a bike is rented at the circuit's prices (or
// staff's own for this race) or the rider's own; Road Carbon says "subject to availability"; after the booking a pop-up
// shows the code MICROMOBILITY15 and the way to T100's registration.

const T1 = '2099-04-16-t1';
const REG = 'https://in.registrations.protriathletes.org/saudi-arabia-t100-2027';
const t100 = {
  id: T1, session_date: '2099-04-16', day: 'Thursday', status: 'open', capacity: 500, created_at: 1,
  event_kind: 'community', ride_kind: 't100r', needs_approval: false, hide_queue: true, spots: 500, open_to_all: false,
  paid_ride: false, location: 'Jeddah', bike_slots: '{"_time":"06:00 - 18:00"}',
};
const sat = {
  id: '2099-04-18-2', session_date: '2099-04-18', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  bike_slots: '{"_time":"06:00 - 06:30"}',
};
const ON = [{ key: 't100.on', value: true }, { key: 't100.at', value: '2099-04-16T00:00:00+03:00' }];

async function custBoot(page: Page, fx: Record<string, unknown> = {}, member = true, on = true) {
  await stubSupabase(page, { sessions: [t100, sat], queue_entries: [], site_content: on ? ON : [], 'rpc:community_member': member, 'rpc:t100_member': member, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05', height: 170 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`_t1PubSet(${JSON.stringify(on ? { on: true, at: '2099-04-16T00:00:00+03:00' } : { on: false })});goLanding()`);
}

test.describe('@customer:t100r Saudi Arabia T100', () => {
  test('a kind of its own beside the KAUST Triathlon: bike-free row, race step, shown to everyone', async ({ page }) => {
    await custBoot(page, {}, false);
    const k = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${T1}');
      return {kind:_rideKind(s),t1:_isT1(s),fam:_isKtri(s),kaust:_isKaust(s),bike:_needsBike(s),approval:_isApprovalRide(s),info:_infoShowSess(s),reg:_isRaceRegSess(s),steps:_regSteps(s),wallet:_walletOk(s,[]),races:_ktRaces(s).map(r=>r[0])};})()`);
    expect(k).toEqual({ kind: 't100r', t1: true, fam: true, kaust: false, bike: false, approval: false, info: true, reg: true, steps: [1, 2, 3], wallet: false,
      races: ['t100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k'] });
  });

  test('switch off: no timer, no card, no date, no way in', async ({ page }) => {
    await custBoot(page, {}, true, false);
    await expect(page.locator('#land-events .hx-xs')).toBeVisible();
    await expect(page.locator('.t1-hero')).toHaveCount(0);
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    await expect(page.locator('#tab-register .sess-card.t1-card')).toHaveCount(0);
    expect(await page.evaluate(`_t1Gate()`)).toBe(false);
  });

  test('the countdown alone: the timer and card show, the date stays hidden and nothing can be booked', async ({ page }) => {
    await custBoot(page, {}, true, false);
    await page.evaluate(`_t1PubSet({on:false,cd:true,at:'2099-04-16T00:00:00+03:00'})`);
    const hero = page.locator('#land-events .t1-hero');
    await expect(hero).toBeVisible();
    await expect(hero.locator('.t1-cd-c')).toHaveCount(2); // days and hours: no seconds since 2026-12-30
    await expect(hero.locator('.t1-hero-cta')).toHaveText('Registration opens soon');
    await hero.click();
    const info = page.locator('#confirm-modal .t1-info');
    await expect(info.locator('.t1-i-race')).toHaveCount(6);
    await expect(info.locator('.t1-info-go')).toHaveCount(0);
    await expect(info.locator('.t1-info-soon')).toHaveText('Registration opens soon');
    expect(await page.evaluate(`(async()=>[_t1On(),await _t1Gate()])()`)).toEqual([false, false]);
    await page.evaluate(`closeConfirm();selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    await expect(page.locator('#tab-register .sess-card.t1-card')).toHaveCount(0);
  });

  test('switch on: the timer and card lead the home page; the pop-up says what the race is', async ({ page }) => {
    await custBoot(page);
    const hero = page.locator('#land-events .t1-hero');
    await expect(hero).toBeVisible();
    // the greeting leads the page and the card comes under it, after the circuit's card for an account that never booked (2026-12-25)
    expect(await page.evaluate(`(()=>{const k=[...document.getElementById('land-events').children];return [k[0].id,k[1].classList[0],k[2].className];})()`)).toEqual(['lq-greet', 'osd-hero-w', 't1-land']);
    // the whole card is in the logo's lettering, and no number or label runs past its cell: three-digit days included
    for (const sel of ['.t1-hero-k', '.t1-cd-c span', '.t1-hero-who', '.t1-hero-cta', '.t1-cd-c b']) {
      await expect(hero.locator(sel).first()).toHaveCSS('font-family', /^"?Archivo/);
      await expect(hero.locator(sel).first()).toHaveCSS('font-stretch', '125%');
    }
    // the numbers lean forward as the logo's do
    await expect(hero.locator('.t1-cd-c b').first()).toHaveCSS('font-style', /italic|oblique/);
    await page.evaluate(`document.fonts.ready`);
    // the card is set in the wide cut alone, so its 25 KB file is the only one of that lettering the home page fetches (30 December 2026)
    expect(await page.evaluate(`performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).filter(n=>n.startsWith('Archivo'))`)).toEqual(['ArchivoWide-700-900-latin.woff2']);
    for (const days of ['126', '999']) {
      // the room each number and label has left inside its cell, clear of the slant: it cuts the top left beside the number and the bottom right beside the label
      const room = await page.evaluate(`(()=>{document.querySelector('.t1-cd-c b').textContent='${days}';
        return [...document.querySelectorAll('.t1-cd-c')].flatMap(c=>{const o=c.getBoundingClientRect();
          return [...c.children].map(el=>{const r=document.createRange();r.selectNodeContents(el);const t=r.getBoundingClientRect();
            return Math.min(t.left-o.left-(el.tagName==='B'?8:1),o.right-t.right-(el.tagName==='B'?3:7));});});})()`);
      for (const px of room as number[]) expect(px).toBeGreaterThanOrEqual(0);
    }
    await expect(hero.locator('.t1-cd-c')).toHaveCount(2); // days and hours: no seconds since 2026-12-30
    await expect(hero).toContainText('23-24 April 2027'); // the race's own dates (moved a week from 16-17 April, the user 2026-12-24)
    // T100's lettering: the wide open face standing in for Transducer Extended, upright capitals, tracked in
    const h = hero.locator('.t1-hero-h');
    await expect(h).toHaveCSS('font-family', /^"?Archivo/);
    await expect(h).toHaveCSS('text-transform', 'uppercase');
    await expect(h).toHaveCSS('font-style', 'normal');
    await expect(h).toHaveCSS('font-stretch', '125%');
    // T100's own logo, not a drawn one: the lockup on the timer, the T100 alone on the date's card
    await expect(hero.locator('img.t1-logo')).toHaveAttribute('src', '/assets/t100-logo.svg');
    expect(await page.evaluate(`_bdgMedal('t100','gold','').includes('/assets/t100-mark.svg')&&_bdgMedal('t100_sprint','blue','').includes('t100-mark')`)).toBe(true);
    expect(await (await page.request.get('/assets/t100-mark.svg')).text()).toContain('M74.4719 6.74485');
    // days and hours, and nothing that moves each second (the owner's pick 77, 2026-12-30; it counted seconds until then)
    await expect(hero.locator('.t1-cd-c span')).toHaveText(['Days', 'Hours']);
    await expect(hero.locator('[data-t1cd]')).toHaveCount(2);
    await hero.click();
    const info = page.locator('#confirm-modal .t1-info');
    await expect(info).toBeVisible();
    await expect(info.locator('.t1-i-race')).toHaveCount(6);
    await expect(info).toContainText('2 km swim · 80 km bike · 18 km run');
    await expect(info).toContainText('750 m swim · 20 km bike · 5 km run');
    await expect(info.locator('.t1-code-v')).toHaveText('MICROMOBILITY15');
    await expect(info).toContainText('Road Carbon');
    // the bikes are named with no price (the price is said in the registration's bike step)
    await expect(info.locator('.t1-i-bikes')).toHaveText(/Road Carbon/);
    await expect(info.locator('.t1-i-bikes')).not.toHaveText(/\d/);
    await expect(info.locator('.t1-info-go')).toBeVisible();
  });

  test('a member registers: T100 races, Road Carbon note, then the code and the way to T100', async ({ page }) => {
    const sent: { u: string; b: unknown }[] = [];
    page.on('request', (r) => { const m = /rpc\/(customer_set_tri_race|customer_set_race_reg)/.exec(r.url()); if (m) sent.push({ u: m[1], b: r.postDataJSON() }); });
    await custBoot(page, { 'rpc:customer_set_tri_race': true, 'rpc:customer_set_race_reg': true });
    const rows = await captureBookingRows(page);
    await page.locator('#land-events .t1-hero').click();
    await page.locator('#confirm-modal .t1-info-go').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(T1);
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
    await expect(page.locator('body')).toHaveClass(/\bt100-skin\b/);
    await expect(page.locator('body')).not.toHaveClass(/\bktri-skin\b/);
    await expect(page.locator('#tab-register .t1-flow-head')).toContainText('Saudi Arabia T100');
    await expect(page.locator('#tab-register .kt-race[data-race]')).toHaveCount(6); // no Visitor on the T100
    // a run asks for no bike
    await page.locator('#tab-register .kt-race[data-race="run5k"]').click();
    await expect(page.locator('#kt-bike-wrap')).toHaveCount(0);
    // a relay groups its teammates: start a team or join one with its code, and the legs; the bike is asked of the bike leg alone
    await page.locator('#tab-register .kt-race[data-race="sprint_relay"]').click();
    const team = page.locator('#kt-team-wrap');
    await expect(team.locator('.kt-tm[data-team="new"]')).toBeVisible();
    await expect(team.locator('.kt-tm[data-team="join"]')).toBeVisible();
    await expect(page.locator('#kt-bike-wrap')).toHaveCount(0);
    await team.locator('.kt-leg[data-leg="swim"]').click();
    await expect(page.locator('#kt-bike-wrap')).toHaveCount(0);
    await team.locator('.kt-leg[data-leg="bike"]').click();
    await expect(page.locator('#kt-bike-wrap')).toBeVisible();
    await expect(page.locator('#tab-register .kt-bk[data-bike="none"]')).toHaveCount(0);
    await team.locator('.kt-tm[data-team="join"]').click();
    await expect(page.locator('#kt-code')).toBeVisible();
    expect(await page.evaluate(`[_ktIsTeam('t100_relay'),_ktIsTeam('sprint_relay'),_ktIsTeam('sprint'),_ktIsTeam('oly_team')]`)).toEqual([true, true, false, true]);
    // the Sprint: rent, Road Carbon says subject to availability
    await page.locator('#tab-register .kt-race[data-race="sprint"]').click();
    await expect(page.locator('#kt-team-wrap')).toHaveCount(0);
    await page.locator('#tab-register .kt-bk[data-bike="rent"]').click();
    // no price on any bike: prices and payment are announced later (the user, 2026-12-10)
    await expect(page.locator('#tab-register .kt-types [data-ty]').first()).toBeVisible();
    await expect(page.locator('#tab-register .kt-types .tp-price')).toHaveCount(0);
    await expect(page.locator('#tab-register .kt-bk[data-bike="rent"]')).toContainText('Prices and payment will be announced later.');
    await expect(page.locator('#tab-register .kt-know-step')).toContainText('Bike rental prices and payment will be announced later.');
    expect(await page.evaluate(`_ktBikeTxt('Road','M',true)`)).toBe('Road · M');
    await page.locator('#tab-register .kt-types [data-ty="Road Carbon"]').click();
    const cb = page.locator('#confirm-modal .kt-cb');
    await expect(cb).toContainText('Subject to availability');
    await cb.locator('.kt-cb-ok').click();
    await expect(page.locator('#tab-register .t1-cb-note')).toContainText('alloy road bike');
    // the promise to register on T100's site is required
    await page.locator('#kt-next').click();
    expect(await page.evaluate('S.regStep')).toBe(2);
    await page.locator('#kt-must').check();
    await page.locator('#kt-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register')).toContainText('Sprint Triathlon');
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ session_id: T1, type_preference: 'Road Carbon', price: 0 });
    await expect.poll(() => sent.filter((x) => x.u === 'customer_set_tri_race').length).toBe(1);
    expect(sent.find((x) => x.u === 'customer_set_tri_race')!.b).toMatchObject({ p_id: 'c1', p_race: 'sprint' });
    // the pop-up: the code first, the way to T100, then the question; No can be passed with Done
    const gate = page.locator('#race-gate .rr-box.t1-gate');
    await expect(gate).toBeVisible();
    await expect(gate.locator('.t1-code-v')).toHaveText('MICROMOBILITY15');
    await expect(gate).toContainText("Don't forget to use it");
    await expect(gate.locator('a.t1-reg-link')).toHaveAttribute('href', REG);
    await expect(gate.locator('#rr-title')).toHaveText('Have you registered on the T100 website?');
    await gate.locator('.defe-reg-yn .toggle-btn').nth(1).click();
    await expect(gate.locator('.pg-btn')).toBeVisible();
    await gate.locator('.pg-btn').click();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
  });

  // 2026-12-10, the user: "allow everyone to be able to register in the t100 race", and everyone sees the code (their pick)
  test('anyone registers: a rider with no membership and no tag sees the code and gets in', async ({ page }) => {
    await custBoot(page, { 'rpc:t100_member': false }, false);
    await page.locator('#land-events .t1-hero').click();
    await expect(page.locator('#confirm-modal .t1-info .t1-i-race')).toHaveCount(6);
    await expect(page.locator('#confirm-modal .t1-info')).toContainText('MICROMOBILITY15');
    expect(await page.evaluate(`_infoFacts(allSessions().find(x=>x.id==='${T1}')).map(r=>r[1]).join(' ').includes('MICROMOBILITY15')`)).toBe(true);
    await expect(page.locator('#land-events .t1-hero')).toContainText('Open to everyone');
    await page.locator('#confirm-modal .t1-info-go').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(T1);
    await expect(page.locator('#confirm-modal #cm-title')).toHaveCount(0); // no members pop-up
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2); // a button that names a date goes on to its next question
    // on the list a non-member sees that date alone inside Experiences
    await page.evaluate('regGoStep(1)');
    await expect(page.locator('#tab-register .sess-card.t1-card')).toHaveCount(1);
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(1);
  });

  // Staff's own prices for the race (t100.prices) stay saved and are tested with the settings pop-up below; riders are
  // shown no price since 2026-12-10 (prices and payment are announced later).

  test('a relay ticket carries the team: its code to share, who does which leg, what is still needed', async ({ page }) => {
    const mine = { id: 'q7', session_id: T1, session_day: 'Thursday', session_date: '2099-04-16', queue_num: 7, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'None', status: 'waiting', paid: false, price: 0,
      registered_at: '2099-01-22T10:00:00Z', customer_id: 'c1', tri_race: 't100_relay', tri_team: 'KT-7QX4', tri_legs: 'swim', race_reg: 'no' };
    await custBoot(page, { 'rpc:my_bookings': [mine], queue_entries: [mine],
      'rpc:customer_tri_teams': [{ entry_id: 'q7', team: 'KT-7QX4', legs: 'swim', mates: [{ first: 'Omar', legs: 'bike' }] }] });
    await page.evaluate(`S._rrLater={q7:true};S._xg=null;renderRaceGate();setCustTab('myrides')`);
    const box = page.locator('#tab-myrides .ticket-card .kt-team').first();
    await expect(box.locator('.kt-team-code')).toHaveText('KT-7QX4');
    await expect(box).toContainText('Omar');
    await expect(box).toContainText('Still needed: Run');
  });

  test('My Bookings: the ticket in T100 navy with the race, the bike and the code', async ({ page }) => {
    const mine = { id: 'q1', session_id: T1, session_day: 'Thursday', session_date: '2099-04-16', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'Road', size: 'M', height: 170, status: 'waiting', paid: false, price: 0,
      registered_at: '2099-01-22T10:00:00Z', customer_id: 'c1', tri_race: 't100', race_reg: 'no' };
    await custBoot(page, { 'rpc:my_bookings': [mine], queue_entries: [mine] });
    await page.evaluate(`S._rrLater={q1:true};S._xg=null;renderRaceGate();setCustTab('myrides')`);
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk).toHaveClass(/\bth-t100r\b/);
    await expect(tk.locator('.t1-know')).toContainText('100km Triathlon');
    await expect(tk.locator('.t1-know')).toContainText('2 km swim · 80 km bike · 18 km run');
    await expect(tk.locator('.t1-know')).toContainText('Bike rental prices and payment will be announced later.');
    await expect(tk.locator('.t1-code-v')).toHaveText('MICROMOBILITY15');
    await expect(tk.locator('a.t1-reg-link')).toHaveAttribute('href', REG);
  });

  test('changing to a run on the ticket: the bookings are read again and the bike goes with the race (app16-2)', async ({ page }) => {
    const mine: Record<string, unknown> = { id: 'q1', session_id: T1, session_day: 'Thursday', session_date: '2099-04-16', queue_num: 4, name: 'Sara Haddad',
      phone: '+966500000001', type_preference: 'Road', size: 'M', height: 170, status: 'waiting', paid: false, price: 0,
      registered_at: '2099-01-22T10:00:00Z', customer_id: 'c1', tri_race: 't100', race_reg: 'no' };
    await custBoot(page, { 'rpc:my_bookings': [mine], queue_entries: [mine] });
    await page.route(/\/rest\/v1\/rpc\/customer_set_tri_race\b/, (r) => {
      Object.assign(mine, { tri_race: 'run5k', type_preference: 'None', size: '', height: null }); // the server's half
      return r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: 'true' });
    });
    await page.evaluate(`S._rrLater={q1:true};S._xg=null;renderRaceGate();setCustTab('myrides')`);
    await page.evaluate(`_ktRaceSet('q1','run5k')`);
    await expect.poll(() => page.evaluate(`_qGet('q1').typePreference`)).toBe('None');
  });
});

test.describe('@staff:sessions Saudi Arabia T100', () => {
  test('the session form offers it, and Sessions > T100 race saves the switch, the timer and the prices', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const sent: { key: string; value: unknown }[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/site_content/.test(r.url())) sent.push(...[JSON.parse(r.postData() || '{}')].flat()); });
    await stubSupabase(page, { sessions: [t100, sat], bikes: [], queue_entries: [], site_content: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-t100r').click();
    await expect(page.locator('#tab-sessions .ev-pick.ev-t100r')).toHaveText('Saudi Arabia T100');
    expect(await page.evaluate(`[_nsComm(),_nsSeats(),_nsKind(),_sessIdSuffix('t100r')]`)).toEqual([true, true, 't100r', '-t1']);
    expect(await page.evaluate(`_sessShort(allSessions().find(x=>x.id==='${T1}'))`)).toBe('T100');
    // the tag staff give
    expect(await page.evaluate(`PRO_TAGS.some(p=>p.id==='tag_t100')&&!!TAG_BRANDS.t100`)).toBe(true);
    // the settings pop-up
    await page.evaluate(`S.showAddSession=false;renderSessions()`);
    await page.locator('#tab-sessions .t1-sw-btn').click();
    const box = page.locator('#booking-edit-modal .t1-sw');
    await expect(box).toBeVisible();
    await expect(box.locator('#t1sw-on')).not.toBeChecked();
    await expect(box.locator('#t1sw-save')).toBeEnabled();
    await box.locator('#t1sw-on').check();
    await box.locator('#t1sw-p0').fill('120');
    await box.locator('#t1sw-save').click();
    await page.locator('.btn-primary', { hasText: 'Show it' }).click();
    await expect.poll(() => sent.length).toBe(5); // no 't100.bikes': this database has no such row, so the switch is not offered
    expect(sent.find((x) => x.key === 't100.train')!.value).toEqual(['swim', 'jcc', 'saturday']);
    expect(sent.find((x) => x.key === 't100.countdown')!.value).toBe(false);
    expect(sent.find((x) => x.key === 't100.on')!.value).toBe(true);
    expect(sent.find((x) => x.key === 't100.at')!.value).toBe('2027-04-23T00:00:00+03:00'); // T1_AT: the first race day, Jeddah time
    expect(sent.find((x) => x.key === 't100.prices')!.value).toEqual({ Road: 120 });
    await expect.poll(() => page.evaluate(`[_t1On(),_t1Price('Road')]`)).toEqual([true, 120]);
  });
  // Full review 2026-12-22: a save of a price while the switch is on reopened every closed T100 date, one staff closed by hand too.
  test('saving a price while the switch is on leaves a date staff closed by hand closed; turning it on opens only its own drafts', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const patched: { url: string; body: Record<string, unknown> }[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions/.test(r.url())) patched.push({ url: r.url(), body: JSON.parse(r.postData() || '{}') }); });
    const hand = { ...t100, status: 'closed', draft: false };
    const drafted = { ...t100, id: '2099-04-17-t1', session_date: '2099-04-17', day: 'Friday', status: 'closed', draft: true };
    await stubSupabase(page, { sessions: [hand, drafted, sat], bikes: [], queue_entries: [], site_content: ON });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`_t1PubSet({on:true,at:'2099-04-16T00:00:00+03:00'});setStaffTab('sessions')`);
    await page.locator('#tab-sessions .t1-sw-btn').click();
    const box = page.locator('#booking-edit-modal .t1-sw');
    await expect(box.locator('#t1sw-on')).toBeChecked();
    await box.locator('#t1sw-p0').fill('130');
    await box.locator('#t1sw-save').click();
    await expect.poll(() => page.evaluate(`_t1Price('Road')`)).toBe(130);
    await expect(box).toHaveCount(0);
    expect(patched).toEqual([]);
    // turned on: only the draft the switch made is opened
    await page.locator('#tab-sessions .t1-sw-btn').click();
    await expect(box.locator('#t1sw-save')).toBeEnabled();
    await expect(box.locator('#t1sw-on')).toBeChecked();
    await page.evaluate(`_t1PubSet({on:false,at:'2099-04-16T00:00:00+03:00'})`); // the pop-up holds on, the page off: this save turns it on
    await box.locator('#t1sw-save').click();
    await page.locator('.btn-primary', { hasText: 'Show it' }).click();
    await expect.poll(() => patched.length).toBe(1);
    expect(patched[0].body).toMatchObject({ status: 'open', draft: false });
    expect(decodeURIComponent(patched[0].url)).toContain('2099-04-17-t1');
    expect(decodeURIComponent(patched[0].url)).not.toContain('"' + T1 + '"');
  });
  // Full review 2026-12-25 (app-03#1): once the settings had landed, a failed write of the date was never tried again.
  test('the race date could not be opened: the pop-up stays with no "saved", and Save tries it again', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    let tries = 0;
    await stubSupabase(page, { sessions: [{ ...t100, status: 'closed', draft: true }, sat], bikes: [], queue_entries: [] });
    await page.route(/\/rest\/v1\/sessions/, (r) => {
      if (r.request().method() !== 'PATCH' || ++tries > 1) return r.fallback();
      return r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"message":"down"}' });
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`_t1PubSet({on:false,at:'2099-04-16T00:00:00+03:00'});setStaffTab('sessions')`);
    await page.locator('#tab-sessions .t1-sw-btn').click();
    const box = page.locator('#booking-edit-modal .t1-sw');
    await box.locator('#t1sw-on').check();
    await box.locator('#t1sw-save').click();
    await page.locator('.btn-primary', { hasText: 'Show it' }).click();
    await expect.poll(() => page.evaluate('S._t1Due===true')).toBe(true);
    expect(tries).toBe(1);
    await expect(box.locator('#t1sw-save')).toBeEnabled();
    await box.locator('#t1sw-save').click();
    await expect.poll(() => tries).toBe(2);
    await expect(box).toHaveCount(0);
    expect(await page.evaluate('S._t1Due')).toBe(false);
  });
  test('Race and team is saved by the server\'s own step: a leg taken meanwhile is said and nothing is written beside it (app16-4)', async ({ page }) => {
    let refuse = true;
    const calls: Record<string, unknown>[] = [], upd: unknown[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/queue_entries/.test(r.url())) upd.push(r.postDataJSON()); });
    const b = (id: string, n: number, x: Record<string, unknown>) => ({ id, name: 'Racer ' + id, session_id: T1, session_date: '2099-04-16', status: 'waiting', queue_num: n, paid: false, price: 0,
      type_preference: 'None', registered_at: '2099-01-22T10:00:00Z', tri_race: 't100_relay', ...x });
    await stubSupabase(page, { sessions: [t100, sat], bikes: [], site_content: [],
      queue_entries: [b('m1', 1, { tri_team: 'KT-AB23', tri_legs: 'swim' }), b('m2', 2, {})] });
    await page.route(/\/rest\/v1\/rpc\/staff_tri_save\b/, (r) => {
      calls.push(r.request().postDataJSON() as Record<string, unknown>);
      return r.fulfill({ status: refuse ? 400 : 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(refuse ? { code: 'P0001', message: 'LEG_TAKEN' } : { ok: true, race: 't100_relay', team: 'KT-AB23', legs: 'run', type: 'None', size: '', height: null }) });
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length===2');
    await page.evaluate(`_ktStEdit('m2')`);
    const st = page.locator('#booking-edit-modal .kt-st');
    await st.locator('#kst-team').selectOption('KT-AB23');
    await st.locator('.kt-leg[data-leg="run"]').click();
    await page.evaluate(`_ktStSave()`);
    await expect(page.locator('.toast').last()).toContainText('A teammate already does that leg.');
    await expect(st).toBeVisible();
    refuse = false;
    await page.evaluate(`_ktStSave()`);
    await expect(st).toHaveCount(0);
    expect(calls[1]).toMatchObject({ p_entry_id: 'm2', p_race: 't100_relay', p_team: 'KT-AB23', p_legs: 'run' });
    expect(await page.evaluate(`[_qGet('m2').triTeam,_qGet('m2').triLegs]`)).toEqual(['KT-AB23', 'run']);
    expect(upd).toEqual([]);
  });

  test('Race and team saves every rental height its own check takes, 80 to 230 cm: small children ride too', async ({ page }) => {
    // the range the database function holds, read from its file: the stub refuses outside it as the function does
    const sql = readFileSync('supabase/migrations/20261225200100_bh25_db2.sql', 'utf8');
    const fn = sql.slice(sql.indexOf('create or replace function public.staff_tri_save('), sql.indexOf('revoke all on function public.staff_tri_save('));
    const [lo, hi] = (/p_height between (\d+) and (\d+)/.exec(fn) || []).slice(1).map(Number);
    const sent: unknown[] = [];
    await stubSupabase(page, { sessions: [t100, sat], bikes: [], site_content: [],
      queue_entries: [{ id: 'm1', name: 'Young Racer', session_id: T1, session_date: '2099-04-16', status: 'waiting', queue_num: 1, paid: false, price: 0,
        type_preference: 'Own', registered_at: '2099-01-22T10:00:00Z', tri_race: 'sprint' }] });
    await page.route(/\/rest\/v1\/rpc\/staff_tri_save\b/, (r) => {
      const b = r.request().postDataJSON() as Record<string, unknown>, h = Number(b.p_height), ok = h >= lo && h <= hi;
      sent.push([b.p_type, b.p_height]);
      return r.fulfill({ status: ok ? 200 : 400, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
        body: JSON.stringify(ok ? { ok: true, race: b.p_race, team: null, legs: null, type: b.p_type, size: b.p_size, height: h } : { code: '22023', message: 'BAD_INPUT', details: 'height', hint: null }) });
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length===1');
    const st = page.locator('#booking-edit-modal .kt-st');
    const save = async (type: string, h: number) => {
      await page.evaluate(`_ktStEdit('m1')`);
      await st.locator('#kst-type').selectOption(type);
      await st.locator('#kst-h').fill(String(h));
      await st.locator('#kst-save').click();
    };
    for (const [type, h] of [['Kids', 80], ['Kids', 95], ['Road', 230]] as const) {
      await save(type, h);
      await expect(st).toHaveCount(0); // saved: the dialog closes
      expect(await page.evaluate(`[_qGet('m1').typePreference,_qGet('m1').height]`)).toEqual([type, h]);
    }
    expect(sent).toEqual([['Kids', 80], ['Kids', 95], ['Road', 230]]);
    // outside it the dialog says so itself and asks the database nothing
    await save('Kids', 79);
    await expect(st).toContainText('Enter a height between 80 and 230 cm.');
    expect(sent.length).toBe(3);
  });

  test('a walk-in on the T100 date asks the race, a relay team and legs, and the bike only of someone who rides; Race and team edits them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const ins: Record<string, unknown>[] = [], upd: Record<string, unknown>[] = [];
    page.on('request', (r) => {
      if (!/\/rest\/v1\/queue_entries/.test(r.url())) return;
      if (r.method() === 'POST') ins.push(...[JSON.parse(r.postData() || '{}')].flat());
      if (r.method() === 'PATCH') upd.push(JSON.parse(r.postData() || '{}'));
    });
    await stubSupabase(page, { sessions: [t100, sat], bikes: [], queue_entries: [], site_content: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate(`_noCarbon(allSessions().find(x=>x.id==='${T1}'))`)).toBe(false); // Road Carbon is rented on the race
    await page.evaluate(`S.sfSession='${T1}';showWalkinModal()`);
    const wi = page.locator('#walkin-modal');
    await expect(wi.locator('#wi-kt-race option')).toHaveText(['Not picked', '100km Triathlon', '100km Triathlon Relay', 'Sprint Triathlon', 'Sprint Triathlon Relay', '5 km Run', '1 km Run']);
    await expect(wi.locator('#wi-kt-team')).toHaveCount(0);
    await wi.locator('#wi-name').fill('Relay Racer');
    // no race picked: refused
    await page.evaluate(`saveWalkin()`);
    await expect(wi.locator('#wi-kt-grp')).toContainText('Pick your race.');
    // a run asks no bike
    await wi.locator('#wi-kt-race').selectOption('run5k');
    await expect(wi.locator('#wi-type-grp')).toHaveCount(0);
    await expect(wi.locator('#wi-name')).toHaveValue('Relay Racer');
    // a relay: the team, then the legs; off the bike leg no bike is asked
    await wi.locator('#wi-kt-race').selectOption('t100_relay');
    await expect(wi.locator('#wi-type-grp')).toHaveCount(1);
    await wi.locator('#wi-kt-team').selectOption('__new');
    await wi.locator('#wi-kt-legs [data-leg="swim"]').click();
    await wi.locator('#wi-kt-legs [data-leg="run"]').click();
    await expect(wi.locator('#wi-type-grp')).toHaveCount(0);
    await page.evaluate(`saveWalkin()`);
    await expect.poll(() => ins.length).toBe(1);
    expect(ins[0].tri_race).toBe('t100_relay');
    expect(String(ins[0].tri_team)).toMatch(/^KT-[A-Z2-9]{4}$/);
    expect(ins[0].tri_legs).toBe('swim,run');
    expect(ins[0].type_preference).toBe('None');
    // the second teammate joins that team from Race and team, takes the bike leg and a rental
    const team = String(ins[0].tri_team);
    await page.evaluate(`S.queue=[{id:'m1',name:'Relay Racer',sessionId:'${T1}',status:'waiting',queueNum:1,triRace:'t100_relay',triTeam:'${team}',triLegs:'swim,run',typePreference:'None'},{id:'m2',name:'Bike Mate',sessionId:'${T1}',status:'waiting',queueNum:2,triRace:'t100_relay',typePreference:'None'}];_ktStEdit('m2')`);
    const st = page.locator('#booking-edit-modal .kt-st');
    await st.locator('#kst-team').selectOption(team);
    await st.locator('.kt-leg[data-leg="swim"]').click();
    await page.evaluate(`_ktStSave()`);
    await expect(page.locator('.toast').last()).toContainText('A teammate already does that leg.'); // each leg is done once
    await st.locator('.kt-leg[data-leg="swim"]').click();
    await st.locator('.kt-leg[data-leg="bike"]').click();
    expect(await st.locator('#kst-type option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual(expect.arrayContaining(['Own', 'Road', 'Road Carbon']));
    await st.locator('#kst-type').selectOption('Road');
    await st.locator('#kst-h').fill('175');
    await page.evaluate(`_ktStSave()`);
    await expect.poll(() => upd.length).toBe(1);
    expect(upd[0]).toMatchObject({ tri_race: 't100_relay', tri_team: team, tri_legs: 'bike', type_preference: 'Road', height: 175 });
  });
});
