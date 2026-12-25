import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, goStaffTab } from './helpers/supabase';

// The staff half of the volunteer portal's newer parts (portals-1 to portals-7, migration 20261226130000): the reserve of a
// full opportunity, time slots, the arrival code, children on the day, who is under 18 and the guardian who agreed, the two
// switches the owner turns on, and a volunteer's concern in Safety feedback. Supabase is stubbed and every name is invented.
const SID = '2099-11-05-bd';
type Row = Record<string, unknown>;
const session = { id: SID, session_date: '2099-11-05', day: 'Thursday', status: 'open', capacity: 500, created_at: 1, event_kind: 'community', ride_kind: 'blood', needs_approval: false, hide_queue: true, spots: 500, open_to_all: true, bike_slots: '{"_time":"17:00 - 20:00"}' };
const customers = [
  { id: 'c1', name: 'Sara Haddad', phone: '+966500000001', created_at: '2026-01-01', birth_date: '1990-01-01' },
  { id: 'c2', name: 'Omar Saleh', phone: '+966500000002', created_at: '2026-01-02', birth_date: '2083-03-01' },
  { id: 'c3', name: 'Nora Ali', phone: '+966500000003', created_at: '2026-01-03', birth_date: '1998-05-05' },
];
const V = { status: 'active', tags: [], auto_accept: false, agreed_version: '2026-11-05', agreed_at: '2026-11-01T10:00:00Z', days: [4], profile_at: '2026-11-01T09:00:00Z', created_at: '2026-11-01T10:00:00Z' };
const S1 = { slot: 's1', name: 'Desk', needed: 2, from: '2099-11-05T14:00:00+00:00', to: '2099-11-05T16:00:00+00:00' };
const S2 = { slot: 's2', name: 'Gate', needed: 1, from: '2099-11-05T16:00:00+00:00', to: '2099-11-05T17:00:00+00:00' };
const old = { session_id: SID, enabled: true, closes_at: '2099-11-05T20:00:00+00:00', opens_at: '2099-11-05T13:00:00+00:00', needed: 2, briefing: 'Gate 3', signup_open: true, caps: { checkin: true }, hours_mode: 'clock', roles: ['Desk', 'Gate'], role_needs: [] };
const now26 = { ...old, role_needs: [S1, S2], children: true, arrival_code: null };
const sh = (id: number, customer_id: string, o: Row) => ({ id, session_id: SID, customer_id, lead: false, clock_in: null, clock_out: null, created_at: '2026-11-0' + id + 'T10:00:00Z', ...o });
const shifts = [sh(1, 'c1', { status: 'accepted', role: 'Desk', slots: ['s1'] }), sh(2, 'c2', { status: 'accepted', slots: [] }), sh(3, 'c3', { status: 'reserve', slots: ['s2'] })];

