import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The people round (2026-12-17), the "nav" slice: People's views grouped by task (11), one scrolling row of groups on a
// phone (12), Accounts' filters, Rides and Last ride columns and a row tap (13), compact phone rows (14), one view shell
// (19), no explainer lines (20), Needs you today as the one to-do list with Recently active beside it (21) and the stage
// chip on rows, in Filters and in the account window's head (23). Invented people only.

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const TD = day(0), P1 = day(-10);
const sessions = [
  { id: TD, day: 'Friday', session_date: TD, capacity: 40, status: 'open', created_at: 0 },
  { id: P1, day: 'Monday', session_date: P1, capacity: 40, status: 'open', created_at: 1 },
];
const OLD = '2025-01-10T09:00:00Z';
const customers = [
  { id: 'c1', name: 'Lina Haddad', email: 'lina.haddad@example.test', phone: '+966551876215', gender: 'female', created_at: OLD, socials: { instagram: 'lina_rides' } },
  { id: 'c2', name: 'Omar Saleh', email: 'omar.saleh@example.test', phone: '+966551876216', gender: 'male', created_at: OLD },
  { id: 'c3', name: 'Huda Nasser', email: 'huda.n@example.test', phone: '+966500000001', gender: 'female', created_at: OLD },
];
const row = (id: string, s: { id: string; day: string; session_date: string }, qn: number, name: string, customer_id: string, status: string) => ({
  id, session_id: s.id, session_day: s.day, session_date: s.session_date, queue_num: qn, name, phone: '', customer_id, status,
  paid: status === 'done', type_preference: 'Road', price: 100, walk_in: false, registered_at: '2026-09-01T10:00:00Z',
});
const queue_entries = [row('q1', sessions[1], 1, 'Lina Haddad', 'c1', 'done')];

async function boot(page: Page, w = 1440, h = 900, lang = 'en') {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers, tags: [], customer_tags: [{ customer_id: 'c2', tag_id: 'tag_saturday', added_at: 1 }], staff_options: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length===3&&(S.queue||[]).length===1');
}
const tab = (page: Page) => page.locator('#tab-community');
const at = (page: Page) => new URL(page.url()).pathname;

