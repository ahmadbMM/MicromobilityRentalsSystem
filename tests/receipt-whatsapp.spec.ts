import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Send on WhatsApp (2026-12-30): a customer who asks for their receipt gets its lines in their own chat. In Sales a
// receipt rung up for an account has the tile in its ⋯ (a receipt with no account, or no number, keeps Share alone); in
// History the Receipt pop-up of a finished ride sends its lines to the booking's own number. The app sends nothing and
// makes no link to a receipt: staff's own WhatsApp opens with the text, and the tap is recorded as every WhatsApp to a rider.
const DAY = '2026-12-25';
const sessions = [{ id: 's0', day: 'Friday', session_date: DAY, capacity: 12, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '19:00 - 21:00' }) }];
const customers = [
  { id: 'c1', name: 'Noor Hadi', email: 'noor@example.com', phone: '+966550000021', created_at: '2026-06-10T09:00:00Z', whatsapp_same: null, whatsapp: null },
  { id: 'c2', name: 'Sami Aziz', email: 'sami@example.com', phone: '+966550000022', created_at: '2026-06-10T09:00:00Z', whatsapp_same: false, whatsapp: '+966551112233' },
  { id: 'c3', name: 'Lina Omar', email: 'lina@example.com', phone: '', created_at: '2026-06-10T09:00:00Z', whatsapp_same: null, whatsapp: null },
];
const AT = `${DAY}T17:00:00Z`;
const line = (id: string, rid: string, extra: Record<string, unknown> = {}) => ({ id, receipt_id: rid, session_id: 's0', item_id: null, name: 'Water', qty: 2, price: 5, pay: 'paid', category: 'drinks', created_at: AT, customer_name: 'Noor Hadi', customer_id: 'c1', ...extra });
const ride = (id: string, extra: Record<string, unknown> = {}) => ({ id, session_id: 's0', session_day: 'Friday', session_date: DAY, queue_num: 7, name: 'Noor Hadi', phone: '0550000021', email: '', type_preference: 'Road', size: 'M', status: 'done', paid: true, price: 75, registered_at: `${DAY}T10:00:00Z`, ...extra });

async function boot(page: Page, fx: Record<string, unknown>, lang = '') {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: [], customers, ...fx });
  await unlockStaff(page);
  if (lang) await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); } catch { /* none */ } }, lang);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`(S.customers||[]).length>2`);
  await page.evaluate(`window.__wa=[];window.open=(u)=>{window.__wa.push(String(u));return null;};`);
}
const opened = (page: Page) => page.evaluate(`window.__wa`) as Promise<string[]>;
const text = (url: string) => decodeURIComponent(url.split('?text=')[1] || '');
async function sales(page: Page) {
  await page.evaluate(`setStaffTab('cashier');S._ctSession='s0';renderCashier()`);
  await expect(page.locator('#tab-cashier .sl-rc')).not.toHaveCount(0);
}
const card = (page: Page, who: string) => page.locator('#tab-cashier .sl-rc').filter({ hasText: who });
const tiles = (page: Page) => page.locator('.row-sheet').getByRole('menuitem');