async function staff(page: Page, w: Row = now26, x: Row = {}) {
  await stubSupabase(page, {
    sessions: [session], customers, queue_entries: [], volunteers: customers.map((c) => ({ customer_id: c.id, ...V })), volunteer_sessions: [w], volunteer_shifts: shifts, volunteer_hours: [],
    volunteer_settings: [{ data: { agreement_v: '2026-11-05' } }], volunteer_log: [], promo_codes: [], volunteer_certs: [],
    'rpc:staff_volunteer_minors': [{ customer_id: 'c2', name: 'Huda Saleh', relation: 'mother', phone: '+966500000009' }], ...x,
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await goStaffTab(page, 'volunteers');
  await expect(page.locator('#vd-list .vd-row').first()).toBeVisible(); // the rows are read
}
function rpcs(page: Page, name: string): Row[] {
  const sent: Row[] = [];
  page.on('request', (r) => { if (r.url().split('?')[0].endsWith('/rpc/' + name)) sent.push(r.postDataJSON()); });
  return sent;
}
const row = (page: Page, id: string) => page.locator(`#vd-list .vd-row[data-cust="${id}"]`);
const modal = (page: Page) => page.locator('#confirm-modal');

test.describe('@staff:volunteers the newer parts of the volunteer portal', () => {
  test('the reserve stands apart, and one is accepted from it', async ({ page }) => {
    const sent = rpcs(page, 'staff_volunteer_decide');
    await staff(page, now26, { 'rpc:staff_volunteer_decide': { ok: true, done: 1 } });
    const box = page.locator('#vd-list .vx-pend');
    await expect(box).toHaveCount(1);
    await expect(box.locator('.vx-h')).toHaveText('Reserve 1');
    await expect(row(page, 'c3').locator('.vx-pill')).toHaveText('Reserve');
    await expect(row(page, 'c3')).toContainText('Gate');
    await row(page, 'c3').getByRole('button', { name: /^Accept/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(JSON.stringify(sent[0])).toContain('c3');
  });

  test('time slots: how many each has, and a volunteer moved to another', async ({ page }) => {
    const sent = rpcs(page, 'staff_volunteer_shift_slots');
    await staff(page, now26, { 'rpc:staff_volunteer_shift_slots': { ok: true, slots: ['s1', 's2'] } });
    await expect(page.locator('#tab-volunteers')).toContainText('1/2');
    await expect(row(page, 'c1')).toContainText('Desk');
    await page.evaluate(`_vdManage('${SID}','c1')`);
    const t = modal(page).locator('#vd-slots');
    await expect(t.locator('input')).toHaveCount(2);
    await expect(t.locator('input').first()).toBeChecked();
    await t.locator('input').nth(1).check();
    await modal(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_session: SID, p_customer: 'c1', p_slots: ['s1', 's2'] });
  });

  test('slots and children are set with the opportunity; a slot outside its times is refused before anything is written', async ({ page }) => {
    const save = rpcs(page, 'staff_volunteer_session_save'), roles = rpcs(page, 'staff_volunteer_roles_save'), det = rpcs(page, 'staff_volunteer_details_save');
    await staff(page, now26, { 'rpc:staff_volunteer_session_save': { ok: true }, 'rpc:staff_volunteer_roles_save': { ok: true, role_needs: [S1, S2] }, 'rpc:staff_volunteer_details_save': { ok: true, details: { children: false } } });
    await page.evaluate(`_vsOpen('${SID}')`);
    const m = modal(page);
    await expect(m.locator('.vsf-slot')).toHaveCount(2);
    await expect(m.locator('#vsf-sl-0-from')).toHaveValue('2099-11-05T17:00');
    await expect(m.locator('#vsf-kids')).toBeChecked();
    await m.locator('#vsf-kids').uncheck();
    await m.locator('#vsf-sl-1-to').fill('2099-11-06T09:00');
    await m.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('#toast-container')).toContainText('slot');
    expect(save.length).toBe(0);
    await m.locator('#vsf-sl-1-to').fill('2099-11-05T21:00');
    await m.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => roles.length).toBe(1);
    expect(roles[0].p_needs).toEqual([{ ...S1, from: '2099-11-05T14:00:00.000Z', to: '2099-11-05T16:00:00.000Z' }, { ...S2, from: '2099-11-05T16:00:00.000Z', to: '2099-11-05T18:00:00.000Z' }]);
    expect(save[0].p_roles).toEqual(['Desk', 'Gate']);
    await expect.poll(() => det.length).toBe(1);
    expect((det[0].p_data as Row).children).toBe(false);
  });

  test('the arrival code is made, shown with its QR, and stopped', async ({ page }) => {
    const sent = rpcs(page, 'staff_volunteer_arrival');
    await staff(page, now26, { 'rpc:staff_volunteer_arrival': { ok: true, arrival_code: 'K7QM2X' } });
    await page.evaluate(`_vmArr('${SID}')`);
    await modal(page).locator('.btn-primary').click();
    await expect(modal(page).locator('.vm-arr b')).toHaveText('K7QM2X');
    await expect(modal(page).locator('.vm-arr canvas')).toBeVisible();
    expect(sent).toEqual([{ p_session: SID, p_on: true }]);
    await modal(page).getByRole('button', { name: /close/i }).first().click();
    await expect(page.locator('#tab-volunteers .vd-arrc')).toContainText('K7QM2X');
    await expect(page.locator('#tab-volunteers .vx-kids')).toBeVisible();
  });

  test('under 18: marked with the guardian, never made team lead', async ({ page }) => {
    await staff(page);
    await expect(row(page, 'c2').locator('.vx-minor')).toContainText('Huda Saleh');
    await expect(row(page, 'c1').locator('.vx-minor')).toHaveCount(0);
    await page.evaluate(`_vdManage('${SID}','c2')`);
    await expect(modal(page).getByRole('button', { name: /team lead/i })).toHaveCount(0);
    await page.evaluate(`closeConfirm();_vdManage('${SID}','c1')`);
    await expect(modal(page).getByRole('button', { name: /team lead/i })).toHaveCount(1);
  });

  test('a desk that sees first names only never asks for guardians', async ({ page }) => {
    const sent = rpcs(page, 'staff_volunteer_minors');
    await staff(page, now26);
    await expect.poll(() => sent.length).toBeGreaterThan(0); // the ordinary desk asks, once the list is drawn
    sent.length = 0;
    await page.evaluate(`S._piiMin=true;S._vmMin={};renderVolunteers()`);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // drawn, and whatever it asks for is asked
    expect(sent.length).toBe(0);
    await expect(page.locator('.vx-minor')).toHaveCount(0);
  });

  test('the conduct lines and the guardian step are off until an admin turns them on', async ({ page }) => {
    const sent = rpcs(page, 'staff_volunteer_settings_save');
    await staff(page, now26, { 'rpc:staff_volunteer_settings_save': { ok: true } });
    await page.evaluate(`_vmView('settings')`);
    await expect(page.locator('#vm-cfg-conduct')).not.toBeChecked();
    await expect(page.locator('#vm-cfg-guardian')).not.toBeChecked();
    await page.locator('#vm-cfg-guardian').check();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_data: { guardian: true } });
    await page.locator('#vm-cfg-conduct').click(); // everyone accepts the agreement again, so it is asked first
    await expect(modal(page)).toContainText('accept the agreement again');
    expect(sent.length).toBe(1);
    await modal(page).locator('.btn-primary').click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toEqual({ p_data: { conduct: true } });
  });

  test('a database before the migration shows none of it', async ({ page }) => {
    const minors = rpcs(page, 'staff_volunteer_minors');
    await staff(page, old);
    await expect(page.locator('#vd-list .vd-row').first()).toBeVisible();
    expect(minors.length).toBe(0);
    await expect(page.locator('.vd-arrc,.vx-kids,.vx-minor')).toHaveCount(0);
    await page.evaluate(`_vsOpen('${SID}')`);
    await expect(modal(page).locator('#vsf-roles,.vm-form').first()).toBeVisible();
    await expect(modal(page).locator('.vsf-slots,#vsf-kids')).toHaveCount(0);
    await page.evaluate(`closeConfirm();_vmView('settings')`);
    await expect(page.locator('#vm-cfg-returning,.vx-set').first()).toBeVisible();
    await expect(page.locator('#vm-cfg-conduct')).toHaveCount(0);
  });

  test("Safety feedback: a volunteer's urgent concern comes first, with no ratings and no reply", async ({ page }) => {
    const F = (id: number, o: Row) => ({ id, entry_id: 'e' + id, customer_id: 'c1', session_id: SID, rider_name: 'Sara Haddad', customer_name: 'Sara Haddad', kind: 'near_miss', status: 'new', staff_note: null, staff_reply: null, resp_comment: null,
      created_at: '2026-12-0' + id + 'T10:00:00Z', session_date: '2026-12-01', session_title: 'Night ride', rate_speed: null, rate_care: null, rate_first_aid: null, source: 'rider', category: null, ...o });
    await staff(page, now26, { 'rpc:staff_safety_list': { ok: true, items: [F(2, {}), F(1, { entry_id: null, kind: 'unsafe', source: 'volunteer', category: 'behaviour', rider_name: 'Nora Ali', resp_comment: 'A rider shouted at the team.' })], counts: { new: 2, urgent: 1 } } });
    await page.evaluate(`setStaffTab('safety')`);
    const first = page.locator('#tab-safety .sfs-row').first();
    await expect(first).toHaveAttribute('data-sid', '1');
    await expect(first).toContainText('Concern from a volunteer');
    await expect(first).toContainText('A rider shouted at the team.');
    await first.locator('button', { hasText: 'Note' }).click();
    await expect(first.locator('#sfs-note-1')).toBeVisible();
    await expect(first.locator('#sfs-reply-1')).toHaveCount(0);
  });
});
