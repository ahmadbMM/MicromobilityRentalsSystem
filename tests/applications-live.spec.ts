import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';
import { menuPick } from './helpers/row-menu';

// People > Applications, live (2026-12-17, 20261217120000): after the first whole read the lists read only the rows changed
// since the newest changed_at seen; a change told on the staff-ref channel reads them at once; and a staff member opening one
// application's dialog claims it, so a colleague sees "Reviewing: <name>" and is asked before going on.

const customers = [{ id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', height: 165, created_at: '2026-01-05T10:00:00Z' }];
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const base = {
  created_at: '2026-09-22T08:00:00Z', updated_at: '2026-09-22T08:00:00Z', submissions: 1, height: 178, birth_date: '1994-03-12',
  gender: 'male', nationality: 'Egypt', bike_type: 'Road', lang: 'en', ride_news: true, decided_at: null, decided_by: null,
  customer_id: null, existing_account: null, account_oauth: null, profession: 'Architect', changed_at: '2026-09-22T08:00:00Z',
  claimed_by: null as string | null, claimed_at: null as string | null, merged_into: null,
};
const apps = [
  { ...base, id: 'a1', status: 'pending', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', instagram: 'karim.rides' },
  { ...base, id: 'a2', status: 'pending', name: 'Sami Haddad', email: 'sami.haddad@gmail.com', phone: '+966552468099', instagram: 'sami.h', created_at: '2026-09-21T08:00:00Z', changed_at: '2026-09-23T09:00:00Z' },
];
const asked: string[] = [];

async function applicationsTab(page: Page, extra: Record<string, unknown> = {}, routes?: () => Promise<unknown>) {
  asked.length = 0;
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, tags: [], customer_tags: [], community_applications: apps, ...extra });
  const rt = await stubRealtime(page);
  if (routes) await routes();
  page.on('request', (r) => { if (r.method() === 'GET' && /\/rest\/v1\/community_applications\?/.test(r.url())) asked.push(decodeURIComponent(r.url())); });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  await expect(page.locator('.ca-row')).toHaveCount(2);
  return rt;
}
const row = (page: Page, id: string) => page.locator(`.ca-row[data-app-id="${id}"]`);
const rpcCalls = (page: Page, name: string) => {
  const calls: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new RegExp(`rpc/${name}$`).test(r.url().split('?')[0])) calls.push(JSON.parse(r.postData() || '{}')); });
  return calls;
};

