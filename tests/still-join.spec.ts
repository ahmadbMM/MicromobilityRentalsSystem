import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// "Do you still want to join?" (20261231171200): staff ask it of the oldest applications, the applicant answers as they sign in or on
// the application's page, and a message is prepared only for those who have not answered. All data is made up.
const TRACK = 'ab12cd34'.repeat(6);
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
type Call = Record<string, unknown>;
async function rpc(page: Page, fn: string, ans: (b: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    const b = r.request().postDataJSON() || {}; calls.push(b); const a = ans(b);
    return r.fulfill({ status: a.status || 200, headers: H, body: JSON.stringify(a.body) });
  });
  return calls;
}
const app = (id: string, name: string, day: string, o: object = {}) => ({ id, name, created_at: `${day}T08:00:00Z`, updated_at: `${day}T08:00:00Z`, submissions: 1, status: 'pending', email: id + '@example.test', phone: '+966550000000', height: 170, birth_date: '1994-03-12', gender: 'female', nationality: 'Egypt', bike_type: 'Road', lang: 'en',
  customer_id: null, decided_at: null, decided_by: null, track_token: id.padEnd(48, '0'), still_asked_at: null, still_asked_by: null, still_answer: null, still_at: null, ...o });
async function staff(page: Page, apps: object[]) {
  await page.clock.setFixedTime(new Date('2099-05-05T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], tags: [], customer_tags: [], community_applications: apps });
  await unlockStaff(page);
  await page.goto('/'); await waitForSb(page); await page.waitForFunction('S.dataLoaded');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  await expect(page.locator('.ca-row').first()).toBeVisible();
}
const ids = (page: Page) => page.locator('.ca-row').evaluateAll((l) => l.map((x) => x.getAttribute('data-app-id')));

test('@staff:community the oldest are asked, and only the silent ones get a message', async ({ page }) => {
  await staff(page, [app('a1', 'New Test', '2099-05-04'), app('a2', 'Yes Test', '2099-02-01', { still_asked_at: '2099-05-01T08:00:00Z', still_answer: 'yes', still_at: '2099-05-02T08:00:00Z' }),
    app('a3', 'Silent Test', '2099-01-20', { still_asked_at: '2099-05-01T08:00:00Z' }), app('a4', 'Old Test', '2099-01-10')]);
  expect((await ids(page))[0]).toBe('a2'); // said yes: first
  await page.evaluate(`_apFSet('ca','wait','55')`);
  await expect(page.locator('.ca-row')).toHaveCount(3);
  const calls = await rpc(page, 'staff_community_ask_still', (b) => ({ body: { ok: true, asked: b.p_ids } }));
  await page.evaluate(`_caSelAll(true)`);
  await page.locator('.ca-bk-still').click();
  await page.locator('#confirm-modal .btn-primary').click();
  const sheet = page.locator('.ca-bk-msgs');
  await expect(sheet.locator('.ca-bk-row')).toHaveCount(2);
  await expect(sheet).toContainText('Silent Test'); await expect(sheet).toContainText('Old Test'); await expect(sheet).not.toContainText('Yes Test');
  expect(calls).toEqual([{ p_ids: ['a4'] }]); // asked and silent keeps its first date; a fresh yes is left alone
  await expect(sheet.locator('textarea')).toHaveValue(/Do you still want to join\?[\s\S]*\/community\/registration\?track=a[34]0+&lang=en/);
});

test('@staff:community a No closes it in the sender\'s own words, and a database without the question has no button', async ({ page }) => {
  await staff(page, [app('a1', 'New Test', '2099-05-04')]);
  await page.evaluate(`S._caApps.push({...S._caApps[0],id:'a9',name:'Gone Test',status:'rejected',decided_by:'applicant',decided_reason:'withdrew',decided_at:'2099-05-03T08:00:00Z',still_answer:'no',still_asked_at:'2099-05-01T08:00:00Z',still_at:'2099-05-03T08:00:00Z'});S._caFilter='rejected';renderCommunity()`);
  const r = page.locator('.ca-row[data-app-id="a9"]');
  await expect(r).toContainText('Closed by the applicant'); await expect(r.locator('.ca-reply')).toHaveCount(0); await expect(r.locator('.ca-reopen')).toHaveCount(1);
  await page.evaluate(`S._caFilter='pending';S._caNoStl=true;_caSelAll(true)`);
  await expect(page.locator('.ca-bk-fix')).toBeVisible(); await expect(page.locator('.ca-bk-still')).toHaveCount(0);
});

async function rider(page: Page, lang: string) {
  await stubSupabase(page, { sessions: [], bikes: [], customers: [], queue_entries: [], 'rpc:my_bookings': [], 'rpc:community_member': false, 'rpc:customer_community_me': { pending: true, track: TRACK, still: true } });
  await loginCustomer(page, { id: 'c1', name: 'Omar Rider' });
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
}
for (const lang of ['en', 'ar']) {
  test(`@customer:members it is asked at sign-in, and Yes thanks them (${lang})`, async ({ page }) => {
    await rider(page, lang);
    let fail = true;
    const calls = await rpc(page, 'community_still_answer', () => fail ? { status: 500, body: { message: 'x' } } : { body: { ok: true, answer: 'yes' } });
    await page.goto('/'); await waitForSb(page);
    const d = page.locator('.cm-box', { has: page.locator('#stl-t') });
    await expect(page.locator('#stl-t')).toHaveText(lang === 'ar' ? 'هل ما زالت لديك رغبة في الانضمام؟' : 'Do you still want to join?', { timeout: 15000 });
    await d.locator('.btn-primary').click();
    await expect(d.locator('[role="alert"]')).toBeVisible(); // not saved: said, and asked again
    fail = false; await d.locator('.btn-primary').click();
    await expect(page.locator('#stl-t')).toHaveText(await page.evaluate(`t('rcxLowT')`) as string);
    expect(calls.at(-1)).toEqual({ p_track: TRACK, p_yes: true });
  });
}
test('@customer:members No closes the application', async ({ page }) => {
  await rider(page, 'en');
  const calls = await rpc(page, 'community_still_answer', () => ({ body: { ok: true, answer: 'no' } }));
  await page.goto('/'); await waitForSb(page);
  await page.locator('.cm-box .btn-secondary', { hasText: 'No, close my application' }).click({ timeout: 15000 });
  await expect(page.locator('#stl-t')).toHaveText('Your application is closed.');
  expect(calls).toEqual([{ p_track: TRACK, p_yes: false }]);
  expect(await page.evaluate('S._lkMe.on')).toBe(false);
});
