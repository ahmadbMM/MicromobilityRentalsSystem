import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride section's Requests, round two (sr3, the owner's picks of 2026-12-13): the turnout target shared between
// staff devices (staff_sat_req_extras / staff_sat_target_set, 20261213200000), the requests' own filters kept on the
// device, the same person twice, and the last ride's desk note on the request and the Morning row. Invented riders only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const TODAY = ksa(new Date());
const FAR = '2099-10-24';
const PREV = '2099-10-17';
type Row = Record<string, unknown>;

const sess = (id: string, x: Row = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 200, spots: 12, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: false, meet_name: 'Corniche gate 4', bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
const PEOPLE: [string, string, boolean, number, string, string][] = [
  ['c1', 'Sara Haddad', true, 165, 'Own', 'int'], ['c2', 'Omar Aziz', false, 166, 'Any', 'beg'], ['c3', 'Lina Farouk', true, 167, 'Any', 'beg'],
  ['c4', 'Yousef Nasser', false, 181, 'Any', 'int'], ['c5', 'Maha Saleh', true, 169, 'Own', 'beg'], ['c6', 'Khalid Amin', false, 170, 'Hybrid', 'beg'],
  ['c7', 'Noor Jaber', true, 171, 'Any', 'int'], ['c8', 'Tariq Hamdan', false, 172, 'Any', 'beg'], ['c9', 'Reem Sabri', true, 173, 'Own', 'beg'],
  ['c10', 'Fahad Zaki', false, 174, 'Any', 'int'], ['c11', 'Dana Rahman', true, 175, 'Any', 'beg'], ['c12', 'Sami Odeh', false, 176, 'Any', 'beg'],
  ['c13', 'Huda Mansour', true, 158, 'Any', 'int'], ['c14', 'Bilal Qasim', false, 192, 'Any', 'int'],
];
const uuid = (n: number) => `b${String(n).padStart(7, '0')}-0000-4000-8000-000000000001`;
const rows = (sid: string, each: (i: number) => Row = () => ({}), base = 0) => PEOPLE.map(([cid, name, , h, ty, g], i) => ({
  id: uuid(base + i + 1), name, customer_id: cid, phone: '05500000' + String(i + 1).padStart(2, '0'), session_id: sid, session_day: 'Saturday', session_date: sid.slice(0, 10), queue_num: i + 1,
  status: 'waiting', paid: false, price: 0, registered_at: `2099-01-01T10:${String(i).padStart(2, '0')}:00Z`, approval: 'approved', type_preference: ty, height: h, ride_group: g,
  waiver_version: '2026-10-v3', bf_pass_at: null, coming_at: null, cancelled_at: null, cancel_reason: null, checked_in_at: null, ...each(i),
}));
const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false }];
const customers = PEOPLE.map(([id, name, , h], i) => ({ id, name, email: id + '@example.test', phone: '05500000' + String(i + 1).padStart(2, '0'), height: h, created_at: '2026-01-01T00:00:00Z' }));
const customer_tags = PEOPLE.filter((p) => p[2]).map(([cid]) => ({ customer_id: cid, tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }));
// c1 rode the ride before (its record says so), c2 a first-timer, c4 missed three of five
const records = PEOPLE.map(([c], i) => (i === 1 ? { c, rides: 0, given5: 0, missed5: 0, last: null } : i === 0 ? { c, rides: 12, given5: 5, missed5: 0, last: PREV }
  : i === 3 ? { c, rides: 4, given5: 5, missed5: 3, last: '2099-09-05' } : { c, rides: 2 + (i % 3), given5: 3, missed5: i % 2, last: '2099-10-10' }));
const bikes = Array.from({ length: 7 }, (_, i) => ({ id: 'bk' + i, name: 'R' + i, bike_number: 100 + i, type: i % 2 ? 'Road' : 'Hybrid', size: 'M', status: 'available', colors: [] }));
const requests = (each: (i: number) => Row = () => ({})) => rows(FAR, (i) => ({ ...(i < 4 ? { approval: 'pending' } : i === 13 ? { approval: 'rejected', status: 'cancelled', cancelled_by: 'staff' } : {}), ...each(i) }));

