import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, checkinAsRow } from './helpers/supabase';

// Bookings round bkx (the owner, 2026-12-08), items 15-18: the check-in is one centred pop-up with the rarely needed blocks
// under More details; the scanner finds a rider by name, number or phone; how a rental was paid (cash / card / bank
// transfer) is optional wherever Paid is marked; after a Confirm the next rider opens by itself only inside a party or a
// scanned list. All traffic stubbed; invented data. The scanner's find box takes today's bookings only, so its fixture is
// dated today in Riyadh (the app's day); the others are far off.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const row = (id: string, qn: number, name: string, x: Record<string, unknown> = {}, day = '2099-02-10'): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: day, queue_num: qn, name, phone: '', customer_id: null,
  group_id: null, status: 'waiting', paid: false, price: 30, walk_in: true, type_preference: 'Road', registered_at: '2099-01-01T10:00:00Z', ...x,
});
const sess = (day = '2099-02-10') => [{ id: 's0', day: 'Friday', session_date: day, capacity: 12, status: 'open', created_at: 1 }];
const queue = [
  row('e1', 1, 'Grouped One', { group_id: 'g1', paid: true }),
  row('e2', 2, 'Grouped Two', { group_id: 'g1', paid: true }),
  row('e4', 4, 'Solo Four', { paid: true }),
  row('e5', 5, 'Solo Five', { paid: true }),
  row('e6', 6, 'Solo Six'),
];

