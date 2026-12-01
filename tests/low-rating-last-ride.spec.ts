import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';

// Low rating on the last ride (the user, 2026-12-01: "in jcc bookings i want you to put an indicator to show that this
// customer have rated us a low rating the last time he came"). On a circuit ride's roster a rider still to ride carries a
// red mark when the account's latest earlier rated ride scored 6 or under (the lower of service and bike on a session);
// tapped, that rating in a centred pop-up; the Status filter lists them. No mark on a Saturday ride, for a walk-in, for
// a guest on the account, once a later ride was rated well, or once tonight's ride is over. No migration. Invented riders
// only; the clock is fixed on the night so it is always "today".

const DAY = '2099-05-05';
const PAST = '2099-04-28';
const OLDER = '2099-04-21';
const NOW = new Date(`${DAY}T20:00:00+03:00`);
const slots = JSON.stringify({ _total: 20, _time: '20:00 - 22:00' });
const sess = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, day: 'Tuesday', session_date: date, capacity: 20, status: 'open', created_at: 1, bike_slots: slots, ...extra,
});
const sessions = [sess('p1', OLDER, { status: 'closed' }), sess('p0', PAST, { status: 'closed' }), sess('s0', DAY)];
const row = (id: string, sid: string, date: string, qn: number, name: string, status: string, cid: string | null, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: sid, session_day: 'Tuesday', session_date: date, queue_num: qn, name, phone: '0500000000', customer_id: cid, group_id: null,
  status, paid: true, price: 75, walk_in: !cid, registered_at: `${date}T15:00:00Z`, height: 175, type_preference: 'Road', ...extra,
});
const id = (n: number) => `bbbb${String(n).padStart(4, '0')}-0000-4000-8000-000000000000`;
const [A, A2, B, C, D, E, F, PA, PB, PD, PD0, PE, PF] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(id);
const cust = (cid: string, name: string) => ({ id: cid, name, phone: '0500000011', height: 175, created_at: '2099-01-01T00:00:00Z' });
const customers = [cust('cust-amal', 'Amal Road'), cust('cust-badr', 'Badr Top'), cust('cust-dina', 'Dina Better'), cust('cust-ehab', 'Ehab Old'), cust('cust-fadi', 'Fadi Done')];
const rated = (bike: number, service: number, why: Record<string, string> = {}, extra: Record<string, unknown> = {}) => ({
  rating_bike: bike, rating_exp: service, rated_at: `${PAST}T21:00:00Z`, rating_detail: { form: 'rental', s: { service, bike }, why }, ...extra,
});
const rows = [
  // tonight
  row(A, 's0', DAY, 1, 'Amal Road', 'waiting', 'cust-amal'),
  row(A2, 's0', DAY, 2, 'Sami Road', 'waiting', 'cust-amal'),   // a guest on Amal's account
  row(B, 's0', DAY, 3, 'Badr Top', 'waiting', 'cust-badr'),
  row(C, 's0', DAY, 4, 'Walk Up', 'waiting', null),
  row(D, 's0', DAY, 5, 'Dina Better', 'waiting', 'cust-dina'),
  row(E, 's0', DAY, 6, 'Ehab Old', 'waitlist', 'cust-ehab'),
  row(F, 's0', DAY, 7, 'Fadi Done', 'done', 'cust-fadi'),
  // last week: Amal gave the bike a 3 and said why, Badr ten and ten, Dina a 10 (after a 2 the week before), Fadi a 1
  row(PA, 'p0', PAST, 1, 'Amal Road', 'done', 'cust-amal', rated(3, 9, { bike: 'The chain kept slipping' }, { feedback: 'Please check the bikes' })),
  row(PB, 'p0', PAST, 2, 'Badr Top', 'done', 'cust-badr', rated(10, 10)),
  row(PD, 'p0', PAST, 3, 'Dina Better', 'done', 'cust-dina', rated(10, 10)),
  row(PD0, 'p1', OLDER, 1, 'Dina Better', 'done', 'cust-dina', rated(2, 2, { bike: 'Flat tyre', service: 'Nobody helped' })),
  row(PF, 'p0', PAST, 4, 'Fadi Done', 'done', 'cust-fadi', rated(1, 1, { bike: 'Bad', service: 'Bad' })),
  // an older quick score with no detail: Ehab's 4
  row(PE, 'p1', OLDER, 2, 'Ehab Old', 'done', 'cust-ehab', { rating_exp: 4, rating_bike: 8 }),
];

async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { queue_entries: rows, sessions, bikes: [], customers, till_sessions: [], till_counts: [], ...extra });
  await stubRealtime(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue');setSfSession('s0')`);
  await page.waitForFunction(`typeof _lrOf==='function'&&typeof _lrOpen==='function'&&!!_qGet('${A}')`); // the desk part (the pop-up) is in
}
const score = (page: Page, bid: string) => page.evaluate(`(h=>h?h.v:null)(_lrOf(_qGet('${bid}')))`) as Promise<number | null>;
const marks = (page: Page) => page.locator('#tab-queue .lr-mk:visible');

