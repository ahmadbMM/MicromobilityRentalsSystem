import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { toolTap } from './helpers/phone-tools';

// Team round A (2026-12-18): Access as folded rows with search, Filters and sort; the person window (profile, access,
// work, badge, activity, actions); Leave the team; operators matched to accounts; the Grid; Settings > My access.
const ME = '11111111-1111-1111-1111-111111111111';
const DESK = '22222222-2222-2222-2222-222222222222';
const MGR = '33333333-3333-3333-3333-333333333333';
const LEAD = '44444444-4444-4444-4444-444444444444';
const now = new Date().toISOString();
const team = [
  { user_id: ME, email: 'owner@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
  { user_id: DESK, email: 'desk.person@example.com', role: 'frontdesk', modules_view: ['queue', 'lockers', 'cashier'], modules_edit: ['queue'], is_me: false },
  { user_id: MGR, email: 'mona@example.com', role: 'manager', modules_view: null, modules_edit: null, is_me: false },
  { user_id: LEAD, email: 'zaid.lead@example.com', role: 'leader', modules_view: null, modules_edit: null, is_me: false },
];
const more = [
  { user_id: ME, disabled_at: null, caps: null, display_name: 'Malik Owner', last_sign_in_at: now },
  { user_id: DESK, disabled_at: null, caps: { can_export: true }, display_name: 'Desk Person', last_sign_in_at: '2026-01-01T08:00:00Z' },
  { user_id: MGR, disabled_at: '2026-12-01T08:00:00Z', caps: null, display_name: 'Mona Manager', last_sign_in_at: null },
  { user_id: LEAD, disabled_at: null, caps: null, display_name: '', last_sign_in_at: now },
];
const badge = { code: 'abcdefgh2345', kind: 'staff', badge_no: 1, title: 'Desk', holder: DESK, name: 'Desk Person', name_ar: 'موظف', email: 'desk.person@example.com',
  scans: 3, last_scan_at: '2026-12-10T10:00:00Z', revoked_at: null, reprint_at: null, issued_at: '2026-12-01T09:00:00Z', off: false, no_account: false };
const acts = Array.from({ length: 50 }, (_, i) => ({ id: 100 - i, at: '2026-12-17T10:00:00Z', action: `Checked in rider ${i + 1}`, who: 'Desk Person', user_id: DESK }));

async function openTeam(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [],
    'rpc:staff_operator_list': [{ name: 'Malik Owner', has_pin: true }, { name: 'Salem', has_pin: false }],
    'rpc:staff_team_list': team, 'rpc:staff_team_more': more,
    'rpc:staff_team_access_hours': [{ user_id: LEAD, access_hours: { all: { 0: [['18:00', '23:00']] } } }],
    'rpc:staff_team_profiles': [{ user_id: DESK, profile: { languages: ['ar'], skills: 'Bike fitting', shirt: 'L' } }],
    'rpc:staff_id_badge_list': [badge], 'rpc:staff_team_set_profile': true, 'rpc:staff_set_disabled': true, 'rpc:staff_set_access_hours': true,
    'rpc:staff_id_badge_set': { revoked_at: now },
    part_timers: [{ user_id: DESK, name: 'Desk Person', active: true, place_id: null, category: 'part_timer' }],
    staff_actions: acts, session_crew: [{ session_id: 's-future', staff_user_id: DESK }], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();setStaffTab('team')`);
  await expect(page.locator('#tab-team .tm-acct')).toHaveCount(4);
}
const row = (page: Page, uid: string) => page.locator(`#tab-team .tm-acct[data-acct="${uid}"]`);
const win = (page: Page) => page.locator('#tmx-modal [role="dialog"]');

test.describe('@staff:team round A', () => {
  test('accounts are folded rows: name first, email under it, role and flags; one card opens at a time', async ({ page }) => {
    await openTeam(page);
    await expect(page.locator('#tab-team .tm-acct .tm-role')).toHaveCount(0); // every row folded
    await expect(row(page, LEAD).locator('.tmx-who strong')).toHaveText('zaid.lead'); // no name: the email's first part
    await expect(row(page, DESK).locator('.tmx-who strong')).toHaveText('Desk Person');
    await expect(row(page, DESK).locator('.tm-mail')).toHaveText('desk.person@example.com');
    await expect(row(page, DESK).locator('.tmx-f-idle')).toHaveText('Inactive');
    await expect(row(page, DESK).locator('.pt-tag')).toHaveText('Part-timer');
    await expect(row(page, DESK).locator('.tmx-f-cu')).toContainText('−Workshop');
    await expect(row(page, DESK).locator('.tmx-f-cu')).toContainText('+Export');
    await expect(row(page, MGR).locator('.tmx-f-off')).toHaveText('Disabled');
    await expect(row(page, MGR).locator('.tmx-f-idle')).toHaveCount(0); // a disabled account is not also inactive
    await expect(row(page, LEAD).locator('.tmx-f-hrs')).toHaveText('Own hours');
    await row(page, DESK).locator('.tmx-fold').click();
    await expect(row(page, DESK).locator('.tmx-fold')).toHaveAttribute('aria-expanded', 'true');
    await expect(row(page, DESK).locator('.tm-role')).toBeVisible();
    await row(page, LEAD).locator('.tmx-fold').click();
    await expect(row(page, DESK).locator('.tm-role')).toHaveCount(0);
    // an unsaved change keeps its card open while another opens
    await row(page, LEAD).locator('.tm-chip[data-sec="view:queue"]').click();
    await row(page, DESK).locator('.tmx-fold').click();
    await expect(row(page, LEAD).locator('.tm-role')).toBeVisible();
    await expect(row(page, DESK).locator('.tm-role')).toBeVisible();
  });

  test('Filters by status, part-timer and custom access; sort by last sign-in', async ({ page }) => {
    await openTeam(page);
    const tab = page.locator('#tab-team');
    await tab.locator('[aria-controls="fm-tm"]').click();
    await tab.locator('select[data-fx="st"]').selectOption('inactive');
    await expect(tab.locator('.tm-acct')).toHaveCount(1);
    await expect(row(page, DESK)).toBeVisible();
    await tab.locator('select[data-fx="st"]').selectOption('disabled');
    await expect(tab.locator('.tm-acct')).toHaveCount(1);
    await expect(row(page, MGR)).toBeVisible();
    await tab.locator('select[data-fx="st"]').selectOption('');
    await tab.locator('select[data-fx="pt"]').selectOption('pt');
    await expect(tab.locator('.tm-acct')).toHaveCount(1);
    await tab.locator('select[data-fx="pt"]').selectOption('');
    await tab.locator('select[data-fx="cu"]').selectOption('custom');
    await expect(tab.locator('.tm-acct')).toHaveCount(1);
    await expect(tab.locator('.f-show')).toContainText('(1)');
    await tab.locator('.f-clr').click();
    await expect(tab.locator('.tm-acct')).toHaveCount(4);
    await tab.locator('.tmx-sort').selectOption('last');
    await expect(tab.locator('.tm-acct').last()).toHaveAttribute('data-acct', MGR); // never signed in goes last
  });

  test('the Grid shows each person against each section and opens the person window', async ({ page }) => {
    await openTeam(page);
    await toolTap(page, page.locator('#tab-team'), '.tmx-grid-btn');
    const g = page.locator('#tab-team .tmx-grid');
    await expect(g).toBeVisible();
    const desk = g.locator(`tr[data-grid="${DESK}"]`);
    await expect(desk.locator('.tmx-c-c')).not.toHaveCount(0);
    await expect(desk.locator('.tmx-c-o')).not.toHaveCount(0);
    await expect(desk.locator('.tmx-c-n')).not.toHaveCount(0);
    await expect(g.locator(`tr[data-grid="${ME}"] .tmx-c-n`)).toHaveCount(0); // an admin changes every section
    await desk.locator('.tmx-gp').click();
    await expect(win(page)).toBeVisible();
    await expect(win(page).locator('#tmx-h')).toHaveText('Desk Person');
  });

  test('the person window: profile saved with a PIN, access, work, badge and the activity with More', async ({ page }) => {
    await openTeam(page);
    await row(page, DESK).getByRole('button', { name: 'Open Desk Person' }).click();
    const w = win(page);
    await expect(w).toBeVisible();
    await expect(w).toContainText('موظف'); // the badge's Arabic name
    await expect(w.locator('#tmx-lg-ar')).toHaveAttribute('aria-pressed', 'true');
    await expect(w.locator('#tmx-skills')).toHaveValue('Bike fitting');
    await expect(w.locator('.tm-can')).toContainText('Bookings');
    await expect(w.locator('#tmx-h-w + .tmx-dl')).toContainText('Part-timer');
    await expect(w.locator('#tmx-h-b + .tmx-dl')).toContainText('Active');
    await expect(w.locator('#tmx-h-b + .tmx-dl')).toContainText('3');
    await expect(w.locator('.tmx-act li')).toHaveCount(50);
    const nx = page.waitForRequest(r => r.url().includes('/staff_actions') && r.method() === 'GET');
    await w.locator('.tmx-more').click();
    // More goes on from the last row shown (its time, then its id), not from a row count (full review 2026-12-22, app49-8)
    expect(decodeURIComponent((await nx).url())).toMatch(/or=\(at\.lt\."[^"]+",and\(at\.eq\."[^"]+",id\.lt\.\d+\)\).*order=at\.desc,id\.desc/);
    await w.locator('#tmx-lg-en').click();
    await w.locator('#tmx-shirt').selectOption('XL');
    const req = page.waitForRequest(r => r.url().includes('/rpc/staff_team_set_profile'));
    await w.locator('#tmx-p-save').click();
    expect((await req).postDataJSON()).toEqual({ p_user: DESK, p_profile: { languages: ['ar', 'en'], skills: 'Bike fitting', shirt: 'XL' } });
    await expect(w.locator('#tmx-p-save')).toBeDisabled(); // saved: Escape on a profile still unsaved asks first (full review 2026-12-22, app49-10)
    await page.keyboard.press('Escape');
    await expect(w).toHaveCount(0);
  });

  test('the person window\'s Part-timers button goes there after Leave without saving; Keep editing stays (full review 2026-12-25, app-10#5)', async ({ page }) => {
    await openTeam(page);
    await row(page, DESK).getByRole('button', { name: 'Open Desk Person' }).click();
    const w = win(page);
    await w.locator('#tmx-lg-en').click(); // changed, not saved
    await page.evaluate(`_tmxToPt()`);
    await page.locator('#confirm-modal').getByRole('button', { name: 'Keep editing' }).click();
    await expect(w).toBeVisible();
    expect(await page.evaluate('S.teamView')).not.toBe('parttimers');
    await page.evaluate(`_tmxToPt()`);
    await page.locator('#confirm-modal').getByRole('button', { name: 'Leave without saving' }).click();
    await expect(w).toHaveCount(0);
    await expect.poll(() => page.evaluate('S.teamView')).toBe('parttimers');
  });

  test('Leave the team runs the ticked steps in order and reports each', async ({ page }) => {
    await openTeam(page);
    await page.evaluate(`S.sessions.push({id:'s-future',session_date:'2099-01-01',start_time:'18:00',status:'open',capacity:10})`);
    await row(page, DESK).locator('.tmx-open').click();
    await win(page).locator('#tmx-leave').click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toContainText('Leave the team: Desk Person');
    for (const k of ['off', 'pt', 'badge', 'crew']) await expect(dlg.locator(`input[data-step="${k}"]`)).toBeChecked();
    await expect(dlg.locator('input[data-step="hours"]')).toBeDisabled(); // no own hours: nothing to do
    await dlg.locator('input[data-step="crew"]').uncheck();
    const seen: string[] = [];
    page.on('request', (r: Request) => {
      const u = r.url();
      if (u.includes('/rpc/staff_set_disabled')) seen.push('off');
      else if (u.includes('/part_timers') && r.method() === 'PATCH') seen.push('pt');
      else if (u.includes('/rpc/staff_id_badge_set')) seen.push('badge');
      else if (u.includes('/session_crew') && r.method() === 'DELETE') seen.push('crew');
    });
    const dis = page.waitForRequest(r => r.url().includes('/rpc/staff_set_disabled'));
    await dlg.getByRole('button', { name: 'Leave the team' }).click();
    expect((await dis).postDataJSON()).toEqual({ p_user: DESK, p_disabled: true });
    await expect(dlg).toContainText('Desk Person: what was done');
    await expect(dlg.locator('.tmx-res li.is-ok')).toHaveCount(3);
    expect(seen).toEqual(['off', 'pt', 'badge']);
  });

  test('operators show their account or Invite, which fills the name; all matched folds the section', async ({ page }) => {
    await openTeam(page);
    const salem = page.locator('#tab-team .tm-op[data-op="Salem"]');
    await expect(page.locator('#tab-team .tm-op[data-op="Malik Owner"] .tmx-opacct')).toHaveText('Account: Malik Owner');
    await expect(salem.locator('.tmx-noacct')).toHaveText('No account');
    await salem.locator('.tmx-opinv').click();
    await expect(page.locator('#tm-inv-name')).toHaveValue('Salem');
    await expect(page.locator('#tm-inv-email')).toBeFocused();
    await page.evaluate(`_tm().ops=[{name:'Malik Owner',has_pin:true}];_tmx().ops=null;renderTeam()`);
    await expect(page.locator('#tab-team .tmx-ops-fold')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#tmx-ops-b')).toBeHidden();
  });

  test('Settings > My access says what the account opens, changes, cannot do, its hours and next shift', async ({ page }) => {
    await openTeam(page);
    await page.evaluate(`setStaffTab('settings')`);
    await expect(page.locator('.tmx-my')).toContainText('Admin: every section, no limits');
    await page.evaluate(`S.staffRole='frontdesk';S._myView=['queue'];S._myEdit=[];S._myCaps={can_refund:true};
      S._myHours={all:{0:[['18:00','23:00']]}};S._myRota=[{starts_at:'2099-01-02T15:00:00Z',ends_at:'2099-01-02T20:00:00Z',role:'Lead'}];renderSettings()`);
    const c = page.locator('.tmx-my');
    await expect(c).toContainText('Bookings');
    await expect(c).toContainText('Export');
    await expect(c).toContainText('18:00–23:00');
    await expect(c).toContainText('Next shift');
    await expect(c).toContainText('Lead');
  });
});
