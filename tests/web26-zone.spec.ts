import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Hours say they are Riyadh's on a device set to another zone, and only there (enhancement a03, 2026-12-25). Made-up data.
const D = '2026-12-27', NOW = Date.parse('2026-12-25T14:30:00Z');
const S1 = { id: D, session_date: D, day: 'Sunday', status: 'open', capacity: 40, created_at: 1, location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 12 }) };
const Q = { id: 'q1aaaaaa', customer_id: 'c1', session_id: D, session_date: D, session_day: 'Sunday', status: 'waiting', queue_num: 14, name: 'Sara Haddad', type_preference: 'Hybrid', height: 165, price: 80, paid: false,
  registered_at: '2026-12-20T10:00:00Z', waiver_signed_at: '2026-12-20T10:00:00Z' };
async function open(page: Page, lang: string, rows: object[] = []) {
  await page.setViewportSize({ width: 390, height: 844 }); await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [S1], bikes: [], queue_entries: rows, 'rpc:my_bookings': rows });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', session_token: 'tok', birth_date: '1995-05-05' });
  await page.goto(`/?lang=${lang}`); await waitForSb(page); await page.waitForFunction(`S.sessions.length>0`);
}
const WORD: Record<string, string> = { en: 'Riyadh time', ar: 'بتوقيت الرياض' };
for (const [zone, says] of [['Europe/London', true], ['Asia/Riyadh', false], ['Asia/Kuwait', false]] as const) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });
    for (const lang of ['en', 'ar']) test(`the dates and the ticket ${says ? 'name' : 'do not name'} the zone (${lang})`, async ({ page }) => {
      await open(page, lang, [Q]);
      await page.evaluate(`(()=>{S.selEvent='jcc';goCustomer('register');renderRegister();})()`);
      const tab = page.locator('#tab-register'); await expect(tab).toContainText('9');
      if (says) await expect(tab).toContainText(WORD[lang]); else await expect(tab).not.toContainText(WORD[lang]);
      expect(await page.evaluate('document.documentElement.scrollWidth<=innerWidth')).toBe(true);
      await page.evaluate(`(()=>{S.lastTickets=[_qGet('q1aaaaaa')];S._okPlay=false;renderRegister();})()`);
      await expect(tab.locator('.bk-ok')).toBeVisible();
      if (says) await expect(tab.locator('.bk-ok')).toContainText(WORD[lang]); else await expect(tab).not.toContainText(WORD[lang]);
    });
  });
}
