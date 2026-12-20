import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';

// A booking's rider's applications (the user, 2026-12-05: "add feature on bookings a button that shows applications for
// the booking's owner"). Applications is a tile on every booking's ⋯ menu; it opens a centred pop-up with the account's
// community applications and learn-to-ride sign-ups drawn as the lists draw them (read only), each with Open in
// Applications, which goes to its list on its status with its mobile in the search. Invented riders only.

const DAY = '2099-05-05';
const NOW = new Date(`${DAY}T20:30:00+03:00`);
const sessions = [{ id: DAY, day: 'Tuesday', session_date: DAY, capacity: 20, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _total: 20, _time: '20:00 - 22:00' }) }];
const id = (n: number) => `bbbb${String(n).padStart(4, '0')}-0000-4000-8000-000000000000`;
const [A, B, C, D] = [1, 2, 3, 4].map(id);
const row = (bid: string, qn: number, name: string, status: string, cid: string | null, phone: string) => ({
  id: bid, session_id: DAY, session_day: 'Tuesday', session_date: DAY, queue_num: qn, name, phone, customer_id: cid, group_id: null,
  status, paid: true, price: 75, walk_in: !cid, registered_at: `${DAY}T15:00:00Z`, height: 175, type_preference: 'Road',
});
const customers = [
  { id: 'cust-amal', name: 'Amal Road', email: 'amal.road@example.com', phone: '+966500000011', created_at: '2099-01-01T00:00:00Z' },
  { id: 'cust-badr', name: 'Badr Top', email: 'badr.top@example.com', phone: '+966500000012', created_at: '2099-01-01T00:00:00Z' },
];
const rows = [
  row(A, 1, 'Amal Road', 'waiting', 'cust-amal', '+966500000011'),
  row(B, 2, 'Badr Top', 'done', 'cust-badr', '+966500000012'),
  row(C, 3, 'Walk Up', 'noshow', null, '+966533333333'),
  row(D, 4, 'Dina Gone', 'cancelled', null, '+966544444444'),
];
const caBase = {
  created_at: '2099-04-01T08:00:00Z', updated_at: '2099-04-01T08:00:00Z', submissions: 1, height: 170, birth_date: '1994-03-12',
  gender: 'female', nationality: 'Egypt', bike_type: 'Road', lang: 'en', ride_news: true, decided_at: null, decided_by: null,
  customer_id: null, existing_account: null, account_oauth: null, profession: 'Architect',
};
const community_applications = [
  { ...caBase, id: 'ca-amal', status: 'approved', name: 'Amal Road', email: 'amal.road@example.com', phone: '+966500000011', customer_id: 'cust-amal', existing_account: true, decided_at: '2099-04-02T08:00:00Z', decided_by: 'Staff' },
  { ...caBase, id: 'ca-badr', status: 'pending', name: 'Badr Top', email: 'badr.other@example.com', phone: '+966500000012' }, // no account id: found by its mobile
  { ...caBase, id: 'ca-else', status: 'pending', name: 'Someone Else', email: 'else@example.com', phone: '+966599999999' },
];
const learn_applications = [
  { id: 'la-amal', created_at: '2099-04-03T08:00:00Z', updated_at: '2099-04-03T08:00:00Z', submissions: 1, for_whom: 'self', learner_name: null, learner_gender: 'female',
    learner_height: 162, level: 'never', notes: '', lang: 'en', lesson_at: null, lesson_place: null, decided_at: null, decided_by: null,
    customer_id: 'cust-amal', existing_account: true, account_oauth: null, status: 'pending', name: 'Amal Road', email: 'amal.road@example.com', phone: '+966500000011', learner_age: 30 },
];

async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { queue_entries: rows, sessions, bikes: [], customers, tags: [], customer_tags: [], site_content: [], community_applications, learn_applications, ...extra });
  await stubRealtime(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue');setSfSession('${DAY}')`);
  await page.waitForFunction(`(S.customers||[]).length===2&&getQueue().length===${rows.length}`);
}
const menu = (page: Page, bid: string) => page.evaluate(`(_entryActions0(_qGet('${bid}')),(S._rowMenus['${bid}']||[]).map(i=>i.label.replace(/<[^>]+>/g,'').trim()))`) as Promise<string[]>;
const dlg = (page: Page) => page.locator('#confirm-modal .bka-box');
const open = (page: Page, bid: string) => page.evaluate(`(_entryActions0(_qGet('${bid}')),S._rowMenus['${bid}'].find(i=>/_bkaOpen/.test(i.run)).act())`);

