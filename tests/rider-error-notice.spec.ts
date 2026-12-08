import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// A rider's problem is shown one of two ways (UX round, 2026-12-08: "booking errors should stay on the step until fixed",
// "two error patterns instead of six"): at the field (_fieldErr, _groupErr, tied to it by aria-invalid and
// aria-describedby), or in the one notice block (_errNote, role=alert) that stays where the rider is, with Retry when
// trying again can help. No bottom toast that leaves after 7 seconds. Staff screens keep their toast. All Supabase
// traffic is stubbed; invented riders only.

const DAY = '2099-05-05';
const NOW = new Date(`${DAY}T18:00:00+03:00`);
const SID = 'n-err';
const sessions = [{ id: SID, day: 'Tuesday', session_date: DAY, capacity: 20, spots: 20, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20 }) }];
const note = (page: Page) => page.locator('#err-note');
const book = (page: Page) => page.locator('#tab-register .mm-reg-foot .btn-primary');
const atReview = `S.selEvent='jcc';goCustomer('register');S.selSession='${SID}';S.regQty=1;S.regBikeHeights=['175'];S.regBikeTypes=['Road'];S.regRiderNames=['Spec Rider'];S.waiverOk=true;S.regStep=3;renderRegister()`;

async function rider(page: Page, fx: Fixtures = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [], ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
}

test.describe('a rider\'s problems: at the field, or in the one notice that stays', () => {
  test('a booking the server refuses is said on the review step and stays there, not in a toast', async ({ page }) => {
    await rider(page, { 'rpc:customer_create_booking': { __rpcError: { status: 400, code: 'P0001', message: 'SESSION_CLOSED' } } });
    await page.evaluate(atReview);
    await book(page).click();
    await expect(note(page)).toHaveText(await page.evaluate(`t('errSessionClosed')`));
    await expect(note(page)).toHaveAttribute('role', 'alert');
    await expect(note(page).locator('button')).toHaveCount(0);               // trying again cannot help: no Retry
    await expect(page.locator('.toast.error')).toHaveCount(0);
    expect(await page.evaluate(`!!document.querySelector('#tab-register #err-note + .mm-reg-foot')`)).toBe(true); // on the step, above its buttons
    await page.evaluate('renderRegister()');                                  // a repaint of the step keeps it
    await expect(note(page)).toBeVisible();
    await page.clock.runFor(8000);                                            // and so does time
    await expect(note(page)).toBeVisible();
    await page.locator('#tab-register .mm-reg-foot .btn-secondary').click();  // Back: the rider acts, it goes
    await expect(note(page)).toHaveCount(0);
  });

  test('a booking that could not be sent offers Retry, which books again', async ({ page }) => {
    await rider(page, { 'rpc:customer_create_booking': { __rpcError: { status: 500, code: 'XX000', message: 'boom' } } });
    let sent = 0;
    page.on('request', (r) => { if (r.url().includes('/rpc/customer_create_booking')) sent++; });
    await page.evaluate(atReview);
    await book(page).click();
    await expect(note(page).locator('button')).toHaveText(await page.evaluate(`t('retryBtn')`));
    await expect(page.locator('.toast.error')).toHaveCount(0);
    const first = sent;
    expect(first).toBeGreaterThan(0);
    await note(page).locator('button').click();
    await expect.poll(() => sent).toBeGreaterThan(first);
    await expect(note(page)).toBeVisible();                                   // refused again: said again
  });

  test('a bike type left unpicked is said at its buttons, tied to them for a screen reader', async ({ page }) => {
    await rider(page);
    await page.evaluate(`S.selEvent='jcc';goCustomer('register');S.selSession='${SID}';S.regQty=1;S.regBikeHeights=['175'];S.regBikeTypes=[];S.regStep=2;renderRegister()`);
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    const wrap = page.locator('#reg-type-wrap-0');
    await expect(wrap.locator('[data-group-err]')).toHaveText(await page.evaluate(`t('errSelectTypeGeneric')`));
    await expect(wrap).toHaveAttribute('aria-invalid', 'true');
    expect(await page.evaluate(`(()=>{const w=document.getElementById('reg-type-wrap-0'),e=w.querySelector('[data-group-err]');return !!e.id&&w.getAttribute('aria-describedby')===e.id;})()`)).toBe(true);
    await expect(page.locator('.toast.error')).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect(await page.evaluate('S.regStep')).toBe(2);
  });

  test('on My Bookings the notice sits at the top of the page and leaves at the rider\'s next tap', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setCustTab('myrides')`);
    await page.evaluate(`cancelBooking('no-such-booking')`);
    await expect(note(page)).toHaveText(await page.evaluate(`t('errCancelWaiting')`));
    expect(await page.evaluate(`document.getElementById('err-note').nextElementSibling.id`)).toBe('tab-myrides');
    await expect(page.locator('.toast.error')).toHaveCount(0);
    await page.evaluate(`(()=>{const b=document.createElement('button');b.setAttribute('data-on-click','["_srSay",""]');document.body.append(b);b.click();b.remove();})()`);
    await expect(note(page)).toHaveCount(0);
  });

  test('the old bottom error bar is the same notice on a rider\'s screen, with its Retry', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setCustTab('myrides');window.__again=0;errorBar('Could not save',()=>{window.__again++;})`);
    await expect(page.locator('#err-bar-el')).toHaveCount(0);
    await expect(note(page)).toContainText('Could not save');
    await note(page).locator('button').click();
    expect(await page.evaluate('window.__again')).toBe(1);
    await expect(note(page)).toHaveCount(0);
  });

  test('staff screens keep their toast', async ({ page }) => {
    await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await page.waitForFunction(`typeof S!=='undefined'&&S.view==='staff'&&typeof _errNote==='function'`);
    await page.evaluate(`_errNote('Staff problem',1)`);
    await expect(page.locator('.toast.error')).toHaveText('Staff problem');
    await expect(note(page)).toHaveCount(0);
  });
});
