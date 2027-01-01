import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// A code tapped fills the screen (the user, 2027-01-01): a ticket's live code keeps changing there, a tap, Escape and the
// phone's Back put it away, and it goes by itself with the code under it. Invented riders only.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 40, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '00:00 - 23:59', _total: 40 }) }];
const row = { id: 'abcd1234-0000-4000-8000-000000000001', session_id: 's0', session_day: 'Friday', session_date: today, queue_num: 7, name: 'Live Lina', phone: '0550000070',
  customer_id: 'c1', group_id: null, status: 'waiting', paid: true, price: 30, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z', height: 170, ticket_key: '0123456789abcdef0123456789abcdef' };

async function rider(page: Page, lang = 'en') {
  await page.addInitScript((l) => {
    localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
    (window as unknown as Record<string, unknown>).__noRateGate = true;
  }, lang);
  await stubSupabase(page, { bikes: [], sessions, queue_entries: [row] });
  await loginCustomer(page, { id: 'c1', name: 'Live Lina', height: 170 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .tk-qr-big .cu-qr-box.cv')).toBeVisible();
}
const full = (page: Page) => page.locator('#qr-full');
const tile = (page: Page) => page.locator('#tab-myrides .tk-qr-big .cu-qr-box');

test.describe('@customer:bookings a code fills the screen', () => {
  for (const [w, h] of [[390, 844], [844, 390], [1280, 800]] as const) {
    test(`at ${w}x${h} the code is as large as the screen leaves it, whole and clear of the close button`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await rider(page, w === 390 ? 'ar' : 'en');
      await tile(page).click();
      await expect(full(page).locator('canvas.qr-cv')).toBeVisible();
      const b = (await full(page).locator('canvas.qr-cv').boundingBox())!, x = (await full(page).locator('.qr-full-x').boundingBox())!, all = (await full(page).boundingBox())!;
      expect([Math.round(all.width), Math.round(all.height)]).toEqual([w, h]);
      expect(b.width).toBeGreaterThanOrEqual(Math.min(w, h) - 137);
      if (w !== h) expect(b.width).toBeGreaterThanOrEqual(Math.min(w, h, Math.max(w, h) - 137) - 1);
      expect(Math.abs(b.width - b.height)).toBeLessThan(1);
      expect(b.x >= -1 && b.y >= -1 && b.x + b.width <= w + 1 && b.y + b.height <= h + 1).toBe(true);
      expect(x.x >= b.x + b.width || x.x + x.width <= b.x || x.y + x.height <= b.y).toBe(true);
      await expect(full(page).locator('.qr-full-r')).toHaveText('MMC-7-abcd12');
      if (process.env.QR_SHOTS) await page.screenshot({ path: `${process.env.QR_SHOTS}/full-${w}-${test.info().project.name}.png` });
    });
  }

  test('the live code turns there too, and the picture reads as the code', async ({ page }) => {
    await rider(page);
    await tile(page).click();
    const box = full(page).locator('.cu-qr-box'), first = await box.getAttribute('data-qr');
    await page.evaluate(`(()=>{const n=Date.now;Date.now=()=>n()+31000;_tcdTick();})()`);
    await expect.poll(() => box.getAttribute('data-qr')).not.toBe(first);
    const read = await page.evaluate(`(async()=>{const jq=await _sr3mJsqr(),c=document.querySelector('#qr-full canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height);return (jq(d.data,c.width,c.height)||{}).data;})()`);
    expect(read).toBe(await box.getAttribute('data-qr'));
  });

  test('a tap, Escape, the keyboard and Back', async ({ page }) => {
    await rider(page);
    await tile(page).click();
    await full(page).locator('canvas.qr-cv').click();
    await expect(full(page)).toHaveCount(0);
    await tile(page).focus();
    await page.keyboard.press('Enter');
    await expect(full(page)).toBeVisible();
    await expect(full(page).locator('.qr-full-x')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(full(page)).toHaveCount(0);
    await tile(page).click();
    await expect(full(page)).toBeVisible();
    await page.goBack();
    await expect(full(page)).toHaveCount(0);
    await expect(tile(page)).toBeVisible(); // still on My Bookings
  });

  test('it goes by itself once the code under it is gone', async ({ page }) => {
    await rider(page);
    await tile(page).click();
    await expect(full(page)).toBeVisible();
    await page.evaluate(`document.querySelector('#tab-myrides .tk-qr-big').remove()`);
    await expect(full(page)).toHaveCount(0);
  });
});

test.describe('@staff a code fills the screen', () => {
  test('a link’s code in a pop-up opens over it, and closing it leaves the pop-up', async ({ page }) => {
    await stubSupabase(page, { sessions, bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`_loadQrcode().then(()=>{const u='https://micromobility.sa/bikes/12',m=document.getElementById('confirm-modal');m.style.display='block';m.innerHTML='<div class="modal-backdrop"><div class="confirm-box" role="dialog" aria-label="x"><div class="bk-page-qr"'+_qrTap(u,'Bike page')+'>'+QR.svg(u,{size:112})+'</div></div></div>';})`);
    await page.getByRole('button', { name: 'Bike page' }).click();
    await expect(full(page).locator('.cu-qr-box')).toHaveAttribute('data-qr', 'https://micromobility.sa/bikes/12');
    await expect(full(page).locator('.qr-full-r')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(full(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bike page' })).toBeVisible();
  });
});
