import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Where new riders come from (2026-12-31, migration 20261231170600): links the owner names, and the one word of the link a new
// account came by. Admins only; nothing else about a visitor is sent or kept.

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const JSON_OK = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const link = (key: string, name: string, x: Record<string, unknown> = {}) => ({ key, name, dest: 'book', active: true, at: '2026-12-01T10:00:00Z', ...x });
type Fx = Record<string, unknown>;
async function staff(page: Page, fx: Fx = {}, lang = 'en') {
  await stubSupabase(page, {
    sessions: [{ id: TODAY, session_date: TODAY, day: 'Friday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' }],
    queue_entries: [{ id: 'e1', session_id: TODAY, session_day: 'Friday', session_date: TODAY, queue_num: 1, name: 'Rider One', phone: '0550000001', customer_id: 'c1', type_preference: 'Road', size: 'M', status: 'done', paid: true, pay_method: 'card', price: 100, registered_at: `${TODAY}T00:01:00Z` }],
    customers: [{ id: 'c1', name: 'Rider One', phone: '0550000001', created_at: '2026-12-10T10:00:00Z' }, { id: 'c2', name: 'Rider Two', phone: '0550000002', created_at: '2026-12-11T10:00:00Z' }, { id: 'c3', name: 'Rider Three', phone: '0550000003', created_at: '2026-12-12T10:00:00Z' }],
    bikes: [], staff_options: [], ...fx });
  await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); } catch { /* storage off */ } }, lang);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`S._staffAuthed=true;S.staffRole='admin';_listOk.opts=true;_listOk.riders=true;if(!_qWholeAt)_qWholeAt=Date.now();`);
}
const open = (page: Page) => page.evaluate(`setStaffTab('analytics');setAnView('sources')`);

