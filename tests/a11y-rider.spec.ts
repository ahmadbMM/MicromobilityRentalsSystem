import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';
import { audit } from './helpers/a11y';

// The rider's own flows under axe (2026-12-25): booking a ride step by step, the ticket, My rides, every page of Account,
// Create account, signing in and the cancel dialog, in English and in Arabic. The staff sections are in a11y.spec.ts.
// Only serious and critical findings fail; milder ones are printed.
const GATE = ['serious', 'critical'];

const DAY = '2099-02-14', NEXT = '2099-02-21';
const ride = (id: string) => ({ id, session_date: id, day: 'Saturday', status: 'open', capacity: 12, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const booking = { id: 'q1', session_id: NEXT, session_day: 'Saturday', session_date: NEXT, queue_num: 7, name: 'Lina Haddad', phone: '0550000001',
  customer_id: 'c1', type_preference: 'Road', size: 'M', height: 168, status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T10:00:00Z' };
const past = { ...booking, id: 'q0', session_id: '2026-01-10', session_date: '2026-01-10', status: 'done', paid: true };

async function open(page: Page, lang: string, signedIn = true) {
  const sessions = [ride(DAY), ride(NEXT), { ...ride('2026-01-10'), status: 'closed' }];
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, bikes: [], queue_entries: [booking, past] });
  if (signedIn) await loginCustomer(page, { id: 'c1', name: 'Lina Haddad', height: 168, type_preference: 'Road' });
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto('/');
  await waitForSb(page);
  await page.locator(`html[lang^="${lang}"]`).waitFor();
}
async function clean(page: Page, label: string) {
  expect.soft(await audit(page, label, GATE), `serious or critical findings on ${label}: see the list above`).toBe(0);
}

test.describe('@customer:a11y the rider flows (serious and critical findings fail)', () => {
  test.describe.configure({ timeout: 90_000 });
  for (const lang of ['en', 'ar']) {
    test(`booking a ride, step by step (${lang})`, async ({ page }) => {
      await open(page, lang);
      const reg = page.locator('#tab-register');
      await page.evaluate(`S.selEvent=null;S.regStep=1;setCustTab('register')`);
      await expect(reg).toBeVisible();
      await clean(page, `reserve: what to book ${lang}`);
      await page.evaluate(`S.selEvent='jcc';S.selSession=null;S.regStep=1;renderRegister()`);
      await clean(page, `reserve: which date ${lang}`);
      await page.evaluate(`S.selSession='${DAY}';S.regStep=2;S.regQty=2;S.regBikeHeights=['168','175'];S.regBikeTypes=['Road','Hybrid'];S.regRiderNames=['Lina Haddad',''];renderRegister()`);
      await expect(page.locator('#reg-qty-inc')).toBeVisible();
      await clean(page, `reserve: riders and bikes ${lang}`);
      await page.evaluate(`S.regQty=1;S.regStep=3;renderRegister()`);
      await expect(page.locator('#reg-waiver-cb')).toBeVisible();
      await clean(page, `reserve: review and waiver ${lang}`);
    });

    test(`My rides and the cancel dialog (${lang})`, async ({ page }) => {
      await open(page, lang);
      await page.evaluate(`setCustTab('myrides')`);
      await expect(page.locator('#tab-myrides')).toBeVisible();
      await expect(page.locator('#tab-myrides')).toContainText('#7');
      await clean(page, `my rides ${lang}`);
      await page.evaluate(`showCancelReasonModal('q1')`);
      await expect(page.locator('#cancel-reason-modal #cr-mvl button')).toHaveCount(1); // the dates to move to come first (2026-12-30)
      await clean(page, `cancel dialog, dates ${lang}`);
      await page.locator('#cancel-reason-modal .cr-go').click();
      await page.locator('#cancel-reason-modal .cancel-reason-opt').last().click();
      await expect(page.locator('#cancel-other-text')).toBeVisible();
      await clean(page, `cancel dialog ${lang}`);
    });

    test(`every page of Account (${lang})`, async ({ page }) => {
      await open(page, lang);
      await page.evaluate(`setCustTab('account')`);
      await clean(page, `account menu ${lang}`);
      for (const pg of ['personal', 'contact', 'riding', 'residence']) {
        await page.evaluate(`setCustTab('account','${pg}')`);
        await clean(page, `account ${pg} ${lang}`);
      }
    });

    test(`Create account and sign in (${lang})`, async ({ page }) => {
      await open(page, lang, false);
      await page.goto('/signup');
      await waitForSb(page);
      await expect(page.locator('#a-first')).toBeVisible();
      await clean(page, `create account ${lang}`);
      for (const n of [2, 3]) { // its other two screens (2026-12-30): Sign-in details, Safety
        await page.evaluate(`_suShow(${n})`);
        await expect(page.locator(n === 2 ? '#a-cc' : '#su-em-rel')).toBeVisible();
        await clean(page, `create account, screen ${n} ${lang}`);
      }
    });
  }
});
