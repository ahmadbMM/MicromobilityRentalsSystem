import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb, staffReady } from './helpers/supabase';
import { appSrc } from './helpers/app-src';

// The Bookings round, the rows (the owner's picks, 2026-12-08; reports/Staff bookings enhancement 2026-12-08.md):
//  7  a row's step forward keeps the green, a step back (Re-open, Customer showed, Restore) is a quiet outline
//  8  the rider's name is the largest text on a row or card; a small fixed set of marks stays after it and the other
//     tags are in the booking's menu; the desk note wraps to two lines instead of being cut at 128px
//  9  a folded party says how far it is: "1 of 2 checked in", in every language
//  14 drawn icons where the labels held the glyphs ⋯ ✓ ✕ ✎ ▾ ▴
//  20 a refusal stays on its row until the action lands or staff dismiss it (it left after 12 s)
// (6, the row colours, is in tests/staff-colours.spec.ts.) All Supabase traffic is stubbed.

const NOW = Date.parse('2026-09-24T17:30:00Z'); // Thursday 24 September 2026, 20:30 in Riyadh
const TODAY = '2026-09-24';
const sessions = [{ id: TODAY, day: 'Thursday', session_date: TODAY, capacity: 40, status: 'open', location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), created_at: 1 }];
const NOTE = 'Bring the blue helmet from the van, the one with the long strap, and ask for the second lock at the gate';
const q = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, session_id: TODAY, session_day: 'Thursday', session_date: TODAY, queue_num: n, name: 'Rider ' + n, status: 'waiting', paid: false,
  price: 80, type_preference: 'Hybrid', size: 'M', height: 172, phone: '05500000' + String(n).padStart(2, '0'), registered_at: '2026-09-15T10:00:00Z', ...o,
});
const G = { group_id: 'g1', group_name: 'Two Friends' };
const queue_entries = [
  q('w1', 1, { name: 'Wafa Waiting', walk_in: true, customer_id: 'c1' }),
  q('w2', 2, { name: 'Walid Paid', paid: true, desk_note: NOTE }),
  q('a1', 4, { name: 'Adel Onbike', status: 'active', paid: true, checked_in_at: '2026-09-24T17:00:00Z' }),
  q('d1', 5, { name: 'Dina Done', status: 'done', paid: true, ride_duration: 60 }),
  q('n1', 6, { name: 'Nour Noshow', status: 'noshow' }),
  q('c1', 7, { name: 'Camil Cancelled', status: 'cancelled', cancelled_by: 'customer' }),
  q('p1', 9, { ...G, name: 'Party One' }),
  q('p2', 10, { ...G, name: 'Party Two' }),
];
const tags = [
  { id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false },
  { id: 'tag_influencer', slug: 'influencer', name: 'Influencer', color: '#862e9c', locked: true, auto_grant: false },
];
const customers = [{ id: 'c1', name: 'Wafa Waiting', email: 'c1@example.test', phone: '0550000001', height: 172, created_at: '2026-01-01T00:00:00Z' }];
const customer_tags = [
  { customer_id: 'c1', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 },
  { customer_id: 'c1', tag_id: 'tag_influencer', added_by: 'staff', added_at: 1 },
];

