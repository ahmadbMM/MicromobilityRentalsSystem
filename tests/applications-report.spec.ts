import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';
import { menuPick } from './helpers/row-menu';

// People > Applications (the user, 2026-12-17): the volunteer applications as a third list (in place, drawn by the
// volunteers part), the applications report (a centred dialog over a period: figures, by source, by staff, PDF and CSV)
// and CSV of the list exactly as filtered. Invented people and fixed dates only: the clock is pinned.

const NOW = new Date('2099-06-30T12:00:00+03:00');
const day = (d: string) => `${d}T08:00:00Z`;
const customers = [
  { id: 'cu-a', name: 'Amal Road', email: 'amal@example.com', phone: '+966500000011', created_at: day('2099-01-01') },
  { id: 'cu-b', name: 'Badr Top', email: 'badr@example.com', phone: '+966500000012', created_at: day('2099-01-01') },
  { id: 'cu-v1', name: 'Vera Helper', email: 'vera@example.com', phone: '+966500000021', created_at: day('2099-01-01') },
  { id: 'cu-v2', name: 'Wael Helper', email: 'wael@example.com', phone: '+966500000022', created_at: day('2099-01-01') },
];
// Two rides on this device: the invited one (June 6) and a later one (June 20) Amal came back to.
const sessions = [
  { id: '2099-06-06', day: 'Saturday', session_date: '2099-06-06', capacity: 20, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _total: 20, _time: '07:00 - 09:00' }) },
  { id: '2099-06-20', day: 'Saturday', session_date: '2099-06-20', capacity: 20, status: 'open', created_at: 2, bike_slots: JSON.stringify({ _total: 20, _time: '07:00 - 09:00' }) },
];
const bk = (id: string, sid: string, cid: string, status: string, qn: number) => ({ id, session_id: sid, session_day: 'Saturday', session_date: sid, queue_num: qn, name: cid,
  phone: '+966500000000', customer_id: cid, group_id: null, status, paid: true, price: 0, walk_in: false, registered_at: day(sid), height: 170, type_preference: 'Road' });
const queue_entries = [
  bk('bbbb0001-0000-4000-8000-000000000000', '2099-06-06', 'cu-a', 'done', 1),
  bk('bbbb0002-0000-4000-8000-000000000000', '2099-06-06', 'cu-b', 'noshow', 2),
  bk('bbbb0003-0000-4000-8000-000000000000', '2099-06-20', 'cu-a', 'done', 1),
];
const base = { updated_at: day('2099-06-01'), submissions: 1, height: 170, birth_date: '1994-03-12', gender: 'female', nationality: 'Egypt', bike_type: 'Road', lang: 'en',
  ride_news: true, decided_at: null, decided_by: null, customer_id: null, existing_account: null, account_oauth: null, profession: 'Architect', heard_from: 'instagram' };
// Within 90 days of June 30: c1-c5. Older than 90 days (and so only under All): c6.
const community_applications = [
  { ...base, id: 'c1', status: 'approved', name: 'Amal Road', email: 'amal@example.com', phone: '+966500000011', customer_id: 'cu-a', existing_account: true, invited_session: '2099-06-06',
    created_at: day('2099-06-01'), decided_at: day('2099-06-03'), decided_by: 'Desk A' },
  { ...base, id: 'c2', status: 'approved', name: 'Badr Top', email: 'badr@example.com', phone: '+966500000012', customer_id: 'cu-b', existing_account: true, invited_session: '2099-06-06',
    created_at: day('2099-06-01'), decided_at: day('2099-06-05'), decided_by: 'Desk A', heard_from: 'friend', submissions: 2 },
  { ...base, id: 'c3', status: 'rejected', name: 'Cara Nope', email: 'cara@example.com', phone: '+966500000013', created_at: day('2099-06-10'), decided_at: day('2099-06-11'), decided_by: 'Desk B' },
  { ...base, id: 'c4', status: 'pending', name: 'Dana Wait', email: 'dana@example.com', phone: '+966500000014', created_at: day('2099-06-20'), heard_from: 'friend', gender: 'male' },
  { ...base, id: 'c5', status: 'pending', name: 'Eli Wait', email: 'eli@example.com', phone: '+966500000015', created_at: day('2099-06-25') },
  { ...base, id: 'c6', status: 'rejected', name: 'Old Fay', email: 'fay@example.com', phone: '+966500000016', created_at: day('2099-01-05'), decided_at: day('2099-01-15'), decided_by: 'Desk B' },
];
const la = { updated_at: day('2099-06-01'), submissions: 1, for_whom: 'self', learner_name: null, learner_gender: 'female', learner_height: 150, level: 'never', notes: '', lang: 'en',
  lesson_at: null, lesson_place: null, decided_at: null, decided_by: null, customer_id: null, existing_account: null, account_oauth: null, email: 'x@example.com', learner_age: 30, heard_from: 'friend' };
