import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// A theme per session (the owner's picks on the session themes page, 2026-12-10): each picked kind has its own colour
// set, a drawing across its Details sheet and across the top of its card in the list, the name over it. The Friday Ride wears its tag's coral, the
// Wednesday ride its night blue, and neither borrows the Saturday ride's look any more.
const sess = (id: string, x: Record<string, unknown>) => ({ id, session_date: id.slice(0, 10), status: 'open', capacity: 200, spots: 200, created_at: 1, event_kind: 'community', needs_approval: false, bike_slots: '{"_time":"06:00 - 06:30"}', ...x });
const SESSIONS = [
  sess('2099-11-14', { day: 'Saturday', ride_kind: 'saturday' }),
  sess('2099-11-11-wc', { day: 'Wednesday', ride_kind: 'wed' }),
  sess('2099-11-13-fr', { day: 'Friday', ride_kind: 'fri' }),
  sess('2099-11-19-sw', { day: 'Thursday', ride_kind: 'swim' }),
];
async function boot(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubSupabase(page, { sessions: SESSIONS, queue_entries: [], 'rpc:community_member': true, 'rpc:fri_holder': true });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', birth_date: '1995-05-05' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
  await page.evaluate(`selectEvent('community')`);
}
const row = (page: Page, id: string) => page.locator(`#sc-${id}`);
const art = (page: Page, id: string) => row(page, id).locator('> .k-art.sess-band').evaluate((el) => { const c = getComputedStyle(el); return c.backgroundImage + ' ' + c.getPropertyValue('--k-art'); });

test.describe('@customer:experiences a theme per session', () => {
  test('each ride has its own drawing and motif; Friday is its tag’s coral, Wednesday the blue hour', async ({ page }) => {
    await boot(page);
    const seen = new Set<string>();
    for (const s of SESSIONS) {
      await expect(row(page, s.id).locator('> .k-art.sess-band')).toHaveCount(1);
      await expect.poll(() => art(page, s.id)).toContain('data:image/svg+xml');
      const a = await art(page, s.id);
      seen.add(a);
    }
    expect(seen.size).toBe(SESSIONS.length); // no two share a look
    expect(await row(page, '2099-11-13-fr').evaluate((el) => getComputedStyle(el).getPropertyValue('--ev').trim().toUpperCase())).toBe('#C2410C');
    expect(await row(page, '2099-11-13-fr').evaluate((el) => getComputedStyle(el).getPropertyValue('--tk-band').trim().toUpperCase())).toBe('#C2410C');
    // the name sits on the band in the band's ink, and the card's own text starts under the band
    const fr = row(page, '2099-11-13-fr');
    expect(await fr.locator('.sess-card-kicker .sess-comm-chip').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
    expect(await fr.evaluate((el) => getComputedStyle(el).getPropertyValue('--kb').trim().toUpperCase())).toBe('#9A3412');
    const band = await fr.locator('.sess-band').boundingBox(), time = await fr.locator('.sess-card-time').boundingBox(), name = await fr.locator('.sess-comm-chip').boundingBox();
    expect(band!.height).toBe(84);
    expect(time!.y).toBeGreaterThanOrEqual(band!.y + band!.height);
    expect(name!.y + name!.height).toBeLessThanOrEqual(band!.y + band!.height);
    expect(await row(page, '2099-11-11-wc').evaluate((el) => getComputedStyle(el).getPropertyValue('--ev').trim().toUpperCase())).toBe('#35566F');
  });
});
