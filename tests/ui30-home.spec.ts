import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff round ui30 (the user, 2026-11-30: "do them all"): the Dashboard's Needs action counts, the applications as one
// wide table, the account window's Timeline tab with @mentions, its suggestions, single fields edited in place, and
// People > Activity > At risk.

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const TD = day(0);
const slots = (time: string) => JSON.stringify({ _time: time, _total: 40 });
const sess = (d: string, i: number) => ({ id: d, day: 'Tuesday', session_date: d, capacity: 40, status: 'open', created_at: i, bike_slots: slots('21:00 - 23:00') });
// Sara rode every 7 days and last 50 days ago: at risk. Omar rode every 30 days, last 20 days ago: not.
const SARA = [-64, -57, -50].map(day), OMAR = [-80, -50, -20].map(day);
const sessions = [sess(TD, 0), ...[...SARA, ...OMAR].map((d, i) => sess(d, i + 1))];
const customers = [
  { id: 'c1', name: 'Lina Haddad', email: 'lina@example.com', phone: '+966551874471', gender: 'female', birth_date: '1995-02-01', nationality: 'Saudi Arabia', profession: 'Dentist', created_at: '2026-06-10T09:00:00Z' },
  { id: 'c2', name: 'Lina Haddad', email: 'lina2@example.com', phone: '+966500000002', birth_date: '1995-02-01', created_at: '2026-06-12T09:00:00Z' },
  { id: 'c3', name: 'Sara Ali', email: 'sara@example.com', phone: '+966500000003', created_at: '2026-06-11T09:00:00Z' },
  { id: 'c4', name: 'Omar Saleh', email: 'omar@example.com', phone: '+966500000004', created_at: '2026-06-11T09:00:00Z' },
];
const row = (id: string, sid: string, qn: number, name: string, cid: string, status: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: sid, session_day: 'Tuesday', session_date: sid, queue_num: qn, name, phone: '+966500000009', customer_id: cid, status,
  paid: false, type_preference: 'Road', price: 115, walk_in: false, registered_at: '2026-09-01T10:00:00Z', ...extra,
});
const queue_entries = [
  row('t1', TD, 1, 'Lina Haddad', 'c1', 'waiting', { height: 172 }),
  row('t2', TD, 2, 'Omar Saleh', 'c4', 'waiting', { paid: true }),
  ...SARA.map((d, i) => row('s' + i, d, 3 + i, 'Sara Ali', 'c3', 'done', { paid: true })),
  ...OMAR.map((d, i) => row('o' + i, d, 6 + i, 'Omar Saleh', 'c4', 'done', { paid: true })),
];
const tags = [{ id: 'tag_doctor', name: 'Doctor', color: '#0b7285' }];

async function staff(page: Page, extra: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers, tags, customer_tags: [], staff_options: [], account_followups: [], ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`(S.customers||[]).length===4&&(S.queue||[]).length===${queue_entries.length}`);
}

test('@staff:dashboard Needs action counts what waits and opens the filtered list', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('dashboard')`);
  const card = page.locator('#tab-dashboard .dash-needs');
  await expect(card.locator('h2')).toHaveText('Needs action');
  const unpaid = card.locator('[data-dna="dnaUnpaid"]');
  await expect(unpaid).toContainText('1');
  await expect(unpaid).toContainText('Unpaid bookings tonight');
  await expect(card.locator('[data-dna="dnaRisk"]')).toContainText('1'); // Sara
  await expect(page.locator('#tab-dashboard .dash-kpis')).toBeVisible(); // the figures stay; who sees which card first goes by the job (2026-12-31)
  await unpaid.click();
  await expect.poll(() => page.evaluate('[S.staffTab,S.sfStatus,S.sfPay].join()')).toBe('queue,waiting,pending');
  await page.evaluate(`setStaffTab('dashboard')`);
  await card.locator('[data-dna="dnaRisk"]').click();
  await expect.poll(() => page.evaluate('[S.staffTab,S.communityTab].join()')).toBe('community,atrisk');
  await expect(page.locator('#tab-community .ar-tbl tbody tr')).toHaveCount(1);
});

// Full review 2026-12-22 (app36-1): with two sessions on one day a tile counts one session and opens that session's list.
test('@staff:dashboard Needs action gives each of today\'s sessions its own tile and opens that session', async ({ page }) => {
  const S2 = TD + '-b';
  await stubSupabase(page, { bikes: [], customers, tags, customer_tags: [], staff_options: [], account_followups: [],
    sessions: [...sessions, { id: S2, day: 'Tuesday', session_date: TD, capacity: 40, status: 'open', created_at: 9, bike_slots: slots('18:00 - 20:00') }],
    queue_entries: [...queue_entries, { ...row('u1', S2, 1, 'Sara Ali', 'c3', 'waiting'), session_date: TD }, { ...row('u2', S2, 2, 'Omar Saleh', 'c4', 'waiting'), session_date: TD }],
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`(S.queue||[]).length===${queue_entries.length + 2}`);
  await page.evaluate(`setStaffTab('dashboard')`);
  const tiles = page.locator('#tab-dashboard .dash-needs [data-dna="dnaUnpaid"]');
  await expect(tiles).toHaveCount(2);
  await expect(tiles.nth(0)).toContainText('18:00');
  await expect(tiles.nth(0).locator('strong')).toHaveText('2');
  await expect(tiles.nth(1)).toContainText('21:00');
  await expect(tiles.nth(1).locator('strong')).toHaveText('1');
  await tiles.nth(0).click();
  await expect.poll(() => page.evaluate('[S.staffTab,S.sfSession,S.sfStatus,S.sfPay].join()')).toBe(`queue,${S2},waiting,pending`);
});

test('@staff:people At risk lists the regular past their usual gap and adds a follow-up', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('community');setCommTab('atrisk')`);
  const rows = page.locator('#tab-community .ar-tbl tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-cust', 'c3');
  await expect(rows.first()).toContainText('Every 7 days');
  await expect(rows.first()).toContainText('50 days ago');
  await expect(page.locator('.ppl-sub')).toContainText('At risk');
  await rows.first().getByRole('button', { name: /Add follow-up/ }).click();
  await expect(page.locator('#confirm-modal [role="dialog"]')).toContainText('Follow up · Sara Ali');
});