const learn_applications = [
  { ...la, id: 'l1', status: 'scheduled', name: 'Lina Learn', phone: '+966500000031', created_at: day('2099-06-01'), decided_at: day('2099-06-03'), lesson_at: '2099-07-04T05:00:00Z', lesson_place: 'Track A',
    learners: [{ who: 'child', name: 'Kid One', age: 8, gender: 'male', height: 120, level: 'never' }, { who: 'self', age: 35, gender: 'female', height: 160, level: 'tried' }] },
  { ...la, id: 'l2', status: 'scheduled', name: 'Mona Learn', phone: '+966500000032', created_at: day('2099-06-01'), decided_at: day('2099-06-07') },
  { ...la, id: 'l3', status: 'done', name: 'Nada Learn', phone: '+966500000033', created_at: day('2099-06-02'), decided_at: day('2099-06-20') },
  { ...la, id: 'l4', status: 'pending', name: 'Omar Learn', phone: '+966500000034', created_at: day('2099-06-28'), heard_from: 'instagram' },
];
const volunteers = [
  { customer_id: 'cu-v1', status: 'applied', tags: [], auto_accept: false, created_at: day('2099-06-10'), applied_at: day('2099-06-10'), profile_at: day('2099-06-11'), days: [5, 6], shirt: 'M', skills: 'First aid' },
  { customer_id: 'cu-v2', status: 'applied', tags: [], auto_accept: false, created_at: day('2099-06-12'), applied_at: day('2099-06-12'), profile_at: day('2099-06-13'), days: [6], shirt: 'L', skills: 'Photos' },
];
const fx = { sessions, queue_entries, bikes: [], customers, tags: [], customer_tags: [], site_content: [], community_applications, learn_applications,
  volunteers, volunteer_sessions: [], volunteer_shifts: [], volunteer_hours: [], volunteer_settings: [{ data: {} }], volunteer_log: [] };

async function boot(page: Page, sub = 'applications') {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, fx);
  await stubRealtime(page);
  // the pill's count before the section's rows are read: one head request, its total in Content-Range (exposed, as PostgREST does)
  await page.route(/\/rest\/v1\/volunteers\?/, (r) => r.request().method() === 'HEAD'
    ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '*/2' }, body: '' }) : r.fallback());
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`(S.customers||[]).length===4&&getQueue().length===3`);
  await page.evaluate(`setStaffTab('community');setCommTab('${sub}')`);
}
const dlg = (page: Page) => page.locator('#confirm-modal .apr-box');
const stat = (page: Page) => dlg(page).locator('.apr-stats .cfn-stat');
async function stats(page: Page) {
  const L = await stat(page).evaluateAll((els) => els.map((e) => [e.querySelector('span')!.textContent, e.querySelector('b')!.textContent]));
  return Object.fromEntries(L as [string, string][]);
}
const rowsOf = (csv: string) => { const l = csv.split('\n'); expect(l.pop()).toMatch(/^"?Taken by /); return l; }; // the sheet's last line says who took it (2026-12-31)
const csvOf = async (page: Page, click: () => Promise<unknown>) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: dl.suggestedFilename(), text: readFileSync((await dl.path())!).toString('utf8').replace(/^\ufeff/, '') };
};

