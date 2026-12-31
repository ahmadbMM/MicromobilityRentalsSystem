import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Account > Volunteering in full (the user, 2027-01-01): the totals, the hours badges, the shifts ahead, the open
// opportunities, what each event gave, what a volunteer gets, how it works and the questions (rider part `volun`).

const ev = { event_kind: 'community', ride_kind: 'yoga', title: null, time: '17:00 - 19:00', location: null, cancelled: false };
const next = { ...ev, id: 'n1', title: 'Harbour Clean-up', date: '2099-03-05', status: 'accepted', role: 'Check-in', meet_point: 'Gate 3', bring: 'A hat', provided: 'Water', meet_map: 'https://maps.app.goo.gl/x' };
const later = { ...ev, id: 'n2', title: 'Night Run', date: '2099-04-05', status: 'interested', meet_point: null };
const past = { ...ev, id: 'p1', title: 'Blood Drive', date: '2026-11-05', status: 'done', reward: { code: 'VL-AAAA1111', expires_at: '2099-12-12', used: false }, cert: { serial: 'MMV-2026-00012', hours: 6 } };
const me = (x: Record<string, unknown> = {}) => ({ id: 'c1', name: 'Sara', hours: 12.5, status: 'active', profile: true, promote: true, open_count: 1, mine: [later, next, past], sessions: 1, first_on: '2026-11-05',
  record: [{ id: 1, hours: 12.5, on: '2026-11-05', session_id: 'p1', title: 'Blood Drive', ride_kind: 'yoga', event_kind: 'community' }], ...x });
const opp = { ...ev, id: 'o1', title: 'Beach Day', date: '2099-05-01', about: 'Help at the start line', roles: ['Marshal'], role_needs: [{ name: 'Water station', needed: 3, filled: 1 }], min_age: 18, needed: 9, accepted: 4, signup_open: true, gender: 'female' };

async function open(page: Page, data: unknown, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:volunteer_me': data, 'rpc:volunteer_opportunities': [opp, { ...opp, id: 'n1', title: 'Harbour Clean-up' }, { ...opp, id: 'o2', title: 'Closed One', signup_open: false }], 'rpc:customer_handoff_create': 'a'.repeat(48), ...x });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setCustTab('account','volunteer')`);
}

test.describe('@customer:account the Volunteering page', () => {
  test('a volunteer sees their totals, badges, shifts, rewards and the information', async ({ page }) => {
    await open(page, me());
    await expect(page.locator('#acc-vol .avl-n div')).toHaveText(['12.5Hours volunteered', '1Events worked', '1Certificates']);
    await expect(page.locator('#acc-vol')).toContainText('Volunteering since 5 Nov 2026');
    const up = page.locator('#avl-up li');
    await expect(up).toHaveCount(2);
    await expect(up.first()).toContainText('Harbour Clean-up'); // the nearest first
    await expect(up.first()).toContainText('You are accepted');
    await expect(up.first()).toContainText('Meeting point: Gate 3');
    await expect(up.nth(1)).toContainText('Interest sent');
    await expect(page.locator('#avl-bdg .avl-b li')).toHaveText(['Volunteer', 'Volunteer 10']);
    await expect(page.locator('#avl-bdg .wp-prog')).toContainText('12.5/25');
    await expect(page.locator('#avl-gave li')).toContainText('Certificate MMV-2026-00012');
    await expect(page.locator('#avl-gave li')).toContainText('Free ride VL-AAAA1111 · Valid until 12 Dec 2099');
    await expect(page.locator('#avl-how li')).toHaveCount(5);
    await expect(page.locator('#avl-get')).not.toContainText('A point for every hour'); // the work points are not on here
    const q = page.locator('#avl-q2');
    await q.locator('summary').click();
    await expect(q.locator('p')).toBeVisible();
    await page.evaluate('S._accVol.v.hours=13;_accVolPaint()'); // a fresh answer leaves an open question open
    await expect(page.locator('#acc-vol .avl-n')).toContainText('13');
    await expect(q.locator('p')).toBeVisible();
  });

  test('an open opportunity: no head counts, and I want to help opens it in the portal', async ({ page }) => {
    await page.route('https://volunteer.micromobility.sa/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>portal</title>' }));
    await open(page, me());
    const o = page.locator('#avl-opps li');
    await expect(o).toHaveCount(1); // their own shift and one closed to sign-ups are left out
    await expect(o).toContainText('Roles: Marshal, Water station');
    await expect(o).toContainText('Minimum age 18');
    await expect(o).toContainText('Women only');
    await expect(o).not.toContainText(/\b(9|4|3 )\b/);
    await o.getByRole('button', { name: 'I want to help' }).click();
    await page.waitForURL(/volunteer\.micromobility\.sa/);
    expect(page.url()).toBe(`https://volunteer.micromobility.sa/?signin=${'a'.repeat(48)}#o/o1`);
  });

  test('nothing open: the list is not asked for and the page says so', async ({ page }) => {
    let asked = 0;
    page.on('request', (r) => { if (r.url().includes('/rpc/volunteer_opportunities')) asked++; });
    await open(page, me({ open_count: 0 }));
    await expect(page.locator('#avl-opps')).toContainText('No opportunities right now.');
    expect(asked).toBe(0);
  });

  test('a paused volunteer keeps their record and is not asked to join', async ({ page }) => {
    await open(page, me({ status: 'paused' }));
    await expect(page.locator('#acc-vol')).toContainText('Your volunteer access is paused.');
    await expect(page.locator('#avl-rec li')).toHaveCount(1);
    await expect(page.locator('#avl-opps, #avl-get, #avl-how')).toHaveCount(0);
  });

  test('staff text is text, never markup', async ({ page }) => {
    await open(page, me({ mine: [{ ...next, title: '<img src=x>', bring: '<b id="xx">$&</b>' }] }));
    await expect(page.locator('#avl-up')).toContainText('<b id="xx">$&</b>');
    await expect(page.locator('#avl-up img, #xx')).toHaveCount(0);
  });

  for (const lang of ['ar', 'de']) {
    test(`no sideways scroll on a phone in ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
      await open(page, me());
      await expect(page.locator('#avl-opps li')).toHaveCount(1);
      await expect(page.locator('#avl-how li').first()).not.toContainText('Set up your');
      expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth`)).toBe(true);
    });
  }
});