test('@staff:people applications as a table: every answer a column, shift-click ticks a range, the bulk bar acts', async ({ page }) => {
  const app = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, email: id + '@example.com', phone: '+96650000' + id.slice(-4), status: 'pending', created_at: '2026-11-20T10:00:00Z', profession: 'Engineer', ...extra });
  await staff(page, { community_applications: [app('a0001', 'Ali One'), app('a0002', 'Badr Two'), app('a0003', 'Carl Three'), app('a0004', 'Dana Four')] });
  await page.evaluate(`setStaffTab('community');setCommTab('applications')`);
  await page.waitForFunction('Array.isArray(S._caApps)&&S._caApps.length===4');
  await page.locator('[aria-controls="fm-caap"]').click(); // Cards or Table is in the Filters panel (people round 2026-12-17)
  await page.locator('[data-ca-lay="table"]').click();
  const tbl = page.locator('#ca-list .ca-tbl');
  await expect(tbl).toBeVisible();
  await expect(tbl.locator('thead th')).toContainText(['Name', 'Status', 'Applied']);
  await expect(tbl.locator('tbody tr')).toHaveCount(4);
  await expect(tbl.locator('tbody tr').first()).toContainText('Engineer');
  const box = (i: number) => tbl.locator('tbody tr').nth(i).locator('.ca-td-sel input');
  await box(0).click();
  await box(2).click({ modifiers: ['Shift'] });
  await expect.poll(() => page.evaluate('S._caAppSel.size')).toBe(3);
  await expect(box(1)).toBeChecked();
  await expect(page.locator('#ca-tb .ca-bulk')).toContainText('Approve (3)');
  await expect(page.locator('#ca-tb .ca-bulk')).toContainText('Reject (3)');
  // remembered on this device
  expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_ca_view')).tbl`)).toBe(true);
});

test('@staff:people the account window: suggestions apart, accept and dismiss with a reason', async ({ page }) => {
  const sent: Record<string, unknown>[] = [];
  await staff(page);
  await page.route(/\/rest\/v1\/account_suggestion_dismissals/, async (r: Route) => {
    if (r.request().method() === 'POST') { sent.push(r.request().postDataJSON()); return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '[]' }); }
    return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '[]' });
  });
  await page.evaluate(`setStaffTab('community');openAccountHistory('c1')`);
  const sg = page.locator('#cust-modal .sg-sec');
  await expect(sg).toContainText('Suggestions');
  await expect(sg).toContainText('Maybe the same person as Lina Haddad');
  await expect(sg).toContainText('Same name and birth date');
  await expect(sg).toContainText('Height 172 cm, size S');
  await expect(sg).toContainText('Add the Doctor tag');
  await expect(sg).toContainText('"Dentist"');
  // Dismiss asks why, and keeps it
  const dup = sg.locator('.sg-li[data-sg="dup"]');
  await dup.getByRole('button', { name: 'Dismiss' }).click();
  await page.locator('#sg-why').fill('Sisters, not the same person');
  await page.locator('#sg-why').press('Enter');
  await expect(sg.locator('.sg-li[data-sg="dup"]')).toHaveCount(0);
  expect(sent[0]).toMatchObject({ customer_id: 'c1', kind: 'dup', key: 'c2', reason: 'Sisters, not the same person' });
  // Accept the height: written to the account
  const wrote = page.waitForRequest((r) => r.url().includes('/rest/v1/customers') && r.method() === 'PATCH');
  await sg.locator('.sg-li[data-sg="height"]').getByRole('button', { name: 'Accept' }).click();
  expect((await wrote).postDataJSON()).toEqual({ height: 172 });
  await expect(sg.locator('.sg-li[data-sg="height"]')).toHaveCount(0);
});

