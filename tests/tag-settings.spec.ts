import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { menuPick } from './helpers/row-menu';

// Each tag's own settings (the user, 2026-12-20: "in the tags page i want you to make as customizable as possible, for
// example add a show it in reports button and other things you ask me when you create tags for me"): tags.settings,
// edited on the Tags page. A tag staff made gets its Arabic name, mark, finish, where it shows, a list its holders pick
// from, a default length and who gives it; a built-in work tag gets where it shows; any other built-in tag the reports
// switch. A made tag whose settings were never saved stays as it was. All Supabase traffic is stubbed.

const LIVE = '2099-03-01';
const RED = 'rgb(192, 57, 43)';
const sessions = [{ id: LIVE, day: 'Sunday', session_date: LIVE, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' }];
const made = (id: string, name: string, color: string, settings: Record<string, unknown> = {}) =>
  ({ id, slug: id, name, color, description: 'A tag staff made.', locked: false, auto_grant: false, settings });
const builtin = (id: string, slug: string, name: string, color: string, settings: Record<string, unknown> = {}) =>
  ({ id, slug, name, color, description: null, locked: true, auto_grant: false, settings });
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 170, created_at: '2026-01-01T00:00:00Z' });
const customers = [cust('c1', 'Rami Runner'), cust('c2', 'Nora Nobody')];
const row = (n: number, cid: string, name: string) => ({
  id: 'q' + n, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name, customer_id: cid, phone: '', email: '',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: '2026-12-20T10:00:00Z',
});
const queue_entries = customers.map((c, i) => row(i + 1, c.id, c.name));
type W = { method: string; url: string; body: Record<string, unknown> };

