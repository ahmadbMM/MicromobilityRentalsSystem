import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Arabic (the owner, 25 December 2026, cards 40, 41 and 55): one tap between English and Arabic from the top bar, words that
// speak to women and men alike, and the T100 countdown read from the right. The build says when a masculine command slips back.

const word = (page: Page) => page.locator('#lang-sw');
const globe = (page: Page) => page.locator('#topbar .lang-wrap');
const said = (page: Page) => word(page).evaluate((b) => (b as HTMLElement).innerText.trim());

async function out(page: Page, path = '/') {
  await stubSupabase(page, { sessions: [], queue_entries: [] });
  await page.goto(path);
  await waitForSb(page);
}

test.describe('@customer:lang the word in the bar', () => {
  test('one tap to العربية and one back: the box keeps its width, the choice is kept', async ({ page }) => {
    await out(page);
    await expect(word(page)).toBeVisible();
    await expect(globe(page)).toBeVisible(); // the other nine languages, signed out
    expect(await said(page)).toBe('العربية');
    await expect(word(page).locator('span:visible')).toHaveAttribute('lang', 'ar');
    await expect(page.getByRole('button', { name: 'العربية', exact: true })).toBeVisible(); // the name a screen reader says
    const w = (await word(page).boundingBox())!.width;
    await word(page).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#land-sub')).toHaveText('تأجير الدراجات وجولات مجتمعية في جدة');
    expect(await said(page)).toBe('English');
    await expect(word(page).locator('span:visible')).toHaveAttribute('lang', 'en');
    expect((await word(page).boundingBox())!.width).toBe(w);
    // in an Arabic page the bar's end is on the left: the word first, the globe after it
    const [a, b] = [(await word(page).boundingBox())!, (await globe(page).boundingBox())!];
    expect(a.x).toBeGreaterThan(b.x);
    expect(await page.evaluate(`[localStorage.getItem('cq_lang'),localStorage.getItem('cq_lang_pick'),new URL(location.href).searchParams.get('lang')]`)).toEqual(['ar', '1', 'ar']);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await word(page).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    expect(await said(page)).toBe('العربية');
  });

  test('no font is fetched for the word: the phone draws it', async ({ page }) => {
    const fonts: string[] = [];
    page.on('request', (r) => { if (r.resourceType() === 'font') fonts.push(r.url()); });
    await out(page);
    await page.evaluate(() => document.fonts.ready.then(() => 1));
    expect(fonts.filter((u) => /arab/i.test(u))).toEqual([]);
    expect(await word(page).locator('span:visible').evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^system-ui/);
    await word(page).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await word(page).locator('span:visible').evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^system-ui/);
  });

  test('what is typed in Create account stays, the password too', async ({ page }) => {
    await out(page, '/signup');
    await page.locator('#a-first').fill('Sara');
    await page.locator('#a-last').fill('Haddad');
    await page.locator('#sgn-female').click();
    await page.evaluate('_suShow(2)'); // the second screen: Sign-in details
    await page.locator('#a-email').fill('sara@example.com');
    await page.locator('#a-phone').fill('0500000001');
    await page.locator('#a-pwd').fill('Ride-2026-x');
    await page.evaluate('_suShow(3)'); // the third screen: Safety
    await page.locator('#a-height').fill('165');
    const typed = () => page.evaluate(`['a-first','a-last','a-email','a-phone','a-pwd','a-height'].map(i=>document.getElementById(i).value)`);
    const before = await typed();
    await word(page).click();
    await expect(page.locator('#auth-form label[for="a-first"]')).toContainText('الاسم');
    await expect.poll(typed).toEqual(before);
    await expect(page.locator('#sgn-female')).toHaveAttribute('aria-pressed', 'true');
    await word(page).click();
    await expect(page.locator('#auth-form label[for="a-first"]')).toContainText('First Name');
    expect(await typed()).toEqual(before);
  });

  test('at 320 px everything in the bar fits, and the word is 44 px to the finger', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await out(page);
    for (let i = 0; i < 2; i++) {
      await expect.poll(() => page.evaluate(`(()=>{const b=document.getElementById('lang-sw'),r=b.getBoundingClientRect(),x=r.left+r.width/2,hit=y=>b.contains(document.elementFromPoint(x,y));
        return {over:document.documentElement.scrollWidth-innerWidth,inside:r.left>=0&&r.right<=innerWidth,tall:hit(r.top+r.height/2-21)&&hit(r.top+r.height/2+21),
          clear:[...document.querySelectorAll('#topbar button,#topbar .lang-wrap')].filter(e=>e!==b&&e.getClientRects().length).every(e=>{const q=e.getBoundingClientRect();return q.right<=r.left+.5||q.left>=r.right-.5;})};})()`)).toEqual({ over: 0, inside: true, tall: true, clear: true });
      await word(page).click();
      await expect(page.locator('html')).toHaveAttribute('lang', i ? 'en' : 'ar');
    }
  });

  test('signed in, the word stands where the globe was and Account holds the full list', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [] });
    await loginCustomer(page, { name: 'Sara Haddad', height: 165 });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/account');
    await waitForSb(page);
    await expect(word(page)).toBeVisible();
    await expect(globe(page)).toBeHidden();
    expect(await page.evaluate(`document.documentElement.scrollWidth-innerWidth`)).toBe(0);
    await page.locator('#acc-lang-btn').click();
    await expect(page.locator('.pay-menu-popup [role="option"]')).toHaveCount(16);
    await page.locator('.pay-menu-popup [role="option"]', { hasText: 'Français' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(word(page)).toBeHidden(); // a page in another language keeps the globe
    await expect(globe(page)).toBeVisible();
  });
});

