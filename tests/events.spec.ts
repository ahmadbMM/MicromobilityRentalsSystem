import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Events (options 58, 59, 60 and 64, migration 20261231170800): a race's or a trip's own window with its figures, its plan and,
// on the AlUla trip, its villas; the tasks a person owes on their Dashboard; and the admins' switch that stops new bookings
// until an hour, with one line for riders. Invented people only.
const DAY = '2099-01-10';
const NOW = new Date(`${DAY}T12:00:00+03:00`);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
const ME = '11111111-1111-4111-8111-111111111111', SARA = '22222222-2222-4222-8222-222222222222';
const AL = '2099-01-21-al', ALW = '2099-01-21-al-2', T1 = '2099-02-06-t100r';
const trip = (x: Record<string, unknown> = {}) => ({ id: AL, session_date: '2099-01-21', day: 'Wednesday', status: 'open', capacity: 20, created_at: 1, event_kind: 'community', ride_kind: 'alula',
  needs_approval: true, hide_queue: true, spots: 20, open_to_all: false, paid_ride: true, price: 900, location: 'AlUla', gender_only: 'male', title: 'AlUla Trail Race Trip', title_ar: 'رحلة سباق درب العلا',
  bike_slots: '{"_time":"15:00 - 15:00","_out":"2099-01-23"}', ...x });
const race = { id: T1, session_date: '2099-02-06', day: 'Friday', status: 'open', capacity: 40, created_at: 1, event_kind: 'community', ride_kind: 't100r', needs_approval: false, spots: 40, paid_ride: true, price: 200, title: 'T100', bike_slots: '{"_time":"06:00 - 12:00"}' };
const q = (id: string, sid: string, n: number, name: string, x: Record<string, unknown> = {}) => ({ id, session_id: sid, session_day: 'Wednesday', session_date: sid.slice(0, 10), queue_num: n, name, phone: '+966500000001',
  type_preference: 'None', size: '', status: 'waiting', paid: false, price: 900, approval: 'approved', registered_at: '2099-01-02T10:00:00Z', customer_id: 'c' + id, race_reg: null, al_race: '23', villa: null, ...x });
const cust = (id: string, name: string, x: Record<string, unknown> = {}) => ({ id: 'c' + id, name, phone: '+966500000001', gender: 'male', birth_date: '1990-01-01', nationality: 'Saudi Arabia', ...x });
const task = (id: number, title: string, x: Record<string, unknown> = {}) => ({ id, sid: AL, title, due: null, who: null, who_name: '', done_at: null, done_by: null, ...x });
type J = Record<string, unknown>;