async function boot(page: Page, tags: Record<string, unknown>[], customer_tags: Record<string, unknown>[], writes: W[] = []) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await stubSupabase(page, { sessions, queue_entries, bikes: [], tags, customers, customer_tags, staff_options: [] });
  page.on('request', (r) => {
    if (['PATCH', 'POST'].includes(r.method()) && /\/rest\/v1\/tags/.test(r.url())) {
      let body = {}; try { body = JSON.parse(r.postData() || '{}'); } catch { /* not JSON */ }
      writes.push({ method: r.method(), url: decodeURIComponent(r.url()), body: Array.isArray(body) ? body[0] : body });
    }
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0&&(S.tags||[]).length>0');
}
const accounts = (page: Page) => page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
const roster = (page: Page) => page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${LIVE}';S.sfShowFinished=true;renderStaffQueue()`);
const tr = (page: Page, id: string) => page.locator(`#tab-queue .queue-table tbody tr[data-id="${id}"]`);
const nameRow = (page: Page, name: string) => page.locator('#am-cust-rows .am-cust', { has: page.locator('.am-cust-name', { hasText: name }) });
const held = (tid: string) => [{ customer_id: 'c1', tag_id: tid, added_by: 'staff', added_at: 1, note: null }];

test.describe('@staff:tags Tag settings', () => {
  test('a made tag with settings wears its mark beside the name and on bookings, in its colour, and its name tint', async ({ page }) => {
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b', { mark: 'star', fin: 'solid', show: { tint: true } })], held('tag_runclub'));
    await accounts(page);
    const mk = nameRow(page, 'Rami Runner').locator('.am-c-nm .cxtagrunclub-mk');
    await expect(mk).toHaveCount(1);
    await expect(mk).toHaveCSS('background-color', RED);
    await expect(mk.locator('svg.pro-ico')).toHaveCount(1);
    await expect(nameRow(page, 'Nora Nobody').locator('.am-c-nm .pro-mk')).toHaveCount(0);
    // its chip carries the mark before the name
    await expect(nameRow(page, 'Rami Runner').locator('.am-chip .cx-mk')).toHaveCount(1);
    await roster(page);
    await expect(tr(page, 'q1')).toHaveClass(/\bpro-row\b.*\bcxtagrunclub-row\b/);
    await expect(tr(page, 'q1')).not.toHaveClass(/\bpro-nt\b/);
    await expect(tr(page, 'q2')).not.toHaveClass(/\bpro-row\b/);
  });

  test('what is switched off is gone: beside the name, the filter, the reports', async ({ page }) => {
    const off = { mark: 'letters', wd: 'RC', show: { acct: false, filt: false, rep: false } };
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b', off)], held('tag_runclub'));
    await accounts(page);
    await expect(nameRow(page, 'Rami Runner').locator('.am-c-nm .pro-mk')).toHaveCount(0);
    await roster(page);
    await expect(tr(page, 'q1')).toHaveClass(/\bcxtagrunclub-row\b/); // bookings still on
    expect(await page.evaluate(`_qxCols(getQueue(),false).pro.map(p=>p.id)`)).not.toContain('tag_runclub');
    expect(await page.evaluate(`_tgShow(_tgById('tag_runclub'),'rep')`)).toBe(false);
    expect(await page.evaluate(`_proTiles(getQueue())`)).toBe('');
  });

  test('a made tag never saved stays as it was: its name on a chip, no mark, no row', async ({ page }) => {
    await boot(page, [made('tag_book', 'Book club', '#0d9488')], held('tag_book'));
    await accounts(page);
    await expect(nameRow(page, 'Rami Runner').locator('.am-chip', { hasText: 'Book club' })).toHaveText('Book club');
    await expect(nameRow(page, 'Rami Runner').locator('.am-c-nm .pro-mk')).toHaveCount(0);
    expect(await page.evaluate(`PRO_TAGS.some(p=>p.id==='tag_book')`)).toBe(false);
  });

  test('a built-in work tag can leave the account\'s name and the reports', async ({ page }) => {
    await boot(page, [builtin('tag_diplomat', 'diplomat', 'Diplomat', '#1e3a6e', { show: { acct: false, rep: false } })], held('tag_diplomat'));
    await accounts(page);
    await expect(nameRow(page, 'Rami Runner').locator('.am-c-nm .dip-mk')).toHaveCount(0);
    await roster(page);
    await expect(tr(page, 'q1')).toHaveClass(/\bdip-row\b/); // its bookings mark stays on
    expect(await page.evaluate(`_proTiles(getQueue())`)).toBe('');
  });

  test('the editor saves where it shows, the look, the list, the length and who gives it', async ({ page }) => {
    const writes: W[] = [];
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b')], held('tag_runclub'), writes);
    await page.evaluate(`S.staffRole='admin';setStaffTab('community');setCommTab('tags')`);
    const r = page.locator('.am-tag-row', { hasText: 'Run club' });
    await menuPick(page, r, 'tg-edit');
    const ed = page.locator('#tg-ed');
    await expect(ed).toBeVisible();
    await ed.locator('#tag-ar').fill('نادي الجري');
    await ed.getByRole('button', { name: 'trophy' }).click();
    await ed.getByRole('button', { name: 'Outline' }).click();
    await expect(ed.locator('#tg-ed-pv .tgx-pv-mk svg')).toHaveCount(2); // the chip and the booking name
    await ed.getByRole('switch', { name: /Show it in reports/ }).uncheck();
    await ed.getByRole('switch', { name: /Holders pick from a list/ }).check();
    await ed.locator('#tag-coslbl').fill('Club');
    await ed.locator('#tag-cos').fill('North\nSouth\n\nNorth');
    await ed.locator('#tag-dur').selectOption('1m');
    await ed.getByRole('button', { name: 'Admins only' }).click();
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => writes.length).toBe(1);
    const st = writes[0].body.settings as Record<string, unknown>;
    expect(st.ar).toBe('نادي الجري');
    expect(st.mark).toBe('trophy');
    expect(st.fin).toBe('outline');
    expect((st.show as Record<string, boolean>).rep).toBe(false);
    expect((st.show as Record<string, boolean>).book).toBe(true);
    expect(st.cos).toEqual(['North', 'South']);
    expect(st.cosLabel).toBe('Club');
    expect(st.dur).toBe('1m');
    expect(st.give).toBe('admin');
    await expect(r).toContainText('Not in reports');
    await expect(r).toContainText('Admins give it');
    // the list rides on the tag's PRO_TAGS row, as PIF's companies do
    expect(await page.evaluate(`_proCoTag('tag_runclub').cos`)).toEqual(['North', 'South']);
    expect(await page.evaluate(`t(_proCoTag('tag_runclub').ck+'CoLabel')`)).toBe('Club');
  });

  // The user, 2026-12-22: "i want the tags page when i click on edit to open a side page not a page below all the tags".
  test('Edit opens the editor as a side sheet over the list, and Close, Cancel, Escape or another view takes it away', async ({ page }) => {
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b'), made('tag_book', 'Book club', '#0d9488')], []);
    await page.evaluate(`S.staffRole='admin';setStaffTab('community');setCommTab('tags')`);
    const r = page.locator('.am-tag-row', { hasText: 'Run club' });
    const sheet = page.getByRole('dialog', { name: 'Edit tag' });
    await menuPick(page, r, 'tg-edit');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('#tg-ed #tag-name')).toHaveValue('Run club');
    await expect(page.locator('#tab-community #tg-ed')).toHaveCount(0); // not under the list any more
    await sheet.locator('#tag-name').fill('Run club 2');
    await page.evaluate(`renderCommunity()`); // a redraw of the page keeps what was typed
    await expect(sheet.locator('#tag-name')).toHaveValue('Run club 2');
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('#tgx-side-host')).toHaveCount(0);
    await menuPick(page, r, 'tg-edit');
    await page.keyboard.press('Escape');
    await expect(page.locator('#tgx-side-host')).toHaveCount(0);
    await page.getByRole('button', { name: /New tag/ }).click();
    await expect(page.getByRole('dialog', { name: 'New tag' })).toBeVisible();
    await page.getByRole('dialog', { name: 'New tag' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('#tgx-side-host')).toHaveCount(0);
    await page.evaluate(`openTagEdit('tag_book')`);
    await expect(page.getByRole('dialog', { name: 'Edit tag' })).toBeVisible();
    await page.evaluate(`setCommTab('accounts')`);
    await expect(page.locator('#tgx-side-host')).toHaveCount(0);
    expect(await page.evaluate(`S.tagEdit`)).toBeNull();
  });

  test('admins only: front desk is not offered the tag, and cannot change who gives it', async ({ page }) => {
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b', { give: 'admin' }), made('tag_book', 'Book club', '#0d9488')], []);
    await page.evaluate(`S.staffRole='frontdesk'`);
    expect(await page.evaluate(`_tagsPickable('c2').map(x=>x.id)`)).toEqual(['tag_book']);
    await page.evaluate(`S.staffRole='admin'`);
    expect(await page.evaluate(`_tagsPickable('c2').map(x=>x.id).sort()`)).toEqual(['tag_book', 'tag_runclub']);
    await page.evaluate(`S.staffRole='frontdesk';setStaffTab('community');setCommTab('tags');openTagEdit('tag_runclub')`);
    await expect(page.locator('#tg-ed')).toContainText('Only an admin can change who gives this tag.');
  });

  test('a default length opens the grant on Temporary with it', async ({ page }) => {
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b', { dur: '3m' })], []);
    await page.evaluate(`showTagGrantModal('c2','tag_runclub')`);
    expect(await page.evaluate(`[S._tg.kind,S._tg.dur]`)).toEqual(['temp', '3m']);
  });

  test('the Arabic name shows on an Arabic screen', async ({ page }) => {
    await boot(page, [made('tag_runclub', 'Run club', '#c0392b', { ar: 'نادي الجري', mark: 'star' })], held('tag_runclub'));
    expect(await page.evaluate(`S.lang='ar';[_tgName(_tgById('tag_runclub')),t(PRO_TAGS.find(p=>p.id==='tag_runclub').key)]`)).toEqual(['نادي الجري', 'نادي الجري']);
    expect(await page.evaluate(`S.lang='en';t(PRO_TAGS.find(p=>p.id==='tag_runclub').key)`)).toBe('Run club');
  });

  // Free rides (the user, 2026-12-20: "add free rides as a tag setting too"): 'bikes' = VIP's terms, 'all' = VVIP's.
  test('free rides: bike rentals only covers a rented bike, not the rider\'s own; every booking covers both', async ({ page }) => {
    await boot(page, [made('tag_sponsor', 'Sponsor', '#c0392b', { free: 'bikes' })], held('tag_sponsor'));
    const cov = (ty: string, cid = 'c1') => page.evaluate(`_custHouseFor(S.customers.find(c=>c.id==='${cid}'),'${ty}',_sessGet('${LIVE}'))`);
    expect(await cov('Road')).toBe(true);
    expect(await cov('Own')).toBe(false);
    expect(await cov('Road', 'c2')).toBe(false);
    await page.evaluate(`S.tags=S.tags.map(x=>({...x,settings:{free:'all'}}))`);
    expect(await cov('Own')).toBe(true);
    await page.evaluate(`S.tags=S.tags.map(x=>({...x,hidden_at:'2026-12-20T10:00:00Z'}))`);
    expect(await cov('Road')).toBe(false); // an archived tag gives nothing
  });

  test('free rides: only an admin sets it, it makes the tag admins-only, and the holders\' live bookings go on the house', async ({ page }) => {
    const writes: W[] = [];const qw: Record<string, unknown>[] = [];
    await boot(page, [made('tag_sponsor', 'Sponsor', '#c0392b', { mark: 'star' })], held('tag_sponsor'), writes);
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/queue_entries\?/.test(r.url())) qw.push({ url: decodeURIComponent(r.url()), ...JSON.parse(r.postData() || '{}') }); });
    await page.evaluate(`S.staffRole='admin';setStaffTab('community');setCommTab('tags');openTagEdit('tag_sponsor')`);
    const ed = page.locator('#tg-ed');
    await expect(ed).toBeVisible();
    await page.evaluate(`S.staffRole='frontdesk';_tgEdPaint()`); // the same form as front desk sees it
    await expect(ed.getByRole('group', { name: 'Free rides' }).getByRole('button')).toBeDisabled();
    await page.evaluate(`S.staffRole='admin';_tgEdPaint()`);
    await ed.getByRole('group', { name: 'Free rides' }).getByRole('button', { name: 'Bike rentals only' }).click();
    await expect(ed).toContainText('A tag with free rides is given by admins only.');
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect((writes[0].body.settings as Record<string, unknown>).free).toBe('bikes');
    await expect(page.locator('.am-tag-row', { hasText: 'Sponsor' })).toContainText('Free: bike rentals');
    await expect.poll(() => qw.length).toBe(1);
    expect(qw[0].url).toContain('id=eq.q1');
    expect(qw[0]).toMatchObject({ paid: true, price: 0 });
    await page.evaluate(`S.staffRole='frontdesk'`);
    expect(await page.evaluate(`_tagsPickable('c2').map(x=>x.id)`)).toEqual([]);
  });
});
