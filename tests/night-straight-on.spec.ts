import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The first booking steps (the owner's picks 15, 35 and 36, 2026-12-25): a button that names a night goes on to the next question,
// the ride's strip heads every step, and a circuit night's row leads with its date.

type Row = Record<string, unknown>;
const NOW = new Date('2099-01-06T17:30:00+03:00'); // a Tuesday
const jcc = (id: string, day: string, o: Row = {}) => ({ id, session_date: id.slice(0, 10), day, status: 'open', capacity: 12, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":12}', ...o });
const A = '2099-01-08', B = '2099-01-11';
const nights = [jcc('2099-01-01', 'Thursday', { status: 'closed' }), jcc(A, 'Thursday'), jcc(B, 'Sunday')];
const ME = { id: 'c1', name: 'Spec Rider', email: 'spec@example.com', birth_date: '1990-01-01', nationality: 'Saudi Arabia', gender: 'female', height: 170, type_preference: 'Hybrid' };
const bk = (id: string, sid: string, o: Row = {}) => ({ id, name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_date: sid, session_day: 'Thursday', status: 'done', queue_num: 3, price: 75, height: 160, type_preference: 'Road', registered_at: '2098-12-20T10:00:00Z', ...o });

async function boot(page: Page, o: { rows?: Row[]; sessions?: Row[]; path?: string; member?: boolean } = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: o.sessions || nights, queue_entries: o.rows || [], 'rpc:my_bookings': o.rows || [], 'rpc:community_member': !!o.member });
  await loginCustomer(page, ME);
  await page.goto(o.path || '/?lang=en');
  await waitForSb(page);
}
const at = (page: Page) => page.evaluate('[S.view,S.custTab,S.selSession,S.regStep]');
const book = (page: Page) => page.locator('#osd-hero-go').click();

test.describe('@customer:reserve a named night goes straight on', () => {
  test('a new rider: Book opens the bike step with the night on top, and the phone\'s Back is Home', async ({ page }) => {
    await boot(page);
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    await expect(page.locator('#tab-register .rstp b').filter({ visible: true })).toHaveText('Open Sports Day');
    await expect(page.locator('#tab-register .rstp-w').filter({ visible: true })).toContainText('Thu 8 Jan');
    await expect(page.locator('#tab-register .rstp-w').filter({ visible: true })).toContainText('9 PM');
    await expect(page.locator('#tab-register .rstp-p').filter({ visible: true })).toHaveText('2 of 3');
    await expect(page.locator('#reg-h')).not.toBeEmpty(); // the step's title, for a screen reader
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });

  test('the strip\'s Change opens the dates', async ({ page }) => {
    await boot(page);
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    await page.locator('#tab-register .rstp-c').filter({ visible: true }).click();
    await expect(page.locator('#tab-register button.sess-card')).toHaveCount(2);
    await expect(page.locator('#tab-register .rstp-c')).toHaveCount(0);
  });

  test('a rider whose last circuit booking was for one: the last step, with that bike and the account\'s height; Back is the dates and Continue returns', async ({ page }) => {
    await boot(page, { rows: [bk('q0', '2098-12-25', { type_preference: 'Mountain' }), bk('q1', '2099-01-01')] });
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 3]);
    expect(await page.evaluate('[S.regQty,S.regBikeTypes[0],S.regBikeHeights[0]]')).toEqual([1, 'Road', '170']);
    await expect(page.locator('#reg-waiver-cb')).not.toBeChecked();
    await expect(page.locator('#reg-book')).toBeDisabled();
    await page.locator('#tab-register .mm-reg-foot').getByRole('button', { name: 'Back' }).click();
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 1]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 3]);
    await page.locator('.cu-rv-sec-chg .cu-rv-chg').click(); // Change beside the riders: the bike step, whose review then goes back to it
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    await page.getByRole('button', { name: 'Review booking' }).click();
    await page.locator('#tab-register .mm-reg-foot').getByRole('button', { name: 'Back' }).click();
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
  });

  for (const [why, sess, row] of [
    ['closed that night', { closed_types: ['Road'] }, {}],
    ['a waitlist night', { status: 'full' }, {}],
    ['given as Any', {}, { type_preference: 'Any' }],
    ['booked for somebody else', {}, { name: 'Little One' }],
  ] as [string, Row, Row][]) test(`the last bike ${why}: the bike step`, async ({ page }) => {
    await boot(page, { rows: [bk('q1', '2099-01-01', row)], sessions: [nights[0], jcc(A, 'Thursday', sess), jcc(B, 'Sunday')], path: `/?lang=en&ev=jcc&session=${A}` });
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
  });

  test('the filled-in bike is closed while the last step is open: the bike step asks again, the height kept', async ({ page }) => {
    await boot(page, { rows: [bk('q1', '2099-01-01')] });
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 3]);
    await page.evaluate('S.regBikeTypes=[undefined];renderRegister()'); // what a repaint does to a type no longer offered
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    expect(await page.evaluate('[S.regBikeHeights[0],S.regReturn]')).toEqual(['170', null]);
  });

  test('the way back to the last step ends with the sign-out and with another choice of ride', async ({ page }) => {
    await boot(page, { rows: [bk('q1', '2099-01-01')] });
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 3]);
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
    await page.evaluate("selectEvent('jcc')");
    await expect.poll(() => at(page).then((x) => (x as unknown[])[3])).toBe(1);
    expect(await page.evaluate('S.regReturn')).toBeNull();
    await page.evaluate("S.regReturn='x';doLogout()");
    await expect.poll(() => page.evaluate('S.regReturn')).toBeNull();
  });

  test('a group finds its riders filled in on the bike step', async ({ page }) => {
    await boot(page, { rows: [bk('q1', '2099-01-01', { queue_num: 4 }), bk('q2', '2099-01-01', { name: 'Friend One', height: 180, type_preference: 'Hybrid', queue_num: 5 })] });
    await book(page);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    expect(await page.evaluate('[S.regQty,S.regRiderNames.join(),S.regBikeTypes.join(),S.regBikeHeights.join()]')).toEqual([2, 'Spec Rider,Friend One', 'Road,Hybrid', '170,180']);
  });

  test('a night the rider already holds stays on the list, and a link to an event alone opens its dates', async ({ page }) => {
    await boot(page, { rows: [bk('q1', B, { status: 'waiting' })], path: `/?lang=en&ev=jcc&session=${B}` });
    await expect.poll(() => at(page)).toEqual(['customer', 'register', B, 1]);
    await page.evaluate(`goLanding();selectEvent('jcc')`);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', null, 1]);
  });

  test('two taps on Book are one, and Arabic reads the same way', async ({ page }) => {
    await boot(page, { path: '/?lang=ar', rows: [bk('q1', '2099-01-01')] });
    await page.evaluate(`document.getElementById('osd-hero-go').click();document.getElementById('osd-hero-go').click()`);
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 3]);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#tab-register .rstp b').filter({ visible: true })).toHaveText('يوم الرياضة المفتوح');
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });

  test('Choose this date in a date\'s Details goes on, and Back returns to the list; a bike the rider changed stays theirs', async ({ page }) => {
    await boot(page, { rows: [bk('q1', '2099-01-01')] });
    await page.evaluate(`selectEvent('jcc')`);
    await page.waitForFunction(`S.custTab==='register'&&S.view==='customer'`);
    await page.evaluate(`S.regBikeTypes=['Mountain']`);
    await page.locator('#tab-register .sess-about').first().click();
    await page.getByRole('button', { name: 'Choose this date' }).click();
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 2]);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Mountain');
    await page.goBack();
    await expect.poll(() => at(page)).toEqual(['customer', 'register', A, 1]);
  });
});