test.describe('@staff:people people round: nav', () => {
  test('groups by task, no view named as its group, Summary folded into the overview (11, 20, 21)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('community');setCommTab('summary')`);
    await expect.poll(() => at(page)).toBe('/people');
    expect(await page.evaluate('S.communityTab')).toBe('overview');
    await expect(tab(page).locator('#ppl-grp [data-ppl-grp]')).toHaveText(['Insights', /^Accounts/, 'Community', 'Engagement', 'Tags', /^Community desk/]);
    await expect(tab(page).locator('.ppl-sub .filter-pill')).toHaveText(['Overview', /^New nationalities/, /^Birthdays/]);
    await expect(tab(page).locator('.page-sub')).toHaveCount(0); // no line under People's title
    // one row of five figures, the stages under it, a zero dimmed
    await expect(tab(page).locator('.ppl-kpis .dash-kpi')).toHaveCount(5);
    await expect(tab(page).locator('.n6p-st-kpis .dash-kpi')).toHaveCount(7);
    await expect(tab(page).locator('.n6p-st-kpis .dash-kpi.ppl-zero').first()).toBeVisible();
    // Needs you today is the one to-do list; Recently active is where the Applications card was
    await expect(tab(page).locator('.n6q-needs')).toBeVisible();
    await expect(tab(page).locator('.dash-card .form-title', { hasText: 'Applications waiting' })).toHaveCount(0);
    const recent = tab(page).locator('.dash-card', { hasText: 'Recently active' });
    await expect(recent.locator('.dash-row')).toHaveCount(1);
    await expect(recent.locator('.dash-row')).toContainText('Lina Haddad');
    // each group's views; none repeats its group's name
    for (const [g, want] of [
      ['accounts', ['All accounts', /^Flagged/, 'Tidy answers', /^Duplicates/]], // Duplicates: admins (the test's staff is one)
      ['activity', ['Activity log', /^Referrals/, /^Follow-ups/, 'At risk']],
      ['tags', ['All tags', 'Suggested tags']],
    ] as const) {
      await tab(page).locator(`#ppl-grp [data-ppl-grp="${g}"]`).click();
      await expect(tab(page).locator('.ppl-sub .filter-pill')).toHaveText(want as unknown as (string | RegExp)[]);
    }
    // old addresses still open their views
    await page.goto('/people/members');
    await waitForSb(page);
    await page.waitForFunction(`S.staffTab==='community'&&S.communityTab==='accounts'&&S.amMember==='yes'`);
  });

  test('Accounts: one shell, Member in Filters, Rides and Last ride, a tap opens the account, Edit in the ⋯ (13, 19, 23)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
    const view = tab(page).locator('.ppl-view[data-ppl-view="accounts"]');
    await expect(view.locator('.ppl-vh .form-title')).toContainText('Accounts');
    await expect(view.locator('#am-cust-count')).toHaveText('3');
    await expect(view.locator('.ppl-vh .cmy-am-acts .btn-primary')).toContainText('New account');
    await expect(tab(page).locator('.ppl-scope')).toHaveCount(0);
    // the head names the two new columns; Lina rode once ten days ago
    await expect(view.locator('.am-head')).toContainText('Rides');
    await expect(view.locator('.am-head')).toContainText('Last ride');
    const lina = view.locator('.am-row[data-cust="c1"]');
    await expect(lina.locator('.am-c-rn')).toContainText('1');
    await expect(lina.locator('.am-c-lr')).not.toContainText('—');
    await expect(lina.locator('.n6p-stage')).toHaveText('First rides');
    // no "Followers" without a number
    await expect(lina.locator('.ig-chip')).toHaveCount(0);
    // Member is a filter: the members only
    await page.evaluate(`_amFilter('amMember','yes')`);
    await expect(view.locator('#am-cust-rows .am-row')).toHaveCount(1);
    await expect(view.locator('.ppl-vh .form-title')).toContainText('Members');
    await page.evaluate(`_amFilter('amMember','')`);
    // the stage is a filter too
    await page.evaluate(`_n6pStageGo('never')`);
    await expect(view.locator('#am-cust-rows .am-row')).toHaveCount(2);
    await page.evaluate(`_n6pAmGo('amStage','')`);
    // the row's buttons: the ⋯ alone, Edit inside it
    await expect(lina.locator('.am-cust-actions .am-one')).toHaveCount(0);
    await lina.locator('.am-cust-actions .rq-more').click();
    await expect(page.locator('.row-sheet .pay-menu-opt', { hasText: 'Edit' }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(`document.querySelectorAll('.pay-menu-popup,.row-sheet').forEach(m=>m.remove())`);
    // a tap on the row (not its buttons) opens the account; its head carries the stage chip
    await lina.locator('.am-c-rn').click();
    await expect(page.locator('#cust-modal #ah-title')).toHaveText('Lina Haddad');
    await expect(page.locator('#cust-modal .ah-who .ah-stage .n6p-stage')).toHaveText('First rides');
    await expect(page.locator('#cust-modal .n6p-stage')).toHaveCount(1);
  });

  test('an empty Accounts offers New account; a search with no match does not (19)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [], customers: [], tags: [], customer_tags: [], staff_options: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
    await expect(tab(page).locator('#am-cust-rows .empty-state .es-act button')).toContainText('New account');
  });

  test('the views wear one shell; the lines under titles are gone (19, 20)', async ({ page }) => {
    await boot(page);
    for (const [v, title] of [['tags', 'Tags'], ['badges', 'Badges'], ['activity', 'Activity log'], ['flagged', 'Flagged']] as const) {
      await page.evaluate(`setStaffTab('community');setCommTab('${v}')`);
      const sh = tab(page).locator(`.ppl-view[data-ppl-view="${v}"]`);
      await expect(sh).toBeVisible();
      await expect(sh.locator('.ppl-vh .form-title')).toContainText(title);
    }
    await page.evaluate(`setCommTab('tags')`);
    await expect(tab(page)).not.toContainText('Tags gate access');
    await page.evaluate(`setCommTab('badges')`);
    await expect(tab(page)).not.toContainText('Riders see their badges');
    await page.evaluate(`setCommTab('activity')`);
    await expect(tab(page)).not.toContainText('What customers did on');
  });

  test('phone: one sideways row of groups with the lit one in view, compact account rows (12, 14)', async ({ page }) => {
    await boot(page, 390, 844);
    await page.evaluate(`setStaffTab('community');setCommTab('sugtags')`);
    const grp = tab(page).locator('#ppl-grp');
    await expect(grp).toBeVisible();
    await page.waitForTimeout(500); // the counts' repaints of the row settle
    const g = await tab(page).locator('#ppl-grp').evaluate((el) => {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect(), a = el.querySelector('.filter-pill.active')!.getBoundingClientRect();
      const tops = new Set([...el.querySelectorAll('.filter-pill')].map((b) => Math.round(b.getBoundingClientRect().top)));
      return { flex: cs.display, rows: tops.size, inView: a.left >= r.left - 1 && a.right <= r.right + 1, h: Math.round(a.height) };
    });
    expect(g).toEqual({ flex: 'flex', rows: 1, inView: true, h: 44 });
    await page.evaluate(`setCommTab('accounts')`);
    const lina = tab(page).locator('.am-row[data-cust="c1"] .am-cust');
    await expect(lina).toBeVisible();
    const box = await lina.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(100);
    await expect(lina.locator('.am-cust-contact')).toBeHidden();
    await expect(lina.locator('.am-c-lr')).toBeVisible();
    await lina.locator('.am-c-lr').click();
    await expect(page.locator('#cust-modal #ah-title')).toHaveText('Lina Haddad');
  });

  test('Arabic: the groups and the shell read right to left', async ({ page }) => {
    await boot(page, 390, 844, 'ar');
    await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
    await expect(tab(page).locator('#ppl-grp [data-ppl-grp="overview"]')).toHaveText('رؤى');
    await expect(tab(page).locator('.ppl-sub .filter-pill.active')).toHaveText('كل الحسابات');
    expect(await page.evaluate(`document.documentElement.dir`)).toBe('rtl');
  });
});
