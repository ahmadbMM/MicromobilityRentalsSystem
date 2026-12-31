import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { appSrc } from './helpers/app-src';

// Staff UI round 30, the quick fixes (the user, 2026-11-30: "do them all"): the invite pop-up's Find a session field, the
// Add rider dialog's footer and Own bike box, one close button everywhere, Reports' search and its cards' names, the dark
// desk's tag chips, loading / error / empty states with Retry (Badges, Reports history, passkeys), "Member since" with no
// real date, plural counts, phone targets, and one solid primary in the Bookings header (a Tee Painting night).
// Invented riders only; all Supabase traffic is stubbed.

const SAT = '2099-03-07', PT = '2099-03-08';
const sess = (id: string, extra: Record<string, unknown> = {}) => ({ id, day: 'Saturday', session_date: id, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"17:00 - 19:00","_total":20}', ...extra });
const sessions = [
  sess(SAT, { event_kind: 'community', ride_kind: 'saturday', needs_approval: true, spots: 20 }),
  sess(PT, { day: 'Sunday', event_kind: 'community', ride_kind: 'paint', needs_approval: true, spots: 20 }),
];
const customers = Array.from({ length: 8 }, (_, i) => ({ id: 'c' + i, name: 'Rider ' + i, email: `r${i}@example.test`, phone: '05000000' + i, created_at: '2026-01-01T00:00:00Z' }));
const tags = [{ id: 't1', name: 'Blacklist', slug: 'blacklist' }, { id: 't2', name: 'Banker', slug: 'banker' }, { id: 't3', name: 'Raw carbon', slug: 'raw_carbon' }];
const customer_tags = [{ id: 'x1', customer_id: 'c1', tag_id: 't2', added_at: 1 }, { id: 'x2', customer_id: 'c2', tag_id: 't3', added_at: 1 }];
const queue_entries = [{ id: 'q1', session_id: PT, session_day: 'Sunday', session_date: PT, queue_num: 1, name: 'Cara Vale', customer_id: 'c3', status: 'waiting', approval: 'pending', paid: false, price: 130, registered_at: '2099-03-01T10:00:00Z' }];

async function boot(page: Page, w = 1280, h = 900) {
  await page.setViewportSize({ width: w, height: h });
  await stubSupabase(page, { sessions, queue_entries, bikes: [], tags, customer_tags, customers });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
}
const inView = async (page: Page, sel: string, box: string) => {
  const [a, b] = await Promise.all([page.locator(sel).boundingBox(), page.locator(box).boundingBox()]);
  return a!.y >= b!.y && a!.y + a!.height <= b!.y + b!.height + 0.5;
};

test.describe('@staff:ui30 quick fixes', () => {
  test('Invite: Find a session is a staff field; Add rider keeps its footer in the dialog and draws Own bike', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('queue');_ivtOpen('c1')`);
    const q = page.locator('#confirm-modal #ivt-q');
    await expect(q).toBeVisible();
    const st = await q.evaluate((el) => { const c = getComputedStyle(el); return { r: parseFloat(c.borderTopLeftRadius), p: parseFloat(c.paddingInlineStart), h: el.getBoundingClientRect().height }; });
    expect(st.r).toBeGreaterThan(0);
    expect(st.p).toBeGreaterThanOrEqual(9);
    expect(st.h).toBeGreaterThanOrEqual(38);
    await page.evaluate(`closeConfirm();S.sfSession=${JSON.stringify(SAT)};showCommAddModal()`);
    const m = page.locator('#comm-add-modal');
    await expect(m.locator('.modal-footer .btn-primary')).toBeVisible();
    expect(await inView(page, '#comm-add-modal .modal-footer', '#comm-add-modal .modal-box')).toBe(true);
    expect(await m.locator('.cmy-ca-own-cb').evaluate((el) => getComputedStyle(el).appearance)).not.toBe('none');
  });

  test('every close button wears .x-close, and the CSS guard knows the sections\' own dialog hosts', async () => {
    const src = appSrc();
    expect(src.match(/class="(?:chrome-xt|mk-x|bdg-x)"/g) || []).toEqual([]);
    const guard = readFileSync('scripts/check-staff-css.mjs', 'utf8');
    for (const h of ['sto-modal', 'sto-dlg', 'sto-pe', 'pay-rf', 'mk-modal', 'lk-ed', 'lk-item', 'lk-out']) expect(guard).toContain(`'${h}'`);
  });

  test('Reports: the phone search spans the row; Open and PDF name their report; the history retries a failed read', async ({ page }) => {
    let fail = true;
    await boot(page, 390, 844);
    await page.route(/\/rest\/v1\/report_log/, (route) => fail
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: '500', message: 'down' }) })
      : route.fallback());
    await page.evaluate(`setStaffTab('reports')`);
    const q = page.locator('#rp2-q');
    await expect(q).toBeVisible();
    expect((await q.boundingBox())!.width).toBeGreaterThan(300);
    const card = page.locator('#tab-reports .rp2-card').first();
    const name = (await card.locator('.rp2-nm').innerText()).trim();
    await expect(card.locator('.rp2-go')).toHaveAttribute('aria-label', `Open · ${name}`);
    await expect(card.locator('.rp2-pdf')).toHaveAttribute('aria-label', `Save PDF · ${name}`);
    await page.evaluate(`_rp2Set('area','hist')`);
    const retry = page.locator('#rp2-body .es-err button', { hasText: 'Try again' });
    await expect(retry).toBeVisible();
    fail = false;
    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect(page.locator('#rp2-body .es-staff')).toContainText(/./); // the empty history, drawn as an empty state
  });

  test('Badges dialog: a failed read says so with Retry, which reads again', async ({ page }) => {
    let fail = true;
    await boot(page);
    await page.route(/\/rest\/v1\/badges/, (route) => fail
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: '500', message: 'down' }) })
      : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'b1', slug: 'hello', name: 'Hello', icon: 'star', color: '#0c7a3d', sort: 1 }]) }));
    await page.evaluate(`setStaffTab('customers');_bdgOpen('c1')`);
    const retry = page.locator('#confirm-modal .bdg-dlg .es-err button', { hasText: 'Try again' });
    await expect(retry).toBeVisible();
    fail = false;
    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect(page.locator('#confirm-modal .bdg-dlg .bdg-list')).toBeVisible();
  });

  test('passkeys: a failed read shows the section with Retry instead of hiding it', async ({ page }) => {
    await boot(page);
    const html = await page.evaluate(`(async()=>{S._storeReady=true;const o=_pkO();o.err=new Set(['c1']);return await _pkAhSec('c1');})()`);
    expect(String(html)).toContain('pk-err');
    expect(String(html)).toContain('_pkRetry');
  });

  test('Member since: a stamp before 2020 shows no date; counts take their singular', async ({ page }) => {
    await boot(page);
    const cell = String(await page.evaluate(`(async()=>{S.customerTags=[{id:'m',customer_id:'c5',tag_id:TAG_COMMUNITY,added_at:1}];return await _n6qMemCell(_custById('c5'));})()`));
    expect(cell).not.toContain('1970');
    expect(cell).toContain('Member since —');
    expect(await page.evaluate(`[_tn('stoItemsN',1),_tn('stoItemsN',3),_tn('stoVariantsN',1),_tn('mgBookingsN',1),_tn('webValItems',1)]`))
      .toEqual(['1 item', '3 items', '1 variant', '1 booking', '1 item']);
  });

  test('dark desk: the black tag marks take the light ink on the filter chips', async ({ page }) => {
    await boot(page);
    await page.evaluate(`document.documentElement.setAttribute('data-staff-theme','dark');setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
    const chip = page.locator('#tab-customers .am-pick:has(.tag-svg-bnk), #tab-community .am-pick:has(.tag-svg-bnk)').first();
    await expect(chip).toBeVisible();
    const lum = await chip.evaluate((el) => { const m = getComputedStyle(el).color.match(/\d+/g)!.map(Number); return (m[0] + m[1] + m[2]) / 3; });
    expect(lum).toBeGreaterThan(180);
  });

  test('Tee Painting night: one solid primary; on a phone the header wraps and Desk tools stays on screen, chips 44px', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('queue');setSfSession('${PT}')`);
    const head = page.locator('#tab-queue .rq-hacts');
    await expect(head.locator('button', { hasText: 'Approve all' })).toBeVisible();
    expect(await head.locator('.btn-green').filter({ visible: true }).count()).toBe(1);
    await expect(head.locator('button', { hasText: 'Approve all' })).toHaveClass(/btn-green/);
    await page.setViewportSize({ width: 390, height: 844 });
    const tools = head.locator('.sh-more');
    await expect(tools).toBeVisible();
    const b = (await tools.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(390);
    await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
    const pick = page.locator('.am-pick').filter({ visible: true }).first();
    expect(Math.round((await pick.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  });
});
