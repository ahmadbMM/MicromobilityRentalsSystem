import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, staffReady } from './helpers/supabase';

// One builder behind the pop-ups, and nothing behind an open one can be reached (enhancement a04, 2026-12-25).
const inert = (page: Page) => page.evaluate(`['topbar','view-staff','view-customer','view-landing','cust-bottom-nav'].filter(i=>{const e=document.getElementById(i);return e&&e.inert;})`) as Promise<string[]>;
const box = (page: Page) => page.locator('#confirm-modal .confirm-box');
const ask = (page: Page) => page.evaluate(`confirmDialog({title:'Zed <b>',body:'x',confirmLabel:'Yes',confirmClass:'btn-primary',onConfirm(){window.zz=1;}})`);

for (const w of [390, 1280]) for (const lang of ['en', 'ar']) test(`staff ${w} ${lang}: the page behind is out of reach while a pop-up is open, and back after`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 844 });
  await stubSupabase(page); await unlockStaff(page); await page.goto('/?lang=' + lang); await staffReady(page); await waitForSb(page);
  expect(await inert(page)).toEqual([]);
  const from = page.locator('#nt-btn'); await from.focus();
  await ask(page);
  await expect(box(page)).toBeVisible();
  await expect(box(page).locator('#dlgt-confirm')).toHaveText('Zed <b>'); // written as words, never as markup
  await expect.poll(() => inert(page)).toEqual(expect.arrayContaining(['topbar', 'view-staff']));
  const r = await box(page).boundingBox(); expect(Math.abs(r!.x + r!.width / 2 - w / 2)).toBeLessThan(2); // centred
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(`!!document.activeElement.closest('#confirm-modal')||document.activeElement===document.body`)).toBe(true); }
  await box(page).locator('.x-close').click();
  await expect(box(page)).toHaveCount(0);
  await expect.poll(() => inert(page)).toEqual([]);
  await expect(from).toBeFocused();
});

test('Escape and a tap beside it close it; a tap inside does not', async ({ page }) => {
  await stubSupabase(page); await unlockStaff(page); await page.goto('/'); await staffReady(page); await waitForSb(page);
  await ask(page); await box(page).locator('.chrome-dbody').click(); await expect(box(page)).toBeVisible();
  await page.mouse.click(5, 400); await expect(box(page)).toHaveCount(0);
  await ask(page); await expect(box(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(box(page)).toHaveCount(0);
  await ask(page); await box(page).getByRole('button', { name: 'Yes' }).click(); expect(await page.evaluate('window.zz')).toBe(1);
  await expect.poll(() => inert(page)).toEqual([]);
});

test('a rider\'s pop-up holds the page behind it the same way', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubSupabase(page); await loginCustomer(page); await page.goto('/'); await waitForSb(page);
  await page.evaluate(`_cuDlg({id:'zz-t',title:'Zed',body:'<button id="zz-b">Go</button>',focus:'#zz-b'})`);
  await expect(page.locator('#zz-b')).toBeFocused();
  await expect.poll(() => inert(page)).toEqual(expect.arrayContaining(['topbar']));
  await page.locator('#confirm-modal .x-close').click();
  await expect.poll(() => inert(page)).toEqual([]);
});

test('the sign-in page, which is a page and not a pop-up over one, leaves the header alone', async ({ page }) => {
  await stubSupabase(page); await page.goto('/'); await waitForSb(page);
  await expect(page.locator('#auth-modal.as-page input[type="password"]').first()).toBeVisible();
  await page.evaluate(`_syncModalFocus()`); expect(await inert(page)).toEqual([]);
});
