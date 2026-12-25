import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';
import { appSrc } from './helpers/app-src';

// Help when I arrive (card 64, 2026-12-25; migration 20261227200000): under Account > Riding a rider ticks the help they need
// and says yes to our keeping it; staff see the mark on the account holder's own booking ahead, and a tap lists the ticks. It is
// health information: nothing of it in an address, on the device, in a count, a filter, a report or on paper.

const ALL = ['bike', 'walk', 'hear', 'with'];
type Sent = { fn: string; body: Record<string, unknown>; url: string };
async function rider(page: Page, first: Record<string, unknown>, o: { set?: (b: Record<string, unknown>) => unknown; lang?: string; w?: number } = {}) {
  await page.setViewportSize({ width: o.w || 390, height: 844 });
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
  const sent: Sent[] = [];
  let now = first;
  await page.route(/\/rest\/v1\/rpc\/customer_help(_set)?(\?|$)/, async (r) => {
    const fn = r.request().url().includes('customer_help_set') ? 'set' : 'get', body = r.request().postDataJSON() as Record<string, unknown>;
    sent.push({ fn, body, url: r.request().url() });
    if (fn === 'get') return r.fulfill({ status: now.__404 ? 404 : 200, json: now.__404 ? { code: 'PGRST202', message: 'Could not find the function public.customer_help in the schema cache' } : now });
    const a = o.set ? o.set(body) : { ok: true, kinds: body.p_kinds };
    if (a === 'abort') return r.abort();
    if ((a as { ok?: boolean }).ok) now = { ...now, kinds: body.p_kinds };
    if ((a as { on?: string[] }).on) now = { ...now, on: (a as { on: string[] }).on };
    return r.fulfill({ json: a });
  });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175, gender: 'female' });
  await page.goto('/account/riding?lang=' + (o.lang || 'en'));
  await waitForSb(page);
  return sent;
}
const row = (p: Page) => p.locator('#acc-har-btn'), pop = (p: Page) => p.locator('.har-pop');

test.describe('@customer:account help when I arrive', () => {
  test('ticks are kept only with the yes, told once, and cleared with one tap', async ({ page }) => {
    const sent = await rider(page, { ok: true, kinds: [], on: ALL });
    await expect(row(page)).toContainText('Help when I arrive');
    await expect(row(page).locator('.acc-row-v')).toHaveText('');
    await row(page).click();
    await expect(pop(page).locator('.har-ks input')).toHaveCount(4);
    await expect(pop(page).locator('input:checked')).toHaveCount(0); // the yes is never ticked for them
    await expect(pop(page)).toContainText('For Spec Rider only');
    await expect(pop(page).locator('#har-clear')).toHaveCount(0);
    expect(await pop(page).locator('.har-wa').getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d+$/); // no health words in a message
    await page.getByLabel('Help getting on the bike').check();
    await page.getByLabel('I do not hear well, please write').check();
    await page.locator('#har-save').click();
    await expect(page.locator('#har-err')).toHaveText('Tick “Yes” to save.');
    await expect(page.locator('#har-yes')).toBeFocused();
    expect(sent.filter((x) => x.fn === 'set')).toHaveLength(0);
    await page.locator('#har-yes').check();
    await page.evaluate(`_harSave(false);_harSave(false)`); // a second tap
    await expect(pop(page)).toHaveCount(0);
    await expect(row(page).locator('.acc-row-v')).toHaveText('On');
    const set = sent.filter((x) => x.fn === 'set');
    expect(set).toHaveLength(1);
    expect(set[0].body).toEqual({ p_id: 'c1', p_token: 'tok-spec', p_kinds: ['bike', 'hear'], p_yes: true });
    expect(set[0].url).not.toContain('hear');
    expect(page.url()).not.toMatch(/hear|help|arriv/);
    expect(await page.evaluate(`JSON.stringify(localStorage)+JSON.stringify(sessionStorage)`)).not.toMatch(/"hear"|\\"hear\\"|please write/);
    // again: the ticks are there, the yes is asked anew; Remove needs no yes
    await row(page).click();
    await expect(page.locator('#har-k-hear')).toBeChecked();
    await expect(page.locator('#har-yes')).not.toBeChecked();
    await page.locator('#har-clear').click();
    await expect(pop(page)).toHaveCount(0);
    await expect(row(page).locator('.acc-row-v')).toHaveText('');
    expect(sent.filter((x) => x.fn === 'set')[1].body).toMatchObject({ p_kinds: [], p_yes: false });
  });

  test('no signal and a kind switched off meanwhile are said, and the ticks stay', async ({ page }) => {
    let n = 0;
    await rider(page, { ok: true, kinds: [], on: ALL }, { set: () => (++n === 1 ? 'abort' : { ok: false, error: 'gone', on: ['bike'] }) });
    await row(page).click();
    await page.locator('#har-k-bike').check();
    await page.locator('#har-k-walk').check();
    await page.locator('#har-yes').check();
    await page.locator('#har-save').click();
    await expect(page.locator('#har-err')).not.toBeEmpty();
    await expect(page.locator('#har-k-walk')).toBeChecked();
    await expect(page.locator('#har-save')).toBeEnabled();
    await expect(row(page).locator('.acc-row-v')).toHaveText('');
    await page.locator('#har-save').click();
    await expect(page.locator('#har-err')).toHaveText('That help is no longer offered here. WhatsApp us about it.');
    await expect(pop(page).locator('.har-ks input')).toHaveCount(1);
    await expect(page.locator('#har-k-bike')).toBeChecked();
  });

  test('a kind switched off is not offered, except to a rider who has it; none offered, no row', async ({ page }) => {
    await rider(page, { ok: true, kinds: ['walk'], on: ['bike'] });
    await row(page).click();
    await expect(pop(page).locator('.har-ks input')).toHaveCount(2);
    await expect(page.locator('#har-k-walk')).toBeChecked();
    await page.evaluate(`closeConfirm();S._har=null`);
    await page.route(/\/rpc\/customer_help(\?|$)/, (r) => r.fulfill({ json: { ok: true, kinds: [], on: [] } }));
    await page.evaluate(`_harRow()`);
    await expect(row(page)).toHaveCount(0);
  });

  test('a database without it shows no row; signing out leaves nothing behind', async ({ page }) => {
    await rider(page, { __404: true });
    await expect.poll(() => page.evaluate(`!!(S._har&&S._har.gone)`)).toBe(true);
    await expect(row(page)).toHaveCount(0);
    await page.evaluate(`S._har={id:'c1',at:Date.now(),kinds:['walk'],on:${JSON.stringify(ALL)}};_harRow()`);
    await row(page).click();
    await expect(pop(page)).toBeVisible();
    await page.evaluate(`doLogout(true)`);
    await expect(pop(page)).toHaveCount(0);
    expect(await page.evaluate(`S._har`)).toBeNull();
  });

  test('Arabic: right to left, its own words', async ({ page }) => {
    await rider(page, { ok: true, kinds: ['bike'], on: ALL }, { lang: 'ar', w: 320 });
    await expect(row(page)).toContainText('المساعدة عند وصولي');
    await row(page).click();
    await expect(pop(page)).toContainText('سمعي ضعيف، يُرجى الكتابة لي');
    expect(await page.evaluate(`document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.har-pop .har-t,.har-pop button,.har-pop a')].every(x=>x.getBoundingClientRect().height>=44)`)).toBe(true);
  });
});