async function open(page: Page, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, queue_entries, tags, customers, customer_tags, staff_options: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await staffReady(page);
  await page.waitForFunction('(S.customerTags||[]).length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${TODAY}';S._sfPicked=true;S.sfStatus='all';S.sfSearch='';S.sfSelected=[];S.sfShowFinished=true;renderStaffQueue()`);
  await expect(page.locator('#q-results [data-id="w1"]').first()).toBeVisible();
}
const row = (page: Page, id: string) => page.locator(`#q-results .queue-table tbody tr[data-id="${id}"]`);
const px = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

test.describe('@staff:bookings the Bookings round: rows', () => {
  test('7: a step forward keeps the green, a step back is a quiet outline', async ({ page }) => {
    await open(page);
    for (const id of ['w1', 'a1']) {
      await expect(row(page, id).locator('.rq-act'), id).toHaveClass(/\bbtn-green\b/);
      await expect(row(page, id).locator('.rq-act'), id).not.toHaveClass(/\brq-back\b/);
    }
    for (const [id, label] of [['d1', 'Re-open'], ['n1', 'Customer showed'], ['c1', 'Restore']]) {
      if (id === 'c1') await page.evaluate(`S.sfStatus='cancelled';renderStaffQueue()`); // cancelled rows show when asked for
      const b = row(page, id).locator('.rq-act');
      await expect(b, id).toHaveText(label);
      await expect(b, id).toHaveClass(/\brq-back\b/);
      await expect(b, id).not.toHaveClass(/\bbtn-green\b/);
      expect(await b.evaluate((el) => getComputedStyle(el).backgroundColor), id).toBe('rgba(0, 0, 0, 0)');
      expect(await b.evaluate((el) => getComputedStyle(el).borderTopWidth), id).toBe('1px');
      await expect(b, id).toHaveAttribute('aria-label', new RegExp(`^${label} · #\\d+ `));
    }
  });

  test('8: the name is the largest text on a row and on a card', async ({ page }) => {
    await open(page);
    const name = await px(page, '#q-results tr[data-id="w1"] .rq-nm');
    expect(name).toBeGreaterThan(await px(page, '#q-results tr[data-id="w1"] .q-height'));
    expect(name).toBeGreaterThan(await px(page, '#q-results tr[data-id="w1"] .queue-num-cell'));
    expect(await px(page, '#q-results tr[data-id="p1"] .rq-nm')).toBe(name); // a folded party's holder too
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(`renderStaffQueue()`);
    const card = '#q-results .queue-mobile-view .q-card[data-id="w1"]';
    await expect(page.locator(card)).toBeVisible();
    const cname = await px(page, `${card} .rq-cname`);
    expect(cname).toBeGreaterThan(await px(page, `${card} .q-height`));
    expect(cname).toBeGreaterThanOrEqual(await px(page, `${card} .queue-num-cell`));
  });

  test('8: a fixed set of marks after the name; the other tags are in the booking’s menu', async ({ page }) => {
    await open(page);
    const r = row(page, 'w1');
    await expect(r.locator('.rq-rn .cm-mk')).toHaveCount(1);      // community member: stays
    await expect(r.locator('.inf-mk')).toHaveCount(0);            // influencer: in the menu
    await expect(r.locator('.walk-in-badge')).toHaveCount(0);     // walk-in: in the menu
    await expect(r).toHaveClass(/\bcm-row-mark\b/);
    // the start edge says one thing, a community member
    expect(await r.locator('td').first().evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
    expect(await row(page, 'w2').locator('td').first().evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain('inset');
    expect(await row(page, 'p1').evaluate((el) => getComputedStyle(el).borderInlineStartWidth)).toBe('0px'); // a party's frame has no start line
    await r.locator('.rq-more').click();
    const sheet = page.locator('.row-sheet');
    await expect(sheet.locator('.rmt-marks .inf-mk')).toHaveCount(1);
    await expect(sheet.locator('.rmt-marks .walk-in-badge')).toHaveText('Walk-in');
  });

  test('8: the desk note wraps to two lines on the row, whole in the menu', async ({ page }) => {
    await open(page);
    const st2 = row(page, 'w2').locator('.rq-st2');
    await expect(st2).toContainText('Bring the blue helmet');
    const box = await st2.evaluate((el) => { const cs = getComputedStyle(el); return { ws: cs.whiteSpace, h: el.getBoundingClientRect().height, lh: parseFloat(cs.lineHeight), w: el.getBoundingClientRect().width }; });
    expect(box.ws).toBe('normal');
    expect(box.w).toBeGreaterThan(128);
    expect(Math.round(box.h)).toBe(Math.round(box.lh * 2)); // two lines, no more
    await row(page, 'w2').locator('.rq-more').click();
    await expect(page.locator('.row-sheet .rmt-dnote')).toContainText(NOTE);
  });

  test('9: a folded party says how many are checked in, and follows a repaint', async ({ page }) => {
    await open(page);
    const prog = row(page, 'p1').locator('.rq-pprog');
    await expect(prog).toHaveText('0 of 2 checked in');
    await page.evaluate(`_qGet('p1').status='active';renderStaffQueue()`);
    await expect(prog).toHaveText('1 of 2 checked in');
    await expect(prog).not.toHaveClass(/\brq-pall\b/);
    await page.evaluate(`_qGet('p2').status='done';renderStaffQueue()`);
    await expect(prog).toHaveText('2 of 2 checked in');
    await expect(prog).toHaveClass(/\brq-pall\b/);
    await expect(prog.locator('svg.art-check')).toHaveCount(1);
    // the phone card says it too
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(`_qGet('p2').status='waiting';renderStaffQueue()`);
    await expect(page.locator('#q-results .queue-mobile-view .party-card[data-id="p1"] .rq-pprog')).toHaveText('1 of 2 checked in');
    // Arabic: its own words, Western digits
    await page.evaluate(`setLang('ar')`);
    const ar = page.locator('#q-results .queue-mobile-view .party-card[data-id="p1"] .rq-pprog');
    await expect(ar).toContainText('سجّلوا الحضور'); // a check-in, not a sign-in (full review 2026-12-22, app04-2)
    expect(await ar.innerText()).toMatch(/1[\s\S]*2/);
  });

  test('9: the progress line is written in all eleven languages', () => {
    const src = appSrc();
    expect((src.match(/partyProgIn:'/g) || []).length).toBe(2); // en and ar
    for (const l of ['bn', 'es', 'fr', 'hi', 'ms', 'ne', 'pt', 'tl', 'ur']) {
      const v = JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8')).partyProgIn as string;
      expect(v, l).toContain('{0}');
      expect(v, l).toContain('{1}');
      expect(v, l).not.toBe('{0} of {1} checked in');
    }
  });

  test('14: drawn icons, no text glyphs, the names kept', async ({ page }) => {
    await open(page);
    const more = row(page, 'w1').locator('.rq-more');
    await expect(more.locator('svg.art-more')).toHaveCount(1);
    await expect(more).toHaveText('');
    await expect(more).toHaveAttribute('aria-label', /^More actions · #1 /);
    const paid = row(page, 'w2').locator('.pay-toggle');
    await expect(paid.locator('svg.art-check')).toHaveCount(1);
    await expect(paid).toHaveText(/^\s*Paid$/);
    await expect(row(page, 'p1').locator('.party-toggle svg.art-chev')).toHaveCount(1);
    await expect(page.locator('.fold-btn:visible svg.art-chev.art-up')).toHaveCount(1);
    expect(await page.locator('#q-results').innerText()).not.toMatch(/[⋯✓✕✎▾▴]/);
    await paid.click();
    const menu = page.locator('.pay-menu-popup');
    await expect(menu.locator('.pay-menu-opt svg.art-check')).toHaveCount(1);
    await expect(menu.locator('.pay-menu-opt svg.art-pencil')).toHaveCount(1);
    expect(await menu.innerText()).not.toMatch(/[✓✎]/);
  });

  test('20: a refusal stays on its row through repaints until dismissed, or until the action lands', async ({ page }) => {
    await open(page);
    let refuse = true;
    await page.route(/\/rest\/v1\/queue_entries\?.*id=eq\.w1/, async (route) => {
      if (route.request().method() !== 'PATCH' || !refuse) return route.fallback();
      await route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: 'P0001', message: 'Payment refused by the till' }) });
    });
    const err = row(page, 'w1').locator('.rq-err');
    await page.evaluate(`void togglePayment('w1','card')`);
    await expect(err).toContainText('Payment refused by the till');
    // well past the old 12 seconds, and through repaints
    await page.clock.setFixedTime(NOW + 5 * 60000);
    await page.evaluate(`renderStaffQueue()`);
    await page.waitForTimeout(600);
    await page.evaluate(`renderStaffQueue()`);
    await expect(err).toContainText('Payment refused by the till');
    await expect(page.locator('#err-bar-el')).toBeHidden();
    // dismissed on the row
    await expect(err.locator('.rq-errx')).toHaveAttribute('aria-label', /^Close · Payment refused/);
    await err.locator('.rq-errx').click();
    await expect(err).toHaveCount(0);
    // refused again, then tried again and taken: the mark goes by itself
    await page.evaluate(`void togglePayment('w1','card')`);
    await expect(err).toBeVisible();
    refuse = false;
    await page.waitForTimeout(700); // the re-read after the refusal
    await page.evaluate(`void togglePayment('w1','card')`);
    await expect(row(page, 'w1').locator('.pay-toggle')).toHaveClass(/paid/);
    await expect(err).toHaveCount(0);
  });
});
