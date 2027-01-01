import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The hours string carries invisible word-joiners (U+2060) and non-breaking spaces so the
// time ranges never wrap mid-range; normalize them away before matching the readable text.
const plain = (s: string) => s.replace(/[\u2060\u00a0]/g, (m) => (m === '\u00a0' ? ' ' : ''));


// The rentals pages carry a mini footer: the brand with where and when the office is, the ways to
// reach it, the two help numbers, then the legal line (year, VAT number, Privacy Notice) and four socials.
// Dark on the light site by design. No newsletter, no shop columns, no payment logos.

// Signed in: for a signed-out visitor the sign-in page is the first page and the footer
// waits behind it.
// The footer is a desk-sized thing and is hidden below 768px (see the last test), so every
// test about its content and look measures it at a width where it exists.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
});

test('carries exactly the spec content, and nothing of the full footer', async ({ page }) => {
  const f = page.locator('#app-footer');
  await expect(f).not.toContainText('Power your path');   // the tagline was removed on request
  await expect(f).toContainText('+966 56 666 8818');
  await expect(f).toContainText('info@micromobility.sa');
  await expect(f).toContainText('Thu Al-Nurayn St, Al Sharafeyah, Jeddah 23218');
  expect(plain(await f.innerText())).toContain('Sat–Thu 14:00–22:00 · Fri closed');
  // the three policy links were removed on request — the footer is contact + legal only
  await expect(f).not.toContainText('Help Center');
  await expect(f).not.toContainText('Privacy Policy');
  await expect(f).not.toContainText('Terms & Conditions');
  await expect(f).toContainText(`© ${await page.evaluate('new Date().getFullYear()')} MicroMobility. All Rights Reserved`);
  await expect(f).toContainText('VAT No. 312555068900003');
  const txt = await f.innerText();
  expect(txt).not.toMatch(/newsletter|subscribe/i);           // full-footer things stay out
});

test('the four socials, as 40px circles inside 44px touch targets', async ({ page }) => {
  const links = page.locator('.mf-social a');
  await expect(links).toHaveCount(4);
  const hrefs = await links.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs.join('|')).toContain('instagram.com/micromobilitysa');
  expect(hrefs.join('|')).toContain('x.com/micromobilitysa');
  expect(hrefs.join('|')).toContain('tiktok.com/@micromobilitysa');
  expect(hrefs.join('|')).toContain('wa.me/966566668818');
  const sizes = await page.evaluate(`[...document.querySelectorAll('.mf-social a')].map(a=>{
    const r=a.getBoundingClientRect(),c=a.querySelector('.mf-circle').getBoundingClientRect();
    return {tap:Math.round(Math.min(r.width,r.height)),circle:Math.round(c.width)};})`) as { tap: number; circle: number }[];
  for (const s of sizes) { expect(s.tap).toBeGreaterThanOrEqual(44); expect(s.circle).toBe(40); }
});

test('dark surface with the locked palette, on the light site', async ({ page }) => {
  const bg = await page.evaluate(`getComputedStyle(document.getElementById('app-footer')).backgroundColor`);
  expect(bg).toBe('rgb(17, 21, 17)');                          // #111511
});

test('arabic: full translation, phone and VAT stay LTR', async ({ page }) => {
  await page.evaluate(`setLang('ar')`);
  await page.waitForTimeout(600);
  const f = page.locator('#app-footer');
  await expect(f).toContainText('شارع ذي النورين، الشرفية، جدة 23218');
  expect(plain(await f.innerText())).toContain('من السبت إلى الخميس، 2 م - 10 م · الجمعة: مغلق'); // the hours as every Arabic hour in the app reads (2026-12-30)
  await expect(f).toContainText('جميع الحقوق محفوظة');
  await expect(f).toContainText('الرقم الضريبي: 312555068900003');
  const dirs = await page.evaluate(`[...document.querySelectorAll('#app-footer .mf-ltr')].map(e=>getComputedStyle(e).direction)`) as string[];
  expect(dirs.length).toBeGreaterThanOrEqual(2);
  for (const d of dirs) expect(d).toBe('ltr');                 // digits hold their direction in RTL
});