test.describe('@staff:sales a receipt is sent on WhatsApp on request', () => {
  test('a receipt of an account opens that customer\'s chat with the lines Share gives, and the tap is logged', async ({ page }) => {
    await boot(page, { cashier_sales: [line('l1', 'r1'), line('l2', 'r1', { name: 'Gel', qty: 1, price: 12 }), line('l3', 'r1', { name: 'Card', category: '__cardmeta__', qty: 0, price: 22 })] });
    await sales(page);
    await card(page, 'Noor Hadi').locator('.sh-more').click();
    await expect(tiles(page).filter({ hasText: 'Share' })).toHaveCount(1);
    await tiles(page).filter({ hasText: 'Send on WhatsApp' }).click();
    const urls = await opened(page);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/^https:\/\/wa\.me\/966550000021\?text=/);
    expect(text(urls[0])).toBe('MicroMobility Receipt\nWater x2: SAR 10\nGel: SAR 12\nTotal: SAR 22'); // the card line is no purchase
    await expect.poll(() => page.evaluate(`(S.fullLog.filter(l=>l.m&&l.m.kind==='whatsapp').pop()||{}).label`)).toBe('WhatsApp: Receipt · Noor Hadi');
  });

  test('the chat is the number the account\'s WhatsApp is on', async ({ page }) => {
    await boot(page, { cashier_sales: [line('l1', 'r2', { customer_name: 'Sami Aziz', customer_id: 'c2' })] });
    await sales(page);
    await card(page, 'Sami Aziz').locator('.sh-more').click();
    await tiles(page).filter({ hasText: 'Send on WhatsApp' }).click();
    expect((await opened(page))[0]).toMatch(/^https:\/\/wa\.me\/966551112233\?/);
  });

  test('no account, an account with no number, an MM Team line, a refunded, an unpaid or an on the house receipt: no tile, and nothing opens', async ({ page }) => {
    await boot(page, { cashier_sales: [
      line('l1', 'r3', { customer_name: 'Walk Up', customer_id: null }),
      line('l2', 'r4', { customer_name: 'Lina Omar', customer_id: 'c3' }),
      line('l3', 'r5', { customer_name: 'Team Only', pay: 'team', team_name: 'Crew' }),
      line('l4', 'r6', { customer_name: 'Paid Back', pay: 'refunded' }),
      line('l5', 'r7', { customer_name: 'Owes Still', pay: 'pending' }),
      line('l6', 'r8', { customer_name: 'House Guest', pay: 'house' }),
    ] });
    await sales(page);
    for (const who of ['Walk Up', 'Lina Omar', 'Team Only', 'Paid Back', 'Owes Still', 'House Guest']) {
      await card(page, who).locator('.sh-more').click();
      await expect(tiles(page).first()).toBeVisible();
      await expect(tiles(page).filter({ hasText: 'Send on WhatsApp' })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.row-sheet')).toHaveCount(0);
    }
    await page.evaluate(`_rcpWaSend('r3');_rcpWaSend('r4');_rcpWaSend('r5');_rcpWaSend('r6');_rcpWaSend('r7');_rcpWaSend('r8');_rcpWaSend('nope')`);
    expect(await opened(page)).toHaveLength(0);
  });

  test('a spare discount row an edit left at nothing does not take the tile from a paid receipt', async ({ page }) => {
    await boot(page, { cashier_sales: [
      line('l1', 'r9', { qty: 1, price: 20 }),
      line('l2', 'r9', { name: 'Gel', qty: 1, price: 30 }),
      line('l3', 'r9', { name: 'Discount', category: '__discount__', qty: 1, price: -25 }),
      line('l4', 'r9', { name: 'Discount', category: '__discount__', qty: 0, price: 0, pay: 'pending' }),
    ] });
    await sales(page);
    await card(page, 'Noor Hadi').locator('.sh-more').click();
    await tiles(page).filter({ hasText: 'Send on WhatsApp' }).click();
    expect(text((await opened(page))[0])).toBe('MicroMobility Receipt\nWater: SAR 20\nGel: SAR 30\nDiscount: SAR -25\nTotal: SAR 25');
  });

  test('an Arabic desk reads it in Arabic and sends Arabic lines', async ({ page }) => {
    await boot(page, { cashier_sales: [line('l1', 'r1')] }, 'ar');
    await page.waitForFunction(`t('cashShare')==='مشاركة'`);
    await sales(page);
    await card(page, 'Noor Hadi').locator('.sh-more').click();
    await tiles(page).filter({ hasText: 'إرسال عبر واتساب' }).click();
    const urls = await opened(page);
    expect(urls[0]).toMatch(/^https:\/\/wa\.me\/966550000021\?text=/);
    const sent = text(urls[0]);
    expect(sent).toMatch(/^MicroMobility إيصال\n/); // a receipt, never an invoice
    expect(sent).not.toContain('فاتورة');
    expect(sent).toContain(await page.evaluate(`t('repTotal')`) as string);
    expect(sent).not.toContain('Total');
  });
});

