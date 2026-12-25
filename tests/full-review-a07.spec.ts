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

// A session's own waitlist goes the same way (staff_wl_reorder), and the database refuses an order made over a list that has
// changed since. The desk is told in its own words, not the function's code, and shown the list as it now is; the same
// number then goes through (full review 2026-12-25, last look).
for (const [lang, said] of [['en', 'This booking was just changed on another device.'], ['ar', 'تم تعديل هذا الحجز للتو من جهاز آخر.']]) {
  test(`a W number typed over a waitlist that changed meanwhile is refused in the desk's own words, ${lang}`, async ({ page }) => {
    const booking = (id: string, name: string, n: number) => ({
      id, name, phone: '0511111111', type_preference: 'Road', size: 'M', paid: false, price: 57.5, session_id: 's0', session_day: 'Friday',
      session_date: '2099-02-10', queue_num: n, status: 'waitlist', waitlist_num: n, registered_at: `2099-01-01T10:00:0${n}Z`, walk_in: false,
    });
    const rows = [booking('w1', 'First Rider', 1), booking('w2', 'Second Rider', 2), booking('w3', 'Third Rider', 3)];
    const asked: { p_session: string; p_ids: string[] }[] = [], logged: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/error_log')) logged.push(r.postData() || ''); });
    await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
    await openWaitlist(page, {
      queue_entries: rows,
      desk_waitlist: rows.map((b, i) => walkup('m' + (i + 1), b.name, { sort_order: i + 1, booking_id: b.id })),
    });
    // as the function answers: the ids sent must be the session's waitlist as the database has it
    await page.route(/\/rest\/v1\/rpc\/staff_wl_reorder\b/, (r) => {
      const b = r.request().postDataJSON() as { p_session: string; p_ids: string[] };
      asked.push(b);
      const ok = [...b.p_ids].sort().join() === rows.map((x) => x.id).sort().join();
      if (ok) rows.forEach((x) => { x.waitlist_num = b.p_ids.indexOf(x.id) + 1; });
      return r.fulfill({ status: ok ? 200 : 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: ok ? 'null' : JSON.stringify({ code: 'P0001', message: 'BAD_BOOKING_STATE: the waitlist changed', details: null, hint: null }) });
    });
    const box = page.locator('.rq-mwrow', { hasText: 'Third Rider' }).locator('.rq-mwwl');
    await expect(box).toHaveValue('3');
    await box.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 100)); // low on the screen, as at the end of a list
    rows.push(booking('w4', 'Fourth Rider', 4)); // joined a moment ago: this desk has not read it yet
    await box.fill('1');
    await box.press('Enter');
    await expect(page.locator('.act-err')).toContainText(said);
    await expect(page.locator('.act-err')).toBeInViewport(); // the repaint keeps the page where it is, with the words on it
    await expect(page.locator('#err-bar-el')).toHaveCount(0);
    expect(await page.evaluate(`document.body.innerText.includes('BAD_BOOKING_STATE')`)).toBe(false);
    expect(logged.filter((x) => x.includes('reorder'))).toEqual([]); // two people at one list is no fault to log
    await expect(box).toHaveValue('3'); // read again: as the database has it, not as it was typed
    expect(asked).toEqual([{ p_session: 's0', p_ids: ['w3', 'w1', 'w2'] }]);
    await box.fill('1');
    await box.press('Enter');
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1]).toEqual({ p_session: 's0', p_ids: ['w3', 'w1', 'w2', 'w4'] });
    await expect(box).toHaveValue('1');
    await expect(page.locator('.act-err')).toHaveCount(0);
  });
}

test('the account picker still offers a second person of a waiting name', async ({ page }) => {
  await openWaitlist(page, { desk_waitlist: [walkup('m1', 'Sami Test', { sort_order: 1, phone: '+966511111111' })] });
  const ids = await page.evaluate(`(()=>{
    S.customers=[{id:'c1',name:'Sami Test',phone:'+966511111111'},{id:'c2',name:'Sami Test',phone:'+966522222222'},{id:'c3',name:'Sami Test',phone:''}];
    return _mwAddableCustomers('sami test',new Set(),new Set()).map(c=>c.id).join(',');
  })()`);
  expect(ids).toBe('c2'); // the one waiting (same number) and the one with no number to tell apart stay hidden
});
