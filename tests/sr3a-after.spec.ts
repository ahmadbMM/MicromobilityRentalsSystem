import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride section, round two (sr3a, the owner's picks of 2026-12-13): the morning board, the ride in progress,
// After's season trend, the riders to invite, low ratings to Care, the summary picture and the ride's incidents, and the
// iPad sizes. Fixtures as tests/satride-section.spec.ts's. Invented riders only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const TODAY = ksa(new Date());
const YDAY = ksa(new Date(Date.now() - 864e5));
const WEEK_AGO = ksa(new Date(Date.now() - 8 * 864e5));
const SOON = ksa(new Date(Date.now() + 864e5)); // tomorrow: inside the 48 hours an "I'm coming" counts in and the 72 hours a cancellation is a late one, at any time of day
const FAR = '2099-10-24';
type Row = Record<string, unknown>;

const sess = (id: string, x: Row = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 200, spots: 12, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: false, meet_url: 'https://maps.app.goo.gl/meetHere123', meet_name: 'Corniche gate 4',
  breakfast_name: 'Harbour Cafe', breakfast_url: 'https://maps.app.goo.gl/harbourCafe1', bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
// [customer, name, member, height, type, group]
const PEOPLE: [string, string, boolean, number, string, string][] = [
  ['c1', 'Sara Haddad', true, 165, 'Own', 'int'], ['c2', 'Omar Aziz', false, 166, 'Any', 'beg'], ['c3', 'Lina Farouk', true, 167, 'Any', 'beg'],
  ['c4', 'Yousef Nasser', false, 181, 'Any', 'int'], ['c5', 'Maha Saleh', true, 169, 'Own', 'beg'], ['c6', 'Khalid Amin', false, 170, 'Any', 'beg'],
  ['c7', 'Noor Jaber', true, 171, 'Any', 'int'], ['c8', 'Tariq Hamdan', false, 172, 'Any', 'beg'], ['c9', 'Reem Sabri', true, 173, 'Own', 'beg'],
  ['c10', 'Fahad Zaki', false, 174, 'Any', 'int'], ['c11', 'Dana Rahman', true, 175, 'Any', 'beg'], ['c12', 'Sami Odeh', false, 176, 'Any', 'beg'],
  ['c13', 'Huda Mansour', true, 158, 'Any', 'int'], ['c14', 'Bilal Qasim', false, 192, 'Any', 'int'],
];
const uuid = (n: number) => `a${String(n).padStart(7, '0')}-0000-4000-8000-000000000001`;
// base: the ids' offset, so two rides in one fixture never share a booking id
const rows = (sid: string, each: (i: number) => Row = () => ({}), base = 0) => PEOPLE.map(([cid, name, , h, ty, g], i) => ({
  id: uuid(base + i + 1), name, customer_id: cid, phone: '05500000' + String(i + 1).padStart(2, '0'), session_id: sid, session_day: 'Saturday', session_date: sid.slice(0, 10), queue_num: i + 1,
  status: 'waiting', paid: false, price: 0, registered_at: `2099-01-01T10:${String(i).padStart(2, '0')}:00Z`, approval: 'approved', type_preference: ty, height: h, ride_group: g,
  waiver_version: '2026-10-v3', bf_pass_at: null, bf_pass_by: null, coming_at: null, cancelled_at: null, cancel_reason: null, checked_in_at: null, ...each(i),
}));
const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false }];
const customers = PEOPLE.map(([id, name, , h], i) => ({ id, name, email: id + '@example.test', phone: '05500000' + String(i + 1).padStart(2, '0'), height: h, created_at: '2026-01-01T00:00:00Z' }))
  .concat([{ id: 'c20', name: 'Walid Walkup', email: 'c20@example.test', phone: '0550000020', height: 178, created_at: '2026-01-01T00:00:00Z' }]);
const customer_tags = PEOPLE.filter((p) => p[2]).map(([cid]) => ({ customer_id: cid, tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }));
// the riders' records: c1 a regular, c2 a first-timer, c4 missed three of five, the rest a few rides
const records = (sid: string) => PEOPLE.map(([c], i) => (i === 1 ? { c, rides: 0, given5: 0, missed5: 0, last: null } : i === 0 ? { c, rides: 12, given5: 5, missed5: 0, last: '2099-10-17' }
  : i === 3 ? { c, rides: 4, given5: 5, missed5: 3, last: '2099-09-05' } : { c, rides: 2 + (i % 3), given5: 3, missed5: i % 2, last: '2099-10-10' })).filter(() => !!sid);