test.describe('@customer:lang the Arabic words', () => {
  test('the T100 countdown starts at the right with the days, and its digits do not turn', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [], site_content: [{ key: 't100.countdown', value: true }, { key: 't100.at', value: '2099-04-16T00:00:00+03:00' }] });
    await loginCustomer(page, { name: 'Sara Haddad', height: 165 });
    await page.goto('/?lang=ar');
    await waitForSb(page);
    await page.evaluate(`_t1PubSet({on:false,cd:true,at:'2099-04-16T00:00:00+03:00'})`);
    await expect(page.locator('.t1-hero .t1-cd-c')).toHaveCount(4); // minutes and seconds are back since 2026-12-31
    const xs = () => page.evaluate(`[...document.querySelectorAll('.t1-hero .t1-cd-c')].map(c=>c.getBoundingClientRect().x)`) as Promise<number[]>;
    const ar = await xs();
    expect(ar[0]).toBeGreaterThan(ar[1]); // two to a row on a phone, four on a wide screen: days before hours, minutes before seconds
    expect(ar[2]).toBeGreaterThan(ar[3]);
    expect(await page.locator('.t1-hero [data-t1cd]').evaluateAll((e) => e.map((b) => getComputedStyle(b).direction))).toEqual(['ltr', 'ltr', 'ltr', 'ltr']);
    await page.evaluate(`setLang('en')`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    const en = await xs();
    expect(en[0]).toBeLessThan(en[1]);
    expect(en[2]).toBeLessThan(en[3]);
  });

  test('a saved copy of the old Arabic about-text gives way to the new one; a text staff wrote stays', async ({ page }) => {
    await out(page, '/?lang=ar');
    const old = 'محاضرات ودورات ومهرجانات تحجز فيها مقعدًا. تحدد كل فعالية من يحق له الحجز (الجميع أو أعضاء المجتمع) وسعر المقعد. حتى 5 مقاعد في الحجز، والأسبقية لمن يحجز أولًا.';
    const read = (ar: string) => page.evaluate(`(()=>{const p=Object.values(INFO_EV).find(x=>x[0]==='infoEvEvent');S._infoTx={busy:false,map:{[p[1]]:{ar:${JSON.stringify(ar)}}}};return [_infoText(p),t('infoEvEvent')];})()`) as Promise<string[]>;
    const [kept, now] = await read(old);
    expect(kept).toBe(now);
    expect(now).not.toBe(old);
    expect((await read('نص كتبه الفريق'))[0]).toBe('نص كتبه الفريق');
  });

  test('the build check: a command to a man, a man described, two names for one thing', async () => {
    const { arabicFaults, arabicReport } = await import('../scripts/check-arabic.mjs' as string) as { arabicFaults(t: string): string[]; arabicReport(w: Record<string, string>): string[] };
    for (const bad of ['احجز الآن', 'اختر دراجتك', 'يمكنك الدفع لاحقًا. أضف خوذة', 'أنت مسجّل في هذه الجولة', 'هل تريد المتابعة؟', 'لا تنسَ التذكرة', 'حاول مرة أخرى من فضلك.', 'سجّل دخولك', 'إبقائي مسجلًا', 'غيّر الموعد',
      'الخريطة الحية', 'رقم الهاتف', 'رسالة على WhatsApp', 'أهلاً بك في MicroMobility', 'مسافة 5 km']) expect(arabicFaults(bad), bad).not.toEqual([]);
    for (const good of ['حجز', 'حفظ التغييرات', 'يُرجى اختيار الدراجة', 'أُرسل الإيصال', 'سجل الجولات', 'الكود غير صحيح', 'أكمل صديق جولته الأولى', 'حجزك مؤكد', 'https://micromobility.sa', 'Hybrid']) expect(arabicFaults(good), good).toEqual([]);
    expect(arabicReport({ mateAsk: 'أرسل الدعوة', depSaved: 'احفظ التغييرات', waiverBody: 'اقرأ النص' })).toEqual(['mateAsk: speaks to a man: أرسل']); // staff words and the waiver are not read
  });
});