test('the spec integration event works: mm-lang flips the language', async ({ page }) => {
  await page.evaluate(`localStorage.setItem('mm_lang','ar');window.dispatchEvent(new Event('mm-lang'))`);
  await page.waitForTimeout(600);
  await expect(page.locator('#app-footer')).toContainText('شارع ذي النورين');   // the address, in Arabic
});

test('small screens: the footer is not there at all', async ({ page }) => {
  // On a phone the footer was a screen of its own that a rider scrolled past to reach
  // nothing, and the bottom bar already carries the way around. Everything it holds - the
  // address, the phone, the hours - is on the contact card and the meeting-point link.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.locator('#app-footer')).toBeHidden();
  // and the page below it does not scroll sideways in its absence
  const overflow = await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('it is still there on a desk screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('#app-footer')).toBeVisible();
});

test('the Tech support number is in the footer, in the language of the page', async ({ page }) => {
  const link = page.locator('#app-footer a[href="https://wa.me/966579543997"]');
  await expect(link).toBeVisible();
  await expect(link).toContainText('Tech support');
  await expect(link).toContainText('+966 57 954 3997');
  await page.evaluate(`setLang('ar')`);
  await expect(link).toContainText('الدعم الفني');
  await expect(link).toContainText('+966 57 954 3997');
});

test('a phone has no footer, so the account page gives the Tech support number', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(`setCustTab('account')`);
  const link = page.locator('#tab-account a[href="https://wa.me/966579543997"]');
  await expect(link).toBeVisible();
  await expect(link).toContainText('Tech support');
  await expect(link).toContainText('+966 57 954 3997');
});

test('Community and Saturday Social Ride inquiries have their own number, in the footer and on a phone\'s account page', async ({ page }) => {
  const foot = page.locator('#app-footer a[href="https://wa.me/966534423513"]');
  await expect(foot).toContainText('Community & Saturday Social Ride inquiries');
  await expect(foot).toContainText('+966 53 442 3513');
  await page.evaluate(`setLang('ar')`);
  await expect(foot).toContainText('استفسارات المجتمع وجولة السبت الاجتماعية');
  await page.evaluate(`setLang('en')`);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(`setCustTab('account')`);
  const row = page.locator('#tab-account a[href="https://wa.me/966534423513"]');
  await expect(row).toBeVisible();
  await expect(row).toContainText('+966 53 442 3513');
  // the long label wraps and the whole number shows under it, in every language
  for (const l of ['en', 'ar', 'es', 'ur']) {
    await page.evaluate(`setLang('${l}')`);
    await expect.poll(() => page.evaluate(`(()=>{const r=document.getElementById('acc-community-row'),b=r.getBoundingClientRect(),n=r.querySelector('bdi').getBoundingClientRect();
      return r.scrollWidth<=r.clientWidth&&n.width>60&&n.left>=b.left&&n.right<=b.right;})()`)).toBe(true);
  }
});

test('three groups side by side on a computer, and nothing cut or off the page in any language or width', async ({ page }) => {
  const tops = () => page.evaluate(`[...document.querySelectorAll('.mf-inner > *')].map(e=>Math.round(e.getBoundingClientRect().top))`) as Promise<number[]>;
  expect(new Set(await tops()).size).toBe(1);
  await expect(page.locator('#mf-h-contact')).toHaveText('Contact');
  await expect(page.locator('#mf-h-help')).toHaveText('Help');
  for (const l of ['ar', 'de', 'es', 'ur', 'en']) {
    await page.evaluate(`setLang('${l}')`);
    for (const width of [768, 1100, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(`[...document.querySelectorAll('#app-footer a,#app-footer span,#app-footer h2')].filter(e=>{
        const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.height<1;}).length`), `${l} ${width}`).toBe(0);
    }
  }
  await page.evaluate(`setLang('ar')`);
  await expect(page.locator('#mf-h-contact')).toHaveText('التواصل');
  await expect(page.locator('#mf-h-help')).toHaveText('المساعدة');
});
