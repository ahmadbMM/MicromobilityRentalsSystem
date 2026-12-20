import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Member growth (the user, 2026-12-20: "in the default community report add a members growth
// numbers chart"): the default community report charts its members, counted at the end of each of
// the last twelve months by the day their community tag was given, with each month's new members.

test.use({ timezoneId: 'Asia/Riyadh' });

const DAY = 864e5;
const now = Date.now();
const customers = [
  { id: 'c1', name: 'Amal New', created_at: '2024-01-01T10:00:00Z' },
  { id: 'c2', name: 'Bader Old', created_at: '2019-01-01T10:00:00Z' },
  { id: 'c3', name: 'Dana Mid', created_at: '2024-01-01T10:00:00Z' },
  { id: 'c4', name: 'Fahad Not', created_at: '2024-01-01T10:00:00Z' },
];
const ct = (cid: string, at: number) => ({ customer_id: cid, tag_id: 'tag_saturday', added_by: 'staff', added_at: at, starts_at: null, expires_at: null });

test('the default community report charts member growth month by month', async ({ page }) => {
  await stubSupabase(page, {
    customers,
    tags: [{ id: 'tag_saturday', name: 'Community', color: '#0c7a3d' }],
    customer_tags: [ct('c1', now - 60000), ct('c2', Date.parse('2020-01-01T10:00:00Z')), ct('c3', now - 95 * DAY)],
    queue_entries: [],
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getCustomers().length===4&&_hasTagNow('c1',TAG_COMMUNITY)`);
  const r = await page.evaluate(`(()=>{const o=_accDefaultOpts();
    const it=_accWith(o,()=>_accBreakdown('growth',_accRows(),o));
    const html=_accWith(o,()=>_accReportHtml(t('acrDefaultTitle')));
    return {on:o.chartsOn.growth,type:o.charts.growth,it,html};})()`) as { on: number; type: string; it: { label: string; value: number; added: number }[]; html: string };
  expect(r.on).toBe(1);
  expect(r.type).toBe('line');
  expect(r.it).toHaveLength(12);
  // the 2020 member is there from the first month; Dana joins about three months ago; Amal this month
  expect(r.it[0].value).toBe(1);
  expect(r.it[11]).toMatchObject({ value: 3, added: 1 });
  expect(r.it.reduce((s, x) => s + x.added, 0)).toBe(2);
  expect(r.html).toContain('Member growth');
  expect(r.html).toContain('New members');
  expect(r.html).toContain('+1');
});

test('no member on the list, no growth chart', async ({ page }) => {
  await stubSupabase(page, { customers, tags: [], customer_tags: [], queue_entries: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getCustomers().length===4`);
  expect(await page.evaluate(`_accBreakdown('growth',_accRows(),_accOpts()).length`)).toBe(0);
});
