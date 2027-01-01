import { test, expect, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { stubSupabase, loginCustomer, waitForSb, rateGateOn } from './helpers/supabase';

// The rider parts (UX round of 2026-12-08, "the first visit is heavy and getting heavier"): each one-off event's
// booking step, ticket block and skin, the privacy notice's text and the page an applicant's link opens are cut out of
// app.js and app.css by the build (RIDER_PARTS in scripts/split-staff.mjs) into rider-parts/, fetched the first time the page needs one.
// The rest of the suite asks for every part before the boot goes on (window.__riderPartsNow, tests/helpers/
// supabase.ts); here they arrive the way they do on a rider's phone.

const BD = '2099-11-05-bd';
const blood = {
  id: BD, session_date: '2099-11-05', day: 'Thursday', status: 'open', capacity: 500, created_at: 1,
  event_kind: 'community', ride_kind: 'blood', needs_approval: false, hide_queue: true, spots: 500, open_to_all: true,
  paid_ride: false, location: 'JCC', meet_url: 'https://maps.app.goo.gl/U77D5RvQPagN8Yke8', bike_slots: '{"_time":"17:00 - 23:00"}',
};
const custFx = () => ({
  sessions: [blood], queue_entries: [],
  'rpc:customer_profile': [{ id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', phone: '+966500000001', birth_date: '1995-05-05', height: 165, type_preference: 'Any', nationality: 'Saudi Arabia' }],
  'rpc:customer_blood_type': 'O+', 'rpc:customer_emergency': [{ emergency_name: 'Nora Haddad', emergency_phone: '+966551234567', emergency_relation: 'sibling' }], 'rpc:customer_blood_rewards': [],
});
// The way a real phone gets them: on demand. Registered before the stubs, whose own script leaves a set value alone.
async function onDemand(page: Page) {
  await page.addInitScript(() => { (window as unknown as { __riderPartsNow?: boolean }).__riderPartsNow = false; });
  const asked: string[] = [];
  page.on('request', (r) => { const p = new URL(r.url()).pathname; if (p.startsWith('/rider-parts/')) asked.push(p); });
  return asked;
}
const read = (f: string) => readFileSync(f, 'utf8');

test.describe('@customer:parts the rider parts', () => {
  test('the build cut the events and the privacy notice out of app.js, and named every part in the worker and the page', () => {
    const app = read('app.js'), sw = read('service-worker.js');
    const v = JSON.parse(/RIDER_PARTS_V=(\{[^}]*\})/.exec(app)![1]) as Record<string, [string, string]>;
    expect(Object.keys(v).sort()).toEqual(['alula', 'appfix', 'arrive', 'attend', 'badges', 'blood', 'company', 'goal', 'info', 'ktbus', 'ktri', 'locked', 'mates', 'mcard', 'more', 'place', 'pops', 'privacy', 'qrbig', 'race', 'rain', 'ride', 'riders', 'runher', 'selfci', 'signin', 'snd', 'volun', 'waits', 'wide']);
    const files = readdirSync('rider-parts').sort();
    const named = Object.entries(v).flatMap(([n, [js, css]]) => [js ? `${n}.js` : '', css ? `${n}.css` : '']).filter(Boolean).sort();
    expect(files).toEqual(named);
    // every part rides in the worker's shell under the hash app.js asks for it by, so it opens with no signal
    for (const [n, [js, css]] of Object.entries(v)) {
      if (js) expect(sw, n).toContain(`"./rider-parts/${n}.js?v=${js}"`);
      if (css) expect(sw, n).toContain(`"./rider-parts/${n}.css?v=${css}"`);
    }
    // the text and the steps are in the parts, not in the core; the core keeps a stand-in
    expect(app).not.toContain('PRIVACY_NOTICE={');
    expect(read('rider-parts/privacy.js')).toContain('PRIVACY_NOTICE={');
    expect(app).toMatch(/function _bldPanelHtml\(\.\.\.\w+\)\{return _rpGo\("_bldPanelHtml","blood",\w+,1\)\}/);
    expect(read('rider-parts/blood.js')).toMatch(/function _bldPanelHtml\(/);
    expect(read('rider-parts/race.js')).toMatch(/function _vlPanelHtml\(/);
    expect(read('rider-parts/ktbus.js')).toMatch(/async function _ktbBook\(/);
    // a skin's rules left app.css with it; styles.css, which a staff device loads, keeps them
    expect(read('app.css')).not.toContain('body.bld-skin');
    expect(read('rider-parts/blood.css')).toContain('body.bld-skin');
    expect(read('rider-parts/snd.css')).toContain('body.snd96');
    expect(read('styles.css')).toContain('body.bld-skin');
    // a part's own English rides with it
    expect(read('rider-parts/race.js')).toMatch(/^Object\.assign\(LANG\.en,\{/);
  });

  test('a first visit fetches no part; the privacy notice brings its own, once', async ({ page }) => {
    const asked = await onDemand(page);
    await stubSupabase(page, { sessions: [] });
    await page.goto('/');
    await waitForSb(page);
    expect(asked).toEqual([]);
    expect(await page.evaluate(() => typeof (window as unknown as Record<string, unknown>).PRIVACY_NOTICE)).toBe('undefined');
    await page.evaluate(() => { (window as unknown as Record<string, () => void>).showPrivacyNotice(); });
    await expect(page.locator('#privacy-backdrop .pv-box .pv-h').first()).toBeVisible();
    await expect(page.locator('#privacy-backdrop .pv-x')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#privacy-backdrop')).toHaveCount(0);
    await page.evaluate(() => { (window as unknown as Record<string, () => void>).showPrivacyNotice(); });
    await expect(page.locator('#privacy-backdrop .pv-box')).toBeVisible();
    expect(asked).toEqual(['/rider-parts/privacy.js']);
  });

  test("an event's flow fetches its part and skin when its card is opened, and the step is drawn when they land", async ({ page }) => {
    const asked = await onDemand(page);
    await stubSupabase(page, custFx());
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rider-parts/blood.js*', async (route) => { await held; await route.continue(); });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate('goLanding()');
    // the card is the core's: it shows with no part
    await expect(page.locator('.bld-card')).toBeVisible();
    const mine = () => asked.filter((x) => !/\/(riders|locked|info|badges|place)\.(js|css)$/.test(x)).sort(); // Home's own card and the steps' rows fetch theirs, and the pop-ups likely next come when the page is quiet
    expect(mine()).toEqual([]);
    await page.locator('.bld-card').click();
    await expect(page.locator('body')).toHaveClass(/bld-skin/);
    await expect.poll(() => mine()).toEqual(['/rider-parts/blood.css', '/rider-parts/blood.js']);
    // the code is still on its way: the flow's own head is not drawn yet, and nothing has thrown
    await expect(page.locator('#tab-register .bld-head')).toHaveCount(0);
    await expect(page.locator('#tab-register .mm-reg-foot .btn-primary')).toBeVisible();
    release();
    await expect(page.locator('#tab-register .bld-head .bld-plate img')).toBeVisible();
    // the skin's rules apply (the stylesheet is the part's, not app.css's)
    await expect.poll(() => page.evaluate(() => [...document.styleSheets].some((s) => /\/rider-parts\/blood\.css/.test(s.href || '')))).toBe(true);
    // Next is the part's own function behind a stand-in: it runs, and the donor step is drawn
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect(page.locator('#bld-next')).toBeVisible();
    expect(asked.filter((p) => p === '/rider-parts/blood.js').length).toBe(1);
    expect(asked.some((p) => /race|ktri|ktbus|privacy/.test(p))).toBe(false);
  });

  // Details and a badge's pop-up (2026-12-25): cold code out of app.js, on the phone before the tap that needs them.
  const NIGHT = '2099-11-06';
  const night = { id: NIGHT, session_date: NIGHT, day: 'Friday', status: 'open', capacity: 40, spots: 40, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":40}' };
  const GIVEN = { slug: 'spirit', icon: 'heart', color: 'red', name: 'Race Spirit', system: true, at: new Date(Date.now() - 36e5).toISOString() };
  async function home(page: Page, fx: Record<string, unknown> = {}) {
    await stubSupabase(page, { ...custFx(), sessions: [night], ...fx });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
    await page.goto('/');
    await waitForSb(page);
  }
  const details = (page: Page) => page.locator('#bike-info-modal .ev-info');
  test('Details and the badge pop-up come once Home is quiet, and Details then opens with no request', async ({ page }) => {
    const asked = await onDemand(page);
    await home(page);
    await expect.poll(() => asked.filter((x) => /\/(info|badges)\.js$/.test(x)).sort()).toEqual(['/rider-parts/badges.js', '/rider-parts/info.js']);
    await page.waitForFunction(`typeof _infoFacts==='function'`);
    const n = asked.length;
    await page.locator('.osd-hero-w .hx-i').click();
    await expect(details(page).locator('#ev-info-title')).toBeVisible();
    await expect(details(page).locator('.ev-info-facts dt').first()).toBeVisible();
    expect(await details(page).innerText()).not.toMatch(/\binfo[A-Z]\w+/); // no word left behind as its key
    expect(asked.length).toBe(n);
    await page.keyboard.press('Escape');
    await expect(details(page)).toHaveCount(0);
  });

  test('Details tapped before its part is here opens when it lands; one that cannot come is said, holds nothing and is asked for again', async ({ page }) => {
    const asked = await onDemand(page);
    let mode = 'hold', release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rider-parts/info.js*', async (route) => { if (mode === 'fail') return route.abort(); await held; await route.continue(); });
    mode = 'fail';
    await home(page);
    await expect.poll(() => asked.filter((x) => x === '/rider-parts/info.js').length).toBeGreaterThan(0);
    await expect(page.locator('#toast-container .toast')).toHaveCount(0); // fetched ahead: a miss is not said
    await page.locator('.osd-hero-w .hx-i').click();
    await expect(page.locator('#toast-container .toast').first()).toBeVisible();
    await expect(details(page)).toHaveCount(0);
    expect(await page.evaluate('!!S._info')).toBe(false);
    mode = 'hold';
    const before = asked.length;
    await page.locator('.osd-hero-w .hx-i').click();
    await expect.poll(() => asked.slice(before)).toContain('/rider-parts/info.js'); // on its way, not here yet
    await expect(details(page)).toHaveCount(0);
    release();
    await expect(details(page).locator('#ev-info-title')).toBeVisible();
  });

  test('a new badge whose pop-up cannot come is not marked seen; it opens once the part is here, with what the badge means', async ({ page }) => {
    await onDemand(page);
    let fail = true, tries = 0;
    await page.route('**/rider-parts/badges.js*', async (route) => { tries++; if (fail) await route.abort(); else await route.continue(); });
    await home(page, { 'rpc:customer_my_badges': [GIVEN] });
    await page.evaluate(`goCustomer('account')`);
    await page.waitForFunction(`S._bdgMine&&S._bdgMine.ok`);
    await page.evaluate('_bdgCelebrate()');
    await expect.poll(() => tries).toBeGreaterThan(0);
    await expect(page.locator('#badge-pop')).toHaveCount(0);
    expect(await page.evaluate(`localStorage.getItem('cq_bdg_seen_c1')`)).toBeNull();
    expect(await page.evaluate(`_bdgAbout({system:true,slug:'spirit'})`)).toBe(''); // never the bare key
    fail = false;
    await page.evaluate('_bdgCelebrate()');
    await expect(page.locator('#badge-pop .badge-pop-nm')).toHaveText('Race Spirit');
    await expect(page.locator('#badge-pop .badge-pop-about')).not.toHaveText(/^bdg\w+$/);
    expect(await page.evaluate(`+localStorage.getItem('cq_bdg_seen_c1')`)).toBeGreaterThan(0);
  });

  test("the words only a part or the staff screens say are out of app.js, and the staff half carries the ones it says too", () => {
    const app = read('app.js'), has = (text: string, k: string) => new RegExp(`[{,]"?${k}"?:"`).test(text);
    for (const k of ['depHeldLine', 'filterRejected', 'groupEditTitle', 'toastToWaitlist', 'bdgSpiritA', 'vlAgeTitle', 'infoDtJcc']) expect(has(app, k), k).toBe(false);
    expect(has(read('rider-parts/badges.js'), 'bdgSpiritA')).toBe(true);
    expect(has(read('rider-parts/info.js'), 'infoDtJcc')).toBe(true);
    const staff = [read('staff.js'), ...readdirSync('staff-parts').map((f) => read(`staff-parts/${f}`))];
    for (const k of ['depHeldLine', 'filterRejected', 'vlTeamLabel', 'ktErrFull']) expect(staff.some((x) => has(x, k)), k).toBe(true); // the last two a rider part says as well
  });

  test('a part that cannot be fetched says so where the rider tapped, and the next tap asks again', async ({ page }) => {
    const asked = await onDemand(page);
    await stubSupabase(page, { sessions: [] });
    let fail = true;
    await page.route('**/rider-parts/privacy.js*', async (route) => { if (fail) await route.abort(); else await route.continue(); });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(() => { (window as unknown as Record<string, () => void>).showPrivacyNotice(); });
    await expect(page.locator('#toast-container .toast').first()).toBeVisible();
    await expect(page.locator('#privacy-backdrop')).toHaveCount(0);
    fail = false;
    await page.evaluate(() => { (window as unknown as Record<string, () => void>).showPrivacyNotice(); });
    await expect(page.locator('#privacy-backdrop .pv-box')).toBeVisible();
    expect(asked).toEqual(['/rider-parts/privacy.js', '/rider-parts/privacy.js']);
  });

  test("an applicant's link brings its page in a part of its own, holds the other pop-ups back while it comes, and holds nothing when it cannot", async ({ page }) => {
    const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f901234';
    const asked = await onDemand(page);
    await stubSupabase(page, { sessions: [], 'rpc:community_fix_get': { ok: true, first: 'Karim', lang: 'en', fields: ['instagram'], note: '', values: { instagram: 'karim.rides' } } });
    let fail = true, release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/rider-parts/appfix.js*', async (route) => { if (fail) return route.abort(); await held; await route.continue(); });
    await page.goto(`/?appfix=${TOKEN}&lang=en`);
    await waitForSb(page);
    // it did not come: said, nothing is drawn, and nothing is held for a page that is not there
    await expect(page.locator('#toast-container .toast').first()).toBeVisible();
    expect(await page.evaluate('S._afx')).toBeNull();
    await expect(page.locator('#app-fix .afx-box')).toHaveCount(0);
    expect(new URL(page.url()).search).not.toContain('appfix'); // the token is off the address, and waits in this tab
    // the page opened again asks again; while the part is on its way the state is set, so no other pop-up opens
    fail = false;
    await page.goto('/', { waitUntil: 'domcontentloaded' }); // the held file holds the load event too
    await waitForSb(page);
    await expect.poll(() => page.evaluate('!!S._afx&&S._afx.state===undefined')).toBe(true);
    release();
    await expect(page.locator('#app-fix .afx-box #afx-title')).toHaveText('Update your application');
    await expect(page.locator('#app-fix #afx-instagram')).toBeVisible();
    expect(asked.filter((p) => p === '/rider-parts/appfix.js').length).toBe(2);
  });

  // An applicant's changes (/?appfix=<token>, 2026-12-25): the page only that link opens is a part too.
  const LINK = '/?appfix=a1b2c3d4e5f60718293a4b5c6d7e8f901234';
  test("an applicant's link opens its page and fetches that part alone, once", async ({ page }) => {
    const asked = await onDemand(page);
    await stubSupabase(page, { sessions: [], 'rpc:community_fix_get': { ok: true, first: 'Karim', lang: 'en', fields: ['height'], values: { height: 178 } } });
    await page.goto(LINK);
    await expect(page.locator('#app-fix #afx-title')).toHaveText('Update your application');
    await expect(page.locator('#app-fix .fx-item')).toHaveCount(1);
    expect(asked).toEqual(['/rider-parts/appfix.js']);
  });

  /** The link opened with its part on the way; the answer drops it. */
  async function heldLink(page: Page) {
    let drop: () => void = () => {};
    const held = new Promise<void>((r) => { drop = r; });
    await page.route('**/rider-parts/appfix.js*', async (route) => { await held; await route.abort(); });
    await page.goto(LINK, { waitUntil: 'commit' }); // a script still on its way holds the page's load event
    await waitForSb(page);
    expect(await page.evaluate('!!S._afx')).toBe(true);
    return drop;
  }
  test("the part of an applicant's link that does not come leaves nothing waiting: a ride's rating held behind it is asked for then", async ({ page }) => {
    await onDemand(page);
    const day = new Date(Date.now() - 3 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
    const ride = { id: 'q1', name: 'Sara Haddad', customer_id: 'c1', session_id: 's1', session_day: 'Friday', session_date: day, queue_num: 1, status: 'done', paid: true, price: 30,
      waiver_version: '2026-10-v3', registered_at: day + 'T10:00:00Z', checked_out_at: day + 'T19:00:00Z' };
    await stubSupabase(page, { sessions: [{ id: 's1', day: 'Friday', session_date: day, capacity: 12, status: 'closed', created_at: 1 }], queue_entries: [ride], 'rpc:my_bookings': [ride] });
    await rateGateOn(page);
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
    const drop = await heldLink(page);
    await expect.poll(() => page.evaluate('_pendingRatingId()')).toBe('q1');
    await page.evaluate('_forceRatingPrompt()'); // the bookings are in: the rating's turn, and the link's page has the screen
    expect(await page.evaluate('!!S._rg')).toBe(false);
    drop();
    await expect(page.locator('#rate-modal .rg-box')).toBeVisible();
    expect(await page.evaluate('S._afx')).toBeNull();
  });
  test("the part of an applicant's link that does not come does not leave the page still", async ({ page }) => {
    await onDemand(page);
    await stubSupabase(page, { sessions: [] });
    const drop = await heldLink(page);
    await page.evaluate('renderFixGate()'); // as a correction request closes when it is answered: the link's page is still to come, so the page behind stays still for it
    await expect(page.locator('body')).toHaveClass(/fix-open/);
    drop();
    await expect(page.locator('body')).not.toHaveClass(/fix-open/);
  });

  test('the staff half brings every part with it, so a staff screen never meets a stand-in', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __riderPartsNow?: boolean }).__riderPartsNow = false; });
    await stubSupabase(page, { sessions: [] });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(() => (window as unknown as Record<string, () => Promise<void>>)._loadStaff());
    const r = await page.evaluate(() => {
      const w = window as unknown as { _rpStub: Record<string, unknown> } & Record<string, unknown>;
      return Object.keys(w._rpStub).filter((f) => w[f] === w._rpStub[f]);
    });
    expect(r).toEqual([]);
  });
});

test.describe('@customer:parts the page is not held by its script', () => {
  test('app.js is deferred, the language and direction are set before it runs, and the hero image waits until it is shown', async ({ page }) => {
    const html = read('index.html');
    expect(html).toMatch(/<script src="\/app\.js\?v=[a-f0-9]{10}" defer(="defer")?><\/script>/);
    // the hero picture stands on the open landing alone, which a rider never sees: asked for only when it shows (cx30 99;
    // it was eager from 2026-12-22, when every first visit showed the landing)
    expect(/<img src="\/hero\.webp"[^>]*>/.exec(html)![0]).toContain('loading="lazy"');
    // Arabic: <html lang dir> are the <head> script's, there before the stylesheet and long before app.js
    await page.route(/\/app\.js(\?|$)/, (route) => route.abort());
    await stubSupabase(page, { sessions: [] });
    await page.goto('/?lang=ar', { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir, typeof (window as unknown as Record<string, unknown>).S])).toEqual(['ar', 'rtl', 'undefined']);
    await expect(page.locator('#loading-screen')).toBeVisible();
  });

  test('the worker knows every language\'s words by the hash the page asks for them by, and precaches none', () => {
    const sw = read('service-worker.js');
    const map = JSON.parse(/^const LANG_V = (\{[^}]*\});$/m.exec(sw)![1]) as Record<string, string>;
    expect(Object.keys(map).sort()).toEqual(['ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ja', 'ms', 'ne', 'pt', 'ru', 'tl', 'ur', 'zh']);
    // the <head>'s prefetch and the loader ask by these hashes
    for (const [l, v] of Object.entries(map)) expect(read('index.html')).toMatch(new RegExp(`__LANG_V=\\{[^}]*\\b${l}"?:"${v}"`));
    expect(/const SHELL = \[[\s\S]*?\n\];/.exec(sw)![0]).not.toContain('/lang/'); // since 25 December 2026 a phone keeps the one it reads
    expect(sw).toMatch(/\.\.\.RIDER_PARTS,/);
  });
});