test.describe('@staff:community Applications: volunteers, report and CSV', () => {
  test('the Volunteers list sits beside Community and Learn to ride, with its count, its rows and their actions', async ({ page }) => {
    await boot(page);
    const pill = page.locator('.apps-kind[data-apps-kind="volapps"]');
    await expect(page.locator('.apps-kinds .apps-kind')).toHaveCount(3);
    await expect(pill).toContainText('Volunteers');
    await expect(pill.locator('.apps-kind-n')).toHaveText('2');
    await pill.click();
    await page.waitForFunction(`S.communityTab==='volapps'`);
    await expect(page).toHaveURL(/\/people\/applications\/volunteers$/);
    await expect(pill).toHaveAttribute('aria-pressed', 'true');
    const host = page.locator('#tab-community #vapps-host');
    await expect(host.locator('.vx-app')).toHaveCount(2);
    await expect(host.locator('.vx-app[data-cust="cu-v1"]')).toContainText('Vera Helper');
    await expect(host.locator('.vx-app[data-cust="cu-v1"]')).toContainText('First aid');
    // the search repaints the list in place
    await host.locator('#va-q').fill('wael');
    await expect(host.locator('.vx-app')).toHaveCount(1);
    await host.locator('#va-q').fill('');
    await expect(host.locator('.vx-app')).toHaveCount(2);
    // Approve: the section's own call, and the list and the pill follow here
    const sent: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (/\/rpc\/staff_volunteer_save$/.test(r.url().split('?')[0])) sent.push(r.postDataJSON()); });
    await page.route(/\/rest\/v1\/volunteers\?/, (r) => r.request().method() === 'GET'
      ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([{ ...volunteers[0], status: 'active' }, volunteers[1]]) }) : r.fallback());
    await host.locator('.vx-app[data-cust="cu-v1"] .vx-app-acts .btn-green').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_customer: 'cu-v1', p_status: 'active' });
    await expect(host.locator('.vx-app')).toHaveCount(1);
    await expect(pill.locator('.apps-kind-n')).toHaveText('1');
    expect(await page.evaluate(`S.staffTab`)).toBe('community'); // never sent to the Volunteers section
  });

  test('the community report counts the period from what the device holds, with its tables, PDF and CSV', async ({ page }) => {
    await boot(page);
    await expect(page.locator('#ca-list .ca-row')).toHaveCount(2); // the pending ones
    await menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'apr-btn'); // Community's Report is in the page's ⋯ (people round, 2026-12-17)
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page)).toHaveAttribute('aria-labelledby', 'apr-title');
    await expect(dlg(page).locator('[data-apr-days="90"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await stats(page)).toEqual({
      Applied: '5', Approved: '2', Rejected: '1', 'Still pending': '2', Invited: '2', 'Came to the invited ride': '1', 'Didn’t show': '1', 'Came back': '1',
      'Median days to a decision': '2', 'Approval rate': '67%',
    });
    const t1 = dlg(page).locator('table.apr-t').nth(0);
    await expect(t1.locator('tbody tr')).toHaveCount(2);
    await expect(t1.locator('tbody tr').nth(0).locator('td')).toHaveText(['Instagram', '3', '1', '50%']);
    await expect(t1.locator('tbody tr').nth(1).locator('td')).toHaveText(['A friend or family', '2', '1', '100%']);
    const t2 = dlg(page).locator('table.apr-t').nth(1);
    await expect(t2.locator('tbody tr').nth(0).locator('td')).toHaveText(['Desk A', '2', '0']);
    await expect(t2.locator('tbody tr').nth(1).locator('td')).toHaveText(['Desk B', '0', '1']);
    // All: the January one too
    await dlg(page).locator('[data-apr-days="0"]').click();
    expect((await stats(page)).Applied).toBe('6');
    expect((await stats(page)).Rejected).toBe('2');
    await dlg(page).locator('[data-apr-days="90"]').click();
    // CSV of what it shows
    const c = await csvOf(page, () => dlg(page).locator('.apr-csv').click());
    expect(c.name).toBe('applications-report-community-2099-06-30.csv');
    expect(c.text).toContain('Applied,5');
    expect(c.text).toContain('Came back,1');
    expect(c.text).toContain('Desk A,2,0');
    // PDF: the report through the viewer, saved rather than shown
    await page.evaluate(`window.__apr='';S._rxTap=(h)=>{window.__apr=h;return true;}`);
    await dlg(page).locator('.apr-pdf').click();
    const html = await page.evaluate('window.__apr') as string;
    expect(html).toContain('Applications report');
    expect(html).toContain('Came to the invited ride');
    await dlg(page).locator('.x-close').click();
    await expect(dlg(page)).toHaveCount(0);
  });

  test('the learn-to-ride report: sign-ups, scheduled, done, the median to scheduling, by source', async ({ page }) => {
    await boot(page, 'learning');
    await page.locator('.apr-btn').first().click();
    expect(await stats(page)).toEqual({ 'Sign-ups': '4', Scheduled: '2', Done: '1', Cancelled: '0', 'Still pending': '1', 'Median days to scheduling': '4' });
    const t1 = dlg(page).locator('table.apr-t').nth(0);
    await expect(t1.locator('tbody tr').nth(0).locator('td')).toHaveText(['A friend or family', '3', '3']);
  });

  test('CSV takes the list exactly as filtered and sorted, every page, every answer', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S._caFilter='approved';renderCommunity()`);
    await expect(page.locator('#ca-list .ca-row')).toHaveCount(0); // both approved ones are invited
    await page.evaluate(`S._caFilter='invited';S._caInvSub='completed';renderCommunity()`);
    await expect(page.locator('#ca-list .ca-row')).toHaveCount(1);
    let c = await csvOf(page, () => menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'ca-csv')); // Community's CSV is in the page's ⋯
    expect(c.name).toBe('applications-community-2099-06-30.csv');
    let lines = rowsOf(c.text);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Name,Status,Times sent');
    expect(lines[0]).toContain('Invited ride');
    expect(lines[0]).toContain('Account ID');
    expect(lines[1]).toContain('Amal Road');
    expect(lines[1]).toContain('Desk A');
    expect(lines[1]).toContain('cu-a');
    expect(lines[1]).toContain('2099-06-06');
    // pending, searched and filtered by gender: Dana only
    await page.evaluate(`S._caFilter='pending';S._caQ='wait';(S._apF=S._apF||{}).ca={gender:'male'};renderCommunity()`);
    await expect(page.locator('#ca-list .ca-row')).toHaveCount(1);
    c = await csvOf(page, () => menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'ca-csv')); // Community's CSV is in the page's ⋯
    lines = rowsOf(c.text);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('Dana Wait');
    // learn to ride: one row per sign-up, the learners joined, the lesson and its place
    await page.evaluate(`setCommTab('learning');S._laFilter='scheduled';renderCommunity()`);
    await expect(page.locator('#la-list .la-row')).toHaveCount(2);
    c = await csvOf(page, () => page.locator('.ap-csv').first().click());
    expect(c.name).toBe('applications-learn-2099-06-30.csv');
    lines = rowsOf(c.text);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Learners');
    const lina = lines.find((l) => l.includes('Lina Learn'))!;
    expect(lina).toContain('Kid One');
    expect(lina).toContain(' | ');
    expect(lina).toContain('Track A');
    // volunteers: their own fields
    await page.evaluate(`setCommTab('volapps')`);
    await expect(page.locator('#vapps-host .vx-app')).toHaveCount(2);
    c = await csvOf(page, () => page.locator('#vapps-host .lt-csv').click());
    expect(c.name).toBe('applications-volunteers-2099-06-30.csv');
    lines = rowsOf(c.text);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('T-shirt size');
    expect(c.text).toContain('First aid');
  });
});