test.describe('@staff:bookings A booking rider\'s applications', () => {
  test('every booking, whatever its status, has Applications in its menu, under Account', async ({ page }) => {
    await boot(page);
    for (const bid of [A, B, C, D]) expect(await menu(page, bid), bid).toContain('Applications');
    expect(await page.evaluate(`(_entryActions0(_qGet('${A}')),S._rowMenus['${A}'].find(i=>/_bkaOpen/.test(i.run)).g)`)).toBe('ac');
  });

  test('shows the account\'s community application and learn-to-ride sign-up, read only, and opens them in Applications', async ({ page }) => {
    await boot(page);
    await open(page, A);
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('#bka-title')).toHaveText('Applications · Amal Road');
    await expect(dlg(page).locator('.ca-row[data-app-id="ca-amal"]')).toBeVisible();
    await expect(dlg(page).locator('.la-row[data-learn-id="la-amal"]')).toBeVisible();
    await expect(dlg(page).locator('.ca-row')).toHaveCount(2); // nobody else's
    await expect(dlg(page).locator('.ca-row .ca-actions').first()).toBeHidden(); // read only here: the list holds the actions
    await expect(dlg(page).locator('.bka-go')).toHaveCount(2);
    await dlg(page).locator('.bka-item[data-bka="la"] .bka-go').click();
    await expect(dlg(page)).toHaveCount(0);
    await page.waitForFunction(`S.staffTab==='community'&&S.communityTab==='learning'`);
    expect(await page.evaluate(`[S._laFilter,S._laQ]`)).toEqual(['pending', '+966500000011']);
    await expect(page.locator('#la-list .la-row[data-learn-id="la-amal"]')).toBeVisible();
  });

  test('a pending application found by the account\'s mobile; an approved one opens on Approved', async ({ page }) => {
    await boot(page);
    await open(page, B);
    await expect(dlg(page).locator('.ca-row[data-app-id="ca-badr"]')).toBeVisible();
    await expect(dlg(page).locator('.ca-row')).toHaveCount(1);
    await page.evaluate(`_bkaClose()`);
    await open(page, A);
    await dlg(page).locator('.bka-item[data-bka="ca"] .bka-go').click();
    await page.waitForFunction(`S.staffTab==='community'&&S.communityTab==='applications'`);
    expect(await page.evaluate(`[S._caFilter,S._caQ]`)).toEqual(['approved', '+966500000011']);
    await expect(page.locator('#ca-list .ca-row[data-app-id="ca-amal"]')).toBeVisible();
  });

  test('a rider with none says so; the backdrop closes it', async ({ page }) => {
    await boot(page);
    await open(page, C);
    await expect(dlg(page).locator('.bka-none')).toHaveText('No applications from this rider.');
    await page.locator('#confirm-modal .modal-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(dlg(page)).toHaveCount(0);
    expect(await page.evaluate(`S._bka`)).toBeNull();
  });
  test('Ask for changes on a card: cancelled, the pop-up is back; sent, its message, then the pop-up with the card asked', async ({ page }) => {
    const TOKEN = 'cd'.repeat(18);
    await boot(page, {
      'rpc:staff_community_ask_changes': { ok: true, token: TOKEN, fields: ['profession'] },
      'rpc:staff_learn_ask_changes': { ok: true, token: TOKEN, fields: ['notes'] },
    });
    const calls: string[] = [];
    page.on('request', (r) => { const m = /rpc\/(staff_\w+_ask_changes)/.exec(r.url()); if (r.method() === 'POST' && m) calls.push(m[1] + ':' + JSON.parse(r.postData() || '{}').p_id); });
    await open(page, A);
    await expect(dlg(page).locator('.bka-fix')).toHaveCount(2);
    const fx = page.locator('#confirm-modal .ca-fx-box');
    // cancelled
    await dlg(page).locator('.bka-item[data-bka="ca"] .bka-fix').click();
    await expect(fx).toBeVisible();
    await expect(dlg(page)).toHaveCount(0);
    await fx.locator('.btn-secondary', { hasText: 'Cancel' }).click();
    await expect(dlg(page)).toBeVisible();
    // sent: the message shows, and closing it brings the pop-up back with the request on the card
    await dlg(page).locator('.bka-item[data-bka="ca"] .bka-fix').click();
    await fx.locator('[data-ca-fix="profession"]').click();
    await fx.locator('.ca-fx-go').click();
    const msg = page.locator('#confirm-modal .ca-msg-box').filter({ has: page.locator('textarea') });
    await expect(msg).toBeVisible();
    await expect(msg.locator('textarea')).toHaveValue(new RegExp('appfix=' + TOKEN));
    await msg.locator('.ca-x').click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.bka-item[data-bka="ca"] .ca-fix-wait')).toBeVisible();
    // the learn-to-ride sign-up asks through its own call
    await dlg(page).locator('.bka-item[data-bka="la"] .bka-fix').click();
    await fx.locator('[data-ca-fix]').first().click();
    await fx.locator('.ca-fx-go').click();
    await expect(msg).toBeVisible();
    await msg.locator('.ca-x').click();
    await expect(dlg(page)).toBeVisible();
    expect(calls).toEqual(['staff_community_ask_changes:ca-amal', 'staff_learn_ask_changes:la-amal']);
  });

  // The user, 2026-12-20: "add an approve and reject button there". A pending card is decided in the pop-up through the
  // list's own dialogs; a decided one keeps only Ask for changes and Open in Applications.
  test('a pending card has Approve and Reject (a sign-up: Set lesson time and Cancel sign-up); a decided one has neither', async ({ page }) => {
    await boot(page);
    await open(page, A); // Amal: community approved, learn to ride pending
    await expect(dlg(page).locator('.bka-item[data-bka="ca"] :is(.bka-approve,.bka-reject)')).toHaveCount(0);
    await expect(dlg(page).locator('.bka-item[data-bka="la"] .bka-sched')).toHaveText('Set lesson time');
    await expect(dlg(page).locator('.bka-item[data-bka="la"] .bka-cancel')).toHaveText('Cancel sign-up');
    await page.evaluate(`_bkaClose()`);
    await open(page, B); // Badr: community pending
    await expect(dlg(page).locator('.bka-item[data-bka="ca"] .bka-approve')).toHaveText('Approve');
    await expect(dlg(page).locator('.bka-item[data-bka="ca"] .bka-reject')).toHaveText('Reject');
  });

  test('Approve: cancelled, the pop-up is back; approved, its message, then the pop-up with the card approved', async ({ page }) => {
    await boot(page, { 'rpc:staff_community_approve': { ok: true, customer_id: 'cust-badr', existing: true } });
    const calls: string[] = [];
    page.on('request', (r) => { const m = /rpc\/(staff_community_\w+)/.exec(r.url()); if (r.method() === 'POST' && m) calls.push(m[1] + ':' + JSON.parse(r.postData() || '{}').p_id); });
    await open(page, B);
    const go = page.locator('#confirm-modal .ca-ap-go');
    await dlg(page).locator('.bka-approve').click();
    await expect(go).toBeVisible();
    await expect(dlg(page)).toHaveCount(0);
    await page.evaluate(`_caApClose()`);
    await expect(dlg(page)).toBeVisible();
    await dlg(page).locator('.bka-approve').click();
    await go.click();
    const msg = page.locator('#confirm-modal .ca-msg-box').filter({ has: page.locator('textarea') });
    await expect(msg).toBeVisible();
    await msg.locator('.ca-x').click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.bka-item[data-bka="ca"] :is(.bka-approve,.bka-reject)')).toHaveCount(0);
    expect(await page.evaluate(`S._caApps.find(a=>a.id==='ca-badr').status`)).toBe('approved');
    expect(calls.filter((c) => c.startsWith('staff_community_approve'))).toEqual(['staff_community_approve:ca-badr']);
  });

  test('Reject a community application and cancel a learn-to-ride sign-up from the pop-up', async ({ page }) => {
    await boot(page, { 'rpc:staff_community_decide': { ok: true }, 'rpc:staff_learn_decide': { ok: true } });
    const calls: string[] = [];
    page.on('request', (r) => { const m = /rpc\/(staff_(?:community|learn)_decide)/.exec(r.url()); if (r.method() === 'POST' && m) { const b = JSON.parse(r.postData() || '{}'); calls.push(`${m[1]}:${b.p_id}:${b.p_status}`); } });
    await open(page, B);
    await dlg(page).locator('.bka-reject').click();
    await page.locator('#confirm-modal .ca-ap-go').click();
    const msg = page.locator('#confirm-modal .ca-msg-box').filter({ has: page.locator('textarea') });
    await expect(msg).toBeVisible();
    await msg.locator('.ca-x').click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.bka-reject')).toHaveCount(0);
    await page.evaluate(`_bkaClose()`);
    await open(page, A);
    await dlg(page).locator('.bka-cancel').click();
    await expect(dlg(page)).toHaveCount(0);
    await page.locator('#confirm-modal .confirm-box .btn-red').click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.bka-item[data-bka="la"] :is(.bka-sched,.bka-cancel)')).toHaveCount(0);
    expect(calls).toEqual(['staff_community_decide:ca-badr:rejected', 'staff_learn_decide:la-amal:cancelled']);
  });
});