const bikes = Array.from({ length: 7 }, (_, i) => ({ id: 'bk' + i, name: 'R' + i, bike_number: 100 + i, type: i % 2 ? 'Road' : 'Hybrid', size: 'M', status: 'available', colors: [] }));

type Opt = { w?: number; h?: number; lang?: string; ls?: Record<string, string>; go?: string; fx?: Fixtures };
async function boot(page: Page, sessions: Row[], queue: Row[], o: Opt = {}) {
  await page.setViewportSize({ width: o.w || 1440, height: o.h || 900 });
  await stubSupabase(page, { sessions, queue_entries: queue, bikes, tags, customers, customer_tags, staff_options: [], saturday_codes: [], saturday_code_rides: [], saturday_settings: [{ link_only: false }],
    'rpc:staff_sat_marks': { ok: true, riders: PEOPLE.map(([c], i) => ({ c, n: i === 1 ? 0 : i === 6 ? 9 : 3, miss: 0 })) }, 'rpc:staff_sat_records': records(String(sessions[0].id)), ...(o.fx || {}) });
  await unlockStaff(page);
  await page.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, { ...(o.lang ? { cq_lang: o.lang } : {}), ...(o.ls || {}) });
  await page.goto(o.go || '/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0&&(S.customerTags||[]).length>0');
}
const open = async (page: Page, stage = '') => {
  await page.evaluate(`S.staffRole='admin';${stage ? `S._sr2Sub='${stage}';` : ''}setStaffTab('satride')`);
  await expect(page.locator('#tab-satride .sr2')).toBeVisible();
  await page.waitForFunction(`!!(S._sr2R&&S._sr2R.by)||S._sr2ROff===true`);
};
const sec = (page: Page) => page.locator('#tab-satride');
const tab = (page: Page, k: string) => page.locator(`#tab-satride #sr2-tab-${k}`);
const requests = (base = 0) => rows(FAR, (i) => (i < 4 ? { approval: 'pending' } : i === 13 ? { approval: 'rejected', status: 'cancelled', cancelled_by: 'staff' } : {}), base);