test.describe('@staff:community applications live', () => {
  test('the first read is whole; the next asks only rows changed since the newest changed_at, less two minutes', async ({ page }) => {
    await applicationsTab(page);
    const first = asked.find((u) => u.includes('select='));
    expect(first).toBeTruthy();
    expect(first).toContain('changed_at');
    expect(first).not.toContain('changed_at=gte');
    for (const c of ['hidden_at', 'guardian', 'decided_reason', 'claimed_by', 'claimed_at', 'merged_into']) expect(first).toContain(c); // one select, every column
    const n = asked.length;
    await page.evaluate('_caLoad()');
    await expect.poll(() => asked.length).toBeGreaterThan(n);
    expect(asked[asked.length - 1]).toContain('changed_at=gte.2026-09-23T08:58:00.000Z'); // the newest (a2's 09:00) less two minutes
    // the Refresh pill reads whole
    await menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'ca-refresh'); // Refresh is in the page's ⋯ (people round, 2026-12-17)
    await expect.poll(() => asked.length).toBeGreaterThan(n + 1);
    expect(asked[asked.length - 1]).not.toContain('changed_at=gte');
  });

  test('a change told on staff-ref reads what changed: a new pending application appears and the count follows', async ({ page }) => {
    const fresh = { ...base, id: 'a9', status: 'pending', name: 'Laila Nasser', email: 'laila.n@gmail.com', phone: '+966552460000', created_at: ago(1), changed_at: ago(1) };
    const rt = await applicationsTab(page, {}, () => page.route(/\/rest\/v1\/community_applications\?/, (r) => {
      if (r.request().method() === 'GET' && decodeURIComponent(r.request().url()).includes('changed_at=gte')) {
        return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([fresh]) });
      }
      return r.fallback();
    }));
    await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 2');
    await page.evaluate('S._staffAuthed=true;setupRefRealtime()'); // the stubbed sign-in never joins the private channel itself
    await page.waitForFunction('_refLive===true', null, { timeout: 8000 });
    const n = asked.length;
    rt.broadcast('realtime:staff-ref', 'community_applications', { op: 'INSERT', id: 'a9', changed_at: fresh.changed_at });
    await expect(row(page, 'a9')).toBeVisible();
    await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 3');
    await expect(page.locator('.apps-kind[data-apps-kind="applications"] .apps-kind-n')).toHaveText('3');
    expect(asked.slice(n).some((u) => u.includes('changed_at=gte'))).toBe(true);
    await expect(page.locator('.ca-row').first()).toHaveAttribute('data-app-id', 'a9'); // newest first, as the whole read orders them
  });

  test('a colleague\'s fresh claim shows on the card; a stale one and one\'s own do not', async ({ page }) => {
    await applicationsTab(page, { community_applications: [
      { ...apps[0], claimed_by: 'Desk B', claimed_at: ago(3) },
      { ...apps[1], claimed_by: 'Desk C', claimed_at: ago(20) },
    ] });
    await expect(row(page, 'a1').locator('.ap-clm')).toHaveText('Reviewing: Desk B · 3 min');
    await expect(row(page, 'a2').locator('.ap-clm')).toHaveCount(0);
    await page.evaluate(`_caFind('a2').claimed_by='Spec Staff';_caFind('a2').claimed_at=new Date().toISOString();_caListPaint()`);
    await expect(row(page, 'a2').locator('.ap-clm')).toHaveCount(0);
  });

  test('Approve on a held application asks first; Continue takes it over and opens the dialog; closing lets it go', async ({ page }) => {
    await applicationsTab(page, {
      community_applications: [{ ...apps[0], claimed_by: 'Desk B', claimed_at: ago(4) }, apps[1]],
      'rpc:staff_app_claim': { ok: true, claimed_by: 'Spec Staff', claimed_at: new Date().toISOString() },
    });
    const calls = rpcCalls(page, 'staff_app_claim');
    await row(page, 'a1').locator('.ca-approve').click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toContainText('Desk B is reviewing this application (since 4 min). Continue anyway?');
    expect(calls).toHaveLength(0);
    await page.locator('#confirm-modal .ap-clm-go').click();
    await expect(page.locator('#confirm-modal .ca-ap-go')).toBeVisible();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_kind: 'community', p_id: 'a1', p_by: 'Spec Staff', p_on: true, p_force: true });
    await page.locator('#confirm-modal .x-close').first().click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1]).toMatchObject({ p_id: 'a1', p_on: false });
  });

  test('Cancel on the question opens nothing; a free application claims without asking', async ({ page }) => {
    await applicationsTab(page, {
      community_applications: [{ ...apps[0], claimed_by: 'Desk B', claimed_at: ago(1) }, apps[1]],
      'rpc:staff_app_claim': { ok: true, claimed_by: 'Spec Staff', claimed_at: new Date().toISOString() },
    });
    const calls = rpcCalls(page, 'staff_app_claim');
    await row(page, 'a1').locator('.ca-approve').click();
    await page.locator('#confirm-modal .btn-secondary', { hasText: 'Cancel' }).click();
    await expect(page.locator('#confirm-modal .ca-ap-go')).toHaveCount(0);
    await row(page, 'a2').locator('.ca-approve').click();
    await expect(page.locator('#confirm-modal .ca-ap-go')).toBeVisible();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_id: 'a2', p_on: true, p_force: false });
  });

  test('a database without staff_app_claim opens the dialog and claims nothing again', async ({ page }) => {
    await applicationsTab(page, {}, () => page.route(/\/rest\/v1\/rpc\/staff_app_claim/, (r) => r.fulfill({
      status: 404, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.staff_app_claim' }),
    })));
    const calls = rpcCalls(page, 'staff_app_claim');
    await row(page, 'a1').locator('.ca-approve').click();
    await expect(page.locator('#confirm-modal .ca-ap-go')).toBeVisible();
    await expect.poll(() => calls.length).toBe(1);
    await page.locator('#confirm-modal .x-close').first().click();
    await row(page, 'a2').locator('.ca-approve').click();
    await expect(page.locator('#confirm-modal .ca-ap-go')).toBeVisible();
    await page.waitForTimeout(300);
    expect(calls).toHaveLength(1);
  });

  test('a learn-to-ride sign-up shows a colleague\'s claim too', async ({ page }) => {
    const l = {
      id: 'l1', created_at: '2026-09-25T08:00:00Z', updated_at: '2026-09-25T08:00:00Z', submissions: 1, status: 'pending', for_whom: 'self',
      name: 'Nadia Omar', email: 'nadia.omar@gmail.com', phone: '+966552220001', learner_age: 34, lang: 'en', changed_at: '2026-09-25T08:00:00Z',
      claimed_by: 'Desk B', claimed_at: ago(2),
    };
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, tags: [], customer_tags: [], community_applications: [], learn_applications: [l] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    await page.evaluate(`setStaffTab('community');setCommTab('learning')`);
    await expect(page.locator('.la-row[data-learn-id="l1"] .ap-clm')).toHaveText('Reviewing: Desk B · 2 min');
  });
});
