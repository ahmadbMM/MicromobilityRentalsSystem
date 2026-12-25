import { test, expect, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Team round B (2026-12-18, migration 20261218150000): Team > Rota (session_crew planned a week at a time, written as the
// desk's crew pop-up writes it, Copy last week), Tonight's crew on top of it (signed in today, hours logged), the view
// pills' counts, access hours that follow the rota (the editor's switch, the page's clock over staff_my_rota_windows),
// the close-out and the hours log marked against the rota, and Part-timers > Payroll by month with its CSV.

const ME = '11111111-1111-1111-1111-111111111111';
const SARA = '22222222-2222-2222-2222-222222222222';
const ALI = '33333333-3333-3333-3333-333333333333';
const NOOR = '44444444-4444-4444-4444-444444444444';
const VERA = '55555555-5555-5555-5555-555555555555';
const DAY = '2099-05-06'; // a Wednesday; its week runs Sunday 05-03 to Saturday 05-09
const NOW = new Date(`${DAY}T18:00:00+03:00`);
const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const sess = (id: string, date: string, time: string) => ({
  id, day: 'Wednesday', session_date: date, capacity: 40, status: 'open', created_at: 1, location: 'JCC', addons: null,
  bike_slots: JSON.stringify({ _time: time, _total: 40 }),
});
const sessions = [sess('j1', DAY, '19:00 - 22:00'), sess('j2', '2099-05-08', '19:00 - 22:00'), sess('p2', '2099-05-01', '19:00 - 22:00')];
const names: Record<string, string> = { [SARA]: 'Sara Desk', [ALI]: 'Ali Bikes', [NOOR]: 'Noor Lead', [VERA]: 'Vera Vol' };
const crew0 = () => [
  { id: 'cr-1', session_id: 'j1', staff_user_id: SARA, name: 'Sara Desk', role: 'desk' },
  { id: 'cr-2', session_id: 'j1', staff_user_id: ALI, name: 'Ali Bikes', role: 'bikes' },
  { id: 'cr-3', session_id: 'p2', staff_user_id: NOOR, name: 'Noor Lead', role: 'leader' },
];
const team = [
  { user_id: ME, email: 'owner@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
  { user_id: SARA, email: 'sara@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false },
  { user_id: ALI, email: 'ali@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false },
];
const people = [
  { user_id: SARA, name: 'Sara Desk', active: true, category: 'part_timer', place_id: 1 },
  { user_id: ALI, name: 'Ali Bikes', active: true, category: 'part_timer', place_id: 1 },
  { user_id: NOOR, name: 'Noor Lead', active: true, category: 'part_timer', place_id: 1 },
  { user_id: VERA, name: 'Vera Vol', active: true, category: 'volunteer', place_id: 1 },
];
const shifts = [
  { id: 1, part_timer_id: SARA, work_date: DAY, session_id: 'j1', kind_id: 1, hours: 3, rate: 25, amount: 75, note: '', payout_id: null },
  { id: 2, part_timer_id: NOOR, work_date: DAY, session_id: 'j1', kind_id: 1, hours: 2, rate: 25, amount: 50, note: '', payout_id: 5 },
];

type Sent = { m: string; url: string; body?: Record<string, unknown> };
async function serveCrew(page: Page, held: Record<string, unknown>[]) {
  const sent: Sent[] = [];
  await page.route(/\/rest\/v1\/session_crew/, async (r: Route) => {
    const m = r.request().method(), url = decodeURIComponent(r.request().url());
    if (m === 'GET') return r.fulfill({ status: 200, headers: { ...head, 'content-range': `0-${held.length}/${held.length}` }, body: JSON.stringify(held) });
    const id = url.match(/id=eq\.([^&]+)/)?.[1];
    if (m === 'POST') {
      const b = r.request().postDataJSON() as Record<string, unknown>;
      sent.push({ m, url, body: b });
      const x = { ...b, id: 'cr-' + (held.length + 10), name: names[String(b.staff_user_id)] || 'staff' };
      held.push(x);
      return r.fulfill({ status: 201, headers: head, body: JSON.stringify([x]) });
    }
    if (m === 'PATCH') {
      const b = r.request().postDataJSON() as Record<string, unknown>;
      sent.push({ m, url, body: b });
      const was = url.match(/role=eq\.([a-z]+)/)?.[1], x = held.find((y) => y.id === id && (!was || y.role === was));
      if (x) Object.assign(x, b);
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify(x ? [x] : []) });
    }
    if (m === 'DELETE') {
      sent.push({ m, url });
      const i = held.findIndex((y) => y.id === id), gone = i >= 0 ? held.splice(i, 1) : [];
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify(gone.map((x) => ({ id: x.id }))) });
    }
    return r.fallback();
  });
  return sent;
}
async function boot(page: Page, path: string, x: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, {
    sessions, part_timers: people, part_timer_places: [{ id: 1, name: 'JCC', active: true }],
    part_timer_kinds: [{ id: 1, name: 'Welcome', rate: 25, active: true }], part_timer_shifts: shifts,
    part_timer_payouts: [{ id: 5, part_timer_id: NOOR, paid_on: DAY, method: 'cash', note: '', hours: 2, amount: 50, entries: 1 }],
    'rpc:staff_part_timer_accounts': [], 'rpc:staff_operator_list': [], 'rpc:staff_team_list': team, 'rpc:staff_team_access_hours': [],
    'rpc:staff_team_more': [{ user_id: SARA, last_sign_in_at: `${DAY}T12:00:00Z` }, { user_id: ALI, last_sign_in_at: '2099-05-01T12:00:00Z' }],
    'rpc:staff_crew_people': [SARA, ALI, NOOR].map((u) => ({ user_id: u, name: names[u], part_timer: true })),
    'rpc:staff_crew_links': [{ user_id: VERA, customer_id: 'c1', rider_name: 'Vera Rider', total_hours: 9, night_hours: 0 }],
    volunteer_hours: [{ customer_id: 'c1', hours: 4, worked_on: '2099-05-03' }],
    ...x,
  });
  const held = crew0();
  const sent = await serveCrew(page, held);
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
  return { held, sent };
}