test.describe('@staff:history a ride receipt is sent on WhatsApp on request', () => {
  const hist = async (page: Page) => { await page.waitForFunction(`getQueue().length>0`); await page.evaluate(`setStaffTab('history');S.histRange='all';renderHistory()`); };
  const rowOf = (page: Page, who: string) => page.locator('#hist-results tbody tr').filter({ hasText: who });

  test('a finished ride with a number and no email has Receipt: its lines go to the booking\'s number without the frame', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h1', { name: 'Walk In Rider', phone: '0550000031' })] });
    await hist(page);
    await rowOf(page, 'Walk In Rider').getByRole('button', { name: 'Receipt', exact: true }).click();
    const box = page.locator('#receipt-modal .hist-rc-box');
    await expect(box.locator('.receipt-box')).toContainText('SAR 75');
    await expect(box.locator('.modal-sub')).toHaveCount(0); // no email: no email line
    await expect(box.locator('.hist-rc-mail')).toHaveCount(0); // and no email button
    await box.getByRole('button', { name: 'Send on WhatsApp' }).click();
    const urls = await opened(page);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toMatch(/^https:\/\/wa\.me\/966550000031\?text=/);
    const sent = text(urls[0]);
    expect(sent).toContain('Ride receipt');
    expect(sent).toContain('Dear Walk In Rider,');
    expect(sent).toMatch(/^Price: SAR 75$/m);
    expect(sent).toMatch(/^Time: 7 PM - 9 PM$/m);
    expect(sent).not.toMatch(/[╔╗╚╝║═─!]/);
    expect(sent).not.toMatch(/\n{3,}| {2,}:/);
    await expect(page.locator('#receipt-modal')).toBeHidden(); // sent: the pop-up closes
    await expect.poll(() => page.evaluate(`(S.fullLog.filter(l=>l.m&&l.m.kind==='whatsapp').pop()||{}).label`)).toBe('WhatsApp: Receipt · Walk In Rider');
    await page.evaluate(`_rcpHistWa('nope')`); // a booking that is not the pop-up's sends nothing
    expect(await opened(page)).toHaveLength(1);
  });

  test('an account\'s ride goes to the number its WhatsApp is on, and an email keeps its own button beside it', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h2', { name: 'Sami Aziz', phone: '0550000022', email: 'sami@example.com', customer_id: 'c2' })] });
    await hist(page);
    await rowOf(page, 'Sami Aziz').getByRole('button', { name: 'Receipt', exact: true }).click();
    const box = page.locator('#receipt-modal .hist-rc-box');
    await expect(box.locator('.modal-sub')).toContainText('sami@example.com');
    await expect(box.locator('a.hist-rc-mail')).toHaveAttribute('href', /^mailto:sami%40example\.com\?/);
    await expect(box.locator('.modal-footer .btn-primary')).toHaveCount(1); // one solid button: WhatsApp
    await box.getByRole('button', { name: 'Send on WhatsApp' }).click();
    expect((await opened(page))[0]).toMatch(/^https:\/\/wa\.me\/966551112233\?/);
  });

  test('a booking whose phone is not the account\'s mobile opens the booking\'s phone, the one its row shows', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h7', { phone: '0550000099', customer_id: 'c1' }), ride('h8', { name: 'No Phone Here', phone: '', customer_id: 'c1', queue_num: 8 })] });
    await hist(page);
    await expect(rowOf(page, 'Noor Hadi').locator('a[href*="wa.me/966550000099"]')).toHaveCount(1);
    await page.evaluate(`_rcpHistWa('h7');_rcpHistWa('h8')`);
    const urls = await opened(page);
    expect(urls[0]).toMatch(/^https:\/\/wa\.me\/966550000099\?/);
    expect(urls[1]).toMatch(/^https:\/\/wa\.me\/966550000021\?/); // a booking with no phone: the account's mobile
  });

  test('no number and no email: no Receipt button; an email alone keeps the pop-up as it was', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h3', { name: 'No Contact', phone: '' }), ride('h4', { name: 'Mail Only', phone: '', email: 'mail@example.com', queue_num: 8 })] });
    await hist(page);
    await expect(rowOf(page, 'No Contact').getByRole('button', { name: 'Receipt', exact: true })).toHaveCount(0);
    await rowOf(page, 'Mail Only').getByRole('button', { name: 'Receipt', exact: true }).click();
    const box = page.locator('#receipt-modal .hist-rc-box');
    await expect(box.locator('a.hist-rc-mail.btn-primary')).toHaveCount(1);
    await expect(box.getByRole('button', { name: 'Send on WhatsApp' })).toHaveCount(0);
  });

  test('a ride nothing was paid for has no Send on WhatsApp: still owed, on the house, a free session, or paid to the organiser', async ({ page }) => {
    const free = { id: 'sf', day: 'Saturday', session_date: DAY, capacity: 12, status: 'open', created_at: 2, event_kind: 'community', paid_ride: false, title: 'Social ride' };
    const lap = { id: `${DAY}-vl`, day: 'Friday', session_date: DAY, capacity: 12, status: 'open', created_at: 3, event_kind: 'vlap', price: 150, title: 'Race', bike_slots: JSON.stringify({ _time: '19:00 - 21:00' }) };
    await boot(page, { sessions: [...sessions, free, lap], queue_entries: [
      ride('n1', { name: 'Owing Rider', paid: false, email: 'a@example.com' }),
      ride('n2', { name: 'House Rider', price: 0, email: 'b@example.com', queue_num: 8 }),
      ride('n3', { name: 'Free Rider', session_id: 'sf', price: 0, email: 'c@example.com', queue_num: 9 }),
      ride('n4', { name: 'Owing Walk In', paid: false, queue_num: 10, purchases: [{ id: 'w', name: 'Water', qty: 1, price: 5, pay: 'paid', cat: 'drinks' }] }),
      ride('n5', { name: 'Owing Drinker', paid: false, email: 'd@example.com', queue_num: 11, purchases: [{ id: 'w', name: 'Water', qty: 1, price: 5, pay: 'paid', cat: 'drinks' }] }), // the drink was paid, the ride was not
      ride('n6', { name: 'Transfer Finisher', session_id: `${DAY}-vl`, type_preference: 'None', price: 150, pay_method: 'transfer', email: 'e@example.com', queue_num: 12 }),
    ] });
    await hist(page);
    for (const id of ['n1', 'n2', 'n3', 'n5', 'n6']) {
      await page.evaluate(`showReceipt('${id}')`);
      await expect(page.locator('#receipt-modal a.hist-rc-mail')).toHaveCount(1);
      await expect(page.locator('#receipt-modal').getByRole('button', { name: 'Send on WhatsApp' })).toHaveCount(0);
      await page.evaluate(`_rcpHistWa('${id}');closeReceipt()`);
    }
    await expect(rowOf(page, 'Owing Walk In').getByRole('button', { name: 'Receipt', exact: true })).toHaveCount(0);
    expect(await opened(page)).toHaveLength(0);
  });

  test('a desk in another language sends the receipt in English', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h6', { name: 'Walk In Rider' })] }, 'fr');
    await page.waitForFunction(`t('cashShare')==='Partager'`);
    await hist(page);
    await page.evaluate(`showReceipt('h6')`);
    await page.locator('#receipt-modal').getByRole('button', { name: 'Envoyer sur WhatsApp' }).click();
    expect(text((await opened(page))[0])).toContain('Dear Walk In Rider,');
    expect(await page.evaluate(`S.lang`)).toBe('fr');
  });

  test('Arabic: the button is a noun and the lines are the Arabic receipt', async ({ page }) => {
    await boot(page, { queue_entries: [ride('h5', { name: 'Huda Saleh', phone: '0550000041' })] }, 'ar');
    await page.waitForFunction(`t('cashShare')==='مشاركة'`);
    await hist(page);
    await page.evaluate(`showReceipt('h5')`);
    const box = page.locator('#receipt-modal .hist-rc-box');
    await box.getByRole('button', { name: 'إرسال عبر واتساب' }).click();
    const sent = text((await opened(page))[0]);
    expect(sent).toContain(await page.evaluate(`t('receiptTitle')`) as string);
    expect(sent).toContain('مرحبًا Huda Saleh,'); // to a woman and a man alike
    expect(sent).not.toMatch(/[╔║─]/);
  });
});