const ON = { bike_slots: '{"_time":"00:00 - 00:01"}' }; // today's ride gathered at midnight and is out now
const inRow = () => ({ status: 'active', checked_in_at: TODAY + 'T00:05:00Z' });
const noSide = (page: Page) => page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`);
const SHOTS = '/private/tmp/claude-501/s/057871388862/scratchpad/sr3a-shots';
const snap = async (page: Page, name: string) => { if (process.env.SR3A_SHOTS) await page.screenshot({ animations: 'disabled', path: `${SHOTS}/${name}-${page.viewportSize()!.width}x${page.viewportSize()!.height}.png` }); };

test.describe('@staff:satride the Saturday ride, round two (sr3a)', () => {
  test('Morning: the Board (an iPad) shows the figures in large type and Not here yet, follows check-ins, and closes', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 3 ? inRow() : i === 3 ? { coming_at: new Date().toISOString() } : {}));
    await boot(page, [sess(TODAY)], q, { w: 1180, h: 820 });
    await open(page, 'morning');
    await sec(page).locator('.sr3a-board-b').click();
    const bd = page.locator('#sr3a-board');
    await expect(bd).toBeVisible();
    await expect(bd).toHaveAttribute('role', 'dialog');
    await expect(bd.locator('.sr3a-bf-ok b')).toHaveText('3');
    await expect(bd.locator('.sr3a-bf-pend b')).toHaveText('11');
    await expect(bd.locator('.sr3a-bd-nh li')).toHaveCount(11);
    await expect(bd.locator('.sr3a-bd-nh li').first()).toContainText('Yousef Nasser'); // said "I'm coming": first
    // large type: readable from a metre away
    expect(await bd.locator('.sr3a-bf-ok b').evaluate((x) => parseFloat(getComputedStyle(x).fontSize))).toBeGreaterThanOrEqual(80);
    expect(await bd.locator('.sr3a-bd-nh li').first().evaluate((x) => parseFloat(getComputedStyle(x).fontSize))).toBeGreaterThanOrEqual(18);
    // no action but Close
    await expect(bd.locator('button')).toHaveCount(1);
    await snap(page, 'board');
    // a check-in arriving (the desk's repaint) moves it
    await page.evaluate(`(()=>{const e=_qGet('${uuid(5)}');e.status='active';e.checkedInAt=new Date().toISOString();S.queue=getQueue().slice();renderStaffQueue();})()`);
    await expect(bd.locator('.sr3a-bf-ok b')).toHaveText('4');
    await expect(bd.locator('.sr3a-bd-nh li')).toHaveCount(10);
    await page.keyboard.press('Escape');
    await expect(bd).toHaveCount(0);
    await expect(sec(page).locator('.sr3a-board-b')).toBeFocused();
    // a phone leaves it out: its Morning is the board (the search, the lane and Filters keep the line)
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sec(page).locator('.sr3a-board-b')).toBeHidden();
  });

  test('On the ride: started at, minutes riding, each group with its riders and leads, Record incident, Everyone back', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 6 ? { ...inRow(), ...(i === 2 ? { led_at: TODAY + 'T00:04:00Z' } : {}) } : {}));
    const w: { t: string; body: Record<string, unknown> }[] = [];
    await boot(page, [sess(TODAY, ON)], q, { fx: { staff_options: [], booking_incidents: [] } });
    page.on('request', (r) => { if (/staff_options/.test(r.url()) && ['POST', 'PATCH'].includes(r.method())) w.push({ t: r.method(), body: r.postDataJSON() }); });
    await open(page, 'morning');
    const p = sec(page).locator('.sr3a-ride');
    await expect(p).toBeVisible();
    const phone = (page.viewportSize()!.width <= 640);
    if (phone) { // one line on a phone: the groups open from the title
      await expect(p.locator('.sr3a-grps')).toBeHidden();
      await p.locator('.sr3a-ride-tg').click();
      await expect(p.locator('.sr3a-ride-tg')).toHaveAttribute('aria-expanded', 'true');
    } else await expect(p.locator('.sr3a-ride-t')).toContainText('Started 12:01');
    // twelve hours after the start the minutes are left out (a ride nobody finished)
    if (await page.evaluate(`Date.now()-_stcTm(_sr2Sess()).st<715*6e4`)) await expect(p.locator('.sr3a-min')).toContainText(/\d+ min riding/);
    else await expect(p.locator('.sr3a-min')).toHaveText(/^(7[12]\d min riding)?$/);
    expect(await page.evaluate(`_sr3aLeads(_sr2Sess())`)).toEqual([]); // the hook the leads list fills
    const g = p.locator('.sr3a-grp');
    await expect(g).toHaveCount(2);
    // c1 int, c2..c3 beg (c3 leads), c4 int, c5 c6 beg
    await expect(g.nth(0).locator('.sr3a-grp-n')).toHaveText('4');
    await expect(g.nth(0).locator('.sr3a-grp-l')).toContainText('Lina Farouk');
    await expect(g.nth(1).locator('.sr3a-grp-n')).toHaveText('2');
    await expect(g.nth(1).locator('.sr3a-grp-l')).toContainText('No lead marked');
    await g.nth(1).locator('summary').click();
    await expect(g.nth(1).locator('.sr3a-nm')).toHaveText('Sara Haddad, Yousef Nasser');
    // the panel is on After too until the ride is finished
    await tab(page, 'after').click();
    await expect(sec(page).locator('.sr3a-ride')).toBeVisible();
    await tab(page, 'morning').click();
    // Record incident: the rider first, then the desk's own sheet
    await sec(page).locator('.sr3a-inc-new').click();
    const pop = page.locator('#confirm-modal .sr2-pop');
    await expect(pop.locator('.sr2-pop-row')).toHaveCount(6);
    await pop.locator('.sr2-pop-row', { hasText: 'Omar Aziz' }).click();
    await expect(page.locator('#desk-sheet .incq-ks')).toBeVisible();
    await expect(page.locator('#desk-sheet')).toContainText('Omar Aziz');
    await page.evaluate(`_dkClose()`);
    // Everyone back: asked once, then the time for the whole team
    await sec(page).locator('.sr3a-back').click();
    await page.locator('#confirm-modal .btn-primary').click();
    await expect(sec(page).locator('.sr3a-back-at')).toContainText(phone ? /\d:\d\d/ : 'Everyone back at');
    await expect.poll(() => w.length).toBeGreaterThan(0);
    const items = (w[w.length - 1].body.items || []) as { sid: string; at: string }[];
    expect(items.map((x) => x.sid)).toEqual([TODAY]);
    await expect(sec(page).locator('.sr3a-back')).toHaveCount(0);
    await expect(sec(page).locator('.sr3a-min')).not.toHaveAttribute('data-st', /./); // stopped
    // not before the start, nor once finished
    await page.evaluate(`(()=>{const s=_sessGet('${TODAY}');s.bike_slots='{"_time":"23:58 - 23:59"}';renderSatRide();})()`);
    if (await page.evaluate(`!_sr2StartedNow(_sr2Sess())`)) await expect(sec(page).locator('.sr3a-ride')).toHaveCount(0);
  });

  test('After: the season in bars, first-timers and regulars to invite with the shared Invited mark, last month’s members', async ({ page }) => {
    const D2 = ksa(new Date(Date.now() - 15 * 864e5)), D3 = ksa(new Date(Date.now() - 40 * 864e5));
    // c10 rode for the first time 15 days ago and is a member now (the others' first rides were 40 days ago); c2 (records: no
    // rides) rides for the first time yesterday; c4, c6 (records: four rides) and c8 (three) are regulars who are not members
    const q = [...rows(YDAY, (i) => (i < 10 ? { status: 'done', checked_in_at: YDAY + 'T03:05:00Z' } : { status: 'noshow' })),
      ...rows(D2, (i) => (i === 9 || i === 3 ? { status: 'done', checked_in_at: D2 + 'T03:05:00Z' } : { status: 'noshow' }), 100),
      ...rows(D3, (i) => (i < 6 && i !== 1 ? { status: 'done', checked_in_at: D3 + 'T03:05:00Z' } : { status: 'noshow' }), 200)];
    const ct = [...customer_tags, { customer_id: 'c10', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }];
    const w: Record<string, unknown>[] = [];
    await boot(page, [sess(YDAY, { status: 'closed' }), sess(D2, { status: 'closed' }), sess(D3, { status: 'closed' })], q, { fx: { staff_options: [], customer_tags: ct } });
    page.on('request', (r) => { if (/staff_options/.test(r.url()) && ['POST', 'PATCH'].includes(r.method())) w.push(r.postDataJSON()); });
    await open(page, 'after');
    // the trend: the three rides, the latest highlighted, no names
    const tr = sec(page).locator('.sr3a-trend');
    await expect(tr.locator('.sr3a-tr')).toHaveCount(4);
    await expect(tr.locator('.sr3a-tr').first().locator('.sr3a-bar')).toHaveCount(3);
    await expect(tr.locator('.sr3a-tr').first().locator('.sr3a-tr-h b')).toHaveText('10');
    await expect(tr.locator('.sr3a-tr').nth(1).locator('.sr3a-tr-h b')).toHaveText('71%');
    await expect(tr).not.toContainText('Haddad');
    // first-timers to invite: non-members on their first ride
    const ft = sec(page).locator('.sr3a-first');
    await expect(ft.locator('.sr2-li')).toHaveCount(1);
    await expect(ft.locator('.sr2-li')).toContainText('Omar Aziz');
    await expect(ft.locator('.sr3a-conv')).toHaveText('Last month’s first-timers who are members now: 1 of 1');
    const wa = ft.locator('.sr3a-wa');
    const href = await wa.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    expect(decodeURIComponent(href!.split('text=')[1])).toContain('micromobility.sa/community/registration');
    // regulars who are not members: three Saturday rides or more
    const rg = sec(page).locator('.sr3a-reg');
    await expect(rg.locator('.sr2-li')).toHaveCount(3);
    await expect(rg.locator('.sr2-li').first()).toContainText('Khalid Amin'); // most rides first, then by name
    await expect(rg.locator('.sr2-li').first()).toContainText('5 rides');
    await expect(rg).not.toContainText('Sara Haddad'); // a member
    // Invite marks the rider invited for the whole team (People > New nationalities' own mark)
    await page.evaluate(`window.open=()=>null`);
    await wa.evaluate((a) => { a.removeAttribute('target'); a.setAttribute('href', '#'); });
    await wa.click();
    await expect.poll(() => w.length).toBeGreaterThan(0);
    expect(JSON.stringify(w[w.length - 1])).toContain('"id":"c2"');
    await expect(ft.locator('.sr3a-inv')).toHaveText('Invited');
    await expect(ft.locator('.sr3a-wa')).toContainText('Invite again');
    expect(await noSide(page)).toBe(true);
  });

  test('After: a low score goes to Care in one tap, the ride’s incidents open the incident sheet, the day as a picture', async ({ page }) => {
    const rated = (ride: number, why: string) => ({ rating_exp: ride, rated_at: YDAY + 'T09:00:00Z', rating_detail: { form: 'social', s: { ride, overall: ride }, why: { a: why } } });
    const q = rows(YDAY, (i) => (i < 8 ? { status: 'done', checked_in_at: YDAY + 'T03:05:00Z', ...(i === 1 ? rated(5, 'Too fast for beginners') : i === 4 ? rated(7, 'Long wait at the start') : {}) } : { status: 'noshow' }));
    const inc = [{ id: 'i1', booking_id: uuid(3), session_id: YDAY, customer_id: 'c3', kind: 'fall', note: 'Slipped on sand at the turn', happened_at: YDAY + 'T04:10:00Z', author_name: 'Desk' }];
    const care: Record<string, unknown>[] = [];
    await boot(page, [sess(YDAY, { status: 'closed' })], q, { fx: { booking_incidents: inc, 'rpc:staff_care_open': 41 } });
    page.on('request', (r) => { if (/rpc\/staff_care_open/.test(r.url())) care.push(r.postDataJSON()); });
    await open(page, 'after');
    const low = sec(page).locator('.sr2-low .sr2-li');
    await expect(low).toHaveCount(2);
    await low.filter({ hasText: 'Omar Aziz' }).locator('.sr3a-care').click();
    await expect.poll(() => care.length).toBe(1);
    expect(care[0]).toMatchObject({ p_customer: 'c2', p_entry: uuid(2), p_source: 'manual' });
    expect(String(care[0].p_note)).toContain('Too fast for beginners');
    await expect(low.filter({ hasText: 'Omar Aziz' }).locator('.sr3a-sent')).toHaveText('Sent to Care');
    await expect(low.filter({ hasText: 'Maha Saleh' }).locator('.sr3a-care')).toBeVisible();
    // incidents of the ride, under the results, each opening the incident sheet
    const ic = sec(page).locator('.sr3a-incs');
    await expect(ic.locator('.sr2-li')).toHaveCount(1);
    await expect(ic).toContainText('Fall');
    await expect(ic).toContainText('Lina Farouk');
    await ic.locator('.sr3a-inc-b').click();
    await expect(page.locator('#desk-sheet .inc-list')).toContainText('Slipped on sand');
    await page.evaluate(`_dkClose()`);
    // the day as a picture: a PNG, saved where the browser cannot share a file
    await page.evaluate(`try{Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true})}catch(_){}`);
    const [dl] = await Promise.all([page.waitForEvent('download'), sec(page).locator('.sr3a-share').click()]);
    expect(dl.suggestedFilename()).toBe(`saturday-ride-${YDAY}.png`);
    const sum = await page.evaluate(`_sr3aSum(_sr2Sess(),_sr2Rows(_sr2Sess().id))`);
    expect(sum).toMatchObject({ n: 8, first: 1, rate: 57 });
    // a database without Care's function: no button, no error
    await page.evaluate(`S._sr3aCareOff=true;renderSatRide()`);
    await expect(sec(page).locator('.sr3a-care')).toHaveCount(0);
  });

  test('a phone, 390 by 844: the ride panel stays short, After’s new cards fit, every new control is 44 px', async ({ page }) => {
    const rated = { rating_exp: 5, rated_at: YDAY + 'T09:00:00Z', rating_detail: { form: 'social', s: { ride: 5, overall: 5 }, why: { a: 'Too fast' } } };
    const q = [...rows(TODAY, (i) => (i < 4 ? { ...inRow(), ...(i === 0 ? { led_at: TODAY + 'T00:04:00Z' } : {}) } : {})),
      ...rows(YDAY, (i) => (i < 10 ? { status: 'done', checked_in_at: YDAY + 'T03:05:00Z', ...(i === 1 ? rated : {}) } : { status: 'noshow' }), 300),
      ...rows(WEEK_AGO, (i) => (i < 8 ? { status: 'done', checked_in_at: WEEK_AGO + 'T03:05:00Z' } : { status: 'noshow' }), 500)];
    await boot(page, [sess(TODAY, ON), sess(YDAY, { status: 'closed' }), sess(WEEK_AGO, { status: 'closed' })], q, { w: 390, h: 844, fx: { 'rpc:staff_care_open': 1 } });
    await open(page, 'morning');
    const p = sec(page).locator('.sr3a-ride');
    await expect(p).toBeVisible();
    expect((await p.boundingBox())!.height).toBeLessThan(240);
    expect(await noSide(page)).toBe(true);
    const big = async () => expect(await page.evaluate(`[...document.querySelectorAll('#tab-satride [class*="sr3a-"]:is(button,a,summary), #tab-satride .sr3a-grp>summary')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.height<43.5;}).map(b=>b.className)`)).toEqual([]);
    await big();
    await snap(page, 'phone-morning');
    await sec(page).locator('#sr2-ride').selectOption(YDAY);
    await expect(sec(page).locator('.sr3a-trend')).toBeVisible();
    expect(await noSide(page)).toBe(true);
    await big();
    await sec(page).locator('.sr3a-trend').scrollIntoViewIfNeeded();
    await snap(page, 'phone-after');
    await sec(page).locator('.sr3a-first').scrollIntoViewIfNeeded();
    await snap(page, 'phone-after2');
  });

  // n25: every stage at the iPad sizes (a touch screen), nothing sideways, the list beside its panel, 44 px targets
  test.describe('an iPad', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const [w, h] of [[768, 1024], [1024, 768], [820, 1180], [1180, 820], [1024, 1366]] as const) {
    test(`an iPad, ${w} by ${h}: every stage fits, two columns, the ride panel and After's cards`, async ({ page }) => {
      const S4 = [sess(FAR, { hide_queue: true }), sess(SOON), sess(TODAY, ON), sess(YDAY, { status: 'closed' })];
      const q = [...requests(100), ...rows(SOON, (i) => (i < 5 ? { coming_at: new Date().toISOString() } : {}), 200), ...rows(TODAY, (i) => (i < 4 ? { ...inRow(), ...(i === 0 ? { led_at: TODAY + 'T00:04:00Z' } : {}) } : {})),
        ...rows(YDAY, (i) => (i < 10 ? { status: 'done', checked_in_at: YDAY + 'T03:05:00Z' } : { status: 'noshow' }), 300)];
      await boot(page, S4, q, { w, h });
      await open(page);
      const check = async (name: string) => {
        expect(await noSide(page)).toBe(true);
        const m = await page.evaluate(`(()=>{const a=document.querySelector('#tab-satride .sr2-main').getBoundingClientRect(),b=document.querySelector('#tab-satride .sr2-side').getBoundingClientRect();return{beside:b.left>=a.right-1||b.right<=a.left+1,list:a.width,side:b.width};})()`) as { beside: boolean; list: number; side: number };
        expect(m.beside).toBe(true);
        expect(m.list).toBeGreaterThan(m.side);
        // every button in the section is 44 px tall, or a table's own sort heading / segmented option on a computer
        const small = await page.evaluate(`[...document.querySelectorAll('#tab-satride button:not(.sr2-hb):not(.sr2-opt):not(.satc-fold), #tab-satride a.btn-sm')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.height<43.5;}).map(b=>b.className+':'+b.textContent.trim().slice(0,20))`);
        expect.soft(small, name).toEqual([]);
        await snap(page, name);
      };
      await check('morning');
      await expect(sec(page).locator('.sr3a-ride')).toBeVisible();
      for (const st of ['after', 'list', 'requests']) { await tab(page, st).click(); await check(st + '-today'); }
      await sec(page).locator('#sr2-ride').selectOption(YDAY);
      await expect(sec(page).locator('.sr3a-trend')).toHaveCount(0); // one ride: no trend
      await check('after-past');
      await sec(page).locator('#sr2-ride').selectOption(FAR);
      await check('requests');
      await sec(page).locator('#sr2-ride').selectOption(SOON);
      await check('list');
      // the pop-ups are centred
      await sec(page).locator('#sr2-ride').selectOption(TODAY);
      await tab(page, 'morning').click();
      await sec(page).locator('.sr3a-inc-new').click();
      const box = (await page.locator('#confirm-modal .sr2-pop').boundingBox())!;
      expect(Math.abs(box.x + box.width / 2 - w / 2)).toBeLessThan(4);
      expect(Math.abs(box.y + box.height / 2 - h / 2)).toBeLessThan(40);
      await page.evaluate(`_sr3aIncClose()`);
      await sec(page).locator('.sr3a-board-b').click();
      await snap(page, 'board');
      expect(await page.evaluate(`(()=>{const b=document.getElementById('sr3a-board');return b.scrollWidth<=b.clientWidth+1;})()`)).toBe(true);
    });
  }
  });
});