test.describe('@staff:analytics where new riders come from', () => {
  test('empty until a name is given; Add sends the name and where it opens', async ({ page }) => {
    await staff(page, { 'rpc:staff_source_link_set': { ok: true, key: 'gymposter' } });
    const sent: Fx[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_source_link_set')) sent.push(r.postDataJSON()); });
    await open(page);
    expect(new URL(page.url()).pathname).toBe('/analytics/new-riders');
    const h = page.locator('#an-sources-host');
    await h.getByRole('button', { name: 'Add a link' }).click();
    await page.locator('#slk-save').click();
    await expect(page.locator('#ws-dlg-err')).toHaveText('Write a name of 2 letters or more.');
    await page.locator('#slk-name').fill('Gym poster');
    await page.locator('#slk-dest').selectOption('/experiences');
    await page.locator('#slk-save').dblclick();
    await expect(page.locator('#slk-save')).toHaveCount(0);
    expect(sent).toEqual([{ p_key: null, p_name: 'Gym poster', p_dest: '/experiences', p_active: true }]);
  });

  test('a name in use is refused in words', async ({ page }) => {
    await staff(page, { 'rpc:staff_source_link_set': { ok: false, error: 'name_taken' } });
    await open(page);
    await page.locator('#an-sources-host').getByRole('button', { name: 'Add a link' }).click();
    await page.locator('#slk-name').fill('Gym poster');
    await page.locator('#slk-save').click();
    await expect(page.locator('#ws-dlg-err')).toHaveText('Another link already has this name.');
    await expect(page.locator('#slk-name')).toHaveValue('Gym poster');
  });

  test('each link has its accounts, first rides and money, and the rest are under No named link', async ({ page }) => {
    await staff(page, { 'rpc:staff_source_links': { ok: true, links: [link('gymposter', 'Gym poster'), link('biolink', 'Bio link', { active: false, dest: '/' })], rows: [{ l: 'gymposter', c: 'c1', at: '2026-12-10T10:00:00Z' }, { l: 'gymposter', c: 'c2', at: '2026-12-11T10:00:00Z' }] } });
    await page.waitForFunction('(S.customers||[]).length>2');
    await open(page);
    const nums = (r: string) => page.locator('#an-sources-host .ncs-row', { hasText: r }).locator('.ncs-c .num').allTextContents();
    await expect(page.locator('[data-slk="gymposter"]')).toContainText('?from=gymposter');
    expect(await nums('Gym poster')).toEqual(['2', '1', '100']);
    expect(await nums('No named link')).toEqual(['1', '0', '0']);
    await expect(page.locator('[data-slk="biolink"]')).toHaveClass(/slk-off/);
    expect(await page.evaluate(`_slkUrl({key:'biolink',dest:'/'})`)).toMatch(/^https:\/\/micromobility\.sa\/\?from=biolink$/);
  });

  test('nobody but an admin sees it', async ({ page }) => {
    await staff(page);
    let asked = 0;
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_source_links')) asked++; });
    for (const role of ['frontdesk', 'manager', 'owner']) {
      await page.evaluate(`setStaffRole('${role}')`);
      await open(page);
      await expect(page.locator('[data-anview="sources"].an-nav-btn')).toHaveCount(0);
      await expect(page.locator('#an-sources-host .slk-add')).toHaveCount(0);
    }
    expect(asked).toBe(0);
  });

  test('in Arabic', async ({ page }) => {
    await staff(page, { 'rpc:staff_source_links': { ok: true, links: [link('gymposter', 'Gym poster')], rows: [] } }, 'ar');
    await open(page);
    await expect(page.locator('#an-sources-host')).toContainText('بلا رابط مسمّى');
  });
});

test.describe('@customer:account the link a new account came by', () => {
  async function signUp(page: Page, url: string) {
    await stubSupabase(page, {});
    const sent: Fx[] = [];
    await page.route(/\/rest\/v1\/rpc\/customer_signup/, (r) => r.fulfill({ status: 200, headers: JSON_OK, body: JSON.stringify([{ session_token: 'tok-h' }]) }));
    await page.route(/\/rest\/v1\/rpc\/customer_came_from/, (r) => { if (r.request().method() === 'POST') sent.push(r.request().postDataJSON()); return r.fulfill({ status: 500, headers: JSON_OK, body: '{}' }); }); // its failure changes nothing
    await page.goto(url);
    await waitForSb(page);
    await page.evaluate('openAuthModal();switchAuthMode("signup")');
    // Create account's three screens; a screen that has just opened takes no Continue for 0.6 s
    const next = async () => { await page.waitForFunction('Date.now()-(S._suAt||0)>=600'); await page.click('#auth-form .auth-submit'); };
    await page.fill('#a-first', 'Faisal'); await page.fill('#a-last', 'Babalghoum'); await page.click('#sgn-male'); await next();
    await page.fill('#a-email', 'faisal@example.com'); await page.fill('#a-phone', '0508566560'); await page.fill('#a-pwd', 'Zq8xTselah'); await next();
    await page.fill('#a-height', '175');
    await page.fill('#su-em-name', 'Sara Ahmed'); await page.fill('#su-em-phone', '511122233'); await page.selectOption('#su-em-rel', 'sibling');
    await page.click('#su-ack-box'); await next();
    await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
    return sent;
  }
  test('its one word goes with the new account, and nothing else about the visitor', async ({ page }) => {
    const sent = await signUp(page, '/?from=gymposter');
    await expect.poll(() => sent.length).toBe(1);
    expect(Object.keys(sent[0]).sort()).toEqual(['p_id', 'p_link', 'p_token']);
    expect(sent[0].p_link).toBe('gymposter');
  });
  test('without a link nothing is sent', async ({ page }) => {
    let consents = 0;
    page.on('request', (r) => { if (r.url().includes('/rpc/customer_consents')) consents++; });
    const sent = await signUp(page, '/');
    await expect.poll(() => consents).toBeGreaterThan(0); // the link's word would have gone with it
    expect(sent).toHaveLength(0);
  });
});
