import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Team > Access, Edit details (the user, 2026-12-08: "allow admin to edit team info in the website like names";
// migration 20261208235000): an admin changes another account's name and sign-in email in a centred dialog; only what
// changed goes to staff_team_set_info.
const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const team = [
  { user_id: ME, email: 'owner@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
  { user_id: OTHER, email: 'desk@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false },
];
const more = [
  { user_id: ME, disabled_at: null, caps: null, display_name: 'Owner', last_sign_in_at: '2026-12-08T08:00:00Z' },
  { user_id: OTHER, disabled_at: null, caps: null, display_name: 'Desk Person', last_sign_in_at: null },
];

async function openTeam(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:staff_operator_list': [{ name: 'Spec Staff', has_pin: false }],
    'rpc:staff_team_list': team, 'rpc:staff_team_more': more, 'rpc:staff_team_set_info': { ok: true, changed: true }, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();setStaffTab('team')`);
}
const card = (page: Page, uid: string) => page.locator(`.tm-acct[data-acct="${uid}"]`);

test.describe('@staff:team edit details', () => {
  test('an admin renames another account; the email it did not change stays off the call', async ({ page }) => {
    await openTeam(page);
    await card(page, OTHER).locator('.tmx-fold').click(); // the row unfolds to its card (Team round A, 2026-12-18)
    await card(page, OTHER).getByRole('button', { name: 'Edit details' }).click();
    const dlg = page.getByRole('dialog', { name: 'Edit details' });
    await expect(dlg.locator('#tm-info-name')).toBeFocused(); // the dialog puts the focus there a moment after it opens
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('#tm-info-name')).toHaveValue('Desk Person');
    await expect(dlg.locator('#tm-info-email')).toHaveValue('desk@example.com');
    await dlg.locator('#tm-info-name').fill('  Abdualrahman   Reda ');
    const req = page.waitForRequest(r => r.url().includes('/rpc/staff_team_set_info'));
    await dlg.getByRole('button', { name: 'Save' }).click();
    expect((await req).postDataJSON()).toEqual({ p_user: OTHER, p_name: 'Abdualrahman Reda', p_email: null });
    await expect(dlg).toHaveCount(0);
  });

  test('a new email is sent lower-cased; a bad one is refused on the page', async ({ page }) => {
    await openTeam(page);
    await card(page, OTHER).locator('.tmx-fold').click(); // the row unfolds to its card (Team round A, 2026-12-18)
    await card(page, OTHER).getByRole('button', { name: 'Edit details' }).click();
    const dlg = page.getByRole('dialog', { name: 'Edit details' });
    await expect(dlg.locator('#tm-info-name')).toBeFocused(); // the dialog puts the focus there a moment after it opens
    let called = false;
    page.on('request', r => { if (r.url().includes('/rpc/staff_team_set_info')) called = true; });
    await dlg.locator('#tm-info-email').fill('not-an-email');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await expect(dlg.locator('#tm-info-email')).toHaveAttribute('aria-invalid', 'true');
    expect(called).toBe(false);
    await dlg.locator('#tm-info-email').fill('New.Desk@Example.com');
    const req = page.waitForRequest(r => r.url().includes('/rpc/staff_team_set_info'));
    await dlg.getByRole('button', { name: 'Save' }).click();
    expect((await req).postDataJSON()).toEqual({ p_user: OTHER, p_name: null, p_email: 'new.desk@example.com' });
  });

  test('an email another sign-in holds keeps the dialog open', async ({ page }) => {
    await openTeam(page, { 'rpc:staff_team_set_info': { __rpcError: { status: 409, code: '23505', message: 'EMAIL_TAKEN' } } });
    await card(page, OTHER).locator('.tmx-fold').click(); // the row unfolds to its card (Team round A, 2026-12-18)
    await card(page, OTHER).getByRole('button', { name: 'Edit details' }).click();
    const dlg = page.getByRole('dialog', { name: 'Edit details' });
    await expect(dlg.locator('#tm-info-name')).toBeFocused(); // the dialog puts the focus there a moment after it opens
    await dlg.locator('#tm-info-email').fill('owner@example.com');
    const res = page.waitForResponse(r => r.url().includes('/rpc/staff_team_set_info'));
    await dlg.getByRole('button', { name: 'Save' }).click();
    await res;
    await expect(dlg).toBeVisible();
  });

  test('your own card has no Edit details (your name is in Settings)', async ({ page }) => {
    await openTeam(page);
    await card(page, OTHER).locator('.tmx-fold').click(); // the row unfolds to its card (Team round A, 2026-12-18)
    await expect(card(page, OTHER).getByRole('button', { name: 'Edit details' })).toBeVisible();
    await card(page, ME).locator('.tmx-fold').click();
    await expect(card(page, ME).locator('.tm-role')).toBeVisible();
    await expect(card(page, ME).getByRole('button', { name: 'Edit details' })).toHaveCount(0);
  });
});
