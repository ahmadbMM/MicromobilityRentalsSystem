import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows, serverHas } from './helpers/supabase';

// Riyadh Marathon Build Up Race - Jeddah (the user, 2026-12-24): the Saudi Sports for All Federation's 10 km race at
// Jeddah Promenade, a date inside MicroMobility Experiences for community members (ride_kind rm10k, id suffix -rm).
// It runs on the runs' machinery with every detail shown, as the Defe run; one step of the flow asks whether the
// runner registered on the race's official page (No shows the way there and the booking still goes on; the pop-up
// asks again on a later visit until Yes); where and when the race bib and the kit are collected is told, on the ticket and
// on the home's booking card too (the user, 2026-12-25); the breakfast spot is held until staff tap Show now (reveal_at
// 'infinity'); finishing it earns the 10K medal. Its drawing is the race's own course, never turned round for Arabic.

const RM = '2099-12-26-rm';
const RACE_URL = 'https://in.njuko.com/riyadh-marathon-build-up-race---jeddah1796654514941?currentPage=select-competition';
const MAP_URL = 'https://maps.app.goo.gl/csxRZ45CaBJQ7X1a9';
const race = (x: Record<string, unknown> = {}) => ({
  id: RM, session_date: '2099-12-26', day: 'Saturday', status: 'open', capacity: 200, created_at: 1,
  event_kind: 'community', ride_kind: 'rm10k', needs_approval: false, hide_queue: true, spots: 200, open_to_all: false,
  paid_ride: false, location: null, meet_url: MAP_URL, meet_name: 'Jeddah Promenade', meet_name_ar: 'بروميناد جدة',
  bike_slots: '{"_time":"05:30 - 06:00"}', breakfast_name: null, breakfast_url: null, reveal_at: 'infinity', ...x,
});
const sat = {
  id: '2099-12-19', session_date: '2099-12-19', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  bike_slots: '{"_time":"06:00 - 06:30"}',
};
const profile = (x: Record<string, unknown> = {}) => [{ id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', phone: '+966500000001', birth_date: '1995-05-05', height: 165, type_preference: 'Any', nationality: 'SA', ...x }];
const contact = [{ emergency_name: 'Nora Haddad', emergency_phone: '+966551234567', emergency_relation: 'sibling' }];
const booked = (x: Record<string, unknown> = {}) => ({
  id: 'q1', session_id: RM, session_day: 'Saturday', session_date: '2099-12-26', queue_num: 4, name: 'Sara Haddad',
  phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 0, run_km: 10,
  registered_at: '2099-12-20T10:00:00Z', customer_id: 'c1', race_reg: null, ...x,
});

async function custBoot(page: Page, fx: Record<string, unknown> = {}, cust: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [race(), sat], queue_entries: [], 'rpc:community_member': true, 'rpc:customer_profile': profile(), 'rpc:customer_emergency': contact, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05', ...cust });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
const card = (page: Page) => page.locator('#tab-register .sess-card.ev-rm10k');
// the date picked, then the runner step
async function openRace(page: Page) {
  await page.evaluate(`selectEvent('community')`);
  await expect(card(page)).toBeVisible();
  await card(page).click();
  await expect.poll(() => page.evaluate('S.selSession')).toBe(RM);
  await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
  await expect(page.locator('#run-next')).toBeVisible();
}
// ... and on to the race registration step
async function toRegStep(page: Page) {
  await openRace(page);
  await expect(page.locator('#run-first')).toHaveValue('Sara');
  await page.locator('#run-next').click();
  await expect(page.locator('#bu-reg-wrap')).toBeVisible();
}

test.describe('@customer:rm10k Riyadh Marathon Build Up Race', () => {
  test('its date sits inside Experiences in the race’s colours, and says nothing of the held breakfast spot', async ({ page }) => {
    await custBoot(page);
    await page.evaluate(`selectEvent('community')`);
    const c = card(page);
    await expect(c).toBeVisible();
    await expect(c).toContainText('Riyadh Marathon Build Up Race');
    await expect(c).toContainText('Gathering 5:30 AM · Start 6 AM');
    await expect(c).toContainText('Community members');
    // the race's drawing as the band across the card's top
    await expect(c.locator('.k-art.sess-band')).toHaveCount(1);
    expect(await c.locator('.k-art.sess-band').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('svg'); // Ten to go: the countdown posts (2026-12-30)
    // held until staff show it: no breakfast line and no "announced at" line
    await expect(c.locator('.sess-card-bf')).toHaveCount(0);
    expect(await page.evaluate(`_revealManual(_sessGet('${RM}'))`)).toBe(true);
    expect(await page.evaluate(`_spotHeld(_sessGet('${RM}'))`)).toBe(false);
    // the Saturday ride beside it keeps its own look
    await expect(page.locator('#tab-register .sess-card.ev-saturday')).toHaveCount(1);
    // the card stays inside the list at a phone's width
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(async () => { // measured again while the page takes its new width
      const [b, w] = await Promise.all([c.boundingBox(), page.locator('#tab-register').boundingBox()]);
      expect(b && w && b.x >= w.x - 0.5 && b.x + b.width <= w.x + w.width + 0.5).toBeTruthy();
    }).toPass({ timeout: 5000 });
  });

  const SURVEY = {
    'rpc:survey_public': { id: 7, title: { en: 'Rider survey 2026', ar: '' }, card: null, pop: null, est_min: null, est_member: 5, est_other: 1, n_member: 12, n_other: 2, closes_at: null, audience: 'all', split: true, popup: false, pop_again_days: 0, pop_when: 'home', card_after: false, accent: null },
    'rpc:customer_survey_mine': { ok: true, id: 7, state: 'new', eligible: true, version: 'member', allow_edit: false, closed: false, pop_n: 0, pop_at: null },
  };
  // where on the home the race is said, beside its own card
  const elsewhere = (page: Page, id = RM) => page.evaluate(`(()=>{const has=s=>[...document.querySelectorAll('#land-events '+s)].length;return {up:has('.hx-d[data-hx-d="${id}"]'),row:has('.hx-x[data-hx="rm10k"]'),fy:has('.feat-card[data-feat="${id}"]')};})()`);

  test('the home: the race has its own large card under the survey and above the T100 countdown; a tap opens its date', async ({ page }) => {
    await custBoot(page, SURVEY);
    await expect(page.locator('#land-events > .svy-land > .svy-card.svy-feat')).toHaveCount(1);
    const hero = page.locator('#land-events > .bu-land > #bu-hero');
    await expect(hero).toBeVisible();
    await expect(hero).toContainText('Riyadh Marathon Build Up Race');
    await expect(hero).toContainText('Community members, 17 and over');
    await expect(hero).toContainText('Jeddah Promenade');
    await expect(hero).toContainText('10 km');
    await expect(hero.locator('.bu-hero-cta')).toHaveText('Book');
    await expect(hero.locator('.sess-card-spots')).toHaveCount(0); // open, with places: nothing to say
    // the order: the survey to answer, the race, the T100 countdown
    expect(await page.evaluate(`(()=>{S._t1Cd=true;renderLandingAvail();const k=[...document.getElementById('land-events').children].map(e=>e.className.split(' ')[0]);const b=k.indexOf('bu-land'),v=k.indexOf('svy-land'),t1=k.indexOf('t1-land');return v>0&&b===v+1&&t1===b+1;})()`)).toBe(true);
    // at a phone's width: inside the page, and no word runs under the round "i"
    await page.setViewportSize({ width: 320, height: 700 });
    const info = page.locator('#land-events > .bu-land > .hx-i');
    const [b, w, i, words] = await Promise.all([hero.boundingBox(), page.locator('#land-events').boundingBox(), info.boundingBox(),
      hero.evaluate((el) => Math.max(...[...el.querySelectorAll('.bu-hero-k,.bu-hero-h,.bu-hero-s,.bu-hero-foot')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right; })))]);
    expect(b && w && b.x >= w.x - 0.5 && b.x + b.width <= w.x + w.width + 0.5).toBeTruthy();
    expect(i && i.width >= 44 && i.height >= 44 && words <= i.x + 0.5).toBeTruthy();
    await hero.click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(RM);
  });

  test('the home says the race once: its card takes the date out of Coming up, Experiences and For you; its "i" opens Details', async ({ page }) => {
    await custBoot(page);
    await expect(page.locator('#bu-hero')).toBeVisible();
    expect(await elsewhere(page)).toEqual({ up: 0, row: 0, fy: 0 });
    await page.locator('#land-events > .bu-land > .hx-i').click();
    await expect(page.locator('#bike-info-modal')).toContainText('Bib and kit collection');
    await expect(page.locator('#bike-info-modal')).toContainText('Official registration page');
    // a second race date is not on the card, so the lists still say it
    const RM2 = '2099-12-30-rm';
    await custBoot(page, { sessions: [race(), race({ id: RM2, session_date: '2099-12-30', day: 'Wednesday' }), sat] });
    await expect(page.locator('#bu-hero')).toHaveAttribute('data-feat', RM);
    expect(await elsewhere(page, RM2)).toEqual({ up: 1, row: 1, fy: 1 });
    expect(await elsewhere(page, RM)).toMatchObject({ up: 0, fy: 0 });
    // the Featured switch off: no card, and the date is back in Coming up and Experiences
    await custBoot(page, { sessions: [race({ bike_slots: '{"_time":"05:30 - 06:00","_feat":0}' }), sat] });
    await expect(page.locator('#land-events .hx-x[data-hx="rm10k"]')).toBeVisible();
    await expect(page.locator('#bu-hero')).toHaveCount(0);
    expect(await elsewhere(page)).toEqual({ up: 1, row: 1, fy: 0 });
  });

  test('the home card never offers Book when nothing can be booked: Booked, Fully booked, not open yet; Waitlist when full', async ({ page }) => {
    const hero = page.locator('#bu-hero'), cta = hero.locator('.bu-hero-cta'), said = hero.locator('.sess-card-spots');
    // read on the race's red: white, never the list's dark green, red or amber
    const white = () => expect(said).toHaveCSS('color', 'rgb(255, 255, 255)');
    await custBoot(page, { queue_entries: [booked()] });
    await expect(hero.locator('[data-held="ok"]')).toHaveText('Booked');
    await white();
    await expect(cta).toHaveCount(0);
    // closed by staff as Full, no waitlist
    await custBoot(page, { sessions: [race({ status: 'closed', bike_slots: '{"_time":"05:30 - 06:00","_fbk":1}' }), sat] });
    await expect(said).toHaveText('Fully booked');
    await white();
    await expect(cta).toHaveCount(0);
    // the booking window has not reached it
    await custBoot(page, { site_content: [{ key: 'booking.window', value: { days: 7, at: null } }] });
    await expect(said).toHaveText(/^Booking opens /);
    await white();
    await expect(cta).toHaveCount(0);
    // full with a waitlist: the button is the waitlist's, said once
    await custBoot(page, { sessions: [race({ status: 'full' }), sat] });
    await expect(cta).toHaveText('Waitlist');
    await expect(said).toHaveCount(0);
    // a member already waiting on it: their place, and no button
    await custBoot(page, { sessions: [race({ status: 'full' }), sat], queue_entries: [booked({ status: 'waitlist' })] });
    await expect(hero.locator('[data-held="wl"]')).toHaveText('On the waitlist');
    await white();
    await expect(cta).toHaveCount(0);
    // staff's Few spots left, beside Book
    await custBoot(page, { sessions: [race({ bike_slots: '{"_time":"05:30 - 06:00","_few":1}' }), sat] });
    await expect(cta).toHaveText('Book');
    await expect(said).toHaveText('Few spots left');
    await white();
    // closed outright: no card
    await custBoot(page, { sessions: [race({ status: 'closed' }), sat] });
    await expect(page.locator('#land-events .hx')).toBeVisible();
    await page.waitForFunction(`_infoMember()===true`); // the membership answer is in
    await expect(hero).toHaveCount(0);
  });

  test('the home card is the members’: nobody else is shown the race', async ({ page }) => {
    await custBoot(page, { 'rpc:community_member': false });
    await expect(page.locator('#osd-hero')).toBeVisible();
    await expect(page.locator('#bu-hero')).toHaveCount(0);
    expect(await elsewhere(page)).toEqual({ up: 0, row: 0, fy: 0 });
  });

  test('the runner step: 10 km, where the bib and the kit are collected, every detail filled in', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-20T12:00:00+03:00') });
    await custBoot(page);
    await openRace(page);
    // the race's look from the runner step on
    await expect(page.locator('body')).toHaveClass(/\bbu-skin\b/);
    await expect(page.locator('#tab-register .bu-flow-head')).toContainText('Riyadh Marathon Build Up Race');
    const when = page.locator('#tab-register .defe-when.bu-when');
    await expect(when.locator('.bu-bib-k')).toHaveText('Bib and kit collection');
    await expect(when.locator('.bu-bib-l')).toHaveText(['Fri 25 Dec · 2–10 PM', 'Race Village, Jeddah Promenade']);
    await expect(when.locator('a')).toHaveAttribute('href', MAP_URL);
    await expect(when).toContainText('Jeddah Promenade · Sat 26 Dec · waves from 6:00 to 6:40 AM');
    // one distance, no choice
    await expect(page.locator('#run-km-wrap')).toHaveCount(0);
    await expect(page.locator('#tab-register .run-km-chip.bu-km')).toHaveText('10 km');
    // everything the account holds, filled in
    await expect(page.locator('#run-first')).toHaveValue('Sara');
    await expect(page.locator('#run-last')).toHaveValue('Haddad');
    await expect(page.locator('#run-email')).toHaveValue('sara@example.com');
    await expect(page.locator('#run-dob')).toHaveValue('1995-05-05');
    await expect(page.locator('.run-em-card')).toContainText('Nora Haddad');
    // five steps: date, runner details, race registration, review
    expect(await page.evaluate(`_regSteps(_sessGet('${RM}')).join()`)).toBe('1,2,2.4,3');
  });

  test('the race registration step: No shows the way to the race’s page and the booking still goes on; the answer is saved', async ({ page }) => {
    const sent: { u: string; b: Record<string, unknown> }[] = [];
    page.on('request', (r) => { const m = /rpc\/(customer_set_race_reg)/.exec(r.url()); if (m) sent.push({ u: m[1], b: r.postDataJSON() }); });
    await custBoot(page, { 'rpc:customer_set_race_reg': true });
    const rows = await captureBookingRows(page);
    await toRegStep(page);
    await expect(page.locator('#reg-h')).toHaveText('Have you registered for the race on its official page?');
    await expect(page.locator('#tab-register .cu-step-lbl')).toHaveText('Race registration');
    const box = page.locator('#bu-reg-wrap');
    await expect(box.locator('.defe-reg-link')).toHaveCount(0);
    // Continue waits for an answer
    await page.locator('#bu-next').click();
    await expect(page.locator('#tab-register')).toContainText('Answer Yes or No to continue.');
    await expect(page.locator('#reg-waiver-cb')).toHaveCount(0);
    // No: the way to the race's own page, in a new tab
    await box.getByRole('button', { name: 'No' }).click();
    const link = page.locator('#bu-reg-wrap .defe-reg-link');
    await expect(link).toHaveText('Register for the race');
    await expect(link).toHaveAttribute('href', RACE_URL);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(page.locator('#bu-reg-wrap')).toContainText('Register on the official page to take part in the race. It is free.');
    // ... and the booking goes on
    await page.locator('#bu-next').click();
    await expect(page.locator('#reg-waiver-cb')).toBeVisible();
    // Back from the review lands on the question again, the answer kept
    await page.locator('#tab-register .mm-reg-foot .btn-secondary').click();
    await expect(page.locator('#bu-reg-wrap').getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#bu-next').click();
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ session_id: RM, type_preference: 'None', price: 0 });
    // the answer goes on the new place
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].b).toMatchObject({ p_id: 'c1', p_answer: 'no' });
    // booked: no pop-up on this visit (the step showed the way); the ticket keeps the way there and Change
    await expect(page.locator('#tab-register .ticket-card')).toContainText('Runner number');
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    await expect(page.locator('#tab-register .defe-reg.bu-reg .defe-reg-link')).toHaveAttribute('href', RACE_URL);
    // Change opens the pop-up in the race's words; Yes saves and closes it
    await page.locator('#tab-register .defe-reg.bu-reg').getByRole('button', { name: 'Change' }).click();
    const q = page.locator('#race-gate .rr-box.bu-gate');
    await expect(q.locator('#rr-title')).toHaveText('Have you registered for the race on its official page?');
    await q.getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    await expect(page.locator('#tab-register .defe-reg-done.bu-reg')).toContainText('You told us you registered for the race on its official page.');
    expect(sent.map((x) => x.b.p_answer)).toEqual(['no', 'yes']);
  });

  test('Yes on the step books with no pop-up and the ticket says so', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (/rpc\/customer_set_race_reg/.test(r.url())) sent.push(r.postDataJSON()); });
    await custBoot(page, { 'rpc:customer_set_race_reg': true });
    const rows = await captureBookingRows(page);
    await toRegStep(page);
    await page.locator('#bu-reg-wrap').getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('#bu-reg-wrap .defe-reg-link')).toHaveCount(0);
    await page.locator('#bu-next').click();
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_answer: 'yes' });
    await expect(page.locator('#tab-register .defe-reg-done.bu-reg')).toBeVisible();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    // the next booking starts with no answer
    expect(await page.evaluate('S.regRaceReg')).toBeNull();
  });

  test('a place whose answer is No, or none, is asked in the pop-up on a later visit until Yes', async ({ page }) => {
    await custBoot(page, { 'rpc:my_bookings': [booked({ race_reg: 'no' })], queue_entries: [booked({ race_reg: 'no' })], 'rpc:customer_set_race_reg': true });
    await page.evaluate(`setCustTab('myrides')`);
    const q = page.locator('#race-gate .rr-box.bu-gate');
    await expect(q.locator('#rr-title')).toHaveText('Have you registered for the race on its official page?');
    await expect(q.locator('#rr-sub')).toContainText('The race itself is entered on its official registration page.');
    await expect(q.locator('.defe-reg-link')).toHaveAttribute('href', RACE_URL);
    await page.keyboard.press('Escape');
    await expect(q).toBeVisible();
    // the ticket carries where and when the bib and the kit are collected
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.defe-when.bu-when')).toContainText('Bib and kit collection');
    await expect(tk.locator('.defe-when.bu-when')).toContainText('Race Village, Jeddah Promenade');
    await expect(tk).toContainText('Runner number');
    await q.getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
  });

  test('under 17 on race day is told so before the flow opens', async ({ page }) => {
    await custBoot(page, { 'rpc:customer_profile': profile({ birth_date: '2083-12-27' }) }, { birth_date: '2083-12-27' });
    await page.evaluate(`selectEvent('community')`);
    await card(page).click();
    const m = page.locator('#confirm-modal .confirm-box');
    await expect(m.locator('#run-age-title')).toHaveText('For runners 17 and over');
    await expect(m).toContainText('Riyadh Marathon Build Up Race');
    await expect(m).toContainText('under 17');
    expect(await page.evaluate('S.selSession')).not.toBe(RM);
    // 17 on the day itself runs
    expect(await page.evaluate(`_buUnderAge({birth_date:'2082-12-26'},_sessGet('${RM}'))`)).toBe(false);
    expect(await page.evaluate(`_buUnderAge({birth_date:'2082-12-27'},_sessGet('${RM}'))`)).toBe(true);
  });

  // the race on its real day, read the evening before: "in the build up race booking card add bib collection point and time"
  // (the user, 2026-12-25)
  const REAL = '2026-12-26-rm';
  const realRace = () => race({ id: REAL, session_date: '2026-12-26' });
  const realPlace = (x: Record<string, unknown> = {}) => booked({ session_id: REAL, session_date: '2026-12-26', registered_at: '2026-12-24T20:10:00Z', race_reg: 'yes', ...x });
  async function realBoot(page: Page, at: string, place: Record<string, unknown> | null = realPlace()) {
    await page.clock.install({ time: new Date(at) });
    await custBoot(page, { sessions: [realRace()], queue_entries: place ? [place] : [], 'rpc:my_bookings': place ? [place] : [] });
  }

  test('the booking card says where and when the bib is collected: the ticket, and the home’s until it closes', async ({ page }) => {
    await realBoot(page, '2026-12-25T07:00:00+03:00');
    // the home's booking card: one button, so words alone
    const today = page.locator('#land-events .land-today'), bib = today.locator('.land-today-bib');
    await expect(bib.locator('.bu-bib-k')).toHaveText('Bib and kit collection');
    await expect(bib.locator('.bu-bib-l')).toHaveText(['Today · Fri 25 Dec · 2–10 PM', 'Race Village, Jeddah Promenade']);
    await expect(today.locator('a')).toHaveCount(0);
    // the ticket: the same, with the map
    await page.evaluate(`setCustTab('myrides')`);
    const when = page.locator('#tab-myrides .ticket-card .defe-when.bu-when');
    await expect(when.locator('.bu-bib-k')).toHaveText('Bib and kit collection');
    await expect(when.locator('.bu-bib-l')).toHaveText(['Today · Fri 25 Dec · 2–10 PM', 'Race Village, Jeddah Promenade']);
    const map = when.locator('a.bu-bib-map');
    await expect(map).toHaveAttribute('href', MAP_URL);
    await expect(map).toHaveAttribute('target', '_blank');
    // at a phone's width: Map a full tap beside the label, the two lines under it, nothing cut
    await page.setViewportSize({ width: 320, height: 700 });
    const [m, k, l, box] = await Promise.all([map.boundingBox(), when.locator('.bu-bib-k').boundingBox(), when.locator('.bu-bib-l').first().boundingBox(), when.boundingBox()]);
    expect(m && m.height >= 44 && m.width >= 44).toBeTruthy();
    expect(m && k && l && box && k.x + k.width <= m.x + 0.5 && l.y >= m.y + m.height - 0.5 && m.x + m.width <= box.x + box.width + 0.5).toBeTruthy();
    // staff's Booking card is a picture: the same words, nothing to press
    const pic = await page.evaluate(`renderBookingTicket(getQueue().filter(e=>e.sessionId==='${REAL}'),{card:true,hideActions:true})`);
    expect(pic).toContain('Race Village, Jeddah Promenade');
    expect(pic).not.toContain('bu-bib-map');
    // closed at 10 PM: the home left open says it no longer, nor does one drawn again; the ticket still does
    await page.evaluate('goLanding()');
    await expect(bib).toHaveCount(1);
    await page.clock.setFixedTime(new Date('2026-12-25T22:00:00+03:00'));
    await page.evaluate('_cdTick()');
    await expect(bib).toHaveCount(0);
    await page.evaluate('goLanding()');
    await expect(today).toBeVisible();
    await expect(bib).toHaveCount(0);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(when.locator('.bu-bib-l').first()).toHaveText('Today · Fri 25 Dec · 2–10 PM');
  });

  test('the bib’s place, date and hours are three parts, with a label, in every language', async ({ page }) => {
    await custBoot(page);
    const now = () => page.evaluate(`({k:t('buKitLabel'),v:t('buKitTxt')})`) as Promise<{ k: string; v: string }>;
    const said: Record<string, { k: string; v: string }> = { en: await now() };
    await page.evaluate(`setLang('ar')`); // Arabic comes in its own pack
    await expect.poll(async () => (await now()).k).toBe('استلام رقم السباق والعُدّة');
    said.ar = await now();
    for (const l of ['fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      const p = JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8'));
      said[l] = { k: p.buKitLabel, v: p.buKitTxt };
    }
    for (const [l, { k, v }] of Object.entries(said)) {
      expect(k && k.trim(), l).toBeTruthy();
      const parts = v.split(' · ');
      expect(parts.length, `${l}: ${v}`).toBe(3);
      expect(parts[1], l).toContain('25');
      expect(parts[2], l).toMatch(/\d/);
    }
  });

  test('the race’s drawing is its own course, whole, and never turned round for Arabic', async ({ page }) => {
    // the organiser's map as one line, in steps of 7.4 m: the race's 10.3 km less the 1.8 km home by the street it came down
    const css = readFileSync('styles.css', 'utf8');
    const svg = decodeURIComponent(/--rt-rmb-n:url\("data:image\/svg\+xml,([^"]*)"\)/.exec(css)![1]);
    const [vx, vy, vw, vh] = /viewBox='([^']*)'/.exec(svg)![1].split(' ').map(Number);
    const n = /<path d='M([^']*)'/.exec(svg)![1].match(/-?\d+/g)!.map(Number);
    const pts = [[n[0], n[1]]];
    for (let i = 2; i < n.length; i += 2) pts.push([pts[pts.length - 1][0] + n[i], pts[pts.length - 1][1] + n[i + 1]]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    expect(Math.min(...xs) - vx >= 5.5 && Math.min(...ys) - vy >= 5.5 && vx + vw - Math.max(...xs) >= 5.5 && vy + vh - Math.max(...ys) >= 5.5).toBe(true); // the stroke is never cut
    const km = pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) * 4 * 1.862 / 1000;
    expect(Math.abs(km - 8.5), `${km} km`).toBeLessThan(0.3);
    // the same line on the home's card and the flow, in both directions
    const route = (sel: string) => page.locator(sel).first().evaluate((el) => ({ line: getComputedStyle(el, '::after').backgroundImage.includes('M76 138l-2 54'), turned: getComputedStyle(el).transform }));
    for (const lang of ['en', 'ar']) {
      await custBoot(page);
      await page.evaluate(`setLang('${lang}')`);
      await expect(page.locator('#bu-hero')).toBeVisible();
      expect(await route('#bu-hero > .k-art'), lang).toEqual({ line: true, turned: 'none' });
      await openRace(page);
      await expect.poll(() => route('#tab-register .bu-flow-head > .k-art'), { message: lang }).toEqual({ line: true, turned: 'none' });
      await page.locator('#tab-register .mm-reg-foot .btn-secondary').click(); // back to the dates
      await expect(card(page)).toBeVisible();
      expect((await route('#tab-register .sess-card.ev-rm10k > .k-art.sess-band')).line, lang).toBe(false); // the list's card wears the countdown posts (2026-12-30)
    }
  });

  test('Details: 10 km, the bib and the kit, the way to register, and no breakfast spot while it is held', async ({ page }) => {
    await custBoot(page);
    const facts = () => page.evaluate(`_infoFacts(_sessGet('${RM}')).map(r=>r[0]+': '+String(r[1]).replace(/<br>/g,' / ').replace(/<[^>]+>/g,'')).join(' | ')`);
    const held = await facts();
    expect(held).toContain('Distance: 10 km');
    expect(held).toContain('Bib and kit collection: Race Village, Jeddah Promenade / Fri 25 Dec · 2–10 PM');
    expect(held).toContain('/ Gathering 5:30 AM · Start 6 AM');
    expect(held).toContain('Race registration: Official registration page');
    expect(held).toContain('Community members, 17 and over');
    expect(held).not.toContain('Eataly');
    expect(held).not.toContain('Breakfast');
    // a staff device reads the table whole: the rider's page on it still says nothing while the stop is held
    await page.evaluate(`S.sessions=S.sessions.map(s=>s.id==='${RM}'?{...s,breakfast_name:'Eataly - Jeddah Vibes'}:s)`);
    expect(await page.evaluate(`_bfAt(_sessGet('${RM}'))`)).toBe('');
    // shown: the row comes with the stop and no time
    await page.evaluate(`S.sessions=S.sessions.map(s=>s.id==='${RM}'?{...s,reveal_at:null}:s)`);
    expect(await page.evaluate(`_bfAt(_sessGet('${RM}'))`)).toBe('Breakfast at Eataly - Jeddah Vibes');
    expect(await facts()).toContain('Breakfast at Eataly - Jeddah Vibes');
  });

  test('the finisher’s badge: the 10K medal, once the run is finished', async ({ page }) => {
    await custBoot(page);
    const got = (st: string, sid: string) => page.evaluate(([s, id]) => {
      const e = [{ id: 'x', sessionId: id, sessionDate: '2099-12-26', status: s, paid: false, price: 0, customerId: 'c1', queueNum: 3 }];
      return (window as unknown as { _mrBadges: (a: unknown[], b: unknown[]) => { s: string; on: boolean; hide?: boolean }[] })._mrBadges(e, s === 'done' ? e : [])
        .filter((b) => b.s === 'rm_buildup').map((b) => ({ on: b.on, hide: !!b.hide }));
    }, [st, sid]);
    expect(await got('active', RM)).toEqual([{ on: false, hide: true }]);
    expect(await got('done', RM)).toEqual([{ on: true, hide: true }]);
    // a past race no longer in the device's list of sessions is told by its id
    expect(await got('done', '2098-12-26-rm')).toEqual([{ on: true, hide: true }]);
    const medal = await page.evaluate(`_bdgMedal('rm10k','orange')`);
    expect(medal).toContain('bdg-race');
    expect(medal).toContain('>10K<');
    // the finisher stamp (the user's pick, 2026-12-25): the race's name round the ring, no ribbon, its own path id each time
    expect(medal).toContain('bdg-stamp');
    expect(medal).toContain('RIYADH MARATHON BUILD UP RACE');
    expect(medal).toContain('>FINISHER<');
    expect(medal).not.toContain('linearGradient');
    const ids = await page.evaluate(`[_bdgMedal('rm10k','orange'),_bdgMedal('rm10k','orange')].map(s=>(s.match(/textPath href="#([^"]+)"/)||[])[1])`) as string[];
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
    expect(await page.evaluate(`t('bdgRmBuildup')+' / '+t('bdgRmBuildupD')`)).toBe('Build Up 10K / Finish the Riyadh Marathon Build Up Race.');
  });

  test('Arabic says the race, the step and the bib and kit in its own words', async ({ page }) => {
    await custBoot(page);
    await page.evaluate(`setLang('ar')`);
    await expect.poll(() => page.evaluate(`t('evBuName')`)).toBe('السباق التحضيري لماراثون الرياض');
    expect(await page.evaluate(`t('buRegQ')`)).toBe('هل سجّلت في السباق عبر صفحته الرسمية؟');
    expect(await page.evaluate(`t('buKitLabel')`)).toBe('استلام رقم السباق والعُدّة');
    expect(await page.evaluate(`t('buKitTxt')`)).toContain('قرية السباق، بروميناد جدة');
    expect(await page.evaluate(`_venueName(_sessGet('${RM}'))`)).toBe('بروميناد جدة');
  });
});

