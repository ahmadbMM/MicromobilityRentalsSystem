import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride section, round two (sr3p, the owner's picks 2026-12-13): ride leads per group (a staff account, a
// rider's account or a typed name; "My group / All" for a lead), the group balance against an admin-set riders-per-lead
// number (warns, never blocks), and bikes set aside the evening before (by type and fitted size, changed by hand, read
// as "Bike 23" on the Morning row and claimed by the check-in). Invented riders only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const TODAY = ksa(new Date());
const SOON = ksa(new Date(Date.now() + 864e5));
type Row = Record<string, unknown>;

const sess = (id: string, x: Row = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 200, spots: 20, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: false, meet_url: 'https://maps.app.goo.gl/meetHere123', meet_name: 'Corniche gate 4',
  bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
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
const rows = (sid: string, each: (i: number) => Row = () => ({})) => PEOPLE.map(([cid, name, , h, ty, g], i) => ({
  id: uuid(i + 1), name, customer_id: cid, phone: '05500000' + String(i + 1).padStart(2, '0'), session_id: sid, session_day: 'Saturday', session_date: sid.slice(0, 10), queue_num: i + 1,
  status: 'waiting', paid: false, price: 0, registered_at: `2099-01-01T10:${String(i).padStart(2, '0')}:00Z`, approval: 'approved', type_preference: ty, height: h, ride_group: g,
  waiver_version: '2026-10-v3', bf_pass_at: null, coming_at: null, cancelled_at: null, cancel_reason: null, checked_in_at: null, assigned_bike_id: null, led_at: null, ...each(i),
}));
const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false }];
const customers = PEOPLE.map(([id, name, , h], i) => ({ id, name, email: id + '@example.test', phone: '05500000' + String(i + 1).padStart(2, '0'), height: h, created_at: '2026-01-01T00:00:00Z' }));
const customer_tags = PEOPLE.filter((p) => p[2]).map(([cid]) => ({ customer_id: cid, tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }));
// seven bikes, all size M: Hybrid M fits 171-185 cm, Road M 173-179 cm
const bikes = Array.from({ length: 7 }, (_, i) => ({ id: 'bk' + i, name: 'R' + i, bike_number: 20 + i, type: i % 2 ? 'Road' : 'Hybrid', size: 'M', status: 'available', colors: [] }));
const LEADS = { me: 'u-me', leads: [{ g: 'beg', u: 'u-me', c: null, n: 'Mona Staff' }, { g: 'int', u: null, c: 'c7', n: 'Noor Jaber' }, { g: 'int', u: null, c: null, n: 'Guest Lead' }],
  staff: [{ u: 'u-me', n: 'Mona Staff' }, { u: 'u-2', n: 'Rami Desk' }] };

