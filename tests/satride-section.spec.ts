import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride, a section of its own (the owner, 2026-12-12: "do a full rework on the saturday social ride bookings
// page in the staff app, put it in a separate section ... make sure to perfect the phone screen design"). /saturday-ride,
// under Bookings on the rail: one ride at a time, in four stages (Requests, List, Morning, After). Every write is one the
// desk already makes; this spec reads them off the wire. Invented riders only.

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
const row = (page: Page, n: number) => page.locator(`#tab-satride .sr2-row[data-id="${uuid(n)}"]`);
const tab = (page: Page, k: string) => page.locator(`#tab-satride #sr2-tab-${k}`);
const shot = async (page: Page, name: string) => { if (process.env.SHOT_DIR) await page.screenshot({ animations: 'disabled', path: `${process.env.SHOT_DIR}/sr2-${name}-${page.viewportSize()!.width}x${page.viewportSize()!.height}.png` }); };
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
const unpublished = () => [sess(FAR, { hide_queue: true })];
const requests = (base = 0) => rows(FAR, (i) => (i < 4 ? { approval: 'pending' } : i === 13 ? { approval: 'rejected', status: 'cancelled', cancelled_by: 'staff' } : {}), base);

test.describe('@staff:satride the Saturday ride, a section of its own', () => {
  test('it is on the rail under Bookings, at /saturday-ride, for an admin and for an account ticked for it only', async ({ page }) => {
    await boot(page, unpublished(), requests());
    await page.evaluate(`S.staffRole='admin';renderStaffTabs()`);
    const rail = await page.locator('#staff-tab-nav .tab-btn[data-stab]').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.stab));
    expect(rail.indexOf('satride')).toBe(rail.indexOf('queue') + 1);
    await open(page);
    expect(new URL(page.url()).pathname).toBe('/saturday-ride');
    await expect(sec(page).locator('h1.page-title')).toHaveText('Saturday ride');
    // the section's own id: not the role alone, not Bookings' list
    expect(await page.evaluate(`(()=>{S.staffRole='manager';S._myView=null;const a=_deskTabOk('satride');S._myView=['queue','sessions'];const b=_deskTabOk('satride');S._myView=['satride'];const c=_deskTabOk('satride');S._myEdit=[];const d=_editOk('satride');return[a,b,c,d];})()`)).toEqual([false, false, true, false]);
    // the Team page: "every section the role allows" never holds it, a list that names it does, and a Save writes it out
    expect(await page.evaluate(`_tmSees(null,'satride','admin')`)).toBe(true); // an admin has every section
    expect(await page.evaluate(`[_tmSees(null,'satride'),_tmSees(null,'queue'),_tmSees(['satride'],'satride'),_tmLists({role:'manager',view:null,edit:null}).view.includes('satride'),_roleTabs('manager').includes('satride'),_roleTabs('cashier').includes('satride')]`)).toEqual([false, true, true, false, true, false]);
    expect(await page.evaluate(`(()=>{const d={role:'manager',view:_roleTabs('manager').slice(),edit:null};_tmNorm(d);return Array.isArray(d.view)&&d.view.includes('satride');})()`)).toBe(true);
    // read-only: no action on the rows, no stage action
    await page.evaluate(`setStaffTab('satride')`);
    await expect(sec(page).locator('.sr2-row').first()).toBeVisible();
    await expect(sec(page).locator('.sr2-act,.sr2-stage-act,.rq-more')).toHaveCount(0);
    // an account without it is sent to a section of its own
    await page.evaluate(`S._myView=['queue'];S._myEdit=['queue'];setStaffTab('satride')`);
    expect(await page.evaluate(`S.staffTab`)).toBe('queue');
    // Saturday rides stay on Bookings for an admin
    await page.evaluate(`S.staffRole='admin';S._myView=null;S._myEdit=null;S.sfSession='${FAR}';S._sfPicked=true;setStaffTab('queue');S.sfSession='${FAR}';renderStaffQueue()`);
    await expect(page.locator('#tab-queue .queue-table tbody tr[data-id]').first()).toBeVisible();
  });

  test('it opens on the stage the ride is in, and a tapped stage is in the address', async ({ page }) => {
    const S4 = [sess(FAR, { hide_queue: true }), sess('2099-10-31'), sess(TODAY), sess(YDAY, { status: 'closed' })];
    await boot(page, S4, [...requests(100), ...rows('2099-10-31', undefined, 200), ...rows(TODAY), ...rows(YDAY, (i) => (i < 9 ? { status: 'done', checked_in_at: YDAY + 'T03:05:00Z' } : { status: 'noshow' }), 300)]);
    await open(page);
    // today's ride first: the next one not finished
    expect(await page.evaluate(`_sr2S().sid`)).toBe(TODAY);
    await expect(tab(page, 'morning')).toHaveAttribute('aria-selected', 'true');
    const stageOf = (id: string) => page.evaluate(`_sr2Auto(_sessGet('${id}'))`);
    expect([await stageOf(FAR), await stageOf('2099-10-31'), await stageOf(TODAY), await stageOf(YDAY)]).toEqual(['requests', 'list', 'morning', 'after']);
    // the picker lists Saturday rides only, upcoming first then past
    expect(await sec(page).locator('#sr2-ride option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual([TODAY, FAR, '2099-10-31', YDAY]);
    await sec(page).locator('#sr2-ride').selectOption(YDAY);
    await expect(tab(page, 'after')).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'list').click();
    await expect(tab(page, 'list')).toHaveAttribute('aria-selected', 'true');
    expect(new URL(page.url()).pathname).toBe('/saturday-ride/list');
    // leaving the section forgets the tapped stage
    await page.evaluate(`setStaffTab('sessions');setStaffTab('satride')`);
    await expect(tab(page, 'after')).toHaveAttribute('aria-selected', 'true');
    // the previous and next arrows walk the rides by date
    await sec(page).locator('.sr2-nav').nth(1).click();
    expect(await page.evaluate(`_sr2S().sid`)).toBe(TODAY);
  });

  test('a deep link opens the stage it names', async ({ page }) => {
    await boot(page, [sess(TODAY)], rows(TODAY), { go: '/saturday-ride/after' });
    await page.waitForFunction(`S.staffTab==='satride'`);
    await expect(tab(page, 'after')).toHaveAttribute('aria-selected', 'true');
  });

  test('Requests: the record in numbers, Approve and Not this week write what Bookings writes, the bike meter warns and never blocks', async ({ page }) => {
    const q = requests();
    await boot(page, unpublished(), q);
    await open(page);
    await expect(tab(page, 'requests')).toHaveAttribute('aria-selected', 'true');
    // pending first, then approved, then Not this week
    const order = await sec(page).locator('.sr2-row').evaluateAll((r) => r.map((x) => (x as HTMLElement).dataset.id));
    expect(order.slice(0, 4)).toEqual([uuid(1), uuid(2), uuid(3), uuid(4)]);
    expect(order[order.length - 1]).toBe(uuid(14));
    // the record: rides, missed of the last five, the last ride; a first-timer says so
    await expect(row(page, 1).locator('.sr2-c-rides')).toHaveText('12');
    await expect(row(page, 4).locator('.sr2-c-miss')).toHaveText('3 / 5');
    await expect(row(page, 2).locator('.sr2-mk-first')).toHaveText('First ride');
    await expect(row(page, 1).locator('.sr2-mk-first')).toHaveCount(0);
    // membership is the edge's colour, with a name, and there is no Membership column
    await expect(row(page, 1).locator('.sr2-edge')).toHaveAttribute('aria-label', 'Community member');
    await expect(row(page, 2).locator('.sr2-edge')).toHaveAttribute('aria-label', 'Not a member');
    await expect(sec(page).locator('.sr2-head')).not.toContainText('Membership');
    // the meter: approved riders on our bikes against the 7 bikes we have; the expected turnout from each rider's own rate
    const meter = sec(page).locator('.sr2-side .sr2-meter');
    await expect(meter.locator('.sr2-m-n')).toHaveText('7 needed of 7');
    await expect(meter.locator('.sr2-m-warn')).toHaveCount(0);
    expect(await page.evaluate(`[_sr2Rate({customerId:'c2',sessionId:'${FAR}'}),_sr2Rate({customerId:'c1',sessionId:'${FAR}'}),_sr2Rate({customerId:'c4',sessionId:'${FAR}'}),_sr2Rate({customerId:'zz',sessionId:'${FAR}'})]`)).toEqual([0.53, 0.98, 0.4, 0.53]);
    await expect(meter.locator('.sr2-exp')).toContainText(/9 approved · about \d+ expected/);
    const w = wire(page, q);
    // Approve: approval approved, as the Bookings row
    await row(page, 2).locator('.sr2-ok').click();
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(2))?.body).toEqual({ approval: 'approved' });
    // past the fleet: the bar warns, the approval went through
    await expect(meter.locator('.sr2-m-warn')).toContainText('1 more riders than bikes');
    await expect(meter).toHaveClass(/over/);
    // Not this week: what Bookings' Reject stores
    await row(page, 3).locator('.sr2-acts .sr2-no').click();
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(3))?.body).toEqual({ approval: 'rejected', status: 'cancelled', cancelled_by: 'staff' });
    await expect(row(page, 3).locator('.sr2-acts .st-pill')).toHaveText('Not this week');
    // an approved request goes back to waiting
    await row(page, 5).locator('.sr2-acts .sr2-back').click();
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(5))?.body).toEqual({ approval: 'pending' });
    // the keys: K / J move, A approves the selected request
    await row(page, 1).locator('.sr2-nm').click();
    await expect(sec(page).locator('#sr2-dec .sr2-dec-who')).toContainText('Sara Haddad');
    await expect(sec(page).locator('.sr2-legend')).toContainText('A approve');
    await page.keyboard.press('j');
    await expect(sec(page).locator('.sr2-row.sel')).toHaveCount(1);
    await page.keyboard.press('k');
    await expect(row(page, 1)).toHaveClass(/sel/);
    await page.keyboard.press('a');
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(1))?.body).toEqual({ approval: 'approved' });
    await shot(page, 'requests');
  });

  test('Requests works with no record function on the database: no numbers, no error bar', async ({ page }) => {
    await boot(page, unpublished(), requests(), { fx: { 'rpc:staff_sat_records': { __rpcError: { code: 'PGRST202', message: 'Could not find the function public.staff_sat_records(p_session) in the schema cache' } } } });
    await open(page);
    expect(await page.evaluate(`S._sr2ROff`)).toBe(true);
    await expect(row(page, 1).locator('.sr2-c-rides')).toHaveText('—');
    await expect(page.locator('.error-bar:visible,#error-bar:visible')).toHaveCount(0);
  });

  test('Publish is Requests’ closing action and moves the section to List', async ({ page }) => {
    await boot(page, unpublished(), requests());
    await open(page);
    const w = wire(page);
    await sec(page).locator('.sr2-pick .sr2-pub').click();
    await page.locator('#confirm-modal .chrome-dact button').last().click();
    await expect.poll(() => w.find((x) => x.t === 'sessions')?.body).toEqual({ hide_queue: false });
    await expect(tab(page, 'list')).toHaveAttribute('aria-selected', 'true');
  });

  test('List: who is coming, the silent ones, a late cancellation’s place given, the bike prep sheet, the briefing’s names', async ({ page }) => {
    const now = new Date().toISOString();
    const q = [...rows(SOON, (i) => (i < 5 ? { coming_at: now } : i === 12 ? { status: 'cancelled', cancelled_at: now, cancel_reason: 'cant_come', cancelled_by: 'customer' } : {})),
      { ...rows(SOON)[0], id: uuid(30), name: 'Pending Pia', customer_id: 'c30', queue_num: 30, approval: 'pending' }];
    await boot(page, [sess(SOON)], q);
    await open(page);
    await expect(tab(page, 'list')).toHaveAttribute('aria-selected', 'true');
    await expect(row(page, 1).locator('.sr2-mk-coming')).toHaveAttribute('aria-label', 'Confirmed coming');
    const pill = (name: string) => sec(page).locator('.sr2-cm .filter-pill', { hasText: name });
    await pill('Coming').click();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(5);
    await pill('No answer').click();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(8);
    await pill('Cancelled').click();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(1);
    await expect(row(page, 13).locator('.sr2-mk-x')).toHaveText('Can’t come');
    await pill('All').click();
    // Message the silent ones: the desk's reminder sheet, with the riders who gave no answer
    await sec(page).locator('.sr2-pick .sr2-silent').click();
    expect(await page.evaluate(`[...S._rem.only].length`)).toBe(8);
    expect(await page.evaluate(`_n6cRemRows(S._rem.sid,S._rem.kind).map(e=>e.name).includes('Sara Haddad')`)).toBe(false);
    await page.evaluate(`_remClose()`);
    // the late cancellation, and its place given to a request still waiting
    const late = sec(page).locator('.sr2-card-late');
    await expect(late.locator('.sr2-li')).toHaveCount(1);
    await expect(late).toContainText('Huda Mansour');
    const w = wire(page, q);
    await late.locator('.sr2-give').click();
    const pop = page.locator('#confirm-modal .sr2-pop');
    await expect(pop.locator('.sr2-pop-row')).toHaveCount(1);
    await pop.locator('.sr2-pop-row', { hasText: 'Pending Pia' }).click();
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(30))?.body).toEqual({ approval: 'approved' });
    await expect(pop).toHaveCount(0);
    // bike prep: own bike against ours, our riders by fitted size and by group
    expect(await page.evaluate(`(()=>{const d=_sr2PrepData(_sr2Rows('${SOON}'));return[d.own,d.ours,Object.fromEntries(d.sizes),d.grp.beg,d.grp.int];})()`)).toEqual([4, 10, { S: 5, M: 3, L: 1, XL: 1 }, 8, 6]);
    await expect(sec(page).locator('.sr2-card-prep .sr2-prep')).toContainText('Own bike');
    const sheet = await page.evaluate(`new Promise(res=>{S._rxTap=h=>{res(h);return true;};_sr2PrepPrint();})`) as string;
    expect(sheet).toContain('Bike prep');
    // the briefing: the first-timer, and the rider reaching a badge step (ride 10)
    const brief = sec(page).locator('.sr2-card-brief');
    await expect(brief).toContainText('Omar Aziz');
    await expect(brief.locator('.sr2-li', { hasText: 'Noor Jaber' })).toContainText('Saturday ride 10');
    await shot(page, 'list');
  });

  test('Morning: the lane is remembered, one tap checks in as the drawer’s Confirm does, Not here yet, the breakfast pass, the no-shows', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 3 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z' } : i === 3 ? { coming_at: new Date().toISOString() } : i === 5 ? { waiver_version: null } : {}));
    await boot(page, [sess(TODAY)], q, { ls: { cq_sr2_lane: 'yes' } });
    await open(page);
    await expect(tab(page, 'morning')).toHaveAttribute('aria-selected', 'true');
    // the lane this device keeps: members only
    await expect(sec(page).locator('.sr2-side .sr2-lane .sr2-opt.active')).toHaveText('Members');
    await expect(sec(page).locator('.sr2-row.sr2-non')).toHaveCount(0);
    await sec(page).locator('.sr2-side .sr2-lane .sr2-opt', { hasText: 'All' }).click();
    expect(await page.evaluate(`localStorage.getItem('cq_sr2_lane')`)).toBeNull();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(14);
    // the figures
    const tiles = sec(page).locator('.sr2-side .sr2-tiles').first();
    await expect(tiles.locator('.sr2-f-ok .sr2-fv')).toHaveText('3');
    await expect(tiles.locator('.sr2-f-exp .sr2-fv')).toHaveText('11');
    await expect(tiles.locator('.sr2-clock')).toHaveText(/min|h/);
    // one tap: the drawer's own Confirm, with the row's bike and group
    const w = wire(page, q);
    await row(page, 7).locator('.sr2-c-bike .sr2-opt', { hasText: 'Hybrid' }).click();
    await row(page, 7).locator('.sr2-c-grp .sr2-opt', { hasText: /^Beg/ }).click();
    await row(page, 7).locator('.sr2-ci').click();
    await expect.poll(() => w.find((x) => x.t === 'rpc:staff_checkin')?.body).toMatchObject({ p_booking_id: uuid(7), p_bike_id: null, p_type: 'Hybrid', p_ride_group: 'beg' });
    await expect(page.locator('#checkin-modal .modal-box')).toHaveCount(0);
    await expect(row(page, 7).locator('.sr2-acts .st-pill')).toContainText('Checked in');
    // the same write as the drawer's own Confirm with the same two answers (another rider with the same booking)
    await page.evaluate(`showCheckinModal('${uuid(10)}')`);
    const dr = page.locator('#checkin-modal .ci-sat');
    await dr.locator('.ci-opts .toggle-btn', { hasText: 'Hybrid' }).click();
    await dr.locator('.rg-opts .toggle-btn').first().click();
    await dr.locator('#ci-confirm').click();
    await expect.poll(() => w.filter((x) => x.t === 'rpc:staff_checkin').length).toBe(2);
    const strip = (b: Row) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'p_booking_id' && k !== 'p_op_id'));
    expect(strip(w.filter((x) => x.t === 'rpc:staff_checkin')[1].body)).toEqual(strip(w.filter((x) => x.t === 'rpc:staff_checkin')[0].body));
    // an own-bike rider goes in as Own with the group booked, with nothing picked
    await row(page, 9).locator('.sr2-ci').click();
    await expect.poll(() => w.filter((x) => x.t === 'rpc:staff_checkin').length).toBe(3);
    const second = w.filter((x) => x.t === 'rpc:staff_checkin')[2].body;
    expect(second.p_booking_id).toBe(uuid(9));
    expect(second.p_type).toBeUndefined(); // Own already: nothing to change
    // no waiver on record: the drawer opens instead
    await row(page, 6).locator('.sr2-ci').click();
    await expect(page.locator('#checkin-modal .ci-sat')).toBeVisible();
    await page.evaluate(`closeCheckinModal()`);
    // Not here yet: only riders still expected, the one who said I'm coming first, call and WhatsApp in sight
    await sec(page).locator('.sr2-side .sr2-nh-b').click();
    const ids = await sec(page).locator('.sr2-row').evaluateAll((r) => r.map((x) => (x as HTMLElement).dataset.id));
    expect(ids[0]).toBe(uuid(4));
    expect(ids).not.toContain(uuid(1));
    await expect(row(page, 4).locator('.sr2-cc a[href^="tel:"]')).toBeVisible();
    await sec(page).locator('.sr2-side .sr2-nh-b').click();
    // the breakfast pass, on the row of a rider not checked in
    await row(page, 8).locator('.sr2-bfp').click();
    await expect.poll(() => w.find((x) => x.t === 'queue_entries' && x.id === uuid(8) && 'bf_pass_at' in x.body)?.body.bf_pass_by).toBe('Spec Staff');
    await expect(row(page, 8).locator('.sr2-mk-bf')).toHaveCount(1);
    await expect(row(page, 1).locator('.sr2-bfp')).toHaveCount(0);
    // after the start: everyone not checked in marked no-show, after a confirm that says how many
    const n = await sec(page).locator('.sr2-row .sr2-ci').count();
    await page.evaluate(`(()=>{const s=_sessGet('${TODAY}');s.bike_slots='{"_time":"00:00 - 00:01"}';renderSatRide();})()`);
    await sec(page).locator('.sr2-ns-all').click();
    await expect(page.locator('#confirm-modal .chrome-dbody')).toContainText(`${n} riders will be marked as no-show.`);
    await page.locator('#confirm-modal .chrome-dact button').last().click();
    await expect.poll(() => w.filter((x) => x.t === 'queue_entries' && x.body.status === 'noshow').length).toBe(n);
    await shot(page, 'morning');
  });

  test('Morning: a walk-in is added as the Add rider dialog adds, then checked in', async ({ page }) => {
    const q = rows(TODAY);
    await boot(page, [sess(TODAY)], q);
    await open(page);
    const posts: Row[] = [];
    await page.route(/\/rest\/v1\/queue_entries\b/, (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      const b = r.request().postDataJSON(), l = (Array.isArray(b) ? b : [b]) as Row[];
      l.forEach((x) => { posts.push(x); q.push({ ...rows(TODAY)[0], ...x }); });
      return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(l) });
    });
    const w = wire(page, q);
    await sec(page).locator('.sr2-pick .sr3k-walk').click(); // the Saturday walk-in (sr3k, 2026-12-13; tests/sr3k-walk.spec.ts)
    const pop = page.locator('#confirm-modal .sr2-pop');
    await expect(pop.locator('#sr3k-go')).toBeDisabled();
    await pop.locator('#sr2-wk-q').fill('Walid');
    await pop.locator('.sr2-pop-row', { hasText: 'Walid Walkup' }).click();
    await pop.locator('.sr2-seg .sr2-opt', { hasText: 'No' }).first().click();
    await pop.locator('.sr2-seg .sr2-opt', { hasText: 'Road' }).first().click();
    await pop.locator('.sr2-seg .sr2-opt', { hasText: /^Int/ }).click();
    await pop.locator('#sr3k-go').click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ customer_id: 'c20', session_id: TODAY, status: 'waiting', approval: 'approved', ride_group: 'int', walk_in: false, type_preference: 'Road' });
    await expect.poll(() => w.find((x) => x.t === 'rpc:staff_checkin')?.body).toMatchObject({ p_booking_id: posts[0].id });
    await expect(pop).toHaveCount(0);
    await expect(page.locator('#comm-add-modal .modal-box')).toHaveCount(0);
  });

  test('After: the result strip, the ratings, the reports, and Finish the ride through the desk’s close-out', async ({ page }) => {
    test.setTimeout(120000); // the close-out settles fourteen riders one write after another
    const rated = (ride: number, bf: number, why?: string) => ({ rating_exp: ride, rated_at: TODAY + 'T09:00:00Z', rating_detail: { form: 'social', s: { ride, breakfast: bf, overall: ride }, why: why ? { ride: why } : {} } });
    const q = [...rows(TODAY, (i) => (i < 8 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z', ...(i === 0 ? rated(10, 9) : i === 1 ? rated(6, 8, 'Too fast for beginners') : {}) } : {})),
      ...rows(WEEK_AGO, (i) => (i < 7 ? { status: 'done', checked_in_at: WEEK_AGO + 'T03:05:00Z' } : { status: 'noshow' })).map((x, i) => ({ ...x, id: uuid(100 + i) }))];
    await boot(page, [sess(TODAY), sess(WEEK_AGO, { status: 'closed' })], q, { fx: { 'rpc:staff_close_out': { __rpcError: { code: 'PGRST202', message: 'Could not find the function public.staff_close_out in the schema cache' } } } });
    await open(page, 'after');
    await expect(tab(page, 'after')).toHaveAttribute('aria-selected', 'true');
    const tiles = sec(page).locator('.sr2-side .sr2-tiles').first();
    await expect(tiles.locator('.sr2-fig').nth(0)).toContainText('8');
    await expect(tiles.locator('.sr2-fig').nth(1)).toContainText('6');
    // 8 of 14 against last week's 7 of 14: 57% against 50%
    await expect(tiles.locator('.sr2-fig').nth(2)).toContainText('57%');
    await expect(tiles.locator('.sr2-fig').nth(2).locator('.sr2-fd')).toHaveText('+7');
    await expect(tiles.locator('.sr2-fig').nth(3)).toContainText('1'); // the first-timer rode
    await expect(tiles.locator('.sr2-fig').nth(4)).toContainText('4 / 4');
    // the ratings: the ride's and the breakfast's average, and what the low score said
    const rate = sec(page).locator('.sr2-card-rate');
    await expect(rate.locator('.sr2-fig').nth(0)).toContainText('8.0');
    await expect(rate.locator('.sr2-fig').nth(1)).toContainText('8.5');
    await expect(rate.locator('.sr2-low')).toContainText('Too fast for beginners');
    // the reports that exist, for an admin all of them
    for (const c of ['roster', 'code', 'acc', 'ci', 'mx', 'all', 'bf']) await expect(sec(page).locator(`.sr2-card-rep .sr2-rep-${c}`)).toHaveCount(1);
    await page.evaluate(`S._myView=['satride'];renderSatRide()`);
    await expect(sec(page).locator('.sr2-card-rep')).toHaveCount(0);
    await page.evaluate(`S._myView=null;renderSatRide()`);
    // Finish the ride: the close-out's own confirm (how many), then the session closed
    const w = wire(page, q);
    await expect(sec(page).locator('.sr2-fin-n')).toHaveText('6 no-shows · 8 bookings closed · the session closed');
    await sec(page).locator('.sr2-finish').click();
    // the close-night checklist, then the close-out's confirm
    const ck = page.locator('#desk-sheet button,#confirm-modal button').filter({ hasText: /Close out/ }).last();
    await ck.click();
    const yes = page.locator('#confirm-modal .chrome-dact button').last();
    if (await yes.isVisible().catch(() => false)) await yes.click();
    await expect.poll(() => w.filter((x) => x.t === 'queue_entries' && x.body.status === 'noshow').length, { timeout: 15000 }).toBeGreaterThan(0);
    await expect.poll(() => w.filter((x) => x.t === 'rpc:staff_return').length, { timeout: 30000 }).toBe(8);
    await expect.poll(() => w.find((x) => x.t === 'sessions' && x.body.status === 'closed')?.id, { timeout: 30000 }).toBe(TODAY);
    await shot(page, 'after');
  });

  // Full review 2026-12-25 (lens-collisions#1): a Finish backed out of stayed armed, so an ordinary Close out hours later
  // closed the session too.
  test('a cancelled Finish the ride is over: an ordinary Close out after it does not close the session', async ({ page }) => {
    await boot(page, [sess(TODAY)], rows(TODAY));
    await open(page, 'after');
    await sec(page).locator('.sr2-finish').click();
    await page.waitForFunction(`!!S._ckP`);
    expect(await page.evaluate(`S._sr2FinSid`)).toBe(TODAY);
    // on through the checklist it is still the Finish
    await page.evaluate(`S._ckPass={sid:'${TODAY}',open:[]};_dkClose();closeOutSession('${TODAY}')`);
    await expect(page.locator('#confirm-modal .co-x-body')).toBeVisible();
    expect(await page.evaluate(`S._sr2FinSid`)).toBe(TODAY);
    await page.evaluate(`closeConfirm()`);
    // backed out of, then Close out on Bookings
    await page.evaluate(`setStaffTab('queue');closeOutSession('${TODAY}')`);
    await page.waitForFunction(`!!S._ckP`);
    expect(await page.evaluate(`S._sr2FinSid`)).toBe('');
  });

  test('what this section leaves out: no Return bike, no price, no waitlist, no week strip, no Collection', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 3 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z', price: 75 } : i === 4 ? { status: 'waitlist', waitlist_num: 1 } : { price: 75 }));
    await boot(page, [sess(TODAY)], q);
    await open(page);
    for (const st of ['requests', 'list', 'morning', 'after']) {
      await tab(page, st).click();
      const txt = (await sec(page).innerText()).replace(/\s+/g, ' ');
      expect(txt).not.toMatch(/Return bike|\bSAR\b|\bPaid\b|\bOwed\b|Add-ons|Waitlist|waitlist|On bike|Collection/);
      await expect(sec(page).locator('.wk-strip,.wk-grid,.sess-strip,.q-live-count')).toHaveCount(0);
    }
    // the booking's menu is the desk's own, without the waitlist moves and the till
    await tab(page, 'morning').click();
    const runs = await page.evaluate(`(()=>{const id='${uuid(6)}';document.querySelector('#tab-satride .sr2-row[data-id="'+id+'"] .rq-more').click();const l=S._rowMenus[id].map(x=>String(x.run||''));document.querySelectorAll('.pay-menu-popup').forEach(m=>m.remove());return l;})()`) as string[];
    expect(runs.some((r) => /^showBookingEditModal\(/.test(r))).toBe(true);
    expect(runs.some((r) => /^_deskNoteEdit\(/.test(r))).toBe(true);
    expect(runs.some((r) => /Waitlist|showCashierModal|mwFromBooking/.test(r))).toBe(false);
  });

  test('search and the Filters button narrow every stage', async ({ page }) => {
    await boot(page, [sess(TODAY)], rows(TODAY, (i) => (i === 2 ? { ride_code: 'CLUB' } : {})));
    await open(page);
    await sec(page).locator('#sr2-q').fill('yousef');
    await expect(sec(page).locator('.sr2-row')).toHaveCount(1);
    await sec(page).locator('#sr2-q').fill('#7');
    await expect(sec(page).locator('.sr2-row .sr2-nm')).toHaveText('Noor Jaber');
    await sec(page).locator('#sr2-q').fill('0550000012');
    await expect(sec(page).locator('.sr2-row .sr2-nm')).toHaveText('Sami Odeh');
    await sec(page).locator('#sr2-q').fill('');
    await expect(sec(page).locator('.sr2-row')).toHaveCount(14);
    await sec(page).locator('.f-show').click();
    await sec(page).locator('#fm-sr2 select[aria-label="Bike type"]').selectOption('own');
    await expect(sec(page).locator('.sr2-row')).toHaveCount(3);
    await sec(page).locator('#fm-sr2 select[aria-label="Group"]').selectOption('int');
    await expect(sec(page).locator('.sr2-row')).toHaveCount(1);
    await sec(page).locator('.f-clr').click();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(14);
    await sec(page).locator('#fm-sr2 .sr2-chk', { hasText: 'Has a ride code' }).locator('input').check();
    await expect(sec(page).locator('.sr2-row .sr2-nm')).toHaveText('Lina Farouk');
    // on a table the heading sorts
    await sec(page).locator('.f-clr').click();
    await sec(page).locator('.sr2-hb', { hasText: 'Rider' }).click();
    expect(await sec(page).locator('.sr2-row .sr2-nm').first().textContent()).toBe('Bilal Qasim');
  });

  test('a phone, 390 by 844: seven riders in view under the header, nothing sideways, the bottom bar off the last row', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 2 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z' } : i === 3 ? { coming_at: new Date().toISOString() } : {}));
    await boot(page, [sess(TODAY)], q, { w: 390, h: 844 });
    await open(page);
    const inView = () => page.evaluate(`(()=>{const bar=document.getElementById('staff-tabbar'),bot=bar&&bar.getClientRects().length?bar.getBoundingClientRect().top:innerHeight;return[...document.querySelectorAll('#tab-satride .sr2-row')].filter(r=>{const b=r.getBoundingClientRect();return b.top>=0&&b.bottom<=bot+1;}).length;})()`);
    await shot(page, 'morning');
    // once the ride is under way (this spec run later in the day) its own bar takes one row's place
    expect(await inView()).toBeGreaterThanOrEqual(await page.locator('#tab-satride .sr3a-ride').count() ? 6 : 7);
    expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
    // every row: one action and the menu, 44px targets
    const box = await row(page, 5).locator('.sr2-ci').boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(43.9);
    await expect(row(page, 5).locator('.sr2-acts button:visible')).toHaveCount(2);
    // the row's second line opens on a tap: the two choices, the breakfast pass, call and WhatsApp
    await expect(row(page, 5).locator('.sr2-c-bike')).toBeHidden();
    await row(page, 5).locator('.sr2-nm').click();
    await expect(row(page, 5).locator('.sr2-c-bike .sr2-opt.active')).toHaveText('Own bike');
    await expect(row(page, 5).locator('.sr2-c-grp .sr2-opt.active')).toHaveText(/^Beg/);
    await expect(row(page, 5).locator('.sr2-bfp')).toBeVisible();
    await shot(page, 'morning-open');
    // the tabs and the figures stay in view while the list scrolls; the search is one tap away
    await page.evaluate(`window.scrollTo(0,document.documentElement.scrollHeight)`);
    await expect(tab(page, 'morning')).toBeInViewport();
    await expect(sec(page).locator('.sr2-bar .sr2-figs')).toBeInViewport();
    await expect(sec(page).locator('.sr2-bar .search-wrap')).toBeInViewport();
    // the last row clears the bottom bar
    const clear = await page.evaluate(`(()=>{const rs=document.querySelectorAll('#tab-satride .sr2-side>*');const last=rs[rs.length-1]||document.querySelector('#tab-satride .sr2-row:last-child');const bar=document.getElementById('staff-tabbar');return last.getBoundingClientRect().bottom<=bar.getBoundingClientRect().top+1;})()`);
    expect(clear).toBe(true);
    await page.evaluate(`window.scrollTo(0,0)`);
    for (const st of ['requests', 'list', 'after']) {
      await tab(page, st).click();
      expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
      await shot(page, st);
    }
  });

  for (const [w, h] of [[820, 1180], [1180, 820]] as const) {
    test(`an iPad, ${w} by ${h}: the list beside its panel, on Morning and on Requests`, async ({ page }) => {
      await boot(page, [sess(TODAY), sess(FAR, { hide_queue: true })], [...rows(TODAY, (i) => (i < 2 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z' } : {})), ...requests(100)], { w, h });
      await open(page);
      const cols = async () => {
        await expect(sec(page).locator('.sr2-side .sr2-card').first()).toBeVisible();
        return page.evaluate(`(()=>{const a=document.querySelector('#tab-satride .sr2-main').getBoundingClientRect(),b=document.querySelector('#tab-satride .sr2-side').getBoundingClientRect();return{beside:b.left>=a.right-1&&Math.abs(b.top-a.top)<40,list:a.width,side:b.width};})()`) as Promise<{ beside: boolean; list: number; side: number }>;
      };
      const m = await cols();
      expect(m.beside).toBe(true);
      expect(m.list).toBeGreaterThan(m.side);
      await expect(sec(page).locator('.sr2-side .sr2-lane')).toBeVisible();
      await expect(sec(page).locator('.sr2-side .sr2-nh-b')).toBeVisible();
      // the choices and the action are in the row, 44px tall
      await expect(row(page, 5).locator('.sr2-c-bike .sr2-opt').first()).toBeVisible();
      expect((await row(page, 5).locator('.sr2-ci').boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
      expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
      await shot(page, 'morning');
      await sec(page).locator('#sr2-ride').selectOption(FAR);
      expect((await cols()).beside).toBe(true);
      await expect(sec(page).locator('.sr2-side .sr2-meter')).toBeVisible();
      await expect(sec(page).locator('.sr2-side #sr2-dec')).toBeVisible();
      await row(page, 102).locator('.sr2-nm').click();
      await expect(sec(page).locator('#sr2-dec .sr2-ok')).toBeVisible();
      expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
      await shot(page, 'requests');
    });
  }

  // The last look of 2026-12-25 (css-1): Text size zooms the page, and with it a height taken from the window
  test('an iPad on its side with a larger text size: the panel beside the list ends inside the window, its last block in reach', async ({ page }) => {
    await boot(page, [sess(FAR)], rows(FAR), { w: 1024, h: 700 });
    await open(page, 'list');
    await expect(sec(page).locator('.sr2-side .sr2-card').first()).toBeVisible();
    for (const fs of ['100', '115', '130']) {
      await page.evaluate(`localStorage.setItem('cq_text_size','${fs}');_uiApply()`);
      const at = await page.evaluate(() => {
        const s = document.querySelector('#tab-satride .sr2-side') as HTMLElement;
        s.scrollTop = 0; scrollTo(0, 400); s.scrollTop = s.scrollHeight;
        const r = s.getBoundingClientRect();
        return { long: s.scrollHeight > s.clientHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), last: Math.round(s.lastElementChild!.getBoundingClientRect().bottom) };
      });
      expect(at.long, fs).toBe(true); // a panel longer than its room, stuck under the header
      expect(at.top, fs).toBeLessThan(260);
      expect(at.bottom, fs).toBeLessThanOrEqual(700);
      expect(at.last, fs).toBeLessThanOrEqual(at.bottom + 1);
    }
  });

  test('Arabic, right to left: the section draws, mirrored, in its words', async ({ page }) => {
    await boot(page, [sess(TODAY)], rows(TODAY), { lang: 'ar', w: 390, h: 844 });
    await page.waitForFunction(`S.lang==='ar'&&_langLoaded('ar')`);
    await open(page);
    await expect(sec(page).locator('h1.page-title')).toHaveText('جولة السبت');
    await expect(tab(page, 'morning')).toHaveText('الصباح');
    expect(await page.evaluate(`getComputedStyle(document.querySelector('#tab-satride .sr2')).direction`)).toBe('rtl');
    // the membership edge is on the leading side: the right
    const edge = (await row(page, 1).locator('.sr2-edge').boundingBox())!, r = (await row(page, 1).boundingBox())!;
    expect(edge.x + edge.width).toBeGreaterThan(r.x + r.width - 2);
    expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
    await shot(page, 'morning-ar');
  });

  test('a computer, 1440 by 900: each stage as a table beside its panel', async ({ page }) => {
    await boot(page, [sess(TODAY), sess(FAR, { hide_queue: true }), sess(SOON)], [...rows(TODAY, (i) => (i < 4 ? { status: 'active', checked_in_at: TODAY + 'T03:05:00Z' } : {})), ...requests(100), ...rows(SOON, (i) => (i < 5 ? { coming_at: new Date().toISOString() } : {}), 200)]);
    await open(page);
    await expect(sec(page).locator('.sr2-head')).toBeVisible();
    expect(await page.evaluate(`getComputedStyle(document.querySelector('#tab-satride .sr2-row')).display`)).toBe('grid');
    await shot(page, 'morning');
    await tab(page, 'after').click();
    await shot(page, 'after');
    await sec(page).locator('#sr2-ride').selectOption(FAR);
    await shot(page, 'requests');
    await sec(page).locator('#sr2-ride').selectOption(SOON);
    await shot(page, 'list');
    expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`)).toBe(true);
  });
});
