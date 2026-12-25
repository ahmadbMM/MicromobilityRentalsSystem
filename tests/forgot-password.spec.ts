import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Forgot password (the user, 2026-12-11): a staff section of its own (/forgot-password) with one large search box. Every
// word typed must match the account (name, mobile, email); each account found has a New password button, which offers
// a sign-in link, a QR code or a password (2026-12-27); the password asks once (naming the number on the account), sets a random temporary password through staff_set_customer_temp_password
// (which also starts the rider's sign-in tries again, migration 20261211233000) and opens the WhatsApp message. On a
// phone the section is always on the bottom bar.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
const CUSTS = [
  { id: 'c77', name: 'Huda Saleh', phone: '+966551234567', email: 'huda@example.com' },
  { id: 'c78', name: 'Huda Omar', phone: '+966559990000', email: 'omar.h@example.com' },
  { id: 'c79', name: 'Old Huda', phone: '+966551234567', email: 'old@example.com', merged_into: 'c77' },
];
async function open(page: Page, calls: Row[], answer: unknown = true) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: CUSTS, site_content: [] });
  await page.route(/\/rest\/v1\/rpc\/staff_set_customer_temp_password\b/, async (route) => {
    calls.push(route.request().postDataJSON() as Row);
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify(answer) });
  });
  await unlockStaff(page);
  await page.goto('/forgot-password');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='forgotpw'&&(S.customers||[]).length>=2`);
  await expect(page.locator('#fpw-q')).toBeVisible();
}

test.describe('@staff:forgotpw the Forgot password section', () => {
  test('the box finds an account by any words, New password sets a temporary one and opens the WhatsApp message', async ({ page }) => {
    const calls: Row[] = [];
    await open(page, calls);
    const tab = page.locator('#tab-forgotpw');
    await expect(tab.locator('.page-title')).toHaveText('Forgot password');
    await expect(tab.locator('.fpw-row')).toHaveCount(0); // nothing until something is typed
    await page.locator('#fpw-q').fill('huda');
    await expect(tab.locator('.fpw-row')).toHaveCount(2); // the merged account is not offered
    await expect(tab.locator('.fpw-row .fpw-go')).toHaveText(['New password', 'New password']);
    await page.locator('#fpw-q').fill('huda 0551234');
    await expect(tab.locator('.fpw-row')).toHaveCount(1);
    await expect(tab.locator('.fpw-row')).toContainText('Huda Saleh');
    await expect(tab.locator('.fpw-row')).toContainText('0551234567');
    await page.locator('#fpw-q').fill('nobody at all');
    await expect(tab.locator('.fpw-row')).toHaveCount(0);
    await expect(tab.locator('.empty-state')).toContainText('No account matches.');
    await page.locator('#fpw-q').fill('huda@example');
    await tab.locator('.fpw-row .fpw-go').click();
    await page.locator('#confirm-modal .fpw-acts button', { hasText: 'Send a password' }).click(); // beside the sign-in link and the QR code (2026-12-27, tests/signin-link.spec.ts)
    const dlg = page.locator('#confirm-modal .confirm-box');
    await expect(dlg).toContainText('New password for Huda Saleh?');
    await expect(dlg).toContainText('0551234567'); // the number on the account, to check the person asking against
    expect(calls.length).toBe(0); // nothing is changed before the answer
    await dlg.locator('.btn-primary').click();
    await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
    expect(calls.length).toBe(1);
    expect(calls[0].p_customer_id).toBe('c77');
    const pwd = String(calls[0].p_new_pwd);
    expect(pwd).toMatch(/^[A-Za-z2-9]{10}$/);
    expect(/[A-Z]/.test(pwd) && /[a-z]/.test(pwd) && /[2-9]/.test(pwd)).toBe(true);
    await expect(page.locator('#confirm-modal .ca-pwd')).toHaveText(pwd);
    const wa = await page.locator('#confirm-modal a.ca-wa').getAttribute('href');
    expect(wa).toContain('https://wa.me/966551234567?text=');
    expect(decodeURIComponent(wa!)).toContain(pwd);
  });

  test('a refusal says so and opens no message; only the roles that set a rider’s password have the section', async ({ page }) => {
    const calls: Row[] = [];
    await open(page, calls, false);
    await page.locator('#fpw-q').fill('omar');
    await page.locator('#tab-forgotpw .fpw-row .fpw-go').click();
    await page.locator('#confirm-modal .fpw-acts button', { hasText: 'Send a password' }).click();
    await page.locator('#confirm-modal .confirm-box .btn-primary').click();
    await expect(page.locator('#toast-container .toast')).toBeVisible();
    await expect(page.locator('#confirm-modal .ca-msg-box')).toHaveCount(0);
    expect(await page.evaluate(`(()=>{const was=S.staffRole,o={};for(const r of ['admin','manager','frontdesk','leader','mechanic','cashier','owner']){S.staffRole=r;o[r]=_deskTabOk('forgotpw');}S.staffRole=was;return JSON.stringify(o);})()`))
      .toBe('{"admin":true,"manager":true,"frontdesk":true,"leader":false,"mechanic":false,"cashier":false,"owner":false}');
    expect(await page.evaluate(`(()=>{const was=S._piiMin;S._piiMin=true;const v=_deskTabOk('forgotpw');S._piiMin=was;return v;})()`)).toBe(false); // never a first-names-only account
  });

  test('on a phone the section is a button on the bottom bar', async ({ page }) => {
    test.skip((page.viewportSize()?.width || 0) >= 1024, 'the bottom bar is a phone’s');
    const calls: Row[] = [];
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: CUSTS, site_content: [] });
    await unlockStaff(page);
    await page.goto('/bookings');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='staff'`);
    const b = page.locator('#staff-tabbar .tb-btn[data-tb="forgotpw"]');
    await expect(b).toBeVisible();
    await expect(b).toHaveText('Password');
    await b.click();
    await page.waitForFunction(`S.staffTab==='forgotpw'`);
    await expect(page.locator('#fpw-q')).toBeVisible();
    await expect(b).toHaveAttribute('aria-current', 'page');
    expect(calls.length).toBe(0);
  });
});
