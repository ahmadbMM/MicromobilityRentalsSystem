import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// People round 2026-12-17, the account window: only the part on show is built (item 9), the details give their values
// room and say a failed read quietly (15), one row of actions and one notes list (16), the Timeline's kind chips (28).
// Invented people only.

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const TD = day(0), P1 = day(-10);
const sessions = [
  { id: TD, day: 'Friday', session_date: TD, capacity: 40, status: 'open', created_at: 0 },
  { id: P1, day: 'Monday', session_date: P1, capacity: 40, status: 'open', created_at: 1 },
];
const OLD = '2025-01-10T09:00:00Z';
const customers = [
  { id: 'c1', name: 'Lina Haddad Alqahtani Abdulrahman', email: 'lina.haddad@gmail.com', phone: '+966551876215', whatsapp: '+966551876215', gender: 'female', height: 170, type_preference: 'Road', nationality: 'Egypt', created_at: OLD, workplace: 'King Abdullah University of Science and Technology' },
];
const row = (id: string, s: { id: string; day: string; session_date: string }, qn: number, status: string) => ({
  id, session_id: s.id, session_day: s.day, session_date: s.session_date, queue_num: qn, name: 'Lina Haddad Alqahtani Abdulrahman', phone: '', customer_id: 'c1', status,
  paid: status === 'done', type_preference: 'Road', price: 100, walk_in: false, registered_at: '2026-09-01T10:00:00Z',
});
const queue_entries = [row('q1', sessions[0], 1, 'waiting'), row('q2', sessions[1], 2, 'done')];
const notes = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, created_at: `2026-11-0${i + 1}T08:00:00Z`, kind: 'customer', target_id: 'c1', body: `Note number ${i + 1}`, author_id: 'u1', author_name: 'Huda' }));

async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers, tags: [], customer_tags: [], staff_options: [], staff_comments: notes, ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length===1&&(S.queue||[]).length===2');
  await page.evaluate(`setStaffTab('community')`);
  await page.waitForFunction(`typeof _n6pAhBar==='function'`);
}

