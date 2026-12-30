import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// A date staff called off keeps its place in the riders' lists until it was to start (the owner's pick 101, 2026-12-30): grey,
// Called off with the reason staff gave, nothing to pick on it, and the next date with places one tap away.
const NOW = new Date('2099-11-10T09:00:00+03:00');
const base = { event_kind: null, status: 'open', capacity: 40, created_at: 1 };
const jcc = (id: string, day: string, more = {}) => ({ ...base, id, session_date: id, day, bike_slots: '{"_time":"21:00 - 23:00","_total":40}', ...more });
const OFF = { status: 'closed', cancelled_at: '2099-11-09T10:00:00Z' };
const off = jcc('2099-11-15', 'Sunday', { ...OFF, off_reason: 'wind' }), next = jcc('2099-11-17', 'Tuesday');

async function boot(page: Page, sessions: Record<string, unknown>[], lang = '', now = NOW) {
  await page.clock.setFixedTime(now);
  await stubSupabase(page, { sessions, queue_entries: [], 'rpc:my_bookings': [], 'rpc:community_member': true });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/' + (lang ? `?lang=${lang}` : ''));
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
const card = (page: Page) => page.locator(`#tab-register [data-session="${off.id}"]`);

test.describe('@customer:called-off a date called off stays in its place', () => {
  test('in the list, with the reason and the next date, and it cannot be picked', async ({ page }) => {
    await boot(page, [off, next]);
    await page.evaluate(`selectEvent('jcc')`);
    await expect(card(page)).toHaveClass(/sess-card-cx/);
    await expect(card(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(card(page).locator('.sess-card-spots')).toHaveText('Called off · Strong wind');
    await expect(page.locator(`#tab-register [id="sc-${off.id}"]`)).toHaveCount(0);
    expect(await page.evaluate(`[...document.querySelectorAll('#tab-register .sess-card')].map(x=>x.dataset.session||x.id.slice(3))`)).toEqual([off.id, next.id]);
    await page.locator('#tab-register .sess-fbk-go').click();
    // the way to the next date picks it and goes on to the riders
    await expect.poll(() => page.evaluate('S.selSession')).toBe(next.id);
    await expect(page.locator('#tab-register')).toContainText('Tue 17 Nov');
  });
  test('with no other date it stands alone, and in Arabic', async ({ page }) => {
    await boot(page, [off], 'ar');
    await page.evaluate(`selectEvent('jcc')`);
    await expect(card(page).locator('.sess-card-spots')).toHaveText(/رياح قوية/);
    await expect(page.locator('#tab-register .sess-fbk-go')).toHaveCount(0);
  });
  test('gone once it was to start, and when the same night made again is on', async ({ page }) => {
    await boot(page, [off, next], '', new Date('2099-11-15T21:01:00+03:00'));
    await page.evaluate(`selectEvent('jcc')`);
    await expect(page.locator(`#tab-register [id="sc-${next.id}"]`)).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(`(()=>{const o=allSessions().find(s=>s.id==='${off.id}');S.sessions.push({...o,id:'${off.id}-2',status:'open',cancelled_at:null});return _sessOffs(()=>true).length})()`)).toBe(0);
  });
  test('among the dates coming up on Home', async ({ page }) => {
    const far = jcc('2099-11-22', 'Sunday'), snd = jcc('2099-11-24', 'Tuesday');
    await boot(page, [next, { ...far, ...OFF, off_reason: null }, snd]);
    const row = page.locator('[data-hx-off]');
    await expect(row).toContainText('Called off');
    expect(await page.evaluate(`[...document.querySelectorAll('.hx-up .hx-d')].map(x=>x.dataset.hxOff||x.dataset.hxD)`)).toEqual([far.id, snd.id]);
  });
});
