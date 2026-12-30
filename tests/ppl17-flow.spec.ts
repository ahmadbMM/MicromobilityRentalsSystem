import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { toolTap, toolHas, viewSave, viewsOpen } from './helpers/phone-tools';

// People round (2026-12-17), builder "flow": At risk on the server record as a to-do list with Contacted (items 5, 24),
// Select + CSV + Act on these on the lists (26), the follow-up clock and "Next follow-up?" (25), Ask to complete's
// progress pop-up (27), Tags rows (18) and their search (9), Applications' controls (17) and team views (22).

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const TD = day(0);
const slots = (time: string) => JSON.stringify({ _time: time, _total: 40 });
const sess = (d: string, i: number) => ({ id: d, day: 'Tuesday', session_date: d, capacity: 40, status: 'open', created_at: i, bike_slots: slots('21:00 - 23:00') });
// Sara rode every 7 days, last 50 days ago: at risk on this device. Omar has a booking tonight: never at risk.
const SARA = [-64, -57, -50].map(day), OMAR = [-80, -50, -20].map(day);
const sessions = [sess(TD, 0), ...[...SARA, ...OMAR].map((d, i) => sess(d, i + 1))];
const customers = [
  { id: 'c3', name: 'Sara Ali', email: 'sara@example.com', phone: '+966500000003', created_at: '2026-06-11T09:00:00Z' },
  { id: 'c4', name: 'Omar Saleh', email: 'omar@example.com', phone: '+966500000004', created_at: '2026-06-11T09:00:00Z' },
  // Huda's rides are older than this device's window: only the server's record knows them
  { id: 'c5', name: 'Huda Nasser', email: 'huda@example.com', phone: '+966500000005', created_at: '2025-01-11T09:00:00Z' },
];
const row = (id: string, sid: string, qn: number, name: string, cid: string, status: string) => ({
  id, session_id: sid, session_day: 'Tuesday', session_date: sid, queue_num: qn, name, phone: '+966500000009', customer_id: cid, status,
  paid: true, type_preference: 'Road', price: 115, walk_in: false, registered_at: '2026-09-01T10:00:00Z',
});
const queue_entries = [
  row('t2', TD, 2, 'Omar Saleh', 'c4', 'waiting'),
  ...SARA.map((d, i) => row('s' + i, d, 3 + i, 'Sara Ali', 'c3', 'done')),
  ...OMAR.map((d, i) => row('o' + i, d, 6 + i, 'Omar Saleh', 'c4', 'done')),
];
// [id, bookings, rides, community rides, first, last, no-shows, cancelled, minutes, spent]
const stats = [['c5', 6, 6, 0, day(-400), day(-150), 0, 0, 300, 600]];
const tags = [{ id: 'tag_doctor', name: 'Doctor', color: '#0b7285', hidden_at: null }];

async function staff(page: Page, extra: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers, tags, customer_tags: [], staff_options: [], account_followups: [], customer_contacts: [], 'rpc:staff_customer_stats': stats, ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`(S.customers||[]).length===3&&(S.queue||[]).length===${queue_entries.length}`, null, { timeout: 30000 });
}
const posts = (page: Page, table: string) => {
  const got: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/' + table)) { const b = r.postDataJSON(); (Array.isArray(b) ? b : [b]).forEach((x) => got.push(x)); } });
  return got;
};

