import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride's own walk-in and the bookings' numbers in its section (the owner, 2026-12-13: "return the walk in
// button in the saturday social ride bookings page and tailor it to the saturday social ride add it in both saturday social
// ride page and bookings page"; "add the bookings' numbers in the saturday social ride page"). Invented riders only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const TODAY = ksa(new Date());
const SOON = ksa(new Date(Date.now() + 864e5)); // tomorrow: inside the 48 hours an "I'm coming" counts in and the 72 hours a cancellation is a late one, at any time of day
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
const row = (page: Page, n: number) => page.locator(`#tab-satride .sr2-row[data-id="${uuid(n)}"]`);
/** The writes to queue_entries and the RPC calls from here on. */
function wire(page: Page, queue: Row[] = []) {
  const out: { m: string; t: string; id?: string; body: Row }[] = [];
  page.on('request', (r) => {
    const u = r.url(), m = r.method();
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && m === 'POST') {
      const body = (r.postDataJSON() || {}) as Row;
      out.push({ m, t: 'rpc:' + rpc[1], body });
      if (rpc[1] === 'staff_return') { const q = queue.find((x) => x.id === body.p_booking_id); if (q) q.status = 'done'; } // read back as the server would show it
      return;
    }
    const tb = /\/rest\/v1\/(queue_entries|sessions)\b/.exec(u);
    if (!tb || (m !== 'PATCH' && m !== 'POST')) return;
    const id = decodeURIComponent((u.match(/[?&]id=eq\.([^&]+)/) || [])[1] || '');
    const body = (r.postDataJSON() || {}) as Row;
    out.push({ m, t: tb[1], id, body });
    if (m === 'PATCH' && tb[1] === 'queue_entries') {
      const du = decodeURIComponent(u); // .in() sends its brackets percent-encoded
      const many = ((du.match(/[?&]id=in\.\(([^)]*)\)/) || [])[1] || '').split(',').map((x) => x.replace(/"/g, '')).filter(Boolean);
      const st = (du.match(/[?&]status=eq\.([^&]+)/) || [])[1] || '';
      for (const q of queue) if ((q.id === id || many.includes(String(q.id))) && (!st || q.status === st)) Object.assign(q, body);
    }
  });
  return out;
}
// the inserts answered as the server would, the rows read back with the ride's fixture fields
function inserts(page: Page, q: Row[], wv: string | null = '2026-10-v3') {
  const posts: Row[] = [];
  return page.route(/\/rest\/v1\/queue_entries\b/, (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    const b = r.request().postDataJSON(), l = (Array.isArray(b) ? b : [b]) as Row[];
    l.forEach((x) => { posts.push(x); q.push({ ...rows(TODAY)[0], waiver_version: wv, ...x }); });
    return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(l) });
  }).then(() => posts);
}
const pop = (page: Page) => page.locator('#confirm-modal .sr3k-pop');
const opt = (page: Page, name: string | RegExp) => pop(page).locator('.sr2-seg .sr2-opt', { hasText: name });
const bookings = (page: Page, sid: string, role = 'admin') => page.evaluate(`S.staffRole='${role}';setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';S._sfPicked=true;renderStaffQueue()`);
const NIGHT = '2099-05-01';
const night = { id: NIGHT, day: 'Friday', session_date: NIGHT, capacity: 12, status: 'open', created_at: 1, bike_slots: '{"_time":"19:00 - 21:00"}' };

