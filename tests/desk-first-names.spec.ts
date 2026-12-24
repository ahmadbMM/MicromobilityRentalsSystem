import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// First names only (staff.pii_min, migration 20261209120000; the user, 2026-12-08): a front desk account that reads
// riders through the masked desk_* views and cannot call, WhatsApp, text or email anyone.

const UID = '33333333-3333-3333-3333-333333333333';

test('a first-names-only account reads the masked views and has no call or WhatsApp links', async ({ page }) => {
  await stubSupabase(page, {});
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);

  const paths: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.includes('/rest/v1/') && !u.pathname.includes('/rpc/staff_clock_me')) paths.push(u.pathname.split('/rest/v1/')[1]); }); // the account's own work check-in state is read when its row answers (on its allow-list)
  const read = async () => {
    paths.length = 0;
    await page.evaluate(`Promise.all(['queue_entries', 'customers', 'desk_waitlist', 'locker_rentals', 'workshop_jobs', 'bikes']
        .map((t) => sb.from(t).select('*').limit(1)))`);
    return [...paths].sort();
  };

  // an ordinary account reads the tables
  expect(await read()).toEqual(['bikes', 'customers', 'desk_waitlist', 'locker_rentals', 'queue_entries', 'workshop_jobs']);

  await page.evaluate((uid) => (window as unknown as { _accessSet: (r: object, u: string) => void })._accessSet({ role: 'frontdesk', pii_min: true }, uid), UID);
  expect(await read()).toEqual(['bikes', 'desk_customers', 'desk_locker_rentals', 'desk_queue_entries', 'desk_waitlist_v', 'desk_workshop_jobs']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cq_access') || '{}').pm)).toBe(true);

  // call, WhatsApp, SMS and email: hidden, and refused if opened
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.id = 'pm-links';
    d.innerHTML = '<a id="l-tel" href="tel:+966500000000">Call</a><a id="l-wa" href="https://wa.me/966500000000">WhatsApp</a>'
      + '<a id="l-ok" href="https://micromobility.sa/">Site</a>';
    document.body.appendChild(d);
  });
  await expect(page.locator('#l-tel')).toBeHidden();
  await expect(page.locator('#l-wa')).toBeHidden();
  await expect(page.locator('#l-ok')).toBeVisible();
  expect(await page.evaluate(() => window.open('https://wa.me/966500000000') === null && window.open('tel:+966500000000') === null)).toBe(true);

  // the account switched back: the tables again, links back
  await page.evaluate((uid) => (window as unknown as { _accessSet: (r: object, u: string) => void })._accessSet({ role: 'frontdesk', pii_min: false }, uid), UID);
  expect(await read()).toEqual(['bikes', 'customers', 'desk_waitlist', 'locker_rentals', 'queue_entries', 'workshop_jobs']);
  await expect(page.locator('#l-tel')).toBeVisible();
});
