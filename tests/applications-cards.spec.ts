import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The application cards (the user, 2026-12-17, items 5, 7 and 9): how long a pending one has waited, each card's
// History read off the row, and Merge for applications on the same mobile or email (staff_app_merge).
// The clock is fixed (2099-05-10, noon in Riyadh), so the day counts never depend on the machine's date.

const NOW = new Date('2099-05-10T12:00:00+03:00');
const base = {
  updated_at: '2099-04-01T08:00:00Z', submissions: 1, height: 178, birth_date: '1994-03-12', gender: 'male', nationality: 'Egypt',
  bike_type: 'Road', lang: 'en', ride_news: true, decided_at: null as string | null, decided_by: null as string | null, customer_id: null,
  existing_account: null, account_oauth: null, profession: 'Architect', instagram: null as string | null, linkedin: null as string | null,
};
const apps = [
  { ...base, id: 'w0', status: 'pending', name: 'Today Sender', email: 'today@gmail.com', phone: '+966550000010', created_at: '2099-05-10T06:00:00+03:00' },
  { ...base, id: 'w4', status: 'pending', name: 'Four Days', email: 'four@gmail.com', phone: '+966550000014', created_at: '2099-05-06T09:00:00+03:00' },
  { ...base, id: 'w9', status: 'pending', name: 'Nine Days', email: 'nine@gmail.com', phone: '+966550000019', created_at: '2099-05-01T09:00:00+03:00', instagram: 'nine.rides' },
  { ...base, id: 'wf', status: 'pending', name: 'Fix Asked', email: 'fix@gmail.com', phone: '+966550000020', created_at: '2099-04-01T09:00:00+03:00',
    fix_token: 'tok', fix_fields: ['instagram'], fix_asked_at: '2099-05-08T10:00:00+03:00', fix_asked_by: 'Desk B', fix_done_at: null },
  // decided and invited, on Nine Days' mobile: Merge keeps this one by default
  { ...base, id: 'd1', status: 'approved', name: 'Nine Days', email: 'nine.old@gmail.com', phone: '+966550000019', created_at: '2099-04-20T09:00:00+03:00',
    updated_at: '2099-04-21T09:00:00+03:00', submissions: 2, fix_token: 'tok2', fix_fields: ['instagram'], fix_asked_at: '2099-04-22T09:00:00+03:00', fix_asked_by: 'Desk B',
    fix_done_at: '2099-04-23T09:00:00+03:00', decided_at: '2099-04-25T09:00:00+03:00', decided_by: 'Desk A', invited_session: '2099-05-02', existing_account: true },
];

async function cards(page: Page, extra: Record<string, unknown> = {}, list = apps) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], tags: [], customer_tags: [],
    customers: [{ id: 'c1', name: 'Someone Else', email: 'else@gmail.com', phone: '+966551239876', created_at: '2099-01-05T10:00:00Z' }],
    community_applications: list, learn_applications: [], ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  await expect(page.locator('#ca-list .ca-row').first()).toBeVisible();
}
const row = (page: Page, id: string) => page.locator(`#ca-list .ca-row[data-app-id="${id}"]`);
const wait = (page: Page, id: string) => row(page, id).locator('.ca-chks .ap-wait');

