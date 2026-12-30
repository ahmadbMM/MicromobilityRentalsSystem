import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The rota's plan (2026-12-30, migration 20261231170900): how many people a night still needs, days off, a person's week on
// WhatsApp, the week on one sheet, what the planned hours cost; the welcome message after a new sign-in; My shifts; What is new.
const ME = '11111111-1111-1111-1111-111111111111', SARA = '22222222-2222-2222-2222-222222222222', ALI = '33333333-3333-3333-3333-333333333333', NOOR = '44444444-4444-4444-4444-444444444444';
const DAY = '2099-05-06', NOW = new Date(`${DAY}T18:00:00+03:00`); // a Wednesday
const sess = (id: string, date: string) => ({ id, day: 'Wednesday', session_date: date, capacity: 40, status: 'open', created_at: 1, location: 'JCC', addons: null, bike_slots: JSON.stringify({ _time: '19:00 - 22:00', _total: 40 }) });
const names: Record<string, string> = { [SARA]: 'Sara Desk', [ALI]: 'Ali Bikes', [NOOR]: 'Noor Lead' };
const crew = [
  { id: 'cr-1', session_id: 'j1', staff_user_id: SARA, name: 'Sara Desk', role: 'desk' },
  { id: 'cr-2', session_id: 'j1', staff_user_id: ALI, name: 'Ali Bikes', role: 'bikes' },
];
const team = [ME, SARA, ALI].map((u) => ({ user_id: u, email: u.slice(0, 2) + '@example.com', role: u === ME ? 'admin' : 'frontdesk', modules_view: null, modules_edit: null, is_me: u === ME }));
const people = [SARA, ALI].map((u) => ({ user_id: u, name: names[u], active: true, category: 'part_timer', place_id: 1, kind_id: u === SARA ? 1 : null, own_rate: null }));

async function boot(page: Page, path: string, x: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, {
    sessions: [sess('j1', DAY), sess('j2', '2099-05-08')], session_crew: crew, part_timers: people, part_timer_places: [{ id: 1, name: 'JCC', active: true }],
    part_timer_kinds: [{ id: 1, name: 'Welcome', rate: 25, active: true }], part_timer_shifts: [], part_timer_payouts: [],
    'rpc:staff_part_timer_accounts': [], 'rpc:staff_operator_list': [], 'rpc:staff_team_list': team, 'rpc:staff_team_access_hours': [], 'rpc:staff_team_more': [],
    'rpc:staff_team_profiles': [{ user_id: SARA, profile: { phone: '966500000001' } }], 'rpc:staff_id_badge_list': [],
    'rpc:staff_crew_people': [SARA, ALI, NOOR].map((u) => ({ user_id: u, name: names[u], part_timer: true })),
    'rpc:staff_crew_links': [], 'rpc:staff_away_days': [{ user_id: NOOR, day: DAY }], ...x,
  });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
const need = (page: Page) => page.evaluate(`S.staffOptions={...(S.staffOptions||{}),biz:{crew_need:{jcc:{desk:2,bikes:1}}}};if(S.staffTab==='team')renderTeam();else renderDashboard()`);
const mine = {
  ok: true, month_h: 7.5, can_mark: true, away: ['2099-05-10'],
  shifts: [{ id: 'j1', role: 'desk', starts_at: `${DAY}T16:00:00Z`, ends_at: `${DAY}T19:00:00Z`, timed: true, sess: { id: 'j1', session_date: DAY, location: 'JCC', bike_slots: '{"_time":"19:00 - 22:00"}' }, with: [{ n: 'Ali Bikes', role: 'bikes' }] }],
};