test('@staff:people At risk reads the server record, groups by days overdue and agrees with the stage', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('community');setCommTab('atrisk')`);
  const rows = page.locator('#tab-community .ar-tbl tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('#tab-community [data-cust="c5"]')).toContainText('Every 50 days'); // 250 days over 5 gaps
  await expect(page.locator('#tab-community [data-cust="c3"]')).toContainText('29 days overdue');
  await expect(page.locator('#tab-community .ar-gh')).toHaveText([/Overdue 2 weeks to 2 months\s*1/, /Overdue over 2 months\s*1/]);
  await expect(page.locator('#tab-community [data-cust="c4"]')).toHaveCount(0);
  expect(await page.evaluate(`_n6pStage(_custById('c5'))`)).toBe('lapsed');
  expect(await page.evaluate(`_n6pStageLbl('risk')`)).toBe('No-show prone');
});

test('@staff:people Contacted clears the rider, is written by hand and shows on the timeline', async ({ page }) => {
  await staff(page);
  const sent = posts(page, 'customer_contacts');
  await page.evaluate(`setStaffTab('community');setCommTab('atrisk')`);
  const sara = page.locator('#tab-community .ar-tbl [data-cust="c3"]');
  await sara.getByRole('button', { name: /Contacted · Sara Ali/ }).click();
  const dlg = page.locator('#confirm-modal [role="dialog"]');
  await expect(dlg).toContainText('Contacted · Sara Ali');
  await dlg.getByText('In person').click();
  await dlg.locator('#ar-note').fill('Met at the desk');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ customer_id: 'c3', channel: 'in_person', by_hand: true, note: 'Met at the desk' });
  await expect(page.locator('#tab-community .ar-tbl [data-cust="c3"]')).toHaveCount(0);
  await page.locator('#tab-community .ar-pills .filter-pill', { hasText: 'Contacted' }).click();
  await expect(page.locator('#tab-community .ar-tbl [data-cust="c3"]')).toContainText('Contacted · In person');
  expect(await page.evaluate(`_n6qTlItems('c3').some(x=>x.txt==='Contacted · In person'&&/Met at the desk/.test(x.sub))`)).toBe(true);
  // a database without the column: no Contacted button
  await page.evaluate(`S._arHandOff=true;S._arV='todo';renderCommunity()`);
  await expect(page.locator('#tab-community .ar-hand')).toHaveCount(0);
});

test('@staff:people Select on At risk ticks rows, Act on these opens the group dialog, CSV takes the ticked ones', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('community');setCommTab('atrisk');_pinApprove=async()=>true`);
  await page.locator('#pb-bar-ar .pb-sel').click();
  await page.locator('#tab-community .pb-box[data-pb-id="c5"]').click();
  await expect(page.locator('#pb-bar-ar .am-seln')).toHaveText('Selected: 1');
  await expect(page.locator('#tab-community .pb-box[data-pb-id="c5"]')).toHaveAttribute('aria-pressed', 'true');
  const dl = page.waitForEvent('download');
  await page.locator('#pb-bar-ar .pb-csv').click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^at_risk_\d{4}-\d\d-\d\d\.csv$/);
  await page.locator('#pb-bar-ar .pb-act').click();
  await expect.poll(() => page.evaluate('S._seg&&S._seg.ids.join()')).toBe('c5');
});

test('@staff:people Birthdays, Flagged, Follow-ups and Wallets carry Select and CSV', async ({ page }) => {
  const fu = { id: 7, customer_id: 'c3', due_on: day(-1), note: 'Call about the club', created_at: '2026-12-01T10:00:00Z', created_by_name: 'Desk' };
  await staff(page, { account_followups: [fu], customer_flags: [{ id: 'f1', customer_id: 'c3', fields: ['gender'], status: 'pending', flagged_at: '2026-12-01T10:00:00Z' }] });
  for (const tab of ['birthdays', 'flagged', 'followups']) {
    await page.evaluate(`setStaffTab('community');setCommTab('${tab}')`);
    await expect.poll(() => toolHas(page.locator('#tab-community'), '.pb-sel')).toBe(true);
    expect(await toolHas(page.locator('#tab-community'), '.pb-csv')).toBe(true);
  }
  await toolTap(page, page.locator('#tab-community'), '.pb-sel');
  await page.locator('#tab-community .pb-box[data-pb="fup"]').first().click();
  await expect(page.locator('#pb-bar-fup .am-seln')).toHaveText('Selected: 1');
});

test('@staff:people the follow-up clock on account rows, and Done asks for the next one', async ({ page }) => {
  const fu = { id: 7, customer_id: 'c3', due_on: day(-1), note: 'Call about the club', created_at: '2026-12-01T10:00:00Z', created_by_name: 'Desk' };
  await staff(page, { account_followups: [fu] });
  const sent = posts(page, 'account_followups');
  await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
  await expect(page.locator('#am-cust-rows .am-row[data-cust="c3"] .fup-clock')).toHaveAttribute('aria-label', /Follow-ups: Overdue since/);
  await expect(page.locator('#am-cust-rows .am-row[data-cust="c4"] .fup-clock')).toHaveCount(0);
  await page.evaluate(`setCommTab('followups')`);
  await page.locator('.fup-li[data-fup="7"]').getByRole('button', { name: 'Mark done' }).click();
  const dlg = page.locator('#confirm-modal [role="dialog"]');
  await expect(dlg).toContainText('Next follow-up?');
  await dlg.getByRole('button', { name: 'In 1 week' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ customer_id: 'c3', due_on: day(7), note: 'Call about the club' });
});

