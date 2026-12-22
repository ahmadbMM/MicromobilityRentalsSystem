import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Full review 2026-12-22, the staff Waitlist: a reorder goes in one call where the database has the function (the row by
// row writes stay for a database before it, which every other spec runs), and the account picker hides an account by who
// is waiting (the account, else the name with the number), not by the name alone.

const sessions = [{ id: 's0', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 }];
const walkup = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, phone: '0511111111', bike_type: 'Road', status: 'waiting', author: null, kind: 'managed',
  created_at: '2099-01-01T10:00:00Z', resolved_at: null, ...extra,
});

async function openWaitlist(page: import('@playwright/test').Page, fixtures: Record<string, unknown>) {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: [], ...fixtures });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true`);
  await page.evaluate(`setStaffTab('waitlist')`);
}

test('a Waitlist reorder is one call when the database has the function', async ({ page }) => {
  const rpcs: unknown[] = [], patches: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/rest/v1/rpc/staff_desk_wl_reorder')) rpcs.push(r.postDataJSON());
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/desk_waitlist')) patches.push(r.url());
  });
  await openWaitlist(page, {
    desk_waitlist: [walkup('m1', 'First Rider', { sort_order: 1 }), walkup('m2', 'Second Rider', { sort_order: 2 }), walkup('m3', 'Third Rider', { sort_order: 3 })],
    'rpc:staff_desk_wl_reorder': true,
  });
  await expect(page.locator('#mw-host')).toContainText('Third Rider');
  await page.evaluate(`mwSetPos('m3','1')`);
  await expect.poll(() => rpcs.length).toBe(1);
  expect(rpcs[0]).toEqual({ p_ids: ['m3', 'm1', 'm2'] });
  expect(patches.length).toBe(0);
  expect(await page.evaluate(`_wlManaged().map(w=>w.id+':'+w.sort_order).join(',')`)).toBe('m3:1,m1:2,m2:3');
});

test('the account picker still offers a second person of a waiting name', async ({ page }) => {
  await openWaitlist(page, { desk_waitlist: [walkup('m1', 'Sami Test', { sort_order: 1, phone: '+966511111111' })] });
  const ids = await page.evaluate(`(()=>{
    S.customers=[{id:'c1',name:'Sami Test',phone:'+966511111111'},{id:'c2',name:'Sami Test',phone:'+966522222222'},{id:'c3',name:'Sami Test',phone:''}];
    return _mwAddableCustomers('sami test',new Set(),new Set()).map(c=>c.id).join(',');
  })()`);
  expect(ids).toBe('c2'); // the one waiting (same number) and the one with no number to tell apart stay hidden
});
