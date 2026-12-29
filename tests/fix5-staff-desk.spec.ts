import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The desk, 2026-10-05 fixes: Front desk never meets the Saturday side (search, day sheet, the
// bell), and a
// unit of an add-on added after a price change is charged at today's price.

const T = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }); // the KSA day, as todayStr()
const ago = new Date(Date.now() - 3 * 3600e3).toISOString();
const circuit = { id: T, session_date: T, day: 'Monday', status: 'open', capacity: 12, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":12}' };
const sat = { id: T + '-sat', session_date: T, day: 'Monday', status: 'open', capacity: 20, created_at: 2, event_kind: 'community', needs_approval: true, bike_slots: '{"_time":"06:30 - 07:00"}' };
const later = { id: '2099-02-10', session_date: '2099-02-10', day: 'Tuesday', status: 'open', capacity: 12, created_at: 3, bike_slots: '{"_time":"21:00 - 23:00","_total":12}' };
const qe = (id: string, s: { id: string; session_date: string }, n: number, name: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: s.id, session_day: 'Monday', session_date: s.session_date, queue_num: n, name, phone: '05000000' + String(n).padStart(2, '0'),
  customer_id: null, type_preference: 'Road', status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T09:00:00Z', ...extra,
});
async function desk(page: Page, fx: Record<string, unknown>) {
  await stubSupabase(page, { sessions: [circuit, sat, later], bikes: [], queue_entries: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
}
function bodies(page: Page, method: string, path: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() !== method || !r.url().includes(path)) return;
    try { const b = r.postDataJSON(); (Array.isArray(b) ? b : [b]).forEach((x: Record<string, unknown>) => out.push(x)); } catch { /* not JSON */ }
  });
  return out;
}

test.describe('@staff:bookings fix5 desk', () => {
  test('Front desk never meets the Saturday side', async ({ page }) => {
    await desk(page, { queue_entries: [
      qe('j1', circuit, 1, 'Circuit Walker'), qe('s1', sat, 1, 'Saturday Walker'),
      qe('j2', circuit, 2, 'Circuit Long', { status: 'active', checked_in_at: ago }), qe('s2', sat, 2, 'Saturday Long', { status: 'active', checked_in_at: ago }),
    ] });
    await page.evaluate(`setStaffRole('frontdesk')`);
    const fd = await page.evaluate(`(()=>{
      window._openReport=h=>{window.__ds=h;};printDaySheet();
      return {hits:(_gsHits('Walker')||[]).map(h=>h.l),long:(_ntKindsNow().find(k=>k.k==='long')||{ids:[]}).ids,sheet:String(window.__ds||'')};
    })()`) as { hits: string[]; long: string[]; sheet: string };
    expect(fd.hits.join('|')).toContain('Circuit Walker');
    expect(fd.hits.join('|')).not.toContain('Saturday');
    expect(fd.long).toEqual(['j2']);
    expect(fd.sheet).toContain('Circuit Walker');
    expect(fd.sheet).not.toContain('Saturday Walker');
    // an admin still sees both
    await page.evaluate(`setStaffRole('admin')`);
    expect((await page.evaluate(`(_gsHits('Walker')||[]).map(h=>h.l).join('|')`)) as string).toContain('Saturday Walker');
  });

  test('a unit added after a price change goes on a line at today\'s price', async ({ page }) => {
    await desk(page, {
      queue_entries: [qe('b1', later, 1, 'Addon Rider', { addons: '[{"id":"i1","qty":1,"p":5}]' })],
      inventory: [{ id: 'i1', name: 'Gel', price: 8, qty: 10, category: 'Supplements' }],
    });
    const patches = bodies(page, 'PATCH', '/rest/v1/queue_entries');
    await page.evaluate(`_entryAddonMutate('b1','i1',1)`);
    await expect.poll(() => patches.filter((b) => 'addons' in b).length).toBe(1);
    expect(JSON.parse(String(patches.filter((b) => 'addons' in b)[0].addons))).toEqual([{ id: 'i1', qty: 1, p: 5 }, { id: 'i1', qty: 1 }]);
    expect(await page.evaluate(`addonsCost(entryAddons(getQueue().find(e=>e.id==='b1')))`)).toBe(13); // 5 then, 8 now
    // and taking one off takes the newest
    await page.evaluate(`_entryAddonMutate('b1','i1',-1)`);
    await expect.poll(() => patches.filter((b) => 'addons' in b).length).toBe(2);
    expect(JSON.parse(String(patches.filter((b) => 'addons' in b)[1].addons))).toEqual([{ id: 'i1', qty: 1, p: 5 }]);
  });
});