type Opt = { w?: number; h?: number; fx?: Fixtures };
async function boot(page: Page, sessions: Row[], queue: Row[], o: Opt = {}) {
  await page.setViewportSize({ width: o.w || 1440, height: o.h || 900 });
  await stubSupabase(page, { sessions, queue_entries: queue, bikes, tags, customers, customer_tags, staff_options: [], saturday_codes: [], saturday_code_rides: [], saturday_settings: [{ link_only: false }],
    'rpc:staff_sat_marks': { ok: true, riders: [] }, 'rpc:staff_sat_records': records, ...(o.fx || {}) });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0&&(S.customerTags||[]).length>0');
}
const open = async (page: Page, sid: string, stage = '') => {
  await page.evaluate(`S.staffRole='admin';setStaffTab('satride');_sr2SetRide('${sid}');${stage ? `S._sr2Sub='${stage}';` : ''}_sr2Paint()`);
  await expect(page.locator('#tab-satride .sr2')).toBeVisible();
  await page.waitForFunction(`!!(S._sr2R&&S._sr2R.by&&S._sr2R.sid==='${sid}')`);
};
const sec = (page: Page) => page.locator('#tab-satride');
const row = (page: Page, n: number) => page.locator(`#tab-satride .sr2-row[data-id="${uuid(n)}"]`);
function wire(page: Page) {
  const out: { t: string; body: Row }[] = [];
  page.on('request', (r) => {
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(r.url());
    if (rpc && r.method() === 'POST') out.push({ t: rpc[1], body: (r.postDataJSON() || {}) as Row });
  });
  return out;
}

