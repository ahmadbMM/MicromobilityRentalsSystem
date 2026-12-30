import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The nationality, country and dial-code pickers open a pop-up with a search box (user, 2026-12-20:
// "add a search option when choosing the nationality and country code").

async function signupForm(page: Page) {
  await stubSupabase(page, {});
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('openAuthModal();switchAuthMode("signup");_suShow(2)'); // the number stands on the second screen (2026-12-30)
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

// Full review 2026-12-22 (app12-1, app12-2, app12-3).
test('digits from an Arabic keyboard find the dial code; Back closes the pop-up; the blank choice can be put back', async ({ page }) => {
  await signupForm(page);
  await page.locator('#a-cc').click();
  await page.fill('.cpk-q', '\u0669\u0667\u0661');
  await expect(page.locator('.cpk-opt')).toHaveCount(1);
  await expect(page.locator('.cpk-opt')).toContainText('+971');
  // Back closes the pop-up and nothing behind it moves
  const before = await page.evaluate('[S.view,S.authMode]');
  await page.evaluate('history.back()');
  await expect(page.locator('.cpk')).toHaveCount(0);
  expect(await page.evaluate('[S.view,S.authMode]')).toEqual(before);
  // a nationality select with a blank first choice: the pop-up leads with it, and a search leaves it out
  await page.evaluate(`(()=>{const d=document.createElement('div');d.id='t-host';d.innerHTML='<label for="t-nat">Nationality</label><select id="t-nat"><option value="">Select country</option>'+nationalityOpts('Jordan')+'</select>';document.body.prepend(d);})()`);
  expect(await page.inputValue('#t-nat')).toBe('Jordan');
  await page.locator('#t-nat').click();
  await expect(page.locator('.cpk-opt').first()).toHaveText('Select country');
  await page.fill('.cpk-q', 'select');
  await expect(page.locator('.cpk-opt', { hasText: 'Select country' })).toHaveCount(0);
  await page.fill('.cpk-q', '');
  await page.locator('.cpk-opt').first().click();
  expect(await page.inputValue('#t-nat')).toBe('');
  // the form drawn again while the pop-up is open: the pick lands on the select now in its place
  await page.locator('#t-nat').click();
  await page.evaluate(`document.getElementById('t-host').innerHTML='<label for="t-nat">Nationality</label><select id="t-nat"><option value="">Select country</option>'+nationalityOpts('')+'</select>'`);
  await page.fill('.cpk-q', 'jord');
  await page.locator('.cpk-opt').first().click();
  expect(await page.inputValue('#t-nat')).toBe('Jordan');
});

// The last look of 2026-12-25 (css-3): staff's Text size zooms the page, and with it a height measured on the window.
// A test for each window and size (2026-12-30): all six in one ran out of its 30 seconds on CI's WebKit, where a tap takes 2 to 5.
for (const [w, h] of [[390, 700], [1440, 900]]) for (const fs of ['100', '115', '130']) {
  test(`on the staff page at ${w}x${h} and text size ${fs} the box ends inside the window and its last country is in reach`, async ({ page }) => {
    await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [], customers: [{ id: 'c1', name: 'Huda Saleh', email: 'huda@example.com', phone: '+966550000009', created_at: '2026-06-10T09:00:00Z' }] });
    await unlockStaff(page);
    await page.goto('/people');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(`localStorage.setItem('cq_text_size','${fs}');_uiApply();showEditCustomerModal('c1')`);
    await page.locator('#cf-nationality').click();
    await expect(page.locator('.cpk-q')).toBeFocused();
    const at = await page.evaluate(() => {
      const back = document.querySelector('.cpk-back') as HTMLElement, list = back.querySelector('.cpk-list')!;
      back.getAnimations({ subtree: true }).forEach((x) => x.finish());
      list.scrollTop = list.scrollHeight;
      const b = back.querySelector('.cpk')!.getBoundingClientRect(), all = list.querySelectorAll('.cpk-opt'), last = all[all.length - 1].getBoundingClientRect();
      return { back: Math.round(back.getBoundingClientRect().bottom), top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), last: Math.round(last.bottom) };
    });
    const what = `${w}x${h} ${fs} ${JSON.stringify(at)}`;
    expect(at.back, what).toBe(h);
    expect(at.top, what).toBeGreaterThanOrEqual(0);
    expect(at.bottom, what).toBeLessThanOrEqual(h);
    expect(at.left, what).toBeGreaterThanOrEqual(0);
    expect(at.right, what).toBeLessThanOrEqual(w);
    expect(at.last, what).toBeLessThanOrEqual(at.bottom);
    await page.locator('.cpk-opt').last().click();
    await expect(page.locator('.cpk')).toHaveCount(0);
    expect(await page.inputValue('#cf-nationality')).toBe('Zimbabwe');
    await page.evaluate('closeCustFormModal()');
  });
}
