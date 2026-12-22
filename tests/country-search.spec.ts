import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, waitForSb } from './helpers/supabase';

// The nationality, country and dial-code pickers open a pop-up with a search box (user, 2026-12-20:
// "add a search option when choosing the nationality and country code").

async function signupForm(page: Page) {
  await stubSupabase(page, {});
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('openAuthModal();switchAuthMode("signup")');
  await expect(page.locator('#a-cc')).toBeVisible();
}

test('dial code: a click opens the search, a name or the digits find the code, picking sets it', async ({ page }) => {
  await signupForm(page);
  await page.locator('#a-cc').click();
  const pop = page.locator('.cpk');
  await expect(pop).toBeVisible();
  await expect(page.locator('.cpk-q')).toBeFocused();
  await expect(page.locator('.cpk-opt').first()).toContainText('+966');
  await expect(page.locator('.cpk-opt[aria-selected="true"]')).toHaveCount(1);
  await page.fill('.cpk-q', 'egy');
  await expect(page.locator('.cpk-opt').first()).toContainText('Egypt');
  await page.press('.cpk-q', 'Enter');
  await expect(pop).toHaveCount(0);
  expect(await page.inputValue('#a-cc')).toBe('+20');
  // digits: the codes that start with them
  await page.locator('#a-cc').click();
  await page.fill('.cpk-q', '971');
  await expect(page.locator('.cpk-opt')).toHaveCount(1);
  await page.locator('.cpk-opt').click();
  expect(await page.inputValue('#a-cc')).toBe('+971');
  // Saudi Arabia shows once in a search; nothing found says so; Escape closes and keeps the value
  await page.locator('#a-cc').click();
  await page.fill('.cpk-q', 'saudi');
  await expect(page.locator('.cpk-opt')).toHaveCount(1);
  await page.fill('.cpk-q', 'zzzz');
  await expect(page.locator('.cpk-none')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  expect(await page.inputValue('#a-cc')).toBe('+971');
});

test('nationality: the search finds the English name in Arabic too, and the form hears the change', async ({ page }) => {
  await signupForm(page);
  await page.evaluate(`(()=>{const d=document.createElement('div');d.innerHTML='<label for="t-nat">Nationality</label><select id="t-nat"><option value="">-</option>'+nationalityOpts('')+'</select>';
    document.body.prepend(d);window._natSeen=[];document.getElementById('t-nat').addEventListener('change',e=>window._natSeen.push(e.target.value));})()`);
  await page.locator('#t-nat').click();
  await expect(page.locator('.cpk')).toHaveAttribute('aria-label', 'Nationality');
  await page.fill('.cpk-q', 'jord');
  await page.locator('.cpk-opt').first().click();
  expect(await page.inputValue('#t-nat')).toBe('Jordan');
  expect(await page.evaluate('window._natSeen')).toEqual(['Jordan']);
  // a keyboard user still tabs through without the pop-up opening
  await page.focus('#t-nat');
  await expect(page.locator('.cpk')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('.cpk')).toBeVisible();
  await page.keyboard.press('Escape');
  // Arabic: the Arabic name and the English one both find it
  await page.evaluate(`S.lang='ar';document.getElementById('t-nat').innerHTML='<option value="">-</option>'+nationalityOpts('')`);
  for (const q of ['مصر', 'egypt']) {
    await page.locator('#t-nat').click();
    await page.fill('.cpk-q', q);
    await expect(page.locator('.cpk-opt').first()).toHaveText('مصر');
    await page.keyboard.press('Escape');
  }
});

// Full review 2026-12-22 (a11y-2): the pop-up is a dialog of its own for the shared focus trap, so Tab stays in it
// (the search box and Close) where it used to land on the form behind it.
test('Tab stays inside the search pop-up, over the sign-up form', async ({ page }) => {
  await signupForm(page);
  await page.locator('#a-cc').click();
  await expect(page.locator('.cpk-q')).toBeFocused();
  await page.waitForTimeout(120); // the shared focus pass has seen the pop-up
  await expect(page.locator('.cpk-q')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cpk-x')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cpk-q')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.cpk-x')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cpk')).toHaveCount(0);
  await expect(page.locator('#a-cc')).toBeFocused();
  await expect(page.locator('.auth-backdrop')).toBeVisible(); // Escape closed the pop-up only
});