test.describe('@staff:satride the Saturday ride, Requests round two (sr3)', () => {
  test('n1 the turnout target: set from the meter, sent to the server, approvals still needed, then how many over', async ({ page }) => {
    const w = wire(page);
    await boot(page, [sess(FAR, { hide_queue: true })], requests(), { fx: { 'rpc:staff_sat_req_extras': { t: null, n: [] }, 'rpc:staff_sat_target_set': 20 } });
    await open(page, FAR);
    const side = sec(page).locator('.sr2-side .sr2-meter');
    await expect(side.locator('.sr3r-tgt-set')).toHaveText('Set a turnout target');
    await side.locator('.sr3r-tgt-set').click();
    await page.locator('#prompt-input').fill('20');
    await page.locator('#confirm-modal .chrome-pact .btn-primary').click();
    await expect.poll(() => w.find((x) => x.t === 'staff_sat_target_set')?.body).toEqual({ p_session: FAR, p_target: 20 });
    const need = await page.evaluate(`_sr3rNeed(_sr2Rows('${FAR}'),20-_sr2Expected(_sr2Rows('${FAR}')))`);
    expect(need).toBeGreaterThan(0);
    await expect(side.locator('.sr3r-tgt')).toHaveText(`Approve about ${need} more to reach 20 expected`);
    // past the target: how many over, in the warning colour; it never blocks the approve buttons
    const ex = await page.evaluate(`_sr2Expected(_sr2Rows('${FAR}'))`) as number;
    await side.locator('.sr3r-tgt').click();
    await page.locator('#prompt-input').fill(String(ex - 3));
    await page.locator('#confirm-modal .chrome-pact .btn-primary').click();
    await expect(side.locator('.sr3r-tgt.over')).toHaveText(`About 3 over the target of ${ex - 3}`);
    await expect(row(page, 1).locator('.sr2-ok')).toBeEnabled();
    // a bad number is refused on the device
    await side.locator('.sr3r-tgt').click();
    await page.locator('#prompt-input').fill('99999');
    await page.locator('#confirm-modal .chrome-pact .btn-primary').click();
    await expect(page.locator('#prompt-input')).toHaveCount(0);
    expect(w.filter((x) => x.t === 'staff_sat_target_set').map((x) => x.body.p_target)).toEqual([20, ex - 3]);
    await expect(side.locator('.sr3r-tgt.over')).toBeVisible();
    // a phone: the target sits in the sticky meter's expected line
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sec(page).locator('.sr2-bar .sr2-meter .sr3r-tgt')).toBeVisible();
    // read-only: the words, no button
    await page.evaluate(`S.staffRole='manager';S._myView=['satride'];S._myEdit=[];_sr2Paint()`);
    await expect(sec(page).locator('button.sr3r-tgt')).toHaveCount(0);
    await expect(sec(page).locator('span.sr3r-tgt').first()).toBeVisible();
  });

  test('n1 a database without the functions: no target, no note, no error', async ({ page }) => {
    const gone = { __rpcError: { code: 'PGRST202', message: 'Could not find the function public.staff_sat_req_extras in the schema cache' } };
    await boot(page, [sess(FAR, { hide_queue: true })], requests(), { fx: { 'rpc:staff_sat_req_extras': gone } });
    await open(page, FAR);
    await page.waitForFunction('S._sr3rOff===true');
    await expect(sec(page).locator('.sr3r-tgt,.sr3r-note')).toHaveCount(0);
    await expect(page.locator('.toast.error, .toast-error')).toHaveCount(0);
  });

  test('n2 the requests\' filters behind the Filters button, kept on the device', async ({ page }) => {
    const prev = rows(PREV, (i) => (i === 6 ? { status: 'done', checked_in_at: PREV + 'T03:05:00Z' } : {}), 100);
    await boot(page, [sess(FAR, { hide_queue: true }), sess(PREV, { status: 'closed' })], [...requests(), ...prev]);
    await open(page, FAR, 'requests');
    const n = () => sec(page).locator('.sr2-row').count();
    expect(await n()).toBe(14);
    await sec(page).locator('.sr2-tools .f-show').click();
    const panel = sec(page).locator('#fm-sr2');
    // rode last Saturday: c1 by its record, c7 by this device's check-in on that ride
    await panel.locator('label', { hasText: 'Rode last Saturday' }).locator('input').check();
    await expect.poll(n).toBe(2);
    await expect(row(page, 1)).toBeVisible();
    await expect(row(page, 7)).toBeVisible();
    await panel.locator('label', { hasText: 'Rode last Saturday' }).locator('input').uncheck();
    await panel.locator('label', { hasText: 'Missed 2+ of last 5' }).locator('input').check();
    await expect.poll(n).toBe(1);
    await expect(row(page, 4)).toBeVisible();
    await panel.locator('label', { hasText: 'Missed 2+ of last 5' }).locator('input').uncheck();
    await panel.locator('label', { hasText: 'Bike type asked for' }).locator('select').selectOption('Hybrid');
    await expect.poll(n).toBe(1);
    await expect(row(page, 6)).toBeVisible();
    await panel.locator('label', { hasText: 'Bike type asked for' }).locator('select').selectOption('');
    const z = await page.evaluate(`_sr2Size(_qGet('${uuid(2)}'))`) as string;
    const want = await page.evaluate(`_sr2Rows('${FAR}').filter(e=>e.status!=='noshow'&&_sr2Size(e)==='${z}').length`);
    await panel.locator('label', { hasText: 'Bike size' }).locator('select').selectOption(z);
    await expect.poll(n).toBe(want);
    // the section's own filters with them: first ride and the group
    await panel.locator('label', { hasText: 'Bike size' }).locator('select').selectOption('');
    await panel.locator('label', { hasText: 'Group' }).locator('select').selectOption('int');
    await panel.locator('label', { hasText: 'First ride' }).locator('input').check();
    await expect.poll(n).toBe(0);
    await panel.locator('label', { hasText: 'First ride' }).locator('input').uncheck();
    await panel.locator('label', { hasText: 'Missed 2+ of last 5' }).locator('input').check();
    await expect.poll(n).toBe(1);
    await expect(sec(page).locator('.sr2-tools .f-show')).toContainText('(2)');
    // kept on this device: a reload opens with them
    expect(JSON.parse(await page.evaluate(`localStorage.getItem('cq_sr3r_f')`) as string)).toEqual({ grp: 'int', sr3rMiss: true });
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0&&(S.customerTags||[]).length>0');
    await open(page, FAR, 'requests');
    await expect.poll(n).toBe(1);
    // Clear puts every one back, and the device forgets them
    await sec(page).locator('.sr2-tools .f-clr').click();
    await expect.poll(n).toBe(14);
    expect(await page.evaluate(`localStorage.getItem('cq_sr3r_f')`)).toBeNull();
  });

  test('n3 the same person twice: a phone or a full name another request shares; the mark shows the other request', async ({ page }) => {
    // two riders added together as one group share the booker's phone (10 and 11): not marked
    const q: Row[] = requests((i) => (i === 2 ? { phone: '+966 55 000 0002' } : i === 6 ? { name: '  sami   ODEH ' } : i === 8 ? { name: 'Omar' } : i === 9 ? { name: 'omar' }
      : i === 10 ? { group_id: 'g1' } : i === 11 ? { group_id: 'g1', phone: '0550000011' } : {}));
    await boot(page, [sess(FAR, { hide_queue: true })], q);
    await open(page, FAR);
    const marked = await sec(page).locator('.sr2-row:has(.sr3r-dup)').evaluateAll((r) => r.map((x) => (x as HTMLElement).dataset.id).sort());
    expect(marked).toEqual([uuid(2), uuid(3), uuid(7), uuid(12)].sort());
    await expect(row(page, 2).locator('.sr3r-dup')).toHaveAttribute('aria-label', 'May be the same person as · Lina Farouk');
    await row(page, 2).locator('.sr3r-dup').click();
    const pop = page.locator('#confirm-modal .sr3r-pop');
    await expect(pop).toBeVisible();
    await expect(pop.locator('.modal-title')).toContainText('Omar Aziz');
    await expect(pop.locator('.sr3r-dp')).toHaveCount(1);
    await expect(pop.locator('.sr3r-dp')).toContainText('Lina Farouk');
    await expect(pop.locator('.sr3r-dp-why')).toContainText('Same phone');
    // the pop-up is centred
    const b = (await pop.boundingBox())!, vw = page.viewportSize()!.width;
    expect(Math.abs(b.x + b.width / 2 - vw / 2)).toBeLessThan(4);
    await pop.locator('.sr3r-dp-go').click();
    await expect(pop).toHaveCount(0);
    expect(await page.evaluate(`_sr2S().sel`)).toBe(uuid(3));
    await expect(row(page, 3)).toHaveClass(/\bsel\b/);
    await row(page, 7).locator('.sr3r-dup').click();
    await expect(pop.locator('.sr3r-dp-why')).toContainText('Same name');
    await expect(pop.locator('.sr3r-dp')).toContainText('Sami Odeh');
    // a phone: the mark stays on the name's line, and opens the same pop-up
    await page.locator('#confirm-modal .modal-footer .btn-secondary').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(row(page, 2).locator('.sr2-l1 .sr3r-dup')).toBeVisible();
    await row(page, 2).locator('.sr3r-dup').click();
    await expect(pop).toBeVisible();
    // not on the other stages
    await page.locator('#confirm-modal .modal-footer .btn-secondary').click();
    await page.evaluate(`_sr2Go('list')`);
    await expect(sec(page).locator('.sr3r-dup')).toHaveCount(0);
  });

  test('n4 the last ride\'s desk note on the request and on the Morning row, with that ride\'s date', async ({ page }) => {
    const fx = { 'rpc:staff_sat_req_extras': { t: null, n: [{ c: 'c2', d: '2099-10-10', n: 'Left ID at the desk, <b>check</b>' }] } };
    await boot(page, [sess(FAR, { hide_queue: true }), sess(TODAY)], [...requests(), ...rows(TODAY, () => ({}), 100)], { fx });
    await open(page, FAR, 'requests');
    const note = row(page, 2).locator('.sr3r-note');
    await expect(note).toContainText('Note from');
    await expect(note).toContainText('Left ID at the desk, <b>check</b>'); // escaped, read only
    await expect(note.locator('button,input,b')).toHaveCount(0);
    await expect(sec(page).locator('.sr3r-note')).toHaveCount(1);
    await page.evaluate(`S._sr2Sub='';_sr2SetRide('${TODAY}')`);
    await page.waitForFunction(`S._sr3r&&S._sr3r.sid==='${TODAY}'&&!S._sr3r.busy`);
    await expect(page.locator('#tab-satride .sr2-tab.active')).toHaveText('Morning');
    await expect(row(page, 102).locator('.sr3r-note')).toContainText('Left ID at the desk');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(row(page, 102).locator('.sr3r-note')).toBeVisible();
    // and not on the List or After
    await page.evaluate(`_sr2Go('after')`);
    await expect(sec(page).locator('.sr3r-note')).toHaveCount(0);
  });
});