test.describe('@staff:community application cards', () => {
  test('a pending card says how long it has waited, coloured by the days, and who it waits for', async ({ page }) => {
    await cards(page);
    await expect(wait(page, 'w0')).toHaveText('Waiting since today');
    await expect(wait(page, 'w0')).toHaveClass(/ca-chk-info/);
    await expect(wait(page, 'w4')).toHaveText('Waiting 4 days');
    await expect(wait(page, 'w4')).toHaveClass(/ca-chk-warn/);
    await expect(wait(page, 'w9')).toHaveText('Waiting 9 days');
    await expect(wait(page, 'w9')).toHaveClass(/ca-chk-bad/);
    // changes asked and not answered: the applicant is awaited, counted from the asking
    await expect(wait(page, 'wf')).toHaveText('Waiting for the applicant · 2 days');
    await expect(wait(page, 'wf')).toHaveClass(/ca-chk-info/);
    // Oldest first puts the longest wait on top
    await page.evaluate(`_caSortSet('old')`);
    await expect(page.locator('#ca-list .ca-row').first()).toHaveAttribute('data-app-id', 'wf');
  });

  test('History lists what happened to a decided, invited application, newest last', async ({ page }) => {
    await cards(page);
    await page.evaluate(`S._caFilter='invited';S._caInvSub='noshow';renderCommunity()`);
    const r = row(page, 'd1');
    await expect(r.locator('.ap-hist')).toHaveCount(0);
    await r.locator('.ap-hist-btn').click();
    const btn = row(page, 'd1').locator('.ap-hist-btn');
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(btn).toBeFocused();
    const li = row(page, 'd1').locator('.ap-hist li .ap-hist-t');
    await expect(li).toHaveText([
      'Sent',
      'Sent again (2 times in all)',
      'Changes asked: Instagram · by Desk B',
      'Changes made',
      'Invited to a Saturday Social Ride · by Desk A',
      'Didn’t show',
    ]);
    await expect(row(page, 'd1').locator('.ap-hist li .ap-hist-at').first()).toContainText('2099');
    await row(page, 'd1').locator('.ap-hist-btn').click();
    await expect(row(page, 'd1').locator('.ap-hist')).toHaveCount(0);
  });

  test('Merge keeps the decided one by default, previews the answers it takes, and sends the merge', async ({ page }) => {
    const calls: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_app_merge$/.test(r.url().split('?')[0])) calls.push(JSON.parse(r.postData() || '{}')); });
    await cards(page, { 'rpc:staff_app_merge': { ok: true, merged: 1, filled: ['instagram'] } });
    await expect(row(page, 'w4').locator('.ap-merge-btn')).toHaveCount(0); // no duplicate, no Merge
    await row(page, 'w9').locator('.ap-merge-btn').click();
    const dlg = page.locator('#confirm-modal .ap-mg-box');
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('aria-labelledby', 'ap-mg-title');
    await expect(dlg.locator('#ap-mg-title')).toHaveText('Merge duplicate applications');
    await expect(dlg.locator('.ap-mg-row')).toHaveCount(2);
    await expect(dlg.locator('.ap-mg-row[data-mg-id="d1"] input')).toBeChecked();
    await expect(dlg.locator('.ap-mg-row[data-mg-id="d1"]')).toContainText('Invited');
    await expect(dlg.locator('.ap-mg-fill li')).toHaveCount(1);
    await expect(dlg.locator('.ap-mg-fill li[data-mg-col="instagram"]')).toContainText('Instagram');
    await expect(dlg.locator('.ap-mg-fill li')).toContainText('from Nine Days');
    // keeping the pending one would swallow a decided one: said, and Merge waits
    await dlg.locator('.ap-mg-row[data-mg-id="w9"]').click();
    await expect(dlg.locator('.ap-mg-bad')).toHaveText('A pending application cannot take in a decided one. Pick the decided one to keep.');
    await expect(dlg.locator('.ap-mg-go')).toBeDisabled();
    await dlg.locator('.ap-mg-row[data-mg-id="d1"]').click();
    await dlg.locator('.ap-mg-go').click();
    await expect.poll(() => calls).toEqual([{ p_kind: 'community', p_keep: 'd1', p_drop: ['w9'], p_by: 'Spec Staff' }]);
    await expect(page.locator('#confirm-modal .ap-mg-box')).toHaveCount(0);
    await expect(page.locator('.toast').last()).toContainText('Merged 1 duplicate · Nine Days');
    await expect(row(page, 'w9')).toHaveCount(0); // hidden now
    const st = await page.evaluate(`(()=>{const L=S._caApps;const w=L.find(x=>x.id==='w9'),d=L.find(x=>x.id==='d1');return{m:w.merged_into,h:!!w.hidden_at,by:w.hidden_by,ig:d.instagram};})()`);
    expect(st).toEqual({ m: 'd1', h: true, by: 'Spec Staff', ig: 'nine.rides' });
    await page.locator('.filter-pill[data-ca-filter="hidden"]').click();
    await expect(row(page, 'w9').locator('.ca-when')).toContainText('Merged into Nine Days');
    await expect(row(page, 'w9').locator('.ap-merge-btn')).toHaveCount(0);
  });

  test('a refused merge of a decided application says to keep the decided one', async ({ page }) => {
    const list = [apps[0], { ...apps[1], id: 'w5', email: 'today@gmail.com', created_at: '2099-05-05T09:00:00+03:00' }];
    await cards(page, { 'rpc:staff_app_merge': { ok: false, error: 'keep_decided' } }, list);
    await row(page, 'w0').locator('.ap-merge-btn').click();
    const dlg = page.locator('#confirm-modal .ap-mg-box');
    await expect(dlg.locator('.ap-mg-row[data-mg-id="w0"] input')).toBeChecked(); // none decided: the newest
    await expect(dlg.locator('.ap-mg-fill')).toHaveText('Nothing to fill in: the kept one has every answer.');
    await dlg.locator('.ap-mg-go').click();
    await expect(page.locator('.toast').last()).toContainText('A pending application cannot take in a decided one. Pick the decided one to keep.');
    await expect(dlg).toBeVisible();
    expect(await page.evaluate(`S._caApps.find(x=>x.id==='w5').merged_into||null`)).toBeNull();
  });

  test('learn-to-ride sign-ups show the wait, History and Merge too', async ({ page }) => {
    const la = (id: string, o: Record<string, unknown>) => ({ id, status: 'pending', name: 'Nadia Omar', email: 'nadia@gmail.com', phone: '+966552220001', for_whom: 'self',
      learner_name: null, learner_age: 30, learner_gender: 'female', learner_height: 160, level: 'never', notes: '', lang: 'en', submissions: 1,
      lesson_at: null, lesson_place: null, decided_at: null, decided_by: null, customer_id: null, existing_account: null, account_oauth: null, ...o });
    const calls: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_app_merge$/.test(r.url().split('?')[0])) calls.push(JSON.parse(r.postData() || '{}')); });
    await cards(page, { 'rpc:staff_app_merge': { ok: true, merged: 1, filled: [] },
      learn_applications: [la('l1', { created_at: '2099-05-03T09:00:00+03:00', updated_at: '2099-05-03T09:00:00+03:00' }), la('l2', { created_at: '2099-05-09T09:00:00+03:00', updated_at: '2099-05-09T09:00:00+03:00', notes: 'Second form' })] });
    await page.evaluate(`setCommTab('learning')`);
    const lr = (id: string) => page.locator(`#la-list .la-row[data-learn-id="${id}"]`);
    await expect(lr('l1').locator('.ap-wait')).toHaveText('Waiting 7 days');
    await expect(lr('l1').locator('.ap-wait')).toHaveClass(/ca-chk-bad/);
    await expect(lr('l2').locator('.ap-wait')).toHaveText('Waiting 1 day');
    await lr('l1').locator('.ap-hist-btn').click();
    await expect(lr('l1').locator('.ap-hist li .ap-hist-t')).toHaveText(['Sent']);
    await lr('l1').locator('.ap-merge-btn').click();
    const dlg = page.locator('#confirm-modal .ap-mg-box');
    await expect(dlg.locator('.ap-mg-row[data-mg-id="l2"] input')).toBeChecked();
    await dlg.locator('.ap-mg-go').click();
    await expect.poll(() => calls).toEqual([{ p_kind: 'learn', p_keep: 'l2', p_drop: ['l1'], p_by: 'Spec Staff' }]);
    await expect(lr('l1')).toHaveCount(0);
  });
});
