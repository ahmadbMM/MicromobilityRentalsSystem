import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The tapped control answers (UX round, 2026-12-08). The owner's rule keeps every bar off the screen after an
// action, so a staff tap answers where it was made: the button is at work (a ring, a second tap dropped), then
// shows a drawn tick; a refusal is written in the row or the pop-up that caused it, and the toast goes quiet
// (a screen reader still hears it). The helper lives in the click dispatcher and toast(), so the specs below
// drive it with a row and a pop-up of their own, not one section's.

async function open(page: Page) {
  await stubSupabase(page, { sessions: [{ id: 's0', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 }], queue_entries: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await expect(page.locator('body')).toHaveClass(/view-staff/);
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    const toast = w.toast as (m: string, t?: string) => void;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    w._tRuns = 0;
    w._tRowHtml = () =>
      `<table><tbody><tr id="t-row"><td><span class="status-badge">Open</span></td><td>` +
      `<button type="button" id="t-ok" class="btn-sm btn-green" data-on-click='["_tOk"]'>Send</button>` +
      `<button type="button" id="t-bad" class="btn-sm btn-muted" data-on-click='["_tBad"]'>Refuse</button>` +
      `<button type="button" id="t-gone" class="btn-sm btn-muted" data-on-click='["_tGone"]'>Leave</button></td></tr></tbody></table>`;
    w._tOk = async () => { w._tRuns = (w._tRuns as number) + 1; await wait(2500); toast('Sent'); };
    w._tBad = async () => { await wait(60); toast('The server said no', 'error'); };
    w._tGone = async () => { document.getElementById('t-gone')?.remove(); await wait(60); toast('Too late', 'error'); };
    w._tDlg = () => { toast('Enter a name', 'error'); };
    const host = document.createElement('div');
    host.id = 't-host';
    host.innerHTML = (w._tRowHtml as () => string)();
    host.style.cssText = 'position:fixed;top:120px;left:8px;z-index:900;background:#fff;padding:8px';
    document.body.appendChild(host);
  });
}

test('an async action marks its button at work, drops a second tap, then draws a tick and no bar', async ({ page }) => {
  await open(page);
  const btn = page.locator('#t-ok');
  await btn.click();
  await expect(btn).toHaveClass(/act-busy/);
  await expect(btn.locator('.act-ov.act-spin')).toHaveCount(1);
  await expect(page.locator('#t-row')).toHaveClass(/act-pend/); // the row waits, as a Bookings row does
  await btn.click(); // dropped: the handler ran once
  await expect(btn).toHaveClass(/act-done/);
  await expect(btn.locator('.act-ov svg')).toHaveCount(1); // a drawn tick, no text glyph
  expect(await page.evaluate(() => (window as unknown as { _tRuns: number })._tRuns)).toBe(1);
  await expect(page.locator('#t-row')).not.toHaveClass(/act-pend/);
  await expect(page.locator('#toast-container .toast:not(.quiet), #err-bar-el')).toHaveCount(0); // no bar
  await expect(page.locator('#toast-live .toast.quiet').filter({ hasText: 'Sent' })).toHaveCount(1); // still said
  await expect(btn).not.toHaveClass(/act-done/, { timeout: 4000 }); // and the button is itself again
  await expect(btn.locator('.act-ov')).toHaveCount(0);
  await expect(btn).toHaveText('Send');
});

// A double tap lands well inside the 220 ms before the ring is drawn (bug hunt 2026-12-09): the second one is dropped all the same.
test('a fast double tap before the ring shows runs the action once', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const b = document.getElementById('t-ok') as HTMLButtonElement; b.click(); b.click(); });
  expect(await page.evaluate(() => (window as unknown as { _tRuns: number })._tRuns)).toBe(1);
});

test('a refusal is written in the row that caused it, survives a repaint, and draws no bar', async ({ page }) => {
  await open(page);
  await page.locator('#t-bad').click();
  const err = page.locator('#t-row td .act-err');
  await expect(err).toHaveText(/The server said no/);
  await expect(page.locator('#toast-container .toast:not(.quiet)')).toHaveCount(0);
  await expect(page.locator('#toast-container .toast.error.quiet[role="alert"]')).toHaveText('The server said no');
  await expect(page.locator('#t-bad')).not.toHaveClass(/act-done|act-busy/); // a refusal is never ticked
  // the section paints its rows again: the mark is put back on the new row
  await page.evaluate(() => { const w = window as unknown as { _tRowHtml: () => string }; document.getElementById('t-host')!.innerHTML = w._tRowHtml(); });
  await expect(page.locator('#t-row td .act-err')).toHaveText(/The server said no/);
  await expect(page.locator('.act-err')).toHaveCount(1);
});

// Full review 2026-12-22: after a tap's own run nothing ties a message to its action, and the control tapped last was
// taken first: rider A's refusal was written beside rider B's button, tapped meanwhile, and the bar stayed quiet.
test('a refusal that lands while two actions are at work goes on the bar, not beside the other control', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    const toast = w.toast as (m: string, t?: string) => void;
    // the refusal lands only once the other action is at work (a fixed wait was outrun by a slow machine's second click)
    w._tBad = async () => { while (!w._tRuns) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 100)); toast('The server said no', 'error'); };
  });
  await page.locator('#t-bad').click();
  await page.locator('#t-ok').click(); // tapped meanwhile, and still at work when the refusal lands
  await expect(page.locator('#toast-container .toast.error:not(.quiet)')).toContainText('The server said no');
  await expect(page.locator('.act-err')).toHaveCount(0);
});

test('a refusal in a pop-up is written above its buttons, inside the pop-up', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'modal-backdrop';
    d.id = 't-dlg';
    d.innerHTML = `<div class="modal-box" role="dialog" aria-label="Test"><input aria-label="Name"><div id="t-foot" class="modal-actions"><button type="button" id="t-save" class="btn-primary" data-on-click='["_tDlg"]'>Save</button></div></div>`;
    document.body.appendChild(d);
    (document.getElementById('t-foot') as HTMLElement).style.display = 'flex';
  });
  await page.locator('#t-save').click();
  const err = page.locator('#t-dlg .modal-box > .act-err');
  await expect(err).toHaveText(/Enter a name/);
  expect(await err.evaluate((e) => e.nextElementSibling && e.nextElementSibling.id)).toBe('t-foot');
  await expect(page.locator('#toast-container .toast:not(.quiet)')).toHaveCount(0);
  await page.locator('#t-save').click(); // tapped again: one message, not two
  await expect(page.locator('#t-dlg .act-err')).toHaveCount(1);
});

test('a refusal whose control has left the screen keeps the drawn bar', async ({ page }) => {
  await open(page);
  await page.locator('#t-gone').click();
  await expect(page.locator('#toast-container .toast.error:not(.quiet)')).toHaveText('Too late');
  await expect(page.locator('.act-err')).toHaveCount(0);
});

test('a message whose control leaves the screen afterwards goes back on the bar', async ({ page }) => {
  await open(page);
  await page.locator('#t-bad').click();
  await expect(page.locator('#t-row td .act-err')).toHaveText(/The server said no/);
  await page.evaluate(() => document.getElementById('t-host')!.remove()); // the pop-up closes, the section changes
  await expect(page.locator('#toast-container .toast.error:not(.quiet)')).toHaveText('The server said no');
  await expect(page.locator('.act-err')).toHaveCount(0);
});