test.describe('@staff:team the rota plan', () => {
  test('a night against the numbers set for it: nothing until filled, then short and full, and Add opens on the role', async ({ page }) => {
    await boot(page, '/team/rota');
    const j1 = page.locator('.rta-s[data-sid="j1"]');
    await expect(j1.locator('.rta-chip')).toHaveCount(2);
    await expect(page.locator('#tab-team .atn')).toHaveCount(0);
    await need(page);
    await expect(j1.locator('.atn')).toContainText('Desk 1 of 2');
    await expect(j1.locator('.atn')).toContainText('Bikes 1 of 1');
    await j1.getByRole('button', { name: 'Add 1', exact: true }).click();
    await expect(page.locator('#rta-role-j1')).toHaveValue('desk');
    await expect(page.locator('#rta-who-j1')).toBeFocused();
    await page.evaluate(`S.staffOptions.biz.crew_need={jcc:{desk:1}};renderTeam()`);
    await expect(j1.locator('.atn')).toContainText('Full');
    await page.evaluate(`setStaffTab('dashboard')`);
    await need(page);
    await expect(page.locator('[data-dash="week"] .dash-crew').first()).toContainText('Desk 1 of 2');
  });

  test('Settings > Business keeps the numbers: a whole number only, an empty card clears it', async ({ page }) => {
    const sent: unknown[] = [];
    await boot(page, '/settings/business', { 'rpc:staff_set_biz': {} });
    page.on('request', (r) => { if (/rpc\/staff_set_biz/.test(r.url())) sent.push(r.postDataJSON().p_patch); });
    const card = page.locator('[data-biz-card="crewneed"]');
    await card.locator('summary').first().click();
    await card.locator('#biz-crew_need-jcc-desk').fill('99');
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(card.locator('#biz-err-crewneed')).not.toBeEmpty();
    await card.locator('#biz-crew_need-jcc-desk').fill('3');
    await card.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => sent).toEqual([{ crew_need: { jcc: { desk: 3 } } }]);
  });

  test('somebody away that day: said in the list, asked before adding, added only on a yes', async ({ page }) => {
    const sent: string[] = [];
    await boot(page, '/team/rota');
    page.on('request', (r) => { if (r.method() === 'POST' && /session_crew/.test(r.url())) sent.push(r.url()); });
    await expect(page.locator(`#rta-who-j1 option[value="${NOOR}"]`)).toContainText('Away');
    await expect(page.locator(`#rta-who-j2 option[value="${NOOR}"]`)).not.toContainText('Away');
    await page.selectOption('#rta-who-j1', NOOR);
    await page.selectOption('#rta-role-j1', 'leader');
    await page.locator('.rta-s[data-sid="j1"]').getByRole('button', { name: 'Add to crew' }).click();
    const ask = page.locator('#confirm-modal');
    await expect(ask).toContainText('Noor Lead is away on');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    expect(sent).toEqual([]);
    await page.locator('.rta-s[data-sid="j1"]').getByRole('button', { name: 'Add to crew' }).click();
    await ask.getByRole('button', { name: 'Add anyway' }).click();
    await expect.poll(() => sent.length).toBe(1);
  });

  test('a week goes out on WhatsApp in English or Arabic, to the number on the profile', async ({ page }) => {
    await boot(page, '/team/rota');
    const a = page.getByRole('link', { name: 'Send Sara Desk their week on WhatsApp' });
    await expect(a).toHaveAttribute('href', /^https:\/\/wa\.me\/966500000001\?text=/);
    const text = async () => decodeURIComponent((await a.getAttribute('href'))!.split('text=')[1]);
    expect(await text()).toMatch(/Hello Sara, your week with MicroMobility[\s\S]*Role: Desk/);
    await expect(page.getByRole('link', { name: 'Send Ali Bikes their week on WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/); // no number: WhatsApp asks
    await page.locator('.rta-ml').getByRole('button', { name: 'Arabic' }).click();
    await expect.poll(text).toContain('الدور: المكتب');
    expect(await page.evaluate('S.lang')).toBe('en'); // the page keeps its own language
    // the whole week on one sheet, with no pay on it
    await page.evaluate(`S._rxTap=h=>{window.__h=h;return true;}`);
    await page.locator('.rta-sum').getByRole('button', { name: 'Print' }).click();
    const h = String(await page.evaluate('window.__h'));
    expect(h).toContain('Sara Desk');
    expect(h).toContain('Ali Bikes');
    expect(h).not.toContain('75.00');
  });

  test('what the planned hours cost: an admin only, and somebody without a rate is named', async ({ page }) => {
    await boot(page, '/team/rota');
    const sum = page.locator('.rta-sum .atp');
    await expect(sum).toContainText('75'); // Sara, 3 hours at 25
    await expect(sum).toContainText('no rate: Ali Bikes');
    await page.evaluate(`setStaffRole('owner');renderTeam()`);
    await expect(page.locator('.rta-sum')).toContainText('Sara Desk');
    await expect(sum).toHaveCount(0);
  });

  test('a new sign-in: the password apart, and a welcome message without it', async ({ page }) => {
    await boot(page, '/team');
    await page.evaluate(`_tmPwdShow('new@example.com','Temp-1234',{name:'Lina New',role:'frontdesk'})`);
    const box = page.locator('.tm-pwd-box'), msg = box.locator('#tm-wel-m');
    await expect(msg).toContainText('Hello Lina');
    await expect(msg).toContainText('new@example.com');
    await expect(msg).toContainText('Your sections: Bookings');
    await expect(msg).not.toContainText('Temp-1234');
    expect(decodeURIComponent((await box.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'))!)).not.toContain('Temp-1234');
    await box.getByRole('button', { name: 'Arabic' }).click();
    await expect(msg).toContainText('مرحبًا Lina');
    await expect(msg).toHaveAttribute('dir', 'rtl');
    await page.evaluate(`_tmPwdShow('old@example.com','Temp-5678')`); // a reset: the password alone
    await expect(box.locator('#tm-wel')).toHaveCount(0);
  });
});

test.describe('@staff:settings my shifts and days off', () => {
  test('the coming shifts, the month, one calendar file; a day marked and unmarked', async ({ page }) => {
    const sent: unknown[] = [];
    await boot(page, '/settings', { 'rpc:staff_my_shifts': mine, 'rpc:staff_away_set': { ok: true, away: ['2099-05-10', '2099-05-12'] } });
    page.on('request', (r) => { if (/rpc\/staff_away_set/.test(r.url())) sent.push(r.postDataJSON()); });
    const c = page.getByRole('region', { name: 'My shifts' });
    await expect(c).toContainText('With: Ali Bikes (Bikes)');
    await expect(c).toContainText('7.5 h');
    const ics = String(await page.evaluate(`_atsIcs()`));
    expect(ics).toContain('DTSTART:20990506T160000Z');
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    const d = page.getByRole('region', { name: 'Days I cannot work' });
    await expect(d.locator('#atw-2099-05-10')).toHaveAttribute('aria-pressed', 'true');
    await expect(d.locator('#atw-2099-05-05')).toBeDisabled(); // gone by
    await d.locator('#atw-2099-05-12').click();
    await expect(d.locator('#atw-2099-05-12')).toHaveAttribute('aria-pressed', 'true');
    expect(sent).toEqual([{ p_day: '2099-05-12', p_on: true }]);
  });

  test('the Owner marks nothing, a refused save goes back, and a database without the function shows no card', async ({ page }) => {
    await boot(page, '/settings', { 'rpc:staff_my_shifts': { ...mine, can_mark: false } });
    await expect(page.locator('#set-h-ats')).toBeVisible();
    await expect(page.locator('#set-h-atw')).toHaveCount(0);
    await page.route(/rpc\/staff_away_set/, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: '{"code":"42501","message":"STAFF_ONLY"}' }));
    await page.evaluate(`_ats().d.can_mark=true;_atsPaint()`);
    await page.locator('#atw-2099-05-13').click();
    await expect(page.locator('#atw-err')).not.toBeEmpty();
    await expect(page.locator('#atw-2099-05-13')).toHaveAttribute('aria-pressed', 'false');
    await page.route(/rpc\/staff_my_shifts/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function"}' }));
    await page.evaluate(`S._ats=null;renderSettings()`);
    await expect.poll(() => page.evaluate(`_ats().st`)).toBe('none');
    await expect(page.locator('#set-h-ats')).toHaveCount(0);
  });

  test('outside the access hours the shifts still open, over the locked page', async ({ page }) => {
    await boot(page, '/', { 'rpc:staff_my_shifts': mine, 'rpc:staff_my_rota_windows': [] });
    await page.evaluate(`setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk',access_hours:{rota:{b:60,a:60}}},'u-rota')`);
    await page.locator('#axh-lock').getByRole('button', { name: 'My shifts' }).click();
    const box = page.getByRole('dialog', { name: 'My shifts' });
    await expect(box).toContainText('With: Ali Bikes (Bikes)');
    await box.getByRole('button', { name: 'Close' }).click(); // reachable: nothing covers it
    await expect(box).toHaveCount(0);
    await expect(page.locator('#axh-lock')).toBeVisible();
  });

  test('the Door and the Bike crew screens open the same list', async ({ page }) => {
    await boot(page, '/', { 'rpc:staff_my_shifts': mine });
    for (const [role, host] of [['door', '#door-page'], ['bikecrew', '#bcw-page']]) {
      await page.evaluate(`setStaffRole('${role}');setStaffTab('queue')`);
      await page.locator(host).getByRole('button', { name: 'My shifts' }).click();
      const box = page.getByRole('dialog', { name: 'My shifts' });
      await expect(box).toContainText('7.5 h');
      await box.getByRole('button', { name: 'Close' }).click();
    }
  });

  test('What is new: one line where the bell was in use, the list, then gone; nothing on a new device', async ({ page }) => {
    await boot(page, '/settings');
    await page.clock.setFixedTime(new Date('2026-12-31T18:00:00+03:00')); // the days after the update
    expect(await page.evaluate(`_ntkOut=null,_ntSync(),_ntItems().some(x=>x.k==='news')`)).toBe(false); // new here: nothing to catch up on
    await page.evaluate(`(()=>{const s=_ntSeen();delete s.news;s.msgs=s.msgs||[];_ntSeenSave(s);_ntkOut=null;_ntSync();_ntOpen();})()`);
    const line = page.locator('#nt-panel [data-nt="news"]');
    await expect(line).toHaveCount(1);
    await line.click();
    const box = page.getByRole('dialog', { name: 'What is new' });
    await expect(box).toContainText('Mark the days you cannot work');
    await expect(box).toContainText('Settings › Days I cannot work');
    await box.getByRole('button', { name: 'Close' }).click();
    expect(await page.evaluate(`_ntkOut=null,_ntSync(),_ntItems().some(x=>x.k==='news')`)).toBe(false);
    // a front desk account does not hear of the Team page
    await page.evaluate(`setStaffRole('frontdesk')`);
    expect(await page.evaluate(`_nwsMine(STAFF_NEWS[0]).map(x=>x[0])`)).toEqual(['settings', 'settings', 'queue']);
  });
});