test.describe('@staff:people People round: the account window', () => {
  test('only the part on show is built; picking another builds it and empties the last (item 9)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`openAccountHistory('c1')`);
    const m = page.locator('#cust-modal');
    await expect(m.locator('#ah-pane-acct .n6p-dl')).toBeVisible();
    expect(await m.locator('#ah-pane-stats').innerHTML()).toBe('');
    expect(await m.locator('#ah-pane-tl').innerHTML()).toBe('');
    await m.locator('[data-ah-tab="stats"]').click();
    await expect(m.locator('#ah-pane-stats .ah-kpis')).toBeVisible();
    expect(await m.locator('#ah-pane-acct').innerHTML()).toBe('');
    // a repaint keeps the part picked and builds only that one
    await page.evaluate(`_ahRender(true)`);
    await expect(m.locator('#ah-pane-stats .ah-kpis')).toBeVisible();
    expect(await m.locator('#ah-pane-acct').innerHTML()).toBe('');
    await m.locator('[data-ah-tab="acct"]').click();
    await expect(m.locator('#tl-new')).toHaveCount(1);
    await m.locator('[data-ah-tab="tl"]').click();
    await expect(m.locator('#tl-new')).toHaveCount(1); // the note field is in the window once
  });

  test('one row of actions: Call, WhatsApp, Edit and More holds the rest (item 16)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`openAccountHistory('c1')`);
    const vis = page.locator('#cust-modal .n6p-bar .sh-vis > *');
    await expect(vis).toHaveCount(3);
    await expect(page.locator('#cust-modal .n6p-bar .sh-more')).toBeVisible();
    const bar = page.locator('#cust-modal .n6p-bar .sh-vis > *, #cust-modal .n6p-bar .sh-more');
    const measure = () => bar.evaluateAll(els => els.map(e => e.getBoundingClientRect()).filter(r => r.height > 0).map(r => r.top + r.height / 2));
    await expect.poll(async () => (await measure()).length).toBe(4); // the window may repaint once as the People part arrives
    const tops = await measure();
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(8); // one row
    await page.locator('#cust-modal .n6p-bar .sh-more').click();
    await expect(page.getByRole('menuitem', { name: /Invite/ }).first()).toBeVisible();
  });

  // "More actions" was drawn over "Edit customer" on a phone (2026-12-25)
  for (const [w, lang] of [[360, 'en'], [390, 'ar'], [390, 'fr']] as const) test(`the four actions sit beside each other on a phone (${w} ${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page);
    await page.evaluate(`setLang('${lang}')`);
    await page.evaluate(`openAccountHistory('c1')`);
    const bar = page.locator('#cust-modal .n6p-bar');
    const boxes = () => bar.locator('.sh-vis > *, .sh-more').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, over: e.classList.contains('sh-more') ? 0 : e.scrollWidth - e.clientWidth }; }).filter((b) => b.r > b.l).sort((x, y) => x.l - y.l));
    await expect(async () => { // the window may repaint once as the People part arrives
      const b = await boxes(), o = (await bar.boundingBox())!;
      expect(b).toHaveLength(4);
      for (let i = 1; i < 4; i++) expect(b[i].l).toBeGreaterThanOrEqual(b[i - 1].r);
      for (const x of b) expect(x.over).toBeLessThanOrEqual(1);
      expect(b[0].l).toBeGreaterThanOrEqual(o.x - 1);
      expect(b[3].r).toBeLessThanOrEqual(o.x + o.width + 1);
    }).toPass({ timeout: 10000 });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/acts-${w}-${lang}.png` });
  });

  test('one notes list, newest first, five then the rest, one field adds (item 16)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`openAccountHistory('c1')`);
    const sec = page.locator('#cust-modal .n6p-notes');
    await expect(sec.locator('.n6p-note')).toHaveCount(5);
    await expect(sec.locator('.n6p-note').first()).toContainText('Note number 7');
    await expect(sec.locator('.n6p-note-btn')).toHaveCount(0);
    await expect(sec.locator('.ie-note')).toHaveCount(0);
    await sec.locator('.n6p-note-more').click();
    await expect(page.locator('#cust-modal .n6p-notes .n6p-note')).toHaveCount(7);
    // the stub echoes a write but keeps no row, so a later re-read of the notes (the People part arriving) would drop the
    // new note: keep it, as the database does (CI 50396591208, mobile)
    const kept = [...notes];
    await page.route('**/rest/v1/staff_comments*', async (route) => {
      const r = route.request();
      if (r.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(kept) });
      if (r.method() === 'POST') {
        const b = JSON.parse(r.postData() || '{}'), row = { ...(Array.isArray(b) ? b[0] : b), id: 99, created_at: new Date().toISOString() };
        kept.push(row as (typeof notes)[number]);
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([row]) });
      }
      return route.fallback();
    });
    await page.locator('#cust-modal #tl-new').fill('Prefers the evening rides');
    await page.locator('#cust-modal .n6p-notes .tl-new-foot .btn-primary').click();
    await expect(page.locator('#cust-modal .n6p-notes .n6p-note').first()).toContainText('Prefers the evening rides');
  });

  test('the details give values room and a failed read is a quiet line (item 15)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page);
    await page.evaluate(`S._n6pEm={id:'c1',d:null,err:'boom'};S._n6pEmBusy=null;openAccountHistory('c1')`);
    await page.evaluate(`S._n6pEm={id:'c1',d:null,err:'boom'};_ahRender(true)`);
    const err = page.locator('#cust-modal .n6p-err');
    await expect(err).toBeVisible();
    await expect(err).toHaveClass(/n6p-err/);
    expect(await page.locator('#cust-modal .n6p-dr .btn-secondary').count()).toBe(0);
    // label above value on a phone, and the phone number on one line
    const [dt, dd] = await page.locator('#cust-modal .n6p-dr').filter({ has: page.locator('.n6p-nw') }).first().evaluate(r => [r.querySelector('dt')!.getBoundingClientRect(), r.querySelector('dd')!.getBoundingClientRect()].map(b => ({ top: b.top, bottom: b.bottom })));
    expect(dd.top).toBeGreaterThanOrEqual(dt.bottom - 1);
    const nw = await page.locator('#cust-modal .n6p-nw').first().evaluate(e => e.getClientRects().length);
    expect(nw).toBe(1);
    // no value broken letter by letter: every value's box is wider than a few letters
    const narrow = await page.locator('#cust-modal .n6p-dr dd').evaluateAll(ds => ds.filter(d => d.getBoundingClientRect().width < 60).length);
    expect(narrow).toBe(0);
  });

  test('the Timeline shows one kind at a time (item 28)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`openAccountHistory('c1',false,'tl')`);
    const tl = page.locator('#n6q-tl');
    await expect(tl.locator('.n6q-tl-row').first()).toBeVisible();
    await page.locator('#cust-modal [data-tl-k="note"]').click();
    await expect(tl.locator('.n6q-tl-row.n6q-k-note')).toHaveCount(7);
    await expect(tl.locator('.n6q-tl-row:not(.n6q-k-note)')).toHaveCount(0);
    await page.locator('#cust-modal [data-tl-k="bk"]').click();
    await expect(tl.locator('.n6q-tl-row.n6q-k-note')).toHaveCount(0);
    await expect(tl.locator('.n6q-tl-row').first()).toBeVisible();
    await page.locator('#cust-modal [data-tl-k="bdg"]').click();
    await expect(tl.locator('.ah-empty')).toBeVisible();
    await page.locator('#cust-modal [data-tl-k=""]').click();
    await expect(tl.locator('.n6q-tl-row.n6q-k-note')).toHaveCount(7);
  });

  test('Arabic: the window reads right to left with its new pieces', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page);
    await page.evaluate(`setLang('ar')`);
    await page.evaluate(`openAccountHistory('c1')`);
    await expect(page.locator('#cust-modal .n6p-notes .bdg-strip-h')).toContainText('ملاحظات الفريق');
    await page.locator('#cust-modal [data-ah-tab="tl"]').click();
    await expect(page.locator('#cust-modal [data-tl-k="edit"]')).toHaveText('تعديلات الفريق');
    expect(await page.evaluate(`document.documentElement.dir`)).toBe('rtl');
  });
});