test.describe('@staff:team team round B', () => {
  test('the clock follows the rota: on a shift with its margins, weekly hours too, unread shifts never shut', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, {});
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    const r = await page.evaluate(`(()=>{
      const at=s=>new Date(s),h={rota:{b:60,a:30}},hw={rota:{b:0,a:0},all:{3:[['10:00','11:00']]}};
      S._myRota=[{starts_at:'2099-05-06T16:00:00Z',ends_at:'2099-05-06T19:00:00Z',role:'desk'}]; // 19:00-22:00 KSA
      const out=[_axhAnyIn(h,at('2099-05-06T15:10:00Z')),_axhAnyIn(h,at('2099-05-06T14:50:00Z')),_axhAnyIn(h,at('2099-05-06T19:20:00Z')),_axhAnyIn(h,at('2099-05-06T19:40:00Z')),
        _axhOpenIn(h,'sec','queue',at('2099-05-06T12:00:00Z')),_axhOpenIn(h,'act','refund',at('2099-05-06T12:00:00Z')),
        _axhAnyIn(hw,at('2099-05-06T07:30:00Z')),_axhAnyIn(hw,at('2099-05-06T09:00:00Z'))];
      S._myRota=null;out.push(_axhAnyIn(h,at('2099-05-06T09:00:00Z')));
      out.push(_axhSummary(h),_axhSummary({rota:{b:0,a:90},all:{3:[['10:00','11:00']]}}));return out;})()`);
    expect(r).toEqual([true, false, true, false, false, true, true, false, true,
      'Shifts on the rota, from 1 h before to 30 min after', 'Shifts on the rota, from 0 min before to 90 min after · Wed 10:00–11:00']);
  });

  test('a rota-only account off its shifts sees the locked page with its next shift', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { 'rpc:staff_my_rota_windows': [{ session_id: 'j2', starts_at: '2099-05-08T16:00:00Z', ends_at: '2099-05-08T19:00:00Z', role: 'desk' }] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk',access_hours:{rota:{b:60,a:60}}},'u-rota')`);
    const lock = page.locator('#axh-lock');
    await expect(lock).toContainText('Outside your access hours');
    await expect(lock).toContainText('Shifts on the rota, from 1 h before to 1 h after');
    await expect(lock.locator('.axh-next')).toHaveText('Next shift: Fri 19:00. You can come in from Fri 18:00.');
  });

  // full review 2026-12-25 css-1#3: the remove button's hit area reached over the select's arrow, and it asks nothing
  test('Rota on a touch screen: the role select is tapped to its edge, and remove is a 44px target', async ({ page }) => {
    await boot(page, '/team/rota');
    test.skip(!(await page.evaluate(() => matchMedia('(pointer:coarse)').matches)), 'a touch screen');
    const chip = page.locator('#tab-team .rta-week .rta-s[data-sid="j1"] .rta-chip').first();
    await chip.scrollIntoViewIfNeeded();
    const r = await chip.evaluate((c) => {
      const s = c.querySelector('select')!.getBoundingClientRect(), x = c.querySelector('.rta-x')!.getBoundingClientRect(), y = s.top + s.height / 2;
      const on = (px: number, py: number) => document.elementFromPoint(px, py)?.closest('select,.rta-x')?.tagName;
      return { edge: on(s.right - 1, y), gap: x.left - s.right, w: x.width, over: [on(x.left - 1.5, y), on(x.right + 1.5, y), on(x.left + 20, x.top - 1.5), on(x.left + 20, x.bottom + 1.5)] };
    });
    expect(r.edge).toBe('SELECT');
    expect(r.w).toBe(40);
    expect(r.over).toEqual(['BUTTON', 'BUTTON', 'BUTTON', 'BUTTON']);
  });

  test('Rota: the week with its crew, add, change role, remove, Copy last week; Tonight\'s crew; the pills\' counts', async ({ page }) => {
    const { sent } = await boot(page, '/team/rota');
    const tab = page.locator('#tab-team');
    await expect(tab.locator('.tm-views [data-view="rota"]')).toHaveClass(/active/);
    const j1 = tab.locator('.rta-week .rta-s[data-sid="j1"]');
    await expect(j1.locator('.rta-chip')).toHaveCount(2);
    await expect(j1).toContainText('19:00 - 22:00');
    await expect(tab.locator('.rta-week .rta-s')).toHaveCount(2); // last week's p2 is not in this week
    await expect(tab.locator('.tm-views [data-view="rota"] .rta-n')).toHaveText('2');
    // tonight: Sara signed in and logged; Ali neither, and stands out
    const tn = tab.locator('.rta-tonight');
    await expect(tn.locator(`.rta-p[data-u="${SARA}"]`)).toContainText('Signed in today');
    await expect(tn.locator(`.rta-p[data-u="${SARA}"]`)).toContainText('Hours logged');
    await expect(tn.locator(`.rta-p[data-u="${ALI}"]`)).toHaveClass(/rta-miss/);
    await expect(tn.locator(`.rta-p[data-u="${ALI}"]`)).toContainText('Not signed in today');
    await expect(tn.locator(`.rta-p[data-u="${ALI}"]`)).toContainText('No hours yet');
    await expect(tab.locator('.rta-sum')).toContainText('Sara Desk');
    await expect(tab.locator('.rta-sum')).toContainText('3 h');
    // add Noor to Friday as leader; a short tap says what is missing
    const j2 = tab.locator('.rta-s[data-sid="j2"]');
    await j2.getByRole('button', { name: 'Add to crew' }).click();
    await expect(tab.locator('.rta-s[data-sid="j2"] .rta-err')).toHaveText('Choose a person.');
    await page.selectOption('#rta-who-j2', NOOR);
    await page.selectOption('#rta-role-j2', 'leader');
    await tab.locator('.rta-s[data-sid="j2"]').getByRole('button', { name: 'Add to crew' }).click();
    await expect(tab.locator('.rta-s[data-sid="j2"] .rta-chip')).toHaveCount(1);
    expect(sent.at(-1)).toMatchObject({ m: 'POST', body: { session_id: 'j2', staff_user_id: NOOR, role: 'leader' } });
    await expect(tab.locator('.tm-views [data-view="rota"] .rta-n')).toHaveText('3');
    // Ali's role: bikes -> sweeper, guarded on the role he had
    await tab.locator('.rta-s[data-sid="j1"] .rta-chip[data-crew="cr-2"] select').selectOption('sweeper');
    await expect.poll(() => sent.at(-1)?.m).toBe('PATCH');
    expect(sent.at(-1)!.url).toContain('role=eq.bikes');
    expect(sent.at(-1)!.body).toEqual({ role: 'sweeper' });
    // remove Ali
    await tab.locator('.rta-s[data-sid="j1"]').getByRole('button', { name: 'Remove · Ali Bikes' }).click();
    await expect(tab.locator('.rta-s[data-sid="j1"] .rta-chip')).toHaveCount(1);
    expect(sent.at(-1)!.m).toBe('DELETE');
    // Copy last week: Noor led last Friday, and is on this Friday already: nothing to add
    await tab.getByRole('button', { name: 'Copy last week' }).click();
    await expect(page.locator('#toast-container')).toContainText('Nothing to copy');
    // remove Noor from Friday, then Copy last week adds her back
    await tab.locator('.rta-s[data-sid="j2"]').getByRole('button', { name: 'Remove · Noor Lead' }).click();
    await expect(tab.locator('.rta-s[data-sid="j2"] .rta-chip')).toHaveCount(0);
    await tab.getByRole('button', { name: 'Copy last week' }).click();
    await page.locator('.confirm-box').getByRole('button', { name: 'Copy last week' }).click();
    await expect(tab.locator('.rta-s[data-sid="j2"] .rta-chip')).toHaveCount(1);
    expect(sent.at(-1)).toMatchObject({ m: 'POST', body: { session_id: 'j2', staff_user_id: NOOR, role: 'leader' } });
    // the week moves
    await tab.getByRole('button', { name: 'Previous week' }).click();
    await expect(tab.locator('.rta-week .rta-s[data-sid="p2"]')).toBeVisible();
    await expect(tab.getByRole('button', { name: 'This week' })).toBeEnabled();
  });

  test('Copy last week: two sessions alike this week and one last week, the crew goes to the first only (full review 2026-12-25, app-10#3)', async ({ page }) => {
    const { sent } = await boot(page, '/team/rota', { sessions: [...sessions, sess('j3', '2099-05-08', '19:00 - 22:00')] });
    const tab = page.locator('#tab-team');
    await expect(tab.locator('.rta-week .rta-s')).toHaveCount(3);
    await tab.getByRole('button', { name: 'Copy last week' }).click();
    await page.locator('.confirm-box').getByRole('button', { name: 'Copy last week' }).click();
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    await expect(page.locator('#toast-container')).toContainText('1');
    expect(sent.filter((x) => x.m === 'POST').map((x) => x.body!.staff_user_id)).toEqual([NOOR]);
  });

  test('an account whose hours follow the rota adds nobody to it, but still changes a role and removes (full review 2026-12-22, dbgrants-1)', async ({ page }) => {
    const { sent } = await boot(page, '/team/rota');
    const tab = page.locator('#tab-team');
    await expect(tab.getByRole('button', { name: 'Copy last week' })).toHaveCount(1);
    await page.evaluate(`S.staffRole='manager';S._myHours={rota:{b:60,a:30}};renderTeam()`);
    const j1 = tab.locator('.rta-s[data-sid="j1"]');
    await expect(j1.locator('.rta-chip')).toHaveCount(2);
    await expect(tab.getByRole('button', { name: 'Add to crew' })).toHaveCount(0);
    await expect(tab.getByRole('button', { name: 'Copy last week' })).toHaveCount(0);
    await expect(j1.locator('.rta-chip select')).toHaveCount(2);
    await page.evaluate(`_rtaCopy();_rtaAdd('j2')`);
    expect(sent.filter((x) => x.m === 'POST')).toHaveLength(0);
    // weekly hours without the rota: as before
    await page.evaluate(`S._myHours={all:{3:[['10:00','23:00']]}};renderTeam()`);
    await expect(tab.getByRole('button', { name: 'Copy last week' })).toHaveCount(1);
  });

  test('Access hours: Follow the rota with minutes before and after is saved and shown', async ({ page }) => {
    await boot(page, '/team');
    const calls: unknown[] = [];
    await page.route('**/rest/v1/rpc/staff_set_access_hours*', async (route) => {
      calls.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: head, body: 'true' });
    });
    const card = page.locator(`#tab-team .tm-acct[data-acct="${SARA}"]`);
    await card.locator('.tmx-fold').click(); // the row unfolds to its card (Team round A)
    await card.getByRole('button', { name: 'Set hours' }).click();
    await page.locator('#axh-rota-on').check();
    await expect(page.locator('#axh-rota-b')).toHaveValue('60');
    await page.locator('#axh-rota-a').selectOption('30');
    await page.locator('#axh-modal').getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_user: SARA, p_hours: { rota: { b: 60, a: 30 } } });
    await expect(card.locator('.axh-row')).toContainText('Shifts on the rota, from 1 h before to 30 min after');
    // the editor opens with it, and Open all the time clears it
    await card.getByRole('button', { name: 'Set hours' }).click();
    await expect(page.locator('#axh-rota-on')).toBeChecked();
    await page.locator('#axh-modal').getByRole('button', { name: 'Open all the time' }).click();
    await page.locator('#axh-modal').getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1]).toEqual({ p_user: SARA, p_hours: null });
  });

  test('the close-out and the log are marked against the rota; Payroll by place and person, with its CSV', async ({ page }) => {
    await boot(page, '/team/part-timers');
    const tab = page.locator('#tab-team');
    await expect(tab.locator('.pt-people')).toBeVisible();
    await expect(tab.locator('.tm-views [data-view="parttimers"] .rta-n')).toHaveText('4');
    // the log: Noor's hours on j1, where she was not on the crew
    await tab.locator('.pt-modes').getByRole('button', { name: 'All', exact: true }).click();
    await expect(tab.locator('.pt-entries tr[data-shift="2"]')).toContainText('Not on the rota');
    await expect(tab.locator('.pt-entries tr[data-shift="1"]')).not.toContainText('Not on the rota');
    // the close-out: Ali (on the crew, not logged) gets the hint; ticking Noor marks her
    await page.evaluate(`_ptcOpen('j1',[])`);
    const ali = page.locator(`#ptc-modal .ptc-row[data-who="${ALI}"]`), noor = page.locator(`#ptc-modal .ptc-row[data-who="${NOOR}"]`);
    await expect(ali.locator('.rta-mkw')).toHaveText('On the rota');
    await expect(noor.locator('.rta-mkw')).toHaveText('');
    await noor.locator('input[type=checkbox]').check();
    await expect(noor.locator('.rta-mkw')).toHaveText('Not on the rota');
    await ali.locator('input[type=checkbox]').check();
    await expect(ali.locator('.rta-mkw')).toHaveText('');
    await page.evaluate(`_ptcClose()`);
    // Payroll: May 2099, JCC: Sara 3 h unpaid 75, Noor 2 h paid 50, Vera 4 h volunteering
    const py = tab.locator('.tpy');
    await expect(py.locator('.tpy-m')).toContainText('2099');
    await expect(py.locator('.tpy-place')).toContainText('JCC');
    await expect(py.locator(`tr[data-pt="${SARA}"]`)).toContainText('SAR 75');
    await expect(py.locator(`tr[data-pt="${NOOR}"]`)).toContainText('SAR 50');
    await expect(py.locator(`tr[data-pt="${VERA}"]`)).toContainText('4 h');
    await expect(py.locator('.tpy-tot')).toContainText('9 h');
    await expect(py.locator('.tpy-tot')).toContainText('SAR 125');
    const dl = page.waitForEvent('download');
    await py.getByRole('button', { name: 'Export CSV' }).click(); // named as every other export (full review 2026-12-22, design-staff-6)
    const d = await dl;
    expect(d.suggestedFilename()).toBe('payroll-2099-05.csv');
    const csv = readFileSync(await d.path(), 'utf8');
    expect(csv).toContain('JCC,Sara Desk,Part-timer,3,75,0,75');
    expect(csv).toContain('JCC,Vera Vol,Volunteer,4,,,');
    // another month: its own volunteer read (the stub does not filter by date), no part-timer hours
    const vq = page.waitForRequest((q) => q.url().includes('/rest/v1/volunteer_hours') && decodeURIComponent(q.url()).includes('worked_on=gte.2099-04-01'));
    await py.getByRole('button', { name: 'Previous month' }).click();
    await vq;
    await expect(tab.locator('.tpy .tpy-m')).toContainText('April 2099');
    await expect(tab.locator(`.tpy tr[data-pt="${SARA}"]`)).toHaveCount(0);
  });
});