test('@staff:people a field edited in place: Enter saves, Esc puts it back, a refusal is said on the field', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('community');openAccountHistory('c3')`);
  const m = page.locator('#cust-modal');
  await m.locator('.ie-val[data-ie="name"]').click();
  await page.locator('#ie-in').fill('Sara Al Ali');
  await page.locator('#ie-in').press('Escape');
  await expect(m.locator('.ie-val[data-ie="name"]')).toContainText('Sara Ali');
  await expect(m.locator('.ah-box')).toBeVisible(); // Esc left the window open
  await m.locator('.ie-val[data-ie="name"]').click();
  await page.locator('#ie-in').fill('Sara Al Ali');
  const wrote = page.waitForRequest((r) => r.url().includes('/rest/v1/customers') && r.method() === 'PATCH');
  await page.locator('#ie-in').press('Enter');
  expect((await wrote).postDataJSON()).toEqual({ name: 'Sara Al Ali' });
  await expect(m.locator('#ah-title')).toHaveText('Sara Al Ali');
  await m.locator('.ie-val[data-ie="nationality"]').click();
  await page.locator('#ie-in').selectOption('Egypt');
  await page.locator('#ie-in').press('Enter');
  await expect(m.locator('.ie-val[data-ie="nationality"]')).toContainText('Egypt');
});

test('@staff:people a refused inline save stays open with the reason on the field', async ({ page }) => {
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers, tags, customer_tags: [], staff_options: [], account_followups: [] }, { table: 'customers', methods: ['PATCH'] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length===4');
  await page.evaluate(`setStaffTab('community');openAccountHistory('c3')`);
  const m = page.locator('#cust-modal');
  await m.locator('.ie-val[data-ie="phone"]').click();
  await page.locator('#ie-in').fill('0551112223');
  await page.locator('#ie-in').press('Enter');
  await expect(m.locator('.ie-err')).not.toBeEmpty();
  await expect(page.locator('#ie-in')).toBeVisible();
});

test('@staff:people the Timeline tab: events and notes in one list, searchable, a note with an @mention', async ({ page }) => {
  await staff(page, {
    staff_comments: [{ id: 1, created_at: '2026-11-01T10:00:00Z', kind: 'customer', target_id: 'c3', body: 'Asked about the carbon bike', author_id: 'u2', author_name: 'Huda', mentions: null }],
    'rpc:staff_mention_list': [{ user_id: 'u9', name: 'Faisal' }],
  });
  await page.evaluate(`setStaffTab('community');openAccountHistory('c3')`);
  const m = page.locator('#cust-modal');
  await m.locator('.ah-tabs button', { hasText: 'Timeline' }).click();
  const tl = m.locator('#n6q-tl');
  await expect(tl).toContainText('Booked');
  await expect(tl).toContainText('Asked about the carbon bike');
  await m.locator('#tl-q').fill('carbon');
  await expect(tl.locator('.n6q-tl-row')).toHaveCount(1);
  await m.locator('#tl-q').fill('');
  const ta = m.locator('#tl-new');
  await ta.click();
  await ta.pressSequentially('Call back @Fa');
  await m.locator('#tl-men').getByRole('button', { name: '@Faisal' }).click();
  await expect(ta).toHaveValue('Call back @Faisal ');
  const wrote = page.waitForRequest((r) => r.url().includes('/rest/v1/staff_comments') && r.method() === 'POST');
  await ta.press('Control+Enter');
  expect((await wrote).postDataJSON()).toMatchObject({ kind: 'customer', target_id: 'c3', body: 'Call back @Faisal', mentions: ['u9'] });
});

test('@staff:people a note that mentions this staffer rings their bell, only with People open to them', async ({ page }) => {
  await staff(page, {
    staff_comments: [{ id: 5, created_at: new Date().toISOString(), kind: 'customer', target_id: 'c3', body: 'See @Me', author_id: 'u2', author_name: 'Huda', mentions: ['me-uid'] }],
  });
  await page.evaluate(`localStorage.setItem('cq_role_uid','me-uid');_scLoad()`);
  await page.waitForFunction('S._scMap&&S._scMap.size>0');
  const kinds = () => page.evaluate(`_ntKindsNow().filter(k=>k.k==='mention').map(k=>k.items.map(i=>i.txt).join('|')).join()`);
  await expect.poll(kinds).toBe('Huda mentioned you: Sara Ali');
});