test.describe('@staff:sessions Riyadh Marathon Build Up Race', () => {
  function writes(page: Page, method: string) {
    const out: Record<string, unknown>[] = [];
    page.on('request', (r) => {
      if (r.method() !== method || !/\/rest\/v1\/sessions(\?|$)/.test(r.url())) return;
      try { const b = r.postDataJSON(); (Array.isArray(b) ? b : [b]).forEach((x: Record<string, unknown>) => out.push(x)); } catch { /* not JSON */ }
    });
    return out;
  }
  async function staff(page: Page, sessions: unknown[], fx: Record<string, unknown> = {}) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [], ...fx });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
  }
  const heldRace = () => race({ location: 'Jeddah Promenade', breakfast_name: 'Eataly - Jeddah Vibes', breakfast_url: 'https://maps.example/eataly' });

  test('the new-session form makes the race: members only, first come first served, 200 places, meet 5:30', async ({ page }) => {
    await staff(page, []);
    const rows = writes(page, 'POST');
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;S._nsTplId=null;renderSessions()`);
    await page.locator('#sess-add-form').getByRole('button', { name: 'Riyadh Marathon Build Up Race' }).click();
    await expect(page.locator('#ns-start')).toHaveValue('05:30');
    await expect(page.locator('#ns-end')).toHaveValue('06:00');
    await expect(page.locator('#ns-spots')).toHaveValue('200');
    await expect(page.locator('#ns-reveal')).toBeVisible(); // it has a breakfast spot, as the Saturday ride
    await page.locator('#ns-date').fill('2099-12-26');
    await page.locator('#ns-reveal-man').click();
    await expect(page.locator('#ns-reveal-note')).toHaveText('Breakfast spot hidden until staff show it');
    await expect(page.locator('#ns-reveal')).toBeDisabled();
    await page.getByRole('button', { name: 'Create session' }).click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ id: RM, ride_kind: 'rm10k', event_kind: 'community', open_to_all: false, needs_approval: false,
      location: 'Jeddah Promenade', meet_url: MAP_URL, spots: 200, reveal_at: 'infinity' });
    expect(JSON.parse(String(rows[0].bike_slots))._time).toBe('05:30 - 06:00');
  });

  test('held until staff show it: the detail says so, Show now tells riders, and an edit leaves the hold alone', async ({ page }) => {
    await staff(page, [heldRace()]);
    const patches = writes(page, 'PATCH');
    await page.evaluate(`setStaffTab('sessions');S.selSessionId='${RM}';renderSessions()`);
    expect(await page.evaluate(`_revealStaffHtml(_sessGet('${RM}'),'sess-lc-rv')`)).toContain('Breakfast spot hidden until staff show it');
    expect(await page.evaluate(`_revealStaffHtml(_sessGet('${RM}'),'sess-lc-rv')`)).not.toContain('<button');
    // the editor opens with the hold on and saving something else does not touch it
    await page.evaluate(`startEditSession('${RM}')`);
    await expect(page.locator('#es-reveal-man')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#es-reveal')).toBeDisabled();
    await expect(page.locator('#es-reveal-note')).toHaveText('Breakfast spot hidden until staff show it');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('#es-reveal')).toHaveCount(0);
    expect(patches.filter((p) => 'reveal_at' in p)).toEqual([]);
    // Show now, asked once
    patches.length = 0;
    await page.evaluate(`_revealShowNow('${RM}')`);
    const dlg = page.locator('#confirm-modal .confirm-box');
    await expect(dlg).toContainText('Show the breakfast spot to riders now?');
    await expect(dlg).toContainText('Eataly - Jeddah Vibes');
    await dlg.getByRole('button', { name: 'Show now' }).click();
    await expect.poll(() => patches.filter((p) => 'reveal_at' in p).length).toBe(1);
    expect(patches.find((p) => 'reveal_at' in p)).toMatchObject({ reveal_at: null });
    await expect.poll(() => page.evaluate(`_revealManual(_sessGet('${RM}'))`)).toBe(false);
  });

  test('the editor can hold a shown stop again, and a typed time takes the hold’s place', async ({ page }) => {
    await staff(page, [heldRace()]);
    const patches = writes(page, 'PATCH');
    await serverHas(page, 'sessions', [{ ...heldRace(), reveal_at: null }]);
    await page.evaluate(`S.sessions=S.sessions.map(s=>({...s,reveal_at:null}));setStaffTab('sessions');startEditSession('${RM}')`);
    await expect(page.locator('#es-reveal-man')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#es-reveal-man').click();
    await expect(page.locator('#es-reveal-man')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect.poll(() => patches.filter((p) => 'reveal_at' in p).length).toBe(1);
    expect(patches.find((p) => 'reveal_at' in p)).toMatchObject({ reveal_at: 'infinity' });
    await expect(page.locator('#es-reveal')).toHaveCount(0);
    // held, then a time instead: Show now in the editor takes the hold off, a time is typed
    patches.length = 0;
    await serverHas(page, 'sessions', [heldRace()]);
    await page.evaluate(`S.sessions=S.sessions.map(s=>({...s,reveal_at:'infinity'}));startEditSession('${RM}')`);
    await page.locator('#es-reveal-clr').click();
    await expect(page.locator('#es-reveal-man')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#es-reveal')).toBeEnabled();
    await page.locator('#es-reveal').fill('2099-12-26T08:15');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect.poll(() => patches.filter((p) => 'reveal_at' in p).length).toBe(1);
    expect(patches.find((p) => 'reveal_at' in p)).toMatchObject({ reveal_at: '2099-12-26T05:15:00.000Z' });
  });

  test('Bookings shows each runner’s 10 km and whether they registered on the race’s page', async ({ page }) => {
    const row = (id: string, rr: string | null) => booked({ id, queue_num: Number(id.slice(1)), name: 'Runner ' + id, phone: '055000000' + id.slice(1), customer_id: 'c' + id, race_reg: rr });
    await staff(page, [heldRace(), sat], { queue_entries: [row('r1', 'yes'), row('r2', 'no'), row('r3', null)] });
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${RM}';renderStaffQueue()`);
    const tq = page.locator('#tab-queue');
    await expect(tq.locator('.queue-table tbody .rr-chip')).toHaveText(['Registered', 'Not registered']);
    await expect(tq.locator('.queue-table tbody .run-km-chip').first()).toHaveText('10 km');
  });

  test('the announcement names the bib and kit collection and the race’s own page, after the booking link', async ({ page }) => {
    await staff(page, [heldRace()]);
    await page.evaluate(`_annDef('wk_head','en')`); // the built-in texts come with the announce part
    await expect.poll(() => page.evaluate(`String(_annDef('ann_rm10k','en'))`)).toContain('Race Village, Jeddah Promenade');
    const [en, ar] = await page.evaluate(`['en','ar'].map(l=>String(_annDef('ann_rm10k',l)))`) as string[];
    expect(en).toContain('*Bib and race kit collection*\nRace Village, Jeddah Promenade\nFriday 25 December, 2 PM to 10 PM');
    expect(ar).toContain('*استلام رقم السباق والعُدّة*\nقرية السباق، بروميناد جدة\nالجمعة 25 ديسمبر، من 2 م إلى 10 م');
    // the first link of a message is the booking link; the race's own page comes after it
    for (const v of [en, ar]) {
      expect(v).toContain(RACE_URL);
      expect(v.indexOf('{booking_link}')).toBeGreaterThan(-1);
      expect(v.indexOf('{booking_link}')).toBeLessThan(v.indexOf(RACE_URL));
      expect(v.indexOf(RACE_URL)).toBeLessThan(v.indexOf('{place_link}'));
    }
    expect(await page.evaluate(`String(_annDef('wk_rm10k','en'))`)).toContain('10 km');
  });
});