// A stand-in for the migration's functions: what the page sends is kept, the answers follow it.
async function rpcs(page: Page, plans: Record<string, { tasks: J[]; villas: J[] }>, over: Record<string, unknown> = {}) {
  const calls: { fn: string; a: J }[] = [];
  let next = 900;
  await page.route(/\/rpc\/(staff_event_\w+|staff_villas_set|staff_set_al_villa|staff_book_stop)/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    const fn = route.request().url().match(/rpc\/(\w+)/)![1], a = (route.request().postDataJSON() || {}) as J;
    calls.push({ fn, a });
    let out: unknown = over[fn];
    if (out === undefined) {
      const P = plans[String(a.p_session)] || { tasks: [], villas: [] };
      if (fn === 'staff_event_brief') out = { ok: true, stop: null, mine: [], left: {} };
      else if (fn === 'staff_event_plan') out = { ok: true, tasks: P.tasks, villas: P.villas, people: [{ id: ME, name: 'Huda' }, { id: SARA, name: 'Sara' }] };
      else if (fn === 'staff_event_task_add') out = { ok: true, tasks: (a.p_rows as J[]).map((r) => task(next++, String(r.title), { sid: a.p_session, due: r.due, who: r.who, who_name: r.who === SARA ? 'Sara' : '' })) };
      else if (fn === 'staff_event_task_set') { const p = a.p_patch as J, t = Object.values(plans).flatMap((x) => x.tasks).find((x) => x.id === a.p_id) || task(Number(a.p_id), 'Task'); out = { ok: true, task: { ...t, ...p, ...('done' in p ? { done_at: p.done ? '2099-01-10T09:00:00Z' : null, done_by: 'Huda' } : {}) } }; }
      else if (fn === 'staff_villas_set') out = { ok: true, villas: (a.p_villas as J[]).map(({ n, b }) => ({ n, b })), moved: 0 };
      else if (fn === 'staff_set_al_villa') out = true;
      else if (fn === 'staff_book_stop') out = { ok: true, stop: a.p_until ? { until: String(a.p_until).replace(/\.\d+Z$/, 'Z'), en: a.p_en, ar: a.p_ar } : null };
    }
    return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(out) });
  });
  return calls;
}
async function boot(page: Page, fx: J, plans: Record<string, { tasks: J[]; villas: J[] }> = {}, over: J = {}, tab = 'queue') {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { bikes: [], volunteer_shifts: [], ...fx });
  const calls = await rpcs(page, plans, over);
  await unlockStaff(page);
  await page.addInitScript((me) => localStorage.setItem('cq_role_uid', me), ME);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('${tab}')`);
  return calls;
}
const win = (page: Page) => page.locator('#evx [role="dialog"]');

test.describe('@staff:events a race or a trip in one window', () => {
  test('the figures, and each number opens its list', async ({ page }) => {
    await boot(page, {
      sessions: [race], customers: [cust('a', 'Ali Saleh'), cust('b', 'Badr Nasser', { nationality: null }), cust('d', 'Dana Omar', { gender: 'female' })],
      queue_entries: [q('a', T1, 1, 'Ali Saleh', { paid: true, price: 200, tri_race: 'spr_ind', type_preference: 'Road', height: 178 }), q('b', T1, 2, 'Badr Nasser', { price: 200, type_preference: 'Own' }), q('d', T1, 3, 'Dana Omar', { price: 200, tri_race: 'visitor' })],
      bikes: [{ id: 'b1', name: 'B1', type: 'Road', size: 'M', status: 'available', code: 'R1' }],
      volunteer_shifts: [{ customer_id: 'cd', status: 'accepted' }, { customer_id: 'ca', status: 'interested' }],
    });
    await page.evaluate(`_evxOpen('${T1}')`);
    const tile = (k: string) => win(page).locator(`[data-evx-k="${k}"]`);
    await expect(tile('all')).toContainText('/ 40');
    await expect(tile('paid').locator('strong')).toHaveText('1');
    await expect(tile('owe').locator('strong')).toHaveText('2');
    await expect(tile('miss').locator('strong')).toHaveText('1');
    await expect(tile('vol').locator('strong')).toHaveText('1');
    await expect(tile('vol')).toContainText('1 waiting');
    await expect(win(page).locator('.evx-bk')).toContainText('Road');
    await tile('miss').click();
    await expect(win(page).locator('.evx-row')).toHaveCount(1);
    await expect(win(page).locator('.evx-row')).toContainText('Badr Nasser');
    await expect(win(page).locator('.evx-row')).toContainText('Nationality · Race or distance');
    // the booking's own window opens over it, and closing it comes back to the list
    await win(page).locator('.evx-row').click();
    await expect(page.locator('#bdx-title')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#bdx-title')).toHaveCount(0);
    await expect(win(page)).toBeVisible();
    await win(page).getByRole('button', { name: 'Back' }).click();
    await expect(tile('all')).toBeVisible();
  });

  test('a plan starts from the usual tasks, dated back from the event; a task is added, given, ticked and taken off', async ({ page }) => {
    const calls = await boot(page, { sessions: [trip()], queue_entries: [], staff_options: [{ key: 'event_plans', items: { race: [], trip: [{ t: 'Book the bus', d: 7 }, { t: 'Print the villa list', d: null }] } }] }, { [AL]: { tasks: [], villas: [] } });
    await page.evaluate(`setSfSession('${AL}')`);
    await page.evaluate(`_evxOpen('${AL}','plan')`);
    await win(page).getByRole('button', { name: 'Start from the usual tasks (2)' }).click();
    await expect(win(page).locator('.evx-task')).toHaveCount(2);
    expect(calls.find((c) => c.fn === 'staff_event_task_add')!.a.p_rows).toEqual([{ title: 'Book the bus', due: '2099-01-14', who: null }, { title: 'Print the villa list', due: null, who: null }]);
    await expect(win(page).locator('.evx-sum')).toHaveText('2 left');
    await win(page).getByLabel('Task').fill('Call the driver');
    await win(page).getByLabel('By').fill('2099-01-08');
    await win(page).getByLabel('Person').selectOption({ label: 'Sara' });
    await win(page).getByRole('button', { name: 'Add task' }).click();
    await expect(win(page).locator('.evx-sum')).toHaveText('3 left · 1 late');
    await expect(win(page).locator('.evx-task').first()).toContainText('Call the driver');
    await expect(win(page).locator('.evx-task').first()).toContainText('Sara · Late');
    await win(page).getByRole('checkbox', { name: 'Call the driver' }).click();
    await expect.poll(() => calls.filter((c) => c.fn === 'staff_event_task_set').length).toBe(1);
    expect(calls.find((c) => c.fn === 'staff_event_task_set')!.a.p_patch).toEqual({ done: true });
    await win(page).locator('button.evx-tx').filter({ hasText: 'Print the villa list' }).click();
    await win(page).locator('.evx-ed').getByRole('button', { name: 'Remove' }).click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Remove' }).click();
    await expect.poll(() => calls.filter((c) => c.fn === 'staff_event_task_set').length).toBe(2);
    await expect(win(page).locator('.evx-task')).toHaveCount(2);
  });

  test('villas: a member who waits is placed with one tap, taken out, and a full villa is said', async ({ page }) => {
    const calls = await boot(page, { sessions: [trip(), trip({ id: ALW, gender_only: 'female', created_at: 2 })],
      queue_entries: [q('a', AL, 1, 'Ali Saleh', { villa: 'Palm', paid: true, pay_method: 'transfer' }), q('b', AL, 2, 'Badr Nasser', { al_race: 'none' }), q('d', ALW, 1, 'Dana Omar', { al_race: '10' })] },
    { [AL]: { tasks: [], villas: [{ n: 'Palm', b: 2 }] }, [ALW]: { tasks: [], villas: [] } });
    await page.evaluate(`_evxOpen('${AL}','villas')`);
    const men = win(page).locator('.evx-date').first(), women = win(page).locator('.evx-date').nth(1);
    await expect(men).toContainText('Beds: 1 of 2');
    await expect(men.locator('.evx-villa')).toContainText('Ali Saleh');
    await expect(men.locator('.evx-villa')).toContainText('23 km · Transfer confirmed');
    await expect(men.locator('.evx-side')).toContainText('No villa yet · 1');
    await men.getByRole('button', { name: 'Badr Nasser · Place in Palm' }).click();
    await expect(men.locator('.evx-villa')).toContainText('Badr Nasser');
    await expect(men.locator('.evx-villa')).toContainText('Full');
    expect(calls.filter((c) => c.fn === 'staff_set_al_villa').pop()!.a).toEqual({ p_entry: 'b', p_villa: 'Palm' });
    // the list for the villas: names and distances, no money
    const sent = decodeURIComponent((await win(page).locator('#evx-send').getAttribute('href'))!);
    expect(sent).toContain('Palm (2/2)\n- Ali Saleh · 23 km\n- Badr Nasser');
    expect(sent).not.toMatch(/Transfer|900|966/);
    await men.getByRole('button', { name: 'Take Ali Saleh out of the villa' }).click();
    await expect(men.locator('.evx-side')).toContainText('Ali Saleh');
    // the women's date has no villa yet: two are written, a name twice is refused, then saved
    await expect(women.locator('.evx-w')).toBeDisabled();
    await women.getByRole('button', { name: 'Villas and beds' }).click();
    await women.getByLabel('Villa 1').fill('Oasis');
    await women.getByLabel('Beds 1').fill('4');
    await women.getByRole('button', { name: 'Add villa' }).click();
    await women.getByLabel('Villa 2').fill('oasis');
    await women.getByLabel('Beds 2').fill('2');
    await women.getByRole('button', { name: 'Save' }).click();
    await expect(women.locator('.evx-ved .inc-err')).toHaveText('Two villas have the same name.');
    await women.getByLabel('Villa 2').fill('Dune');
    await women.getByRole('button', { name: 'Save' }).click();
    expect(calls.filter((c) => c.fn === 'staff_villas_set').pop()!.a).toEqual({ p_session: ALW, p_villas: [{ n: 'Oasis', b: 4, was: '' }, { n: 'Dune', b: 2, was: '' }], p_was: [] });
    await expect(women.locator('.evx-villa')).toHaveCount(2);
  });

  test('a session that is no race or trip has no Event button, and a database without the functions draws none of it', async ({ page }) => {
    await boot(page, { sessions: [{ id: DAY, session_date: DAY, day: 'Saturday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00"}' }], queue_entries: [] }, {}, {}, 'dashboard');
    expect(await page.evaluate(`_evxBtn('${DAY}')`)).toBe('');
    await expect(page.locator('[data-dash="evtasks"],[data-dash="stop"]')).toHaveCount(0);
  });

  test('the Dashboard holds the tasks this account owes; a tick saves, and a refused one comes back', async ({ page }) => {
    const brief = { ok: true, stop: null, left: { [AL]: { n: 1, late: 1, all: 3 } }, mine: [task(7, 'Book the bus', { due: '2099-01-08', who: ME })] };
    const over: J = { staff_event_brief: brief };
    const calls = await boot(page, { sessions: [trip()], queue_entries: [] }, { [AL]: { tasks: [brief.mine[0]], villas: [] } }, over, 'dashboard');
    const card = page.locator('[data-dash="evtasks"]');
    await expect(card).toContainText('Book the bus');
    await expect(card.locator('.evx-late')).toContainText('Late');
    await card.getByRole('checkbox').click();
    await expect(card.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
    expect(calls.find((c) => c.fn === 'staff_event_task_set')!.a).toEqual({ p_id: 7, p_patch: { done: true } });
    over.staff_event_task_set = { ok: false, error: 'gone' };
    await card.getByRole('checkbox').click();
    await expect(card.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
  });
});

test.describe('@staff:events the switch that stops new bookings', () => {
  test('an hour and a line are needed; it stands in red on the Dashboard, and opens again with one tap', async ({ page }) => {
    const calls = await boot(page, { sessions: [], queue_entries: [] }, {}, {}, 'dashboard');
    await page.locator('#tab-dashboard').getByRole('button', { name: 'Stop new bookings' }).click();
    const go = win(page).getByRole('button', { name: 'Stop new bookings' });
    await go.click();
    await expect(win(page).locator('.inc-err')).toHaveText('Choose an hour that is still ahead, within 7 days.');
    await win(page).getByLabel('Hour').fill('23:30');
    await go.click();
    await expect(win(page).locator('.inc-err')).toHaveText('Write a line for riders.');
    expect(calls.filter((c) => c.fn === 'staff_book_stop')).toEqual([]);
    await win(page).getByLabel('Line for riders in English').fill('The circuit is closed tonight.');
    await go.click();
    const card = page.locator('[data-dash="stop"]');
    await expect(card).toContainText('No new bookings until Today · 11:30 PM');
    await expect(card).toContainText('The circuit is closed tonight.');
    await expect(win(page)).toHaveCount(0);
    expect(calls.find((c) => c.fn === 'staff_book_stop')!.a).toEqual({ p_until: '2099-01-10T20:30:00.000Z', p_en: 'The circuit is closed tonight.', p_ar: '' });
    await card.getByRole('button', { name: 'Open bookings again' }).click();
    await expect(card).toHaveCount(0);
    expect(calls.filter((c) => c.fn === 'staff_book_stop').pop()!.a.p_until).toBeNull();
  });
});

test.describe('@customer:reserve new bookings stopped by staff', () => {
  const STOP = { until: '2099-01-10T20:30:00Z', en: 'The circuit is closed tonight.', ar: 'الحلبة مغلقة الليلة.' };
  const pub = { site_content: [{ key: 'biz.public', value: { book_stop: STOP } }] };
  async function rider(page: Page, fx: J, lang = '') {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:my_bookings': [], ...fx });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
    await page.goto('/' + (lang ? `?lang=${lang}` : ''));
    await waitForSb(page);
  }
  test('a signed-in rider reads the line and until when, in Arabic too; past its end it is gone', async ({ page }) => {
    await rider(page, pub);
    await expect(page.locator('#book-stop')).toHaveText('The circuit is closed tonight.New bookings are paused until Today · 11:30 PM.');
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('#book-stop')).toContainText('الحلبة مغلقة الليلة.');
    await expect(page.locator('#book-stop')).toContainText('الحجوزات الجديدة متوقفة حتى');
    await page.clock.setFixedTime(new Date('2099-01-10T23:31:00+03:00'));
    await page.evaluate('_bstDraw()');
    await expect(page.locator('#book-stop')).toBeHidden();
  });
  test('a signed-out person sees only the sign-in page', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: [], queue_entries: [], ...pub });
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`_BIZ&&_BIZ.book_stop`);
    await expect(page.locator('#book-stop')).toBeHidden();
  });
  test('the server\'s refusal is said in the owner\'s words, and the strip comes with it', async ({ page }) => {
    await rider(page, {});
    await expect(page.locator('#book-stop')).toBeHidden();
    const said = await page.evaluate(`_errMessage({code:'P0001',message:'BOOKINGS_STOPPED',details:'${STOP.until}',hint:JSON.stringify({en:'${STOP.en}',ar:'${STOP.ar}'})})`);
    expect(said).toBe('The circuit is closed tonight. New bookings are paused until Today · 11:30 PM.');
    await expect(page.locator('#book-stop')).toBeVisible();
  });
});
