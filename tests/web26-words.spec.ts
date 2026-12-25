import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// The page's language in what a person types, hears and has translated (enhancement a01, 2026-12-25). Made-up data.
const open = async (page: Page, q = '/') => { await stubSupabase(page); await page.goto(q); await waitForSb(page); };

test('a name box reads the way the name is written, and empty it stands on the page\'s side', async ({ page }) => {
  await open(page, '/?lang=ar');
  await page.evaluate(`document.body.insertAdjacentHTML('beforeend','<input id="zz-n" dir="auto" placeholder=" "><input id="zz-l">')`);
  const n = page.locator('#zz-n'), dir = () => n.evaluate((e) => getComputedStyle(e).direction);
  expect(await dir()).toBe('rtl');
  await n.fill('Sara Haddad'); expect(await dir()).toBe('ltr');
  await n.fill('سارة حداد'); expect(await dir()).toBe('rtl');
});

test('the shell\'s own parts are named in the page\'s language, and again after a change of language', async ({ page }) => {
  await open(page, '/?lang=ar');
  const names = () => page.evaluate(`[...document.querySelectorAll('[data-al]')].map(e=>[e.getAttribute('aria-label'),t(e.dataset.al)])`) as Promise<string[][]>;
  const ar = await names(); expect(ar.length).toBeGreaterThan(5);
  for (const [a, b] of ar) { expect(a).toBe(b); expect(a).toMatch(/[\u0600-\u06FF]/); }
  await page.evaluate(`setLang('en')`);
  for (const [a, b] of await names()) { expect(a).toBe(b); expect(a).not.toMatch(/[\u0600-\u06FF]/); }
});

test('the close mark of a pop-up says Close, not Cancel', async ({ page }) => {
  await unlockStaff(page); await open(page); await staffReady(page);
  await page.evaluate(`confirmDialog({title:'Zed',body:'x',confirmLabel:'Yes',confirmClass:'btn-primary',onConfirm(){}})`);
  await expect(page.locator('#confirm-modal .x-close')).toHaveAttribute('aria-label', 'Close');
});

test('every language in the menu says which language its name is in', async ({ page }) => {
  await open(page);
  const l = await page.evaluate(`[...document.querySelectorAll('#lang-btn option')].map(o=>[o.value,o.lang])`) as string[][];
  expect(l.length).toBe(16); for (const [v, g] of l) expect(g.slice(0, 2)).toBe(v === 'tl' && g.startsWith('fil') ? 'fi' : v);
});

for (const [locale, may] of [['it-IT', true], ['en-GB', false], ['ar-SA', false]] as const) {
  test.describe(`a device in ${locale}`, () => {
    test.use({ locale });
    test(`the browser ${may ? 'may' : 'does not'} offer to translate`, async ({ page }) => {
      await open(page);
      const r = () => page.evaluate(`({no:document.documentElement.getAttribute('translate')==='no'||document.documentElement.classList.contains('notranslate'),meta:!!document.querySelector('meta[name="google"][content="notranslate"]')})`);
      expect(await r()).toEqual({ no: !may, meta: !may });
      if (may) { await page.evaluate(`setLang('ar')`); expect(((await r()) as { no: boolean }).no).toBe(true); }
    });
  });
}
