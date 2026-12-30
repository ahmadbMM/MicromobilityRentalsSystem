import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { jobPick, jobHas } from './helpers/job-more';

// The booking app's halves of the website round (2026-12-26): a business enquiry's group on the staff Messages row and a
// session made from it, before and after the columns (20261226010000); Change password at its own address; both locker times
// over once the first is; the pages scroll clear of the bars.

const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const msg = (o: Record<string, unknown> = {}) => ({ id: 7, created_at: '2099-05-01T09:30:00Z', kind: 'business', topic: 'group-rides', name: 'Omar Hassan', company: 'Red Sea Hotels', email: 'omar@example.test', phone: '+966551234567',
  message: 'A ride for our team.', lang: 'en', customer_id: null, status: 'new', staff_notes: null, updated_at: '2099-05-01T09:30:00Z', updated_by: 'website', assigned_to: null, first_reply_at: null, ...o });
const grp = { want_date: '2099-06-10', people: 25, city: 'riyadh', bikes: 'ours', session_id: null };

test.describe('@staff:messages a session from a business enquiry', () => {
  async function open(page: Page, row: Record<string, unknown>, cols: boolean, lang = '') {
    const made: Record<string, unknown>[] = [], saved: Record<string, unknown>[] = [];
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], site_messages: [row] });
    await page.route(/\/rest\/v1\/site_messages\?/, async (r) => {
      const u = decodeURIComponent(r.request().url());
      if (!cols && /want_date/.test(u)) return r.fulfill({ status: 400, headers: head, body: JSON.stringify({ code: '42703', message: 'column site_messages.want_date does not exist' }) });
      if (r.request().method() === 'PATCH') { const b = r.request().postDataJSON(); saved.push(b); Object.assign(row, b); return r.fulfill({ status: 200, headers: head, body: JSON.stringify([row]) }); }
      return r.fallback();
    });
    page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/sessions(\?|$)/.test(r.url())) { const b = r.postDataJSON(); made.push(Array.isArray(b) ? b[0] : b); } });
    await unlockStaff(page);
    if (lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
    await page.goto('/messages');
    await waitForSb(page);
    await expect(page.locator('.sm-row[data-sm-id="7"]')).toBeVisible();
    return { made, saved };
  }

  test('the row says how many, when and where; the button opens the form filled, and the message keeps the session', async ({ page }) => {
    const { made, saved } = await open(page, msg(grp), true);
    const c = page.locator('.sm-row[data-sm-id="7"]');
    await expect(c.locator('.ca-kv', { hasText: 'People' })).toContainText('25');
    await expect(c.locator('.ca-kv', { hasText: 'City' })).toContainText('Riyadh');
    await expect(c.locator('.ca-kv', { hasText: 'Bikes' })).toContainText('Our bikes');
    await expect(c.locator('.ca-kv', { hasText: 'Date wanted' })).toBeVisible();
    await jobPick(page, c, 'Make a session from this');
    await expect(page.locator('#sess-add-form')).toBeVisible();
    await expect(page.locator('#ns-date')).toHaveValue('2099-06-10');
    await expect(page.locator('#ns-spots')).toHaveValue('25');
    await expect(page.locator('#ns-title')).toHaveValue('Red Sea Hotels');
    await expect(page.locator('#ns-city')).toHaveValue('Riyadh');
    await page.evaluate(`void addSession()`);
    await expect.poll(() => made.length).toBe(1);
    expect(made[0]).toMatchObject({ session_date: '2099-06-10', spots: 25, title: 'Red Sea Hotels', location: 'Riyadh', status: 'closed' });
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0].session_id).toBe(made[0].id);
    await page.evaluate(`setStaffTab('messages')`);
    await expect.poll(() => jobHas(page, 'sm-mksess')).toBe(false);
    await expect(c.locator('.sm-sess')).toBeVisible();
  });

  test('a form opened the usual way after it carries nothing of the enquiry', async ({ page }) => {
    await open(page, msg(grp), true);
    await jobPick(page, page.locator('.sm-row[data-sm-id="7"]'), 'Make a session from this');
    await expect(page.locator('#sess-add-form')).toBeVisible();
    await page.evaluate(`_n6rNsOpen('')`);
    expect(await page.evaluate(`[S._nsDone,S.newSessLocation,S.newSessTitle]`)).toEqual([null, '', '']);
  });

  test('before the columns the message reads as it did, and still has its assignee', async ({ page }) => {
    await open(page, msg(), false);
    await expect.poll(() => jobHas(page, 'sm-mksess')).toBe(false);
    await expect(page.locator('.sm-assign')).toBeVisible();
    expect(await page.evaluate(`[!!S._sm.noGrp,!!S._sm.noAssign]`)).toEqual([true, false]);
  });

  test('an account that only looks at Sessions has no button', async ({ page }) => {
    await open(page, msg(grp), true, 'ar');
    await expect.poll(() => jobHas(page, 'إنشاء جلسة من هذه الرسالة')).toBe(true);
    await page.evaluate(`S._myEdit=['messages'];renderMessages()`);
    await expect.poll(() => jobHas(page, 'sm-mksess')).toBe(false);
  });
});

test.describe('@customer:account Change password has an address', () => {
  const dlg = (page: Page) => page.locator('#acc-pwd-modal [role="dialog"]');
  const path = (page: Page) => new URL(page.url()).pathname;
  test('/account/password opens it; closed, the address is Account; the row opens it at the same address', async ({ page }) => {
    await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
    await loginCustomer(page);
    await page.goto('/account/password');
    await waitForSb(page);
    await expect(dlg(page)).toBeVisible();
    await expect.poll(() => path(page)).toBe('/account/password');
    await dlg(page).locator('.ap-x').click();
    await expect(dlg(page)).toHaveCount(0);
    expect(path(page)).toBe('/account');
    await page.locator('#acc-pwd-btn').click();
    await expect(dlg(page)).toBeVisible();
    expect(path(page)).toBe('/account/password');
    await page.goBack();
    await expect(dlg(page)).toHaveCount(0);
    expect(path(page)).toBe('/account');
  });
  test('a signed-out visitor keeps the target through sign-in', async ({ page }) => {
    await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
    await page.goto('/account/password');
    await waitForSb(page);
    await expect(dlg(page)).toHaveCount(0);
    expect(await page.evaluate(`sessionStorage.getItem('cq_open_tab')`)).toBe('account/password');
  });
});

test('@customer:lockers both times are over once the first one is', async ({ page }) => {
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
  await page.goto('/');
  await waitForSb(page);
  expect(await page.evaluate(`['early','late','both'].map(p=>_lkOver({ended:{early:true,late:false,both:false}},'2099-05-05',p))`)).toEqual([true, false, true]);
  expect(await page.evaluate(`_lkOver({ended:{early:false,late:false,both:false}},'2099-05-05','both')`)).toBe(false);
});

for (const w of [390, 1280]) test(`@customer:home a scroll to a part of the page stops clear of the bars (${w} px)`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 800 });
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
  await loginCustomer(page);
  await page.goto('/account');
  await waitForSb(page);
  await expect(page.locator('#acc-pwd-btn')).toBeVisible();
  const [top, bar, bottom] = await page.evaluate(`(()=>{const c=getComputedStyle(document.documentElement);return[parseFloat(c.scrollPaddingTop),document.getElementById('topbar').getBoundingClientRect().height,parseFloat(c.scrollPaddingBottom)||0];})()`) as number[];
  expect(top).toBeGreaterThanOrEqual(bar);
  if (w === 390) expect(bottom).toBeGreaterThan(80);
});