async function desk(page: Page, q = queue, sessions = sess()) {
  await stubSupabase(page, { queue_entries: q, sessions, bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded');
  await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.sfSession='s0';renderStaffQueue()`);
}
function checkins(page: Page) {
  const rows: Record<string, unknown>[] = [];
  page.on('request', (r) => { const ci = checkinAsRow(r); if (ci) rows.push(ci); });
  return rows;
}

test.describe('@staff:bookings bkx check-in pop-up (15)', () => {
  test('essentials in view, the rest folded under More details, the amount said once', async ({ page }) => {
    await desk(page);
    await page.evaluate(`showCheckinModal('e6')`);
    const m = page.locator('#checkin-modal');
    await expect(m.locator('#ci-confirm')).toHaveText('Check in · Paid');
    await expect(m.locator('#ci-money')).toContainText('SAR 30');
    expect(await m.locator('.modal-box').innerText()).not.toMatch(/SAR 30[\s\S]*SAR 30/); // once
    const more = m.locator('#ci-more-btn');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(m.locator('#ci-out-noshow')).toHaveCount(0);
    await expect(m.locator('.bkm-alink')).toHaveCount(0);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await m.locator('#ci-out-noshow').click();
    await more.click();                                                   // closing the fold takes Status back to Check in
    await expect(m.locator('#ci-out-noshow')).toHaveCount(0);
    expect(await page.evaluate('S._ciOutcome')).toBe('checkin');
    await page.keyboard.press('Escape');
    await expect(m.locator('[role="dialog"]')).toHaveCount(0);
  });

  // The last look of 2026-12-25 (css-3): Text size zooms the page, and with it the height fitted to the part a keyboard leaves
  test('over a phone\'s keyboard Confirm stays in view at every text size', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.addInitScript(() => { Object.defineProperty(window, 'visualViewport', { value: { width: 390, height: 400, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener() {}, removeEventListener() {} } }); });
    await desk(page);
    for (const fs of ['100', '115', '130']) {
      await page.evaluate(`localStorage.setItem('cq_text_size','${fs}');_uiApply();showCheckinModal('e6')`);
      const bg = page.locator('#checkin-modal .ci-drawer-bg');
      await expect(bg).toHaveClass(/ci-kb/);
      const at = await bg.evaluate((el) => {
        el.getAnimations({ subtree: true }).forEach((x) => x.finish());
        const r = document.getElementById('ci-confirm')!.getBoundingClientRect();
        return { covers: Math.round(el.getBoundingClientRect().bottom), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      });
      expect(at.covers, fs).toBe(400);
      expect(at.top, fs).toBeGreaterThan(0);
      expect(at.bottom, fs).toBeLessThanOrEqual(400);
      await page.evaluate('closeCheckinModal(true)');
    }
  });

  test('on a laptop it is centred and the page under it does not move', async ({ page }) => {
    test.skip(test.info().project.name === 'mobile', 'a desk screen');
    await page.setViewportSize({ width: 1280, height: 800 });
    await desk(page);
    const before = (await page.locator('#staff-main').boundingBox())!;
    await page.evaluate(`showCheckinModal('e6')`);
    const dlg = page.locator('#checkin-modal [role="dialog"]');
    await dlg.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const b = (await dlg.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThan(8);
    expect(b.width).toBeLessThanOrEqual(481);
    const after = (await page.locator('#staff-main').boundingBox())!;
    expect(after.width).toBe(before.width);
  });
});

test.describe('@staff:bookings bkx payment method (17)', () => {
  test('the check-in: Paid stays one tap (card); Cash is written when picked, and a draft keeps it', async ({ page }) => {
    await desk(page);
    const ci = checkins(page);
    await page.evaluate(`showCheckinModal('e6')`);
    const m = page.locator('#checkin-modal');
    const cash = m.locator('.pm-how .pm-m[data-how="cash"]');
    await cash.click();
    await expect(cash).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(`showCheckinModal('e5')`);                        // away and back: the draft keeps it
    await page.evaluate(`showCheckinModal('e6')`);
    await expect(m.locator('.pm-how .pm-m[data-how="cash"]')).toHaveAttribute('aria-pressed', 'true');
    await m.locator('#ci-confirm').click();
    await expect.poll(() => ci.find((r) => r.id === 'e6')?.pay_method).toBe('cash');
    await expect(page.locator('.pay-toggle .pay-how-t').first()).toContainText('Cash'); // said beside Paid on the row
  });

  test('the pay menu is centred; Bank transfer marks the rider paid and says how', async ({ page }) => {
    await desk(page);
    const patches: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('queue_entries')) patches.push(r.postData() || ''); });
    await page.evaluate(`showPayMenu('e6',{})`);
    const sheet = page.locator('.pay-menu-popup .row-sheet');
    await expect(sheet).toBeVisible();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const b = (await sheet.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(8);
    await sheet.getByRole('menuitemradio', { name: 'Bank transfer' }).click();
    await expect(sheet).toHaveCount(0);
    await expect.poll(() => patches.join()).toContain('"pay_method":"bank"'); // the stub reads the row back unchanged: the write is the check
    expect(patches.join()).toContain('"paid":true');
  });

  test('bulk Mark paid: one tap is card, the button beside it asks how', async ({ page }) => {
    await desk(page, [row('e6', 6, 'Solo Six'), row('e7', 7, 'Solo Seven')]);
    const patches: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('queue_entries')) patches.push(decodeURIComponent(r.url()) + (r.postData() || '')); });
    await page.evaluate(`S.sfSelected=['e6','e7'];renderStaffQueue()`);
    const mb = page.locator('#q-bulk .rq-bulkmb'); // a phone folds the bulk line's other actions behind the rows button (bkx 19)
    if (await mb.isVisible() && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click();
    await page.locator('#q-bulk .pm-bulk').click();
    await page.locator('.pay-menu-popup').getByRole('menuitem', { name: 'Cash' }).click();
    await expect.poll(() => ['e6', 'e7'].every((id) => patches.some((p) => p.includes(id) && p.includes('"pay_method":"cash"') && p.includes('"paid":true')))).toBe(true); // the stub reads the rows back unchanged: the write is the check
  });
});

test.describe('@staff:bookings bkx the next rider (18)', () => {
  test('a single rider: after Confirm nothing opens', async ({ page }) => {
    await desk(page);
    const ci = checkins(page);
    await page.evaluate(`showCheckinModal('e4')`);
    await page.locator('#checkin-modal #ci-confirm').click();
    await expect.poll(() => ci.map((r) => r.id)).toContain('e4');
    await expect(page.locator('#checkin-modal [role="dialog"]')).toHaveCount(0);
    await page.waitForTimeout(400);
    expect(await page.evaluate('S._ciId')).toBeFalsy();
  });

  test('a party: the next rider opens by itself', async ({ page }) => {
    await desk(page);
    await page.evaluate(`showCheckinModal('e1')`);
    await page.locator('#checkin-modal #ci-confirm').click();
    await expect.poll(() => page.evaluate('S._ciId')).toBe('e2');
    await expect(page.locator('#checkin-modal')).toContainText('Grouped Two');
  });

  test('a scanned list: the next rider opens by itself', async ({ page }) => {
    await desk(page);
    await page.evaluate(`_scanBatch=['e4','e5'];_scanBatchGo()`);
    await expect.poll(() => page.evaluate('S._ciId')).toBe('e4');
    await page.locator('#checkin-modal #ci-confirm').click();
    await expect.poll(() => page.evaluate('S._ciId')).toBe('e5');
  });
});

test.describe('@staff:bookings bkx scanner (16)', () => {
  const tq = [
    row('t1', 1, 'Huda Karim', { phone: '+966500000011', registered_at: `${today}T05:00:00Z` }, today),
    row('t2', 2, 'Omar Nasser', { status: 'active', paid: true, checked_in_at: `${today}T06:05:00Z`, checked_in_by: 'Sara', registered_at: `${today}T05:00:00Z` }, today),
  ];
  test('find by name or phone, then a pick reads as its ticket; a duplicate says when and by whom', async ({ page }) => {
    await desk(page, tq, sess(today));
    await page.evaluate(`S.sfSession='s0'`);
    expect(await page.evaluate(`_scanFindLines('huda').map(x=>x.id)`)).toEqual(['t1']);
    expect(await page.evaluate(`_scanFindLines('1').map(x=>x.id)`)).toContain('t1');       // the number (the roster's own search rule, phone included)
    expect(await page.evaluate(`_scanFindListHtml('nobody here')`)).toContain('No booking today matches that.');
    const said = await page.evaluate(`(()=>{let o;_scanTicket(_qGet('t2'),(m,c)=>{o=[m,c];});return o;})()`) as [string, string];
    expect(said[0]).toMatch(/already/i);
    expect(said[0]).toContain('Sara');
    expect(said[1]).toBe('#ffb347');                                     // Check (amber), not OK
    const red = await page.evaluate(`(()=>{let o;_scanTicket({...(_qGet('t1')),status:'cancelled'},(m,c)=>{o=c;});return o;})()`);
    expect(red).toBe('var(--red)');                                       // Stop
  });

  test('the three results are full-width words with a tone and a guarded buzz', async ({ page }) => {
    await desk(page, tq, sess(today));
    await page.evaluate(`document.body.insertAdjacentHTML('beforeend','<div id="scan-modal"><div style="position:relative"><div id="scan-banner"></div></div></div>')`);
    for (const [k, w] of [['ok', 'OK'], ['warn', 'Check'], ['err', 'Stop']]) {
      // read at once: OK clears itself after 1.2 s
      const got = await page.evaluate(`(()=>{_scanBanner('${k}','reason in words');const b=document.getElementById('scan-banner');return[b.className,b.textContent];})()`) as [string, string];
      expect(got[0]).toContain(`scan-bn-${k}`);
      expect(got[1]).toContain(w);
      expect(got[1]).toContain('reason in words');
    }
    // no vibrate (desktop Safari, iOS): nothing throws
    expect(await page.evaluate(`(()=>{const v=navigator.vibrate;try{Object.defineProperty(navigator,'vibrate',{value:undefined,configurable:true});_scanTone('err');return true;}catch(e){return false;}finally{Object.defineProperty(navigator,'vibrate',{value:v,configurable:true});}})()`)).toBe(true);
  });
});
