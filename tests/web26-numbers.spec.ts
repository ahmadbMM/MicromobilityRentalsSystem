import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// Number boxes take the digits of any keyboard, and phone numbers read left to right in groups (enhancement a02, 2026-12-25).
const box = async (page: Page, attrs: string) => {
  await page.evaluate((a) => { document.getElementById('zz')?.remove(); document.body.insertAdjacentHTML('beforeend', `<input id="zz" type="text" data-num inputmode="decimal" ${a}>`);
    (window as unknown as { zz: string }).zz = ''; document.getElementById('zz')!.addEventListener('input', (e) => { (window as unknown as { zz: string }).zz = (e.target as HTMLInputElement).value; }); }, attrs);
  return page.locator('#zz');
};

test.describe('number boxes', () => {
  test.beforeEach(async ({ page }) => { await stubSupabase(page); await page.goto('/?lang=ar'); await waitForSb(page); });
  test('Arabic and Persian digits arrive as Latin ones, before the handler reads them', async ({ page }) => {
    const b = await box(page, 'min="0"');
    for (const [typed, want] of [['١٢٥٫٥', '125.5'], ['۱۲', '12'], ['١٬٢٥٠', '1250'], ['1,250', '1250'], ['80 SAR', '80'], ['1.2.3', '1.23'], ['-5', '-5']]) {
      await b.fill(''); await b.pressSequentially(typed); await expect(b).toHaveValue(want);
      expect(await page.evaluate('window.zz')).toBe(want);
    }
  });
  test('a minus stays, so the form can refuse an amount below nought and never reads it as the same amount above it', async ({ page }) => {
    let b = await box(page, ''); await b.pressSequentially('-٥'); await expect(b).toHaveValue('-5');
    b = await box(page, 'min="-10"'); await b.pressSequentially('-5'); await expect(b).toHaveValue('-5');
  });
  test('typing in the middle keeps the place', async ({ page }) => {
    const b = await box(page, 'min="0"'); await b.fill('1290');
    await b.evaluate((e: HTMLInputElement) => { e.focus(); e.setSelectionRange(2, 2); });
    await page.keyboard.type('٣٤'); await expect(b).toHaveValue('123490');
  });
  test('it reads left to right in Arabic', async ({ page }) => {
    const b = await box(page, ''); expect(await b.evaluate((e) => getComputedStyle(e).direction)).toBe('ltr');
  });
});

test.describe('a device that writes 12,5', () => {
  test.use({ locale: 'de-DE' });
  test('its comma is the decimal mark', async ({ page }) => {
    await stubSupabase(page); await page.goto('/'); await waitForSb(page);
    const b = await box(page, 'min="0"'); await b.pressSequentially('12,5'); await expect(b).toHaveValue('12.5');
  });
});

test('no wheel-driven number box is left, and phone numbers are grouped', async ({ page }) => {
  await stubSupabase(page); await unlockStaff(page); await page.goto('/'); await staffReady(page); await waitForSb(page);
  expect(await page.evaluate(`[fmtPhone('+966551234567')]`)).toEqual(['+966 55 123 4567']);
  for (const t of ['cashier', 'inventory', 'sessions', 'catalog', 'settings']) {
    await page.evaluate((x) => (window as unknown as { setStaffTab: (x: string) => void }).setStaffTab(x), t);
    await expect(page.locator('input[type="number"]')).toHaveCount(0);
  }
});
