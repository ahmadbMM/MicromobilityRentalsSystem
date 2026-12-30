import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Settings > Shown now (what riders are being shown, to whom, since and until) and > Links (every address of ours).
const NOW = new Date('2027-01-05T10:00:00Z');
const night = (id: string, slots: object, extra: Record<string, unknown> = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Tuesday', status: 'open', capacity: 20, created_at: 1, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20, ...slots }), ...extra,
});
async function open(page: Page, view: string, fx: Record<string, unknown> = {}, then?: () => Promise<unknown>) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [], ...fx });
  if (then) await then();
  await unlockStaff(page);
  await page.goto('/settings/' + view);
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded&&S.staffTab==='settings'`);
}
const rpc = (page: Page, name: string, json: unknown, status = 200) => page.route(new RegExp('/rpc/' + name + '\\b'), (r) => r.fulfill({ status, json }));

test.describe('@staff:settings shown now and links', () => {
  test('the list names each thing shown, to whom and until when, and Change opens its place', async ({ page }) => {
    await open(page, 'shown', { sessions: [
      night('2027-01-05', { _rain: { f: '2027-01-05T09:00:00Z', u: '2027-01-05T20:00:00Z' } }),
      night('2027-01-06', { _rain: { f: '2027-01-06T09:00:00Z', u: '2027-01-06T20:00:00Z' } }), // not yet
      night('2027-01-12', { _feat: 1 }),
    ] }, async () => {
      await rpc(page, 'staff_survey_list', [{ id: 7, live: true, featured: true, audience: 'members', opens_at: '2027-01-01T00:00:00Z', closes_at: null, def: { title: { en: 'Test survey', ar: 'استبيان تجريبي' } }, settings: {} },
        { id: 8, live: false, featured: false, audience: 'all', def: {}, settings: {} }]);
      await rpc(page, 'staff_results', [{ id: 1, status: 'published', popup: true, to_all: false, title: 'Old race', published_at: '2026-10-01T00:00:00Z' }]);
    });
    const rows = page.locator('#tab-settings .shw-row');
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: 'Rain warning' })).toContainText('Everyone');
    const sv = rows.filter({ hasText: 'Test survey' });
    await expect(sv).toContainText('Members');
    await expect(sv).toContainText('Until it is switched off');
    await rows.filter({ hasText: 'Rain warning' }).getByRole('button').click();
    expect(await page.evaluate(`[S.staffTab,S.selSessionDetail].join()`)).toBe('sessions,2027-01-05');
  });

  test('a list that could not be read is named, never passed over', async ({ page }) => {
    await open(page, 'shown', {}, () => rpc(page, 'staff_survey_list', { message: 'boom', code: 'XX000' }, 500));
    await expect(page.locator('#tab-settings .tm-note')).toContainText('Could not be read: Surveys');
  });

  test('links: each address with both names; a page switched off has nothing to share; a QR code opens', async ({ page }) => {
    await open(page, 'links', { site_content: [{ key: 'page.experiences.visible', value: true }, { key: 'page.bikes.visible', value: false }] });
    const row = (u: string) => page.locator('#tab-settings .lnk-row').filter({ has: page.locator('.lnk-u', { hasText: new RegExp('^' + u.replace(/[.]/g, '\\.') + '$') }) });
    await expect(row('micromobility.sa/saturday')).toContainText('جولة السبت الاجتماعية');
    await expect(row('micromobility.sa/bikes')).toContainText('Switched off in Website');
    await expect(row('micromobility.sa/bikes').getByRole('button')).toHaveCount(0);
    await expect(row('micromobility.sa/saturday').getByRole('link')).toHaveAttribute('href', /wa\.me\/\?text=.*saturday/);
    await row('micromobility.sa/saturday').getByRole('button', { name: /QR/ }).click();
    await expect(page.locator('#confirm-modal .lnk-qr svg').first()).toBeVisible();
    await expect(page.locator('#confirm-modal .lnk-qr')).toContainText('Saturday Social Ride');
  });

  test('Arabic: the tabs and the page read in Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await open(page, 'links');
    await expect(page.locator('#tab-settings [data-set-view="links"]')).toHaveText('الروابط');
    await expect(page.locator('#lnk-lnkRiders')).toHaveText('للركاب');
  });
});