test('@staff:people Ask to complete shows its progress in a centred pop-up', async ({ page }) => {
  await staff(page, { 'rpc:staff_flag_customer': null });
  await page.evaluate(`setStaffTab('community');setCommTab('accounts');S.amSel=new Set(['c3','c5']);askConfirm=async()=>true`);
  await page.evaluate(`_n6qAskComplete()`);
  const dlg = page.locator('#confirm-modal [role="dialog"]');
  await expect(dlg.locator('.n6q-ask-line')).toHaveText('Asked 2 accounts to complete their profile');
  await expect(dlg.locator('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '2');
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(dlg).toHaveCount(0);
});

test('@staff:people Tags rows open Holders, keep Edit, Archive and Delete in the ⋯, and search redraws the list only', async ({ page }) => {
  await staff(page, { customer_tags: [{ customer_id: 'c3', tag_id: 'tag_doctor', added_at: 1 }] });
  await page.evaluate(`setStaffTab('community');setCommTab('tags')`);
  await page.locator('#tab-community .tg-main', { hasText: 'Doctor' }).click();
  await expect(page.locator('#tg-hl')).toContainText('Sara Ali');
  await page.evaluate(`document.getElementById('tg-q').dataset.keep='1'`);
  await page.evaluate(`(i=>{i.value='omar';i.dispatchEvent(new Event('input',{bubbles:true}));})(document.getElementById('tg-q'))`); // folded behind its icon on a phone
  await expect(page.locator('#tg-hl')).toContainText('Omar Saleh'); // to give it to
  await expect(page.locator('#tg-q')).toHaveAttribute('data-keep', '1');
  const items = await page.evaluate(`(S._rowMenus['tag:tag_doctor']||[]).map(x=>x.label)`);
  expect(items).toEqual(['Edit', 'Archive', 'Delete']);
});

test('@staff:people Applications: search and pills first, the rest in Filters and ⋯, Approve the main action', async ({ page }) => {
  const app = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, email: id + '@example.com', phone: '+96650000' + id.slice(-4), status: 'pending', created_at: '2026-11-20T10:00:00Z', ...extra });
  await staff(page, { community_applications: [app('a0001', 'Ali One', { profession: 'Engineer' }), app('a0002', 'Badr Two')] });
  await page.evaluate(`setStaffTab('community');setCommTab('applications')`);
  await page.waitForFunction('Array.isArray(S._caApps)&&S._caApps.length===2');
  await expect(page.locator('#tab-community .ca-refresh, #tab-community .ca-funnel-btn, #ca-view-name')).toHaveCount(0);
  expect(await page.evaluate(`(S._rowMenus['ca-page']||[]).map(x=>x.label)`)).toEqual(['Report', 'Export CSV', 'Form drop-off', 'Refresh']); // Report since the Applications round
  await page.locator('[aria-controls="fm-caap"]').click();
  await expect(page.locator('#fm-caap .ca-sort')).toBeVisible();
  await expect(page.locator('#fm-caap [data-ca-lay="table"]')).toBeVisible();
  expect(await toolHas(page.locator('#ca-tb'), '.sv-pick, .sv-open')).toBe(true);
  const card = page.locator('.ca-row[data-app-id="a0002"]');
  await expect(card.locator('.ca-approve')).toBeVisible();
  await expect(card.locator('.ca-reject, .ap-hide, .ca-fix-btn')).toHaveCount(0);
  await expect(card.locator('.ca-kv-none')).toHaveCount(0); // unanswered questions are not drawn
  expect(await page.evaluate(`(S._rowMenus['ca:a0002']||[]).map(x=>x.label)`)).toEqual(['Reject', 'Ask for changes', 'Hide']);
  await expect(page.locator('.ca-row[data-app-id="a0001"]')).toContainText('Engineer');
});

test('@staff:people Accounts team views: shared ones under their own heading, Share with all staff when saving', async ({ page }) => {
  const v = { id: 'vt1', sec: 'accounts', name: 'Lapsing members', state: {}, by: 'Malik', at: '2026-12-01T10:00:00Z' };
  await staff(page, { staff_options: [{ key: 'views', items: [v] }] });
  await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
  const pick = page.locator('.sv-bar[data-sv="accounts"] .sv-pick');
  if (page.viewportSize()!.width < 768) { // a phone's pop-up of views says which are the team's
    await viewsOpen(page, page.locator('#tab-community'));
    await expect(page.locator('#confirm-modal .sv-row')).toHaveText('Lapsing members · team');
    await page.locator('#confirm-modal .sv-pop .x-close').click();
  } else await expect(pick.locator('optgroup[label="Team views (all staff)"] option')).toHaveText('Lapsing members · Malik');
  await viewSave(page, page.locator('#tab-community'));
  await expect(page.locator('#confirm-modal')).toContainText('Share with all staff');
});

test('@staff:people Arabic: At risk reads right to left with Latin digits', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setLang('ar');setStaffTab('community');setCommTab('atrisk')`);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#tab-community [data-cust="c3"] .ar-over')).toHaveText('متأخر 29 يومًا');
});