test.describe('@staff:bookings low rating on the last ride', () => {
  test('a circuit ride marks the riders whose last rated ride was 6 or under, and nobody else', async ({ page }) => {
    await boot(page);
    expect(await score(page, A)).toBe(3);      // the lower of service 9 and bike 3
    expect(await score(page, A2)).toBeNull();  // the guest on the account: the rating is the account's own rider's
    expect(await score(page, B)).toBeNull();   // ten and ten
    expect(await score(page, C)).toBeNull();   // no account
    expect(await score(page, D)).toBeNull();   // a 2 two weeks ago, then a 10: the later rating took the mark away
    expect(await score(page, E)).toBe(4);      // an older quick score, on the waitlist tonight
    expect(await score(page, F)).toBeNull();   // tonight's ride is over
    await expect(marks(page)).toHaveCount(2);
    const amal = page.locator(`#tab-queue [data-id="${A}"] .lr-mk:visible`).or(marks(page).filter({ hasText: '3/10' })).first();
    await expect(amal).toContainText('Last ride');
    await expect(amal).toContainText('3/10');
    await expect(amal).toHaveAttribute('aria-label', 'Low rating on the last ride: 3/10');
    await expect(marks(page).filter({ hasText: '4/10' })).toHaveCount(1);
  });

  test('the mark opens that rating in a centred pop-up and leaves the booking closed', async ({ page }) => {
    await boot(page);
    await marks(page).filter({ hasText: '3/10' }).click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Low rating on the last ride');
    await expect(dlg).toContainText('Amal Road');
    await expect(dlg).toContainText('Service');
    await expect(dlg).toContainText('9/10');
    await expect(dlg.locator('.lr-row .lr-lo')).toHaveText('3/10');           // the bike's 3, in red
    await expect(dlg).toContainText('The chain kept slipping');               // the reason given under it
    await expect(dlg).toContainText('Please check the bikes');                // the comment
    await expect(page.locator('#checkin-modal [role="dialog"]')).toHaveCount(0); // the row did not open too
    const box = await dlg.boundingBox(), vp = page.viewportSize();
    expect(box && vp && Math.abs(box.x + box.width / 2 - vp.width / 2) < 12).toBeTruthy();   // centred, as every pop-up
    await dlg.locator('.x-close').click();
    await expect(dlg).toHaveCount(0);
  });

  test('the Status filter lists them, on a circuit ride only', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setSfStatus('lowrate')`);
    await expect(marks(page)).toHaveCount(2);
    const shown = await page.evaluate(`[...new Set([...document.querySelectorAll('#tab-queue [data-id]')].map(x=>x.dataset.id))].filter(i=>_qGet(i)&&_qGet(i).sessionId==='s0').sort()`) as string[];
    expect(shown).toEqual([A, E].sort());
    await page.evaluate(`setSfStatus('all')`);
    await expect(page.locator('#tab-queue option[value="lowrate"]')).toHaveCount(1);
  });

  test('a Saturday ride carries no mark and no filter', async ({ page }) => {
    const sat = (sid: string, date: string, x: Record<string, unknown> = {}) => sess(sid, date, { event_kind: 'community', needs_approval: true, ...x });
    await boot(page, {
      sessions: [sat('p0', PAST, { status: 'closed' }), sat('s0', DAY)],
      queue_entries: [
        row(A, 's0', DAY, 1, 'Amal Road', 'waiting', 'cust-amal', { approval: 'approved', price: 0 }),
        row(PA, 'p0', PAST, 1, 'Amal Road', 'done', 'cust-amal', { approval: 'approved', price: 0, rating_bike: 2, rating_exp: 3, rated_at: `${PAST}T21:00:00Z`,
          rating_detail: { form: 'social', s: { ride: 3, ride_bike: 2, overall: 3 }, why: { ride: 'Too fast' } } }),
      ],
    });
    expect(await score(page, A)).toBeNull();
    await expect(page.locator('#tab-queue .lr-mk')).toHaveCount(0);
    await expect(page.locator('#tab-queue option[value="lowrate"]')).toHaveCount(0);
  });

  test('a low Saturday rating marks the rider on the next circuit ride', async ({ page }) => {
    await boot(page, {
      sessions: [sess('p0', PAST, { status: 'closed', event_kind: 'community', needs_approval: true }), sess('s0', DAY)],
      queue_entries: [
        row(A, 's0', DAY, 1, 'Amal Road', 'waiting', 'cust-amal'),
        row(PA, 'p0', PAST, 1, 'Amal Road', 'done', 'cust-amal', { approval: 'approved', price: 0, rating_bike: 9, rating_exp: 5, rated_at: `${PAST}T21:00:00Z`,
          rating_detail: { form: 'social', s: { ride: 5, ride_bike: 9, overall: 5 }, why: { ride: 'Too fast', overall: 'Too fast' } } }),
      ],
    });
    expect(await score(page, A)).toBe(5);   // the Saturday's headline score, its overall
    await expect(marks(page)).toHaveCount(1);
  });
});