test.describe('@staff:satride the Saturday ride walk-in and booking numbers', () => {
  test('Bookings: a Saturday ride has Walk-in again for an admin, and it opens the ride’s own dialog', async ({ page }, info) => {
    await boot(page, [sess(TODAY), night], rows(TODAY), { w: info.project.name === 'mobile' ? 412 : 1440 });
    const head = page.locator('#tab-queue .sf-head-actions .walkin-head');
    const fab = page.locator('#tab-queue .walkin-fab');
    // an admin: the button is back, and it is the Saturday ride's walk-in, not the general dialog
    await bookings(page, TODAY);
    if (info.project.name === 'mobile') {
      await expect(fab).toHaveCount(1);
      await fab.click();
    } else {
      await expect(head).toHaveCount(1);
      await head.click();
    }
    await expect(pop(page)).toBeVisible();
    await expect(pop(page).locator('#sr3k-t')).toContainText('Walk-in');
    await expect(page.locator('#walkin-modal .modal-box')).toHaveCount(0);
    // the walk-in is tailored: no price, payment, party, km or session pick
    await expect(pop(page)).not.toContainText(/SAR|Payment|Paid|Add rider|km/);
    await pop(page).locator('.btn-secondary', { hasText: 'Close' }).click();
    // the W key and the command palette's Walk-in open the same dialog on a Saturday ride
    await page.evaluate(`_n6tCmd('walkin')`);
    await expect(pop(page)).toBeVisible();
    await page.evaluate(`_sr3kClose()`);
    // someone not an admin: no Saturday walk-in (Bookings shows them no approval ride to begin with), the key opens the general one
    expect(await page.evaluate(`(()=>{S.staffRole='manager';const f=_sr3kWiFn(_sessGet('${TODAY}'));S.staffRole='admin';return f;})()`)).toBe('');
    // another kind of ride keeps the general walk-in, and the general dialog still never lists a Saturday ride
    await bookings(page, NIGHT);
    if (info.project.name === 'mobile') await fab.click(); else await head.click();
    await expect(page.locator('#walkin-modal .modal-box')).toBeVisible();
    expect(await page.locator('#wi-sess option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual([NIGHT]);
    await page.evaluate(`closeWalkinModal()`);
    expect(await page.evaluate(`[_sr3kWiFn(_sessGet('${NIGHT}')),_sr3kWiFn(_sessGet('${TODAY}'))]`)).toEqual(['showWalkinModal', '_sr3kWalk']);
  });

  test('Bookings: a new person is added on the published list with a number, then the check-in asks for the waiver', async ({ page }) => {
    const q = rows(TODAY);
    await boot(page, [sess(TODAY)], q);
    const posts = await inserts(page, q, null);
    await bookings(page, TODAY);
    await page.evaluate(`_sr3kWalk()`);
    await opt(page, 'New person').click();
    await expect(pop(page).locator('#sr3k-go')).toBeDisabled();
    await pop(page).locator('#sr3k-nm').fill('Rami-Haddad');
    await pop(page).locator('#sr3k-ph').fill('0551234567');
    await opt(page, 'No').click();
    await opt(page, 'Hybrid').click();
    await pop(page).locator('#sr3k-h').fill('180');
    await opt(page, /^Beginner/).click();
    // a single name is not a full name
    await pop(page).locator('#sr3k-nm').fill('Rami');
    await pop(page).locator('#sr3k-go').click();
    await expect(pop(page).locator('#sr3k-err')).toHaveText('Enter a first and last name.');
    await pop(page).locator('#sr3k-nm').fill('Rami-Haddad');
    await pop(page).locator('#sr3k-go').click();
    await expect.poll(() => posts.length).toBe(1);
    // no dashes in a name; approved on the list; the next number; the type and the size; the group; no price
    expect(posts[0]).toMatchObject({ name: 'Rami Haddad', phone: '0551234567', session_id: TODAY, status: 'waiting', approval: 'approved', queue_num: 15, type_preference: 'Hybrid', height: 180, ride_group: 'beg', price: 0 });
    // the check-in goes on: a new person has no waiver on record, so the drawer asks
    await expect(page.locator('#checkin-modal .modal-box')).toBeVisible();
    await expect(pop(page)).toHaveCount(0);
  });

  test('Section: Walk-in on the Morning (toolbar, the phone’s floating button), an account with its own bike, checked in', async ({ page }) => {
    const q = rows(TODAY);
    await boot(page, [sess(TODAY)], q, { w: 390, h: 844 });
    const posts = await inserts(page, q);
    await open(page);
    const w = wire(page, q);
    // a phone: the floating button; the toolbar's steps aside
    await expect(sec(page).locator('.sr3k-walk')).toBeHidden();
    await sec(page).locator('.sr3k-fab').click();
    await pop(page).locator('#sr2-wk-q').fill('Walid');
    await pop(page).locator('.sr2-pop-row', { hasText: 'Walid Walkup' }).click();
    await opt(page, 'Yes').click();
    await expect(pop(page).locator('#sr3k-h')).toHaveCount(0); // own bike: no size to fit
    await opt(page, /^Intermediate/).click();
    await expect(pop(page).locator('#sr3k-ci')).toBeChecked();
    await pop(page).locator('#sr3k-go').click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ customer_id: 'c20', session_id: TODAY, status: 'waiting', approval: 'approved', ride_group: 'int', type_preference: 'Own', walk_in: false, queue_num: 15 });
    await expect.poll(() => w.find((x) => x.t === 'rpc:staff_checkin')?.body.p_booking_id).toBe(posts[0].id);
    await expect(pop(page)).toHaveCount(0);
    // a wide screen: the toolbar's button, admins only
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(sec(page).locator('.sr2-pick .sr3k-walk')).toBeVisible();
    await expect(sec(page).locator('.sr3k-fab')).toBeHidden();
    await page.evaluate(`S.staffRole='manager';S._myView=['satride','queue'];S._myEdit=['satride','queue'];renderSatRide()`);
    await expect(sec(page).locator('.sr3k-walk,.sr3k-fab')).toHaveCount(0);
  });

  test('Section: an account not checked in now keeps the type picked; someone already on the ride opens their row', async ({ page }) => {
    const q = rows(TODAY);
    await boot(page, [sess(TODAY)], q);
    const posts = await inserts(page, q);
    await open(page);
    const w = wire(page, q);
    await sec(page).locator('.sr2-pick .sr3k-walk').click();
    // already booked: said, with their number, and no Add
    await pop(page).locator('#sr2-wk-q').fill('Sara');
    await expect(pop(page).locator('.sr2-pop-row', { hasText: 'Sara Haddad' })).toContainText('#1');
    await pop(page).locator('.sr2-pop-row', { hasText: 'Sara Haddad' }).click();
    await expect(pop(page).locator('.sr3k-dup')).toContainText('Sara Haddad is already on this ride #1.');
    await opt(page, 'Yes').click();
    await opt(page, /^Beginner/).click();
    await expect(pop(page).locator('#sr3k-go')).toBeDisabled();
    await pop(page).locator('.sr3k-open').click();
    await expect(pop(page)).toHaveCount(0);
    await expect(row(page, 1)).toHaveClass(/\bopen\b/);
    await expect(sec(page).locator('#sr2-q')).toHaveValue('1');
    // a new person whose mobile is already on the ride is the same
    await page.evaluate(`_sr2S().q='';_sr3kWalkOpen('${TODAY}')`);
    await opt(page, 'New person').click();
    await pop(page).locator('#sr3k-nm').fill('Someone Else');
    await pop(page).locator('#sr3k-ph').fill('0550000004');
    await expect(pop(page).locator('.sr3k-dup')).toContainText('Yousef Nasser');
    // the pop-up's own first focus comes a moment later: it never takes the mobile's place while it is being typed
    expect(await page.evaluate(`(async()=>{_sr3kPaint(true);document.getElementById('sr3k-ph').focus();await new Promise(r=>setTimeout(r,200));return document.activeElement.id;})()`)).toBe('sr3k-ph');
    // ...said, but a family member sharing the number can still be added; the same name cannot (full review 2026-12-22)
    await opt(page, 'Yes').click();
    await opt(page, /^Beginner/).click();
    await expect(pop(page).locator('#sr3k-go')).toBeEnabled();
    await pop(page).locator('#sr3k-nm').fill('Yousef Nasser');
    await expect(pop(page).locator('#sr3k-go')).toBeDisabled();
    // an account, No, Road, the height, not checked in now: added, the type and height on the booking, no check-in
    await opt(page, 'Find an account').click();
    await pop(page).locator('#sr2-wk-q').fill('0550000020');
    await pop(page).locator('.sr2-pop-row', { hasText: 'Walid Walkup' }).click();
    await opt(page, 'No').click();
    await expect(pop(page).locator('#sr3k-h')).toHaveValue('178'); // the account's own
    await opt(page, 'Road').click();
    await opt(page, /^Beginner/).click();
    await pop(page).locator('#sr3k-ci').uncheck();
    await expect(pop(page).locator('#sr3k-go')).toHaveText('Add to the list');
    await pop(page).locator('#sr3k-go').click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ customer_id: 'c20', approval: 'approved', type_preference: 'Road', height: 178, ride_group: 'beg', queue_num: 15 });
    await expect(pop(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(w.filter((x) => x.t === 'rpc:staff_checkin')).toHaveLength(0);
    await expect(page.locator('#checkin-modal .modal-box')).toHaveCount(0);
  });

  test('Numbers: on every row (phone line one, the table’s first column that sorts), in search, the pop-ups and the roster', async ({ page }) => {
    const now = new Date().toISOString();
    const q = [...rows(SOON, (i) => (i === 12 ? { status: 'cancelled', cancelled_at: now, cancel_reason: 'cant_come', cancelled_by: 'customer' } : {})),
      { ...rows(SOON)[0], id: uuid(30), name: 'Pending Pia', customer_id: 'c30', queue_num: 30, approval: 'pending' }];
    await boot(page, [sess(SOON)], q, { w: 390, h: 844 });
    await open(page);
    // a phone: the number beside the name on line one
    await expect(row(page, 3).locator('.sr2-l1 .sr3k-no')).toHaveText('#3');
    await expect(row(page, 3).locator('.sr2-l1 .sr3k-no')).toBeVisible();
    await expect(row(page, 3).locator('.sr3k-c-no')).toBeHidden();
    // the search finds a rider by number
    await page.evaluate(`_sr2Q('#5')`);
    await expect(sec(page).locator('.sr2-row')).toHaveCount(1);
    await expect(row(page, 5)).toBeVisible();
    await page.evaluate(`_sr2Q('')`);
    await expect(sec(page).locator('.sr2-row').first()).toBeVisible();
    // a wide screen: its own first column, and the heading sorts by it
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(row(page, 3).locator('.sr3k-c-no')).toBeVisible();
    await expect(row(page, 3).locator('.sr2-l1 .sr3k-no')).toBeHidden();
    const hb = sec(page).locator('.sr2-head .sr2-hb').first();
    await expect(hb).toHaveText('No.');
    const nums = () => sec(page).locator('.sr2-row .sr3k-c-no').allTextContents();
    await hb.click();
    expect((await nums()).slice(0, 3)).toEqual(['#1', '#2', '#3']);
    await hb.click();
    expect((await nums())[0]).toBe('#14');
    const box = await row(page, 3).locator('.sr3k-c-no').boundingBox(), nb = await row(page, 3).locator('.sr2-nm').boundingBox();
    expect(box!.x).toBeLessThan(nb!.x);
    // the late cancellation and Give the place list their numbers
    await expect(sec(page).locator('.sr2-card-late')).toContainText('#13');
    await sec(page).locator('.sr2-card-late .sr2-give').click();
    await expect(page.locator('#confirm-modal .sr2-pop .sr2-pop-row', { hasText: 'Pending Pia' })).toContainText('#30');
    await page.evaluate(`_sr2GiveClose()`);
    // the roster printed from the section numbers each rider by booking
    const sheet = await page.evaluate(`new Promise(res=>{S._rxTap=h=>{res(h);return true;};_sr2Roster();})`) as string;
    expect(sheet).toMatch(/<td class="rp-seq">#1<\/td>/);
    expect(sheet).toMatch(/<td class="rp-seq">#30<\/td>/);
  });
});