async function boot(page: Page, sessions: Row[], queue: Row[], fx: Fixtures = {}, w = 1440, h = 900) {
  await page.setViewportSize({ width: w, height: h });
  await stubSupabase(page, { sessions, queue_entries: queue, bikes, tags, customers, customer_tags, saturday_codes: [], saturday_code_rides: [], saturday_settings: [{ link_only: false }],
    staff_options: [{ key: 'biz', items: { sat_riders_per_lead: 3 } }], 'rpc:staff_sat_marks': { ok: true, riders: [] }, 'rpc:staff_sat_records': [], 'rpc:staff_sr3p_leads': LEADS, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0&&(S.customerTags||[]).length>0');
}
const open = async (page: Page, stage = '') => {
  await page.evaluate(`S.staffRole='admin';${stage ? `S._sr2Sub='${stage}';` : ''}setStaffTab('satride')`);
  await expect(page.locator('#tab-satride .sr2')).toBeVisible();
};
const sec = (page: Page) => page.locator('#tab-satride');
const row = (page: Page, n: number) => page.locator(`#tab-satride .sr2-row[data-id="${uuid(n)}"]`);
function rpcs(page: Page, queue: Row[]) {
  const out: { t: string; body: Row }[] = [];
  page.on('request', (r) => {
    const m = /\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(r.url());
    if (!m || r.method() !== 'POST') return;
    const body = (r.postDataJSON() || {}) as Row;
    out.push({ t: m[1], body });
    if (m[1] === 'staff_sr3p_set_aside') for (const p of body.p_pairs as { b: string; k: string | null }[]) { const q = queue.find((x) => x.id === p.b); if (q) q.assigned_bike_id = p.k; }
  });
  return out;
}
const ALL_SET = { ok: true, set: PEOPLE.map((_, i) => uuid(i + 1)) };

test.describe('@staff:satride the Saturday ride, round two: leads, balance, bikes set aside', () => {
  test('List: the leads per group, the balance warns past the riders-per-lead number, a lead opens on their own group', async ({ page }) => {
    await boot(page, [sess(SOON)], rows(SOON));
    await open(page, 'list');
    const card = sec(page).locator('.sr3p-card-leads');
    await expect(card.locator('.sr3p-g')).toHaveCount(2);
    // Beginners: 8 riders, 1 lead, 3 per lead -> warned; Intermediate: 6 riders, 2 leads -> fine
    const beg = card.locator('.sr3p-g').nth(0), int = card.locator('.sr3p-g').nth(1);
    await expect(beg).toContainText('Mona Staff');
    await expect(beg).toHaveClass(/sr3p-over/);
    await expect(beg.locator('.sr3p-warn')).toContainText('Over 3 riders per lead');
    await expect(int).not.toHaveClass(/sr3p-over/);
    await expect(int).toContainText('Guest Lead');
    // the staff account leading Beginners sees its own group first, and All on a tap
    const mine = sec(page).locator('.sr3p-mine .filter-pill');
    await expect(mine.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(sec(page).locator('.sr2-row')).toHaveCount(8);
    await mine.nth(1).click();
    await expect(sec(page).locator('.sr2-row')).toHaveCount(14);
    // Requests shows the balance too
    expect(await page.evaluate(`(()=>{const s=_sr2Sess();return _sr3pBal(s,_sr2Rows(s.id),'int');})()`)).toEqual({ n: 6, l: 2, over: false });
  });

  test('picking leads: a staff account, a rider found by name, a typed name; each saved at once', async ({ page }) => {
    const q = rows(SOON);
    await boot(page, [sess(SOON)], q, { 'rpc:staff_sr3p_set_leads': { ok: true, n: 1 } });
    const w = rpcs(page, q);
    await open(page, 'list');
    await sec(page).locator('.sr3p-card-leads .sr3p-edit').nth(1).click();
    const pop = page.locator('#confirm-modal .sr3p-pop');
    await expect(pop.locator('.sr3p-cur-li')).toHaveCount(2);
    await pop.locator('.sr3p-pick', { hasText: 'Rami Desk' }).click();
    await expect.poll(() => w.filter((x) => x.t === 'staff_sr3p_set_leads').at(-1)?.body).toEqual({ p_session: SOON, p_group: 'int', p_leads: [{ c: 'c7' }, { n: 'Guest Lead' }, { u: 'u-2' }],
      p_expected: ['c:c7', 'n:Guest Lead'] }); // the list it was built on (20261225200100)
    await pop.locator('.sr2-opt', { hasText: 'Rider' }).click();
    await pop.locator('#sr3p-q').fill('Bilal');
    await pop.locator('.sr3p-pick', { hasText: 'Bilal Qasim' }).click();
    await expect.poll(() => (w.filter((x) => x.t === 'staff_sr3p_set_leads').at(-1)?.body.p_leads as Row[])?.length).toBe(4);
    await pop.locator('.sr2-opt', { hasText: 'Name' }).click();
    await pop.locator('#sr3p-nm').fill('  Visiting   Coach ');
    await pop.locator('.sr3p-add').click();
    await expect.poll(() => w.filter((x) => x.t === 'staff_sr3p_set_leads').at(-1)?.body.p_leads).toEqual([{ c: 'c7' }, { n: 'Guest Lead' }, { u: 'u-2' }, { c: 'c14' }, { n: 'Visiting Coach' }]);
    await pop.locator('.sr3p-rm').first().click();
    await expect.poll(() => (w.filter((x) => x.t === 'staff_sr3p_set_leads').at(-1)?.body.p_leads as Row[])?.length).toBe(4);
    await pop.locator('.modal-footer .btn-secondary').click();
    await expect(sec(page).locator('.sr3p-card-leads .sr3p-g').nth(1)).toContainText('Visiting Coach');
  });

  test('a save over leads another desk changed is refused: the list is read again and said, nobody is dropped (app45-3)', async ({ page }) => {
    const q = rows(SOON);
    let leads: Row[] = LEADS.leads as Row[], refuse = true;
    await boot(page, [sess(SOON)], q);
    const body = (o: unknown, status = 200) => ({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    await page.route(/\/rest\/v1\/rpc\/staff_sr3p_leads\b/, (r) => r.fulfill(body({ ...LEADS, leads })));
    const sent: Row[] = [];
    await page.route(/\/rest\/v1\/rpc\/staff_sr3p_set_leads\b/, (r) => {
      sent.push(r.request().postDataJSON() as Row);
      if (!refuse) return r.fulfill(body({ ok: true, n: 4 }));
      leads = [...LEADS.leads, { g: 'int', u: null, c: 'c10', n: 'Fahad Zaki' }] as Row[]; // the other desk's addition
      return r.fulfill(body({ code: 'P0001', message: 'STALE: the leads changed' }, 400));
    });
    await open(page, 'list');
    await sec(page).locator('.sr3p-card-leads .sr3p-edit').nth(1).click();
    const pop = page.locator('#confirm-modal .sr3p-pop');
    await expect(pop.locator('.sr3p-cur-li')).toHaveCount(2);
    await pop.locator('.sr3p-pick', { hasText: 'Rami Desk' }).click();
    await expect(pop).toContainText('just changed on another device');
    await expect(pop.locator('.sr3p-cur-li')).toHaveCount(3);
    await expect(pop).toContainText('Fahad Zaki');
    refuse = false;
    await pop.locator('.sr3p-pick', { hasText: 'Rami Desk' }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({ p_expected: ['c:c7', 'n:Guest Lead', 'c:c10'], p_leads: [{ c: 'c7' }, { n: 'Guest Lead' }, { c: 'c10' }, { u: 'u-2' }] });
  });

  test('leads read again while the picker is open: the save still names the list the picker was built on, so the other desk is not dropped (app45-3)', async ({ page }) => {
    const q = rows(SOON);
    let leads: Row[] = LEADS.leads as Row[];
    await boot(page, [sess(SOON)], q);
    const body = (o: unknown, status = 200) => ({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    await page.route(/\/rest\/v1\/rpc\/staff_sr3p_leads\b/, (r) => r.fulfill(body({ ...LEADS, leads })));
    // as the database does: the list must be the one it holds, or STALE
    const key = (x: Row) => (x.u ? 'u:' + x.u : x.c ? 'c:' + x.c : 'n:' + x.n);
    const sent: Row[] = [];
    await page.route(/\/rest\/v1\/rpc\/staff_sr3p_set_leads\b/, (r) => {
      const b = r.request().postDataJSON() as Row;
      sent.push(b);
      const now = leads.filter((x) => x.g === 'int').map(key);
      if (JSON.stringify(b.p_expected) !== JSON.stringify(now)) return r.fulfill(body({ code: 'P0001', message: 'STALE: the leads changed' }, 400));
      leads = [...leads.filter((x) => x.g !== 'int'), ...(b.p_leads as Row[]).map((x) => ({ g: 'int', u: x.u ?? null, c: x.c ?? null, n: x.n ?? 'Saved' }))];
      return r.fulfill(body({ ok: true, n: 1 }));
    });
    await open(page, 'list');
    await sec(page).locator('.sr3p-card-leads .sr3p-edit').nth(1).click();
    const pop = page.locator('#confirm-modal .sr3p-pop');
    await expect(pop.locator('.sr3p-pick', { hasText: 'Rami Desk' })).toBeEnabled();
    // another desk adds Fahad; five minutes later a repaint of this page reads the leads again
    leads = [...LEADS.leads, { g: 'int', u: null, c: 'c10', n: 'Fahad Zaki' }] as Row[];
    await page.evaluate(`S._sr3p.at-=301e3;renderStaffQueue();`);
    await expect.poll(() => page.evaluate(`_sr3pLeads(_sr2Sess().id,'int').length`)).toBe(3);
    await pop.locator('.sr3p-pick', { hasText: 'Rami Desk' }).click();
    await expect(pop).toContainText('just changed on another device');
    expect(sent[0]).toMatchObject({ p_expected: ['c:c7', 'n:Guest Lead'], p_leads: [{ c: 'c7' }, { n: 'Guest Lead' }, { u: 'u-2' }] });
    await expect(pop.locator('.sr3p-cur-li')).toHaveCount(3);
    await expect(pop).toContainText('Fahad Zaki');
    // the next add is over the list just read, and the one after it over the list just saved
    await pop.locator('.sr3p-pick', { hasText: 'Rami Desk' }).click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(pop.locator('.sr3p-rm').first()).toBeEnabled();
    await pop.locator('.sr3p-rm').first().click();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]).toMatchObject({ p_expected: ['c:c7', 'n:Guest Lead', 'c:c10', 'u:u-2'], p_leads: [{ n: 'Guest Lead' }, { c: 'c10' }, { u: 'u-2' }] });
    await expect(pop.locator('.sr3p-rm').first()).toBeEnabled();
    await expect(pop.locator('.sr3p-cur-li')).toHaveCount(3);
  });

  test('Set aside bikes: by type and fitted size, the rest listed with a warning, one changed by hand, printed in bike order', async ({ page }) => {
    const q = rows(SOON);
    await boot(page, [sess(SOON)], q, { 'rpc:staff_sr3p_set_aside': ALL_SET });
    const w = rpcs(page, q);
    await open(page, 'list');
    const card = sec(page).locator('.sr3p-card-aside');
    await card.locator('.sr3p-go').click();
    await expect(page.locator('#confirm-modal')).toContainText('Set aside 6 bikes');
    await expect(page.locator('#confirm-modal')).toContainText('No bike set aside: 5');
    await page.locator('#confirm-modal .btn-primary').click();
    const sent = () => w.find((x) => x.t === 'staff_sr3p_set_aside')?.body as { p_pairs: { b: string; k: string }[] } | undefined;
    await expect.poll(() => sent()?.p_pairs.length).toBe(6);
    // only riders an M frame fits (171-185 on a Hybrid, 173-179 on a Road), never an own-bike rider
    const fitted = [4, 7, 8, 10, 11, 12].map(uuid).sort();
    expect(sent()!.p_pairs.map((p) => p.b).sort()).toEqual(fitted);
    expect(new Set(sent()!.p_pairs.map((p) => p.k)).size).toBe(6);
    await expect(card.locator('.sr2-ul').first().locator('.sr2-li')).toHaveCount(6);
    await expect(card.locator('.sr3p-none-h')).toContainText('No bike set aside: 5');
    // in bike-number order
    const nums = await card.locator('.sr2-ul').first().locator('.sr2-li b').allTextContents();
    expect(nums.map((x) => Number(x.replace(/\D/g, '')))).toEqual([...nums.map((x) => Number(x.replace(/\D/g, '')))].sort((a, b) => a - b));
    // one by hand: Bilal (192 cm) gets the last free bike, shown under other sizes
    await card.locator('.sr2-li', { hasText: 'Bilal Qasim' }).locator('.sr3p-chg').click();
    const pop = page.locator('#confirm-modal .sr3p-pop');
    await expect(pop).toContainText('No free bike fits.');
    await pop.locator('.sr3p-ab-f .btn-sm').first().click();
    await pop.locator('.sr2-pop-row').first().click();
    await expect.poll(() => w.filter((x) => x.t === 'staff_sr3p_set_aside').at(-1)?.body.p_pairs).toEqual([{ b: uuid(14), k: expect.any(String) }]);
    await expect(card.locator('.sr2-ul').first().locator('.sr2-li')).toHaveCount(7);
    // the prep sheet's print: the leads and the bikes in bike order
    const sheet = await page.evaluate(`new Promise(res=>{S._rxTap=h=>{res(h);return true;};_sr2PrepPrint();})`) as string;
    expect(sheet).toContain('Ride leads');
    expect(sheet).toContain('Mona Staff');
    expect(sheet).toContain('Bikes set aside');
    expect(sheet.indexOf('Bike 20')).toBeLessThan(sheet.indexOf('Bike 26'));
  });

  test('Morning: the row reads the bike set aside, and the check-in claims it (no bike sent, the reservation is taken)', async ({ page }) => {
    const q = rows(TODAY, (i) => (i === 6 ? { assigned_bike_id: 'bk3' } : {}));
    await boot(page, [sess(TODAY)], q);
    const w = rpcs(page, q);
    await open(page, 'morning');
    await sec(page).locator('.sr3p-mine .filter-pill').nth(1).click();
    await expect(row(page, 7).locator('.sr2-l2')).toContainText('Bike 23');
    await row(page, 7).locator('.sr2-ci').click();
    await expect.poll(() => w.find((x) => x.t === 'staff_checkin')?.body).toMatchObject({ p_booking_id: uuid(7), p_bike_id: null });
  });

  test('a database without the functions: no leads, no balance, no Set aside, no error', async ({ page }) => {
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page, [sess(SOON)], rows(SOON), { 'rpc:staff_sr3p_leads': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_sr3p_leads' } } });
    await open(page, 'list');
    await expect(sec(page).locator('.sr2-card-prep')).toBeVisible();
    await expect(sec(page).locator('.sr3p-card-leads,.sr3p-card-aside,.sr3p-mine')).toHaveCount(0);
    await expect(page.locator('.toast-error,.toast.error')).toHaveCount(0);
    expect(errs).toEqual([]);
  });

  test('a phone, 390 by 844: the cards fit, 44 px targets, nothing sideways', async ({ page }) => {
    await boot(page, [sess(SOON)], rows(SOON), { 'rpc:staff_sr3p_set_aside': ALL_SET }, 390, 844);
    await open(page, 'list');
    const card = sec(page).locator('.sr3p-card-leads');
    await card.scrollIntoViewIfNeeded();
    for (const b of await sec(page).locator('.sr3p-edit,.sr3p-go').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(`document.documentElement.scrollWidth<=window.innerWidth+1`)).toBe(true);
    await card.locator('.sr3p-edit').first().click();
    // the pop-up is drawn again once the leads are read afresh (full review 2026-12-22, app45-3), and a box asked of
    // the node just replaced is null: asked until there is one
    const boxes: { x: number; width: number }[] = [];
    await expect.poll(async () => { const b = await page.locator('#confirm-modal .sr3p-pop').boundingBox(); if (b) boxes.push(b); return boxes.length; }).toBeGreaterThan(0);
    const box = boxes[boxes.length - 1];
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(391);
  });
});