test.describe('@customer:reserve the circuit\'s nights', () => {
  test('each row leads with its date tile, two sessions of a date share one, and the row is named by it', async ({ page }) => {
    await boot(page, { sessions: [jcc('2099-01-07', 'Wednesday'), jcc(A + '-a', 'Thursday', { bike_slots: '{"_time":"18:00 - 20:00","_total":12}' }), jcc(A + '-b', 'Thursday')] });
    await page.evaluate(`selectEvent('jcc')`);
    const tile = page.locator('#tab-register .sess-dt');
    await expect(tile).toHaveCount(2);
    await expect(tile.first()).toHaveText('Wed7Jan');
    await expect(page.locator('#tab-register .sess-nt').first().locator('button.sess-card')).toContainText('Tomorrow');
    await expect(page.locator('#tab-register .sess-nt-m button.sess-card')).toHaveCount(2);
    await expect(page.getByRole('radio', { name: /Thursday.*8 Jan.*6 PM/ })).toHaveCount(1);
    const box = await page.locator('#tab-register button.sess-card').first().boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('the month: one kind fills its days, several kinds show their icons, three one and a plus', async ({ page }) => {
    const c = (id: string, k: string) => jcc(id, 'Saturday', { event_kind: 'community', ride_kind: k, open_to_all: true, needs_approval: false });
    await boot(page, { member: true, sessions: [jcc(A, 'Thursday'), jcc(B, 'Sunday'), c('2099-01-10-a', 'saturday'), c('2099-01-10-b', 'swim'), c('2099-01-10-c', 'yoga'), c('2099-01-14-a', 'swim')] });
    await page.evaluate(`selectEvent('jcc').then(()=>_rcView('cal'))`);
    await expect(page.locator('#tab-register .rc-day.one')).toHaveCount(2);
    await expect(page.locator('#tab-register .rc-marks')).toHaveCount(0);
    await page.evaluate(`selectEvent('community').then(()=>_rcView('cal'))`);
    await expect(page.locator('[id="rc-d-2099-01-10"] .rc-marks')).toHaveText('+');
    await expect(page.locator('[id="rc-d-2099-01-10"] .rc-marks svg')).toHaveCount(1);
    await expect(page.locator('[id="rc-d-2099-01-14"] .rc-marks svg')).toHaveCount(1);
  });
});