const D = '2099-03-01';
const sessions = [{ id: D, day: 'Sunday', session_date: D, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' }];
const TAGS = [{ id: 'tag_special_needs', slug: 'special_needs', name: 'Special needs', color: '#e8590c', description: 'Ready before they arrive', locked: true, auto_grant: false }];
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 170, created_at: '2026-01-01T00:00:00Z' });
const q = (n: number, cid: string, name: string, x: Record<string, unknown> = {}) => ({ id: 'q' + n, session_id: D, session_day: 'Sunday', session_date: D, queue_num: n, name, customer_id: cid, phone: '', email: '', type_preference: 'Road', size: 'M', height: 170, status: 'waiting', paid: false, price: 75, registered_at: '2026-10-20T10:00:00Z', waiver_at: '2026-10-20T10:00:00Z', ...x });
const customers = [cust('c1', 'Amal Holder'), cust('c2', 'Badr Tagged'), cust('c3', 'Dana Both'), cust('c4', 'Eid Other')];
const queue_entries = [q(1, 'c1', 'Friend Rider'), q(2, 'c1', 'Amal Holder'), q(3, 'c2', 'Badr Tagged'), q(4, 'c3', 'Dana Both'), q(5, 'c4', 'Eid Other', { status: 'done' })];
const marks = [{ id: 'c1', kinds: ['bike', 'hear'], own: ['q2'] }, { id: 'c3', kinds: ['with'], own: [] }, { id: 'c4', kinds: ['walk'], own: [] }];
async function desk(page: Page, fx: Record<string, unknown> = {}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await stubSupabase(page, { sessions, queue_entries, bikes: [], tags: TAGS, customers, staff_options: [], 'rpc:staff_help_marks': marks,
    customer_tags: [{ customer_id: 'c2', tag_id: 'tag_special_needs', added_by: 'staff', added_at: 1 }, { customer_id: 'c3', tag_id: 'tag_special_needs', added_by: 'staff', added_at: 1 }], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
  await page.evaluate(`S._staffAuthed=true;setStaffTab('queue');S.queueView='bookings';S.sfSession='${D}';S.sfShowFinished=true;S.qExp=true;renderStaffQueue()`);
}
const ids = (p: Page) => p.evaluate(`getQueue().filter(e=>_snChip(e)).map(e=>e.id).sort()`);

test.describe('@staff:queue help on arrival', () => {
  test('the mark sits on the account holder\'s own booking, and a tap lists the ticks and whose they are', async ({ page }) => {
    await desk(page);
    await expect.poll(() => ids(page)).toEqual(['q2', 'q3', 'q4']); // not the friend, not a ride that is over
    await page.evaluate(`_tagInfo('tag_special_needs',null,'c1')`);
    const box = page.locator('.tag-info');
    await expect(box.locator('#dlgt-taginfo')).toHaveText('Help on arrival');
    await expect(box.locator('.har-l li')).toHaveText(['Help getting on the bike', 'Does not hear well: write it down']);
    await expect(box).toContainText('Ticked in Amal Holder’s own account');
    await expect(box).not.toContainText('Special needs');
    await page.keyboard.press('Escape');
    // staff's own tag beside the rider's ticks: both said, the tag first
    await page.evaluate(`_tagInfo('tag_special_needs',null,'c3')`);
    await expect(box.locator('#dlgt-taginfo')).toHaveText('Special needs');
    await expect(box).toContainText('Ready before they arrive');
    await expect(box.locator('.har-l li')).toHaveText(['Comes with someone who helps']);
    await page.keyboard.press('Escape');
    // the ticks cleared: staff's tag stays, the other mark goes
    await page.evaluate(`S._harMk=new Map()`);
    expect(await ids(page)).toEqual(['q3', 'q4']);
  });

  test('no count, filter, bell line, report or printed sheet knows of the ticks', async ({ page }) => {
    await desk(page);
    await expect.poll(() => page.evaluate(`!!S._harMk&&S._harMk.size`)).toBe(3);
    expect(await page.evaluate(`getQueue().filter(_snOf).map(e=>e.id)`)).toEqual(['q3', 'q4']);
    expect(await page.evaluate(`getQueue().filter(e=>_snChip(e,1)).map(e=>e.id)`)).toEqual(['q3', 'q4']);
    expect(await page.evaluate(`_snBellRows().map(e=>e.id).sort()`)).toEqual(['q3', 'q4']);
    const src = appSrc();
    for (const f of ['printDaySheet', '_n6rPrintLead', 'printCommunityRoster', 'printSessionReport']) {
      const i = src.indexOf(`function ${f}(`), at = src.indexOf('_snChip(', i);
      expect(src.slice(at, at + 12), f).toBe('_snChip(e,1)');
    }
    expect(await page.evaluate(`JSON.stringify(localStorage)`)).not.toContain('"hear"');
    await page.evaluate(`S.view='staff'`);
  });

  test('without names: the party\'s first rider when no booking is known as theirs, and no name is made up', async ({ page }) => {
    await desk(page, { 'rpc:staff_help_marks': [{ id: 'c1', kinds: ['bike'], own: [] }], customer_tags: [] });
    await expect.poll(() => ids(page)).toEqual(['q2']); // matched here by the account's name
    await page.evaluate(`S.customers=S.customers.map(c=>({...c,name:undefined}))`);
    expect(await ids(page)).toEqual(['q1']);
    await page.evaluate(`_tagInfo('tag_special_needs',null,'c1')`);
    await expect(page.locator('.tag-info')).toContainText('For the account holder');
  });

  test('Settings: all four on at first; one switched off is saved as the list of the others', async ({ page }) => {
    await desk(page, { 'rpc:staff_set_biz': { help_kinds: ['bike', 'walk', 'hear'] } });
    const sent: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_set_biz')) sent.push(r.postDataJSON()); });
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    const card = page.locator('[data-biz-card="arrive"]');
    await expect(card.locator('input:checked')).toHaveCount(4);
    await card.getByLabel('Comes with someone who helps').uncheck();
    await card.locator('#biz-save-arrive').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_patch: { help_kinds: ['bike', 'walk', 'hear'] } });
    await expect(card.locator('input:checked')).toHaveCount(3);
  });
});

test('the migration keeps the table shut and asks for the yes', () => {
  const sql = readFileSync('supabase/migrations/20261227200000_xp25_help.sql', 'utf8');
  expect(sql).toContain('revoke all on table public.customer_help from public, anon, authenticated;');
  expect(sql).toContain("if p_yes is not true then return jsonb_build_object('ok', false, 'error', 'bad'); end if;");
  expect(sql).toMatch(/_staff_mod\('queue', false\) or _staff_is_bikecrew\(\)/);
  const checks = readFileSync('supabase/checks/security-attributes.sql', 'utf8');
  for (const f of ['customer_help', 'customer_help_set', 'staff_help_marks']) expect(checks).toContain(`('${f}', true,`);
});
