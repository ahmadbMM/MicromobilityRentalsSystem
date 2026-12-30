import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The part-timers' and volunteers' hours at a close-out (the owner, 2026-11-08: "when closing out a jcc or petromin
// session ask for part timers to add them their hours"; 2026-12-13: JCC Volunteers beside them, "the recommended option
// and apply it to the parttimers too"). Close out on a JCC or Petromin session opens, over the night's summary, one line
// per active part-timer and volunteer: a tick for who worked, the kind of work (part-timers) and the hours, filled with
// the night's hours. Part-timers' lines are saved as entries on the session at the kind's rate; volunteers' hours go to
// the volunteering hours of the rider account their staff account links (staff_crew_volunteer_hours). Other sessions,
// and accounts that are not admins, are not asked.

const JCC = '2020-01-01', PM = '2020-01-08-pw', SAT = '2020-01-04';
const JOUD = 'aaaaaaaa-0000-0000-0000-000000000001', ANMAR = 'aaaaaaaa-0000-0000-0000-000000000002', GONE = 'aaaaaaaa-0000-0000-0000-000000000003';
const VOL = 'aaaaaaaa-0000-0000-0000-000000000004', VOLNR = 'aaaaaaaa-0000-0000-0000-000000000005';
const slots = JSON.stringify({ _time: '19:00 - 22:00', _total: 10 });
const sessions = [
  { id: JCC, session_date: JCC, day: 'Wednesday', status: 'closed', capacity: 10, created_at: 1, bike_slots: slots },
  { id: PM, session_date: '2020-01-08', day: 'Wednesday', status: 'closed', capacity: 10, created_at: 2, bike_slots: slots, event_kind: 'community', ride_kind: 'petromin', needs_approval: false },
  { id: SAT, session_date: SAT, day: 'Saturday', status: 'closed', capacity: 10, created_at: 3, bike_slots: slots, event_kind: 'community', ride_kind: 'saturday', needs_approval: false },
];
const people = [
  { user_id: JOUD, name: 'Joud Part', active: true, place_id: 1, category: 'part_timer' },
  { user_id: ANMAR, name: 'Anmar Part', active: true, place_id: 1, category: 'part_timer' },
  { user_id: GONE, name: 'Gone Part', active: false, place_id: 1, category: 'part_timer' },
  { user_id: VOL, name: 'Vera Vol', active: true, place_id: 1, category: 'volunteer' },
  { user_id: VOLNR, name: 'Nora Vol', active: true, place_id: 1, category: 'volunteer' },
];
const kinds = [
  { id: 1, name: 'Customers check-in', rate: 30, active: true },
  { id: 2, name: 'Bikes handling', rate: 25, active: true },
];
const places = [{ id: 1, name: 'JCC', active: true }];
const links = [{ user_id: VOL, customer_id: 'c-vera', rider_name: 'Vera Rider', total_hours: 6, night_hours: 0 }];
const e = (id: string, sid: string, date: string) => ({
  id, session_id: sid, session_day: 'Wednesday', session_date: date, queue_num: 1, name: 'R ' + id, phone: '0550000001',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: true, price: 75, approval: 'approved',
  registered_at: '2020-01-01T10:00:00Z', checked_in_at: date + 'T19:10:00Z' });

async function boot(page: Page, x: Record<string, unknown> = {}) {
  await stubSupabase(page, {
    sessions, bikes: [], part_timers: people, part_timer_kinds: kinds, part_timer_shifts: [], part_timer_places: places,
    'rpc:staff_crew_links': links, 'rpc:staff_crew_volunteer_hours': { ok: true, n: 1, failed: [] },
    queue_entries: [e('j', JCC, JCC), e('p', PM, '2020-01-08'), e('s', SAT, SAT)], ...x,
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
}
function posts(page: Page, path: string) {
  const out: unknown[] = [];
  page.on('request', (r: Request) => {
    if (r.method() === 'POST' && r.url().includes(path)) out.push(r.postDataJSON());
  });
  return out;
}
async function closeOut(page: Page, sid: string, hours = true) {
  await page.evaluate(`closeOutSession('${sid}')`);
  await page.locator('#desk-sheet .ck-go').click(); // the close-night checklist comes first (D10, 2026-11-11)
  await page.locator('#confirm-modal .confirm-box button').filter({ hasText: /close out/i }).click();
  await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
  await expect(page.locator('#desk-sheet .ck-body')).toBeVisible(); // back on the page that closes the night (2026-12-30)
  if (hours) await page.locator('#desk-sheet').getByRole('button', { name: 'Add hours' }).click();
}
const dlg = (page: Page) => page.locator('#ptc-modal .ptc-box');
const line = (page: Page, who: string) => dlg(page).locator(`.ptc-row[data-who="${who}"]`);

test.describe('@staff:bookings part-timers and volunteers at close-out', () => {
  test('a JCC close-out lists every active part-timer and volunteer with the night\'s hours; the ticked ones are saved', async ({ page }) => {
    await boot(page);
    const shifts = posts(page, '/rest/v1/part_timer_shifts'), vols = posts(page, '/rpc/staff_crew_volunteer_hours');
    await closeOut(page, JCC);
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page)).toContainText('Part-timers’ and volunteers’ hours');
    await expect(dlg(page)).toContainText('7 PM'); // the night's one-line label: its start in the reader's clock
    // part-timers first, then volunteers; the inactive one is not listed; labels name the place
    await expect(dlg(page).locator('.ptc-row')).toHaveCount(4);
    await expect(dlg(page).locator('.ptc-row bdi')).toHaveText(['Joud Part', 'Anmar Part', 'Vera Vol', 'Nora Vol']);
    await expect(line(page, JOUD)).toContainText('JCC Part-timer');
    await expect(line(page, VOL)).toContainText('JCC Volunteer');
    // the night is 19:00 - 22:00: 3 hours on every line, nothing ticked
    await expect(line(page, JOUD).locator('input[data-num]')).toHaveValue('3');
    await expect(dlg(page).locator('input[type=checkbox]:checked')).toHaveCount(0);
    // a volunteer without a rider account cannot be ticked
    await expect(line(page, VOLNR)).toContainText('No rider account linked');
    await expect(line(page, VOLNR).locator('input[type=checkbox]')).toBeDisabled();
    // nothing ticked: refused
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page)).toContainText('Tick at least one person.');
    // Joud: tick, kind; Anmar: picking a kind ticks the line, hours changed; Vera: tick
    await line(page, JOUD).locator('input[type=checkbox]').check();
    await line(page, JOUD).locator('select').selectOption('1');
    await line(page, ANMAR).locator('select').selectOption('2');
    await line(page, ANMAR).locator('input[data-num]').fill('2.5');
    await expect(line(page, ANMAR).locator('input[type=checkbox]')).toBeChecked();
    await line(page, VOL).locator('input[type=checkbox]').check();
    await expect(page.locator('#ptc-total')).toHaveText('Total: 5.5 h · SAR 152.50 · Volunteering: 3 h');
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect.poll(() => shifts.length).toBe(1);
    expect(shifts[0]).toEqual([
      { part_timer_id: JOUD, kind_id: 1, work_date: JCC, session_id: JCC, hours: 3, rate: 30, note: '' },
      { part_timer_id: ANMAR, kind_id: 2, work_date: JCC, session_id: JCC, hours: 2.5, rate: 25, note: '' },
    ]);
    await expect.poll(() => vols.length).toBe(1);
    expect(vols[0]).toEqual({ p_session: JCC, p_rows: [{ user_id: VOL, hours: 3 }] });
    await expect(dlg(page)).toHaveCount(0);
    await expect(page.locator('#desk-sheet .ck-body')).toBeVisible(); // the night's page is still there
  });

  test('a ticked part-timer needs a kind and good hours; Skip sends nothing and the summary asks again', async ({ page }) => {
    await boot(page);
    const shifts = posts(page, '/rest/v1/part_timer_shifts');
    await closeOut(page, JCC);
    await line(page, ANMAR).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page)).toContainText('Choose the kind of work.');
    await line(page, ANMAR).locator('select').selectOption('1');
    await line(page, ANMAR).locator('input[data-num]').fill('30');
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page)).toContainText('Hours must be more than 0 and no more than 24.');
    // the backdrop does not close a dialog with a line ticked
    await page.locator('#ptc-modal .modal-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(dlg(page)).toBeVisible();
    await dlg(page).getByRole('button', { name: 'Skip' }).click();
    await expect(dlg(page)).toHaveCount(0);
    expect(shifts).toHaveLength(0);
    await page.locator('#desk-sheet').getByRole('button', { name: 'Add hours' }).click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('input[type=checkbox]:checked')).toHaveCount(0);
  });

  test('hours already logged on the session are listed, and the same person again is asked once', async ({ page }) => {
    await boot(page, {
      part_timer_shifts: [{ id: 7, part_timer_id: JOUD, work_date: JCC, session_id: JCC, kind_id: 2, hours: 4, rate: 25, amount: 100, note: '', payout_id: null }],
      'rpc:staff_crew_links': [{ ...links[0], night_hours: 2 }],
    });
    const shifts = posts(page, '/rest/v1/part_timer_shifts'), vols = posts(page, '/rpc/staff_crew_volunteer_hours');
    await closeOut(page, JCC);
    await expect(dlg(page).locator('.ptc-had')).toContainText('Joud Part · Bikes handling 4 h');
    await expect(dlg(page).locator('.ptc-had')).toContainText('Vera Vol · Volunteer 2 h');
    await line(page, JOUD).locator('select').selectOption('1');
    await line(page, JOUD).locator('input[data-num]').fill('1');
    await line(page, VOL).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page).locator('.ptc-dup')).toHaveText('Joud Part, Vera Vol already has hours on this session. Log these hours as well?');
    expect(shifts).toHaveLength(0);
    await dlg(page).getByRole('button', { name: 'Log as well' }).click();
    await expect.poll(() => shifts.length).toBe(1);
    expect(shifts[0]).toEqual([{ part_timer_id: JOUD, kind_id: 1, work_date: JCC, session_id: JCC, hours: 1, rate: 30, note: '' }]);
    await expect.poll(() => vols.length).toBe(1);
    expect(vols[0]).toEqual({ p_session: JCC, p_rows: [{ user_id: VOL, hours: 3 }], p_again: true }); // asked and confirmed: the server's ten-minute guard is told (full review 2026-12-25, lens-contract#2)
  });

  test('a volunteer another device logged meanwhile is asked about, not dropped, and what was saved is not sent again (full review 2026-12-25, lens-contract#2)', async ({ page }) => {
    await boot(page);
    const shifts = posts(page, '/rest/v1/part_timer_shifts'), vols: Record<string, unknown>[] = [];
    await page.route(/\/rpc\/staff_crew_volunteer_hours/, async (route) => {
      const b = route.request().postDataJSON() as Record<string, unknown>; vols.push(b);
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify(b.p_again === true ? { ok: true, n: 1, failed: [] } : { ok: true, n: 0, failed: [{ user_id: VOL, error: 'ALREADY_LOGGED' }] }) });
    });
    await closeOut(page, JCC);
    await line(page, JOUD).locator('select').selectOption('1');
    await line(page, VOL).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page).locator('.ptc-dup')).toHaveText('Vera Vol already has hours on this session. Log these hours as well?');
    expect(shifts).toHaveLength(1);
    await dlg(page).getByRole('button', { name: 'Log as well' }).click();
    await expect(dlg(page)).toHaveCount(0);
    expect(vols).toEqual([{ p_session: JCC, p_rows: [{ user_id: VOL, hours: 3 }] }, { p_session: JCC, p_rows: [{ user_id: VOL, hours: 3 }], p_again: true }]);
    expect(shifts).toHaveLength(1); // Joud's hours went once
  });

  test('a yes to one volunteer\'s repeat hours does not log another nobody was asked about twice (full review 2026-12-25, lens-contract#2)', async ({ page }) => {
    await boot(page, { 'rpc:staff_crew_links': [{ ...links[0], night_hours: 2 }, { ...links[0], user_id: VOLNR, customer_id: 'c-nora', rider_name: 'Nora Rider' }] });
    const vols: Record<string, unknown>[] = [];
    await page.route(/\/rpc\/staff_crew_volunteer_hours/, async (route) => {
      const b = route.request().postDataJSON() as Record<string, unknown>; vols.push(b);
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify(b.p_again === true ? { ok: true, n: 1, failed: [] } : { ok: true, n: 1, failed: [{ user_id: VOLNR, error: 'ALREADY_LOGGED' }] }) });
    });
    await closeOut(page, JCC);
    await line(page, VOL).locator('input[type=checkbox]').check();
    await line(page, VOLNR).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(dlg(page).locator('.ptc-dup')).toHaveText('Vera Vol already has hours on this session. Log these hours as well?');
    await dlg(page).getByRole('button', { name: 'Log as well' }).click();
    await expect(dlg(page).locator('.ptc-dup')).toHaveText('Nora Vol already has hours on this session. Log these hours as well?');
    expect(vols).toEqual([{ p_session: JCC, p_rows: [{ user_id: VOL, hours: 3 }, { user_id: VOLNR, hours: 3 }] }]); // Nora was not asked about: the server's guard stays on
    await dlg(page).getByRole('button', { name: 'Log as well' }).click();
    await expect(dlg(page)).toHaveCount(0);
    expect(vols[1]).toEqual({ p_session: JCC, p_rows: [{ user_id: VOLNR, hours: 3 }], p_again: true });
    expect(vols).toHaveLength(2);
  });

  test('a volunteer refused as already logged is named when the dialog was closed during the save (full review 2026-12-25, lens-contract#2)', async ({ page }) => {
    await boot(page);
    let answer = () => {}; const held = new Promise<void>((r) => { answer = r; }); let sent = 0;
    await page.route(/\/rpc\/staff_crew_volunteer_hours/, async (route) => {
      sent++; await held;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify({ ok: true, n: 0, failed: [{ user_id: VOL, error: 'ALREADY_LOGGED' }] }) });
    });
    await closeOut(page, JCC);
    await line(page, VOL).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect.poll(() => sent).toBe(1);
    await dlg(page).getByRole('button', { name: 'Skip' }).click();
    await expect(dlg(page)).toHaveCount(0);
    answer();
    await expect(page.locator('#toast-container')).toContainText('Hours could not be added for: Vera Vol');
    await expect(dlg(page)).toHaveCount(0);
  });

  test('tonight\'s crew comes ticked, and a Petromin night asks too, on its own day', async ({ page }) => {
    await boot(page);
    const shifts = posts(page, '/rest/v1/part_timer_shifts');
    await closeOut(page, PM);
    await page.evaluate(`_ptcClose();_ptcOpen('${PM}',['${ANMAR}','${VOL}'])`);
    await expect(line(page, ANMAR).locator('input[type=checkbox]')).toBeChecked();
    await expect(line(page, VOL).locator('input[type=checkbox]')).toBeChecked();
    await expect(line(page, JOUD).locator('input[type=checkbox]')).not.toBeChecked();
    await line(page, VOL).locator('input[type=checkbox]').uncheck();
    await line(page, ANMAR).locator('select').selectOption('2');
    await line(page, ANMAR).locator('input[data-num]').fill('5');
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect.poll(() => shifts.length).toBe(1);
    expect(shifts[0]).toEqual([{ part_timer_id: ANMAR, kind_id: 2, work_date: '2020-01-08', session_id: PM, hours: 5, rate: 25, note: '' }]);
  });

  test('a volunteer the server could not log is named', async ({ page }) => {
    await boot(page, { 'rpc:staff_crew_volunteer_hours': { ok: true, n: 0, failed: [{ user_id: VOL, error: 'NOT_LINKED' }] } });
    await closeOut(page, JCC);
    await line(page, VOL).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect(page.locator('#toast-container')).toContainText('Hours could not be added for: Vera Vol');
  });

  // Full review 2026-12-22 (app50-1): the part-timers' entries went in, the volunteers' call failed, and a second Save
  // sent the same entries again (money owed twice for the night). They come off the lines and join "already logged".
  test('a failed volunteer save after the part-timers went in does not send the part-timers again', async ({ page }) => {
    await boot(page, { 'rpc:staff_crew_volunteer_hours': { __rpcError: { status: 500, code: 'XX000', message: 'boom' } } });
    const shifts = posts(page, '/rest/v1/part_timer_shifts'), vols = posts(page, '/rpc/staff_crew_volunteer_hours');
    await closeOut(page, JCC);
    await line(page, JOUD).locator('input[type=checkbox]').check();
    await line(page, JOUD).locator('select').selectOption('1');
    await line(page, VOL).locator('input[type=checkbox]').check();
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect.poll(() => vols.length).toBe(1);
    await expect(dlg(page)).toBeVisible(); // still open: the volunteer's hours are not in
    await expect(line(page, JOUD).locator('input[type=checkbox]')).not.toBeChecked();
    await expect(line(page, VOL).locator('input[type=checkbox]')).toBeChecked();
    await expect(dlg(page).locator('.ptc-had')).toContainText('Joud Part');
    await dlg(page).getByRole('button', { name: 'Save hours' }).click();
    await expect.poll(() => vols.length).toBe(2);
    expect(shifts).toHaveLength(1); // the part-timer's entry went in once
  });

  test('a Saturday ride is not asked, nor is an account that is not an admin', async ({ page }) => {
    await boot(page);
    await closeOut(page, SAT, false);
    await page.waitForTimeout(400);
    await expect(dlg(page)).toHaveCount(0);
    await expect(page.locator('#desk-sheet').getByRole('button', { name: 'Add hours' })).toHaveCount(0);
    await page.evaluate(`_dkClose();S.staffRole='frontdesk'`);
    await closeOut(page, JCC, false);
    await page.waitForTimeout(400);
    await expect(dlg(page)).toHaveCount(0);
    await expect(page.locator('#desk-sheet').getByRole('button', { name: 'Add hours' })).toHaveCount(0); // the hours are an admin's
  });
});
