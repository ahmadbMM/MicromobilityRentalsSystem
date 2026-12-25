import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';

// Staff editing (2026-12-26): a form never saves over another desk's change, a handover note stays open until it is marked
// done, a person on two rides at once is said before they are put there, the change record names the booking's session and
// bike type, and Ctrl+Enter saves the open form. Invented people only; the clock is fixed on the night.

const DAY = '2099-05-05', PREV = '2099-05-04';
const NOW = new Date(`${DAY}T20:00:00+03:00`);
const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const sess = (id: string, o: Record<string, unknown> = {}) => ({ id, day: 'Tuesday', session_date: id.slice(0, 10), capacity: 12, status: 'open', created_at: 1,
  bike_slots: JSON.stringify({ Road: 4, _time: '20:00 - 23:00' }), ...o });
const SARA = '5a5a0000-0000-4000-8000-000000000001';
const cust = { id: 'cust-a', name: 'Amal Road', phone: '+966500000011', email: 'amal@example.test', city: 'Jeddah', created_at: '2026-01-01T00:00:00Z' };

async function boot(page: Page, extra: Record<string, unknown> = {}, lang = '') {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [sess(DAY)], queue_entries: [], bikes: [], customers: [cust], ...extra });
  await stubRealtime(page);
  await unlockStaff(page);
  if (lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
}
async function go(page: Page, tab: string) {
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded&&S.view==='staff'`);
  await page.evaluate(`setStaffTab('${tab}')`);
}
const patches = (page: Page, table: string) => {
  const got: Record<string, unknown>[] = [];
  page.on('request', (r: Request) => { if (r.method() === 'PATCH' && r.url().includes(`/rest/v1/${table}?`)) got.push(r.postDataJSON()); });
  return got;
};
// the row as another desk has it since: every read of one row by its id
const changed = (page: Page, table: string, row: () => Record<string, unknown>) => page.route(new RegExp(`/rest/v1/${table}\\?.*id=(eq|in)\\.`), (r) =>
  r.request().method() === 'GET' ? r.fulfill({ status: 200, headers: head, body: JSON.stringify([row()]) }) : r.fallback());

test.describe('@staff:sessions a form another desk has changed', () => {
  for (const lang of ['', 'ar']) test(`the session form asks instead of saving over it, and Show the latest opens the new row${lang ? ' (Arabic)' : ''}`, async ({ page }) => {
    await boot(page, {}, lang);
    const sent = patches(page, 'sessions');
    await go(page, 'sessions');
    let now = sess(DAY);
    await changed(page, 'sessions', () => now);
    await page.evaluate(`startEditSession('${DAY}')`);
    await expect(page.locator('#sess-edit-form')).toBeVisible();
    now = sess(DAY, { bike_slots: JSON.stringify({ Road: 4, _time: '19:00 - 22:00' }) });
    await page.evaluate(`void saveSessionEdit()`);
    const ask = page.locator('#confirm-modal .confirm-box');
    await expect(ask).toBeVisible();
    await expect(ask).toContainText(lang ? 'أحدث' : 'latest');
    expect(sent).toHaveLength(0);
    await ask.locator('.btn-primary').click();
    await expect(page.locator('#es-start')).toHaveValue('19:00');
    expect(sent).toHaveLength(0);
  });

  test('nobody changed it: it saves with no question', async ({ page }) => {
    await boot(page);
    const sent = patches(page, 'sessions');
    await go(page, 'sessions');
    await changed(page, 'sessions', () => sess(DAY));
    await page.evaluate(`startEditSession('${DAY}')`);
    await page.locator('#es-end').fill('22:30');
    await page.keyboard.press('Control+Enter'); // the form's own save, from the keyboard
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
  });

  test('the account form asks too; a change it does not write asks nothing', async ({ page }) => {
    await boot(page);
    const sent = patches(page, 'customers');
    await go(page, 'community');
    let now: Record<string, unknown> = { ...cust };
    await changed(page, 'customers', () => now);
    await page.evaluate(`showEditCustomerModal('cust-a')`);
    await expect(page.locator('#new-acct-modal [role="dialog"]')).toBeVisible();
    const st = `_staleAsk('customers','cust-a',S._cf.was,CF_STALE,'id,'+CF_STALE.join(','))`;
    now = { ...cust, last_login: '2099-05-05T10:00:00Z' };
    expect(await page.evaluate(st)).toBe(false);
    now = { ...cust, city: 'Riyadh' };
    const p = page.evaluate(st);
    await expect(page.locator('#confirm-modal .confirm-box')).toBeVisible();
    await page.locator('#confirm-modal .btn-secondary, #confirm-modal .btn-muted').first().click();
    expect(await p).toBe('stay');
    expect(sent).toHaveLength(0);
  });
});

test.describe('@staff:bookings handover notes', () => {
  const note = (o: Record<string, unknown>) => ({ id: 1, session_id: PREV, body: 'Locker 4 jammed', author_id: 'u-sara', author_name: 'Sara', created_at: `${PREV}T19:00:00Z`, edited_at: null, ...o });
  const night = { sessions: [sess(DAY), sess(PREV, { status: 'closed' })] };
  async function notes(page: Page, held: Record<string, unknown>[], hasDone = true) {
    const sent: Record<string, unknown>[] = [];
    await page.route(/\/rest\/v1\/session_notes/, async (r) => {
      const m = r.request().method(), u = decodeURIComponent(r.request().url());
      if (!hasDone && /done_at/.test(u)) return r.fulfill({ status: 400, headers: head, body: JSON.stringify({ code: '42703', message: 'column session_notes.done_at does not exist' }) });
      if (m === 'PATCH') { const b = r.request().postDataJSON(); sent.push(b); const x = held.find((y) => u.includes('id=eq.' + y.id))!; Object.assign(x, b, { done_by: b.done_at ? 'Spec Staff' : null }); return r.fulfill({ status: 200, headers: head, body: JSON.stringify([x]) }); }
      if (m !== 'GET') return r.fallback();
      const sid = u.match(/session_id=in\.\(([^)]*)\)/)?.[1];
      const l = held.filter((x) => (!sid || sid.includes(String(x.session_id))) && (!/done_at=is\.null/.test(u) || !x.done_at));
      return r.fulfill({ status: 200, headers: { ...head, 'content-range': `0-${l.length}/${l.length}` }, body: JSON.stringify(l) });
    });
    return sent;
  }

  test('an open note of an earlier night is on tonight\'s list until someone marks it done', async ({ page }) => {
    await boot(page, night);
    const sent = await notes(page, [note({ done_at: null, done_by: null })]);
    await go(page, 'queue');
    await page.evaluate(`setSfSession('${DAY}')`);
    const chip = page.locator('#q-live-count .snt-chip');
    await expect(chip).toHaveText(/Notes \(1\)/);
    await chip.click();
    const sheet = page.locator('#desk-sheet [role="dialog"]');
    await expect(sheet).toContainText('Still open');
    await expect(sheet.locator('.snt-over')).toContainText('Locker 4 jammed');
    await sheet.locator('.snt-over .snt-done').click();
    await expect(sheet.locator('.snt-over')).toHaveCount(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].done_at).toBeTruthy();
    await expect(chip).toHaveText(/Notes$/);
  });

  test('on a database without the column the notes work as before, with no Done button', async ({ page }) => {
    await boot(page, night);
    await notes(page, [note({ session_id: DAY, created_at: `${DAY}T14:00:00Z` })], false);
    await go(page, 'queue');
    await page.evaluate(`setSfSession('${DAY}')`);
    await page.locator('#q-live-count .snt-chip').click();
    const sheet = page.locator('#desk-sheet [role="dialog"]');
    await expect(sheet.locator('.snt-item')).toHaveCount(1);
    await expect(sheet.locator('.snt-done')).toHaveCount(0);
  });
});

test.describe('@staff:bookings the crew and the change record', () => {
  test('a person on another ride at the same time is said before they are added', async ({ page }) => {
    const two = `${DAY}-pt`;
    await boot(page, { sessions: [sess(DAY), sess(two, { event_kind: 'community', ride_kind: 'petromin', bike_slots: JSON.stringify({ Road: 4, _time: '21:00 - 23:00' }) })],
      session_crew: [{ id: 'cr-1', session_id: two, staff_user_id: SARA, name: 'Sara Desk', role: 'desk', created_at: `${DAY}T14:00:00Z` }] });
    await go(page, 'queue');
    await page.evaluate(`setSfSession('${DAY}')`);
    await page.waitForFunction(`typeof _crwClash==='function'&&typeof _crwLoad==='function'`);
    await page.evaluate(`_crwLoad(['${DAY}','${two}'])`);
    await expect.poll(() => page.evaluate(`_crwClash('${DAY}','${SARA}').map(x=>x.id)`)).toEqual([two]);
    expect(await page.evaluate(`_crwClash('${DAY}','someone-else').length`)).toBe(0);
    const p = page.evaluate(`_crwClashOk('${DAY}','${SARA}','Sara Desk')`);
    await expect(page.locator('#confirm-modal')).toContainText('Sara Desk');
    await page.locator('#confirm-modal .btn-secondary, #confirm-modal .btn-muted').first().click();
    expect(await p).toBe(false);
  });

  test('Changes names the session a booking moved to, and its bike type', async ({ page }) => {
    await boot(page, { sessions: [sess(DAY), sess(PREV)] });
    await go(page, 'logs');
    await page.waitForFunction(`typeof _auVal==='function'`);
    const said = await page.evaluate(`[_auVal('queue_entries','session_id','${DAY}'),_auVal('queue_entries','type_preference','Hybrid'),_auField('session_id')]`) as string[];
    expect(said[0]).toContain('5 May');
    expect(said[1]).toBe('Hybrid');
    expect(said[2]).not.toMatch(/session_id/);
  });

  test('another device with the form open shows on it', async ({ page }) => {
    await boot(page);
    await go(page, 'sessions');
    await page.evaluate(`startEditSession('${DAY}')`);
    await expect(page.locator('#sess-edit-form .ed-pres')).toHaveAttribute('data-p', `s:${DAY}`);
    await page.evaluate(`window.__who=_n6bPresWho;_n6bPresWho=id=>id==='s:${DAY}'?['Sara']:[]`);
    await expect.poll(() => page.evaluate(`_n6bPresChip('s:${DAY}')`)).toContain('Sara');
  });
});
