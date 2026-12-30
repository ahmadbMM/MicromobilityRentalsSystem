import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// The riders' merch page as staff set it (the user, 2026-12-03: "include customizationn as much as possible in the report
// builder and in the merch page too"; migration 20261203120000). merch_settings.look and merch_items.look reach the page
// through merch_public / customer_merch; '{}' is the page as built. Staff set them on the Merch section's Page tab.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
const TEE = ['XS', 'S', 'M', 'L', 'XL', '2XL'], HOOD = ['S', 'M', 'L', 'XL', '2XL', '3XL'];
const sizes = (zs: string[]) => Object.fromEntries(zs.map((z) => [z, true]));
const PHOTO = 'https://qpffkzmsfyilicwcsszz.supabase.co/storage/v1/object/public/photos/p/merch-abc.webp';
const SITE_PHOTO = 'https://micromobility.sa/img/tee-2.webp';
const items = (teeLook: Row = {}) => [
  { id: 'tee', name: 'T-shirt', name_ar: 'تي شيرت', price_full: 165, price_member: 132, look: teeLook, sizes: { black: sizes(TEE), white: sizes(TEE) } },
  { id: 'hoodie', name: 'Hoodie', name_ar: 'هودي', price_full: 275, price_member: 220, look: {}, sizes: { black: sizes(HOOD) } },
];
const pub = (look: Row = {}, teeLook: Row = {}) => ({ open: true, ktri_open: true, ktri_until: '2026-12-04', vat_no: '300000000000003', cr_no: '1009107240', size_chart: null, look, items: items(teeLook) });
const BANK = { bank_name: 'Alinma Bank', bank_name_ar: 'مصرف الإنماء', beneficiary: 'Altnql', beneficiary_ar: 'شركة', iban: 'SA8205000068206200175000', account_no: '68206200175000' };
const LOOK = {
  text: {
    title: { en: 'Spec Drop', ar: 'إصدار تجريبي' }, intro: { en: 'Spec intro line' }, card_title: { en: 'Spec Card', ar: 'بطاقة تجريبية' },
    card_text: { en: 'Spec card words' }, badge: { en: 'Limited' }, popup_title: { en: 'Spec Pop' }, collect_note: { en: 'Bring your reference' },
  },
  show: { size_chart: false, returns: false, vat: false, seller: false },
  accent: 'orange',
  hero: PHOTO,
  pickups: { jcc: false },
  pickup_text: { branch: { en: 'Spec branch, 4 to 10 pm' } },
};
const TEE_LOOK = { text: { name: { en: 'Spec Tee', ar: 'تيشيرت تجريبي' }, desc: { en: 'Soft cotton' }, badge: { en: 'New' } }, photos: { black: [PHOTO, SITE_PHOTO, 'https://evil.example/x.webp'] }, colors: { black: { en: 'Night' } } };

type Db = { pub: Row; writes: { url: string; body: Row }[]; items: Row[]; settings: Row };
const ITEM_ROWS = () => [
  { id: 'tee', name: 'T-shirt', name_ar: 'تي شيرت', price_full: 165, price_member: 132, price_event: 82.5, active: true, sort: 1, look: {} },
  { id: 'hoodie', name: 'Hoodie', name_ar: 'هودي', price_full: 275, price_member: 220, price_event: 137.5, active: true, sort: 2, look: {} },
];
const STOCK = [...['black', 'white'].flatMap((c) => TEE.map((z) => ({ item_id: 'tee', color: c, size: z, qty: 5 }))), ...HOOD.map((z) => ({ item_id: 'hoodie', color: 'black', size: z, qty: 5 }))];
const newDb = (o: Partial<Db> = {}): Db => ({ pub: pub(), writes: [], items: ITEM_ROWS(), settings: { id: 1, open: true, ...BANK, vat_no: null, cr_no: null, ktri_until: '2026-12-04', size_chart: null, look: {} }, ...o });

async function lookDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/(merch_public|customer_merch|staff_merch_orders)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'merch_public') return ok(db.pub);
    if (fn === 'customer_merch') return ok({ ...db.pub, tier: 'member', bank: BANK, orders: [{ ref: 'MKABCD', lines: [{ item: 'tee', color: 'black', size: 'M', qty: 1, unit: 132 }], total: 132, pickup: 'branch', status: 'pending', created_at: '2026-12-02T10:00:00Z', reply: null }], items: (db.pub.items as Row[]).map((it) => ({ ...it, unit: it.price_member })) });
    return ok([]);
  });
  await page.route(/\/rest\/v1\/merch_(stock|settings|items)\b/, async (route) => {
    const req = route.request(), url = req.url();
    if (req.method() === 'PATCH') {
      const body = req.postDataJSON() as Row;
      db.writes.push({ url, body });
      return route.fulfill({ status: 200, headers: J, body: JSON.stringify([{ id: url.includes('merch_items') ? 'tee' : 1 }]) });
    }
    if (url.includes('merch_settings')) return route.fulfill({ status: 200, headers: J, body: JSON.stringify(req.headers()['accept']?.includes('vnd.pgrst.object') ? db.settings : [db.settings]) });
    if (url.includes('merch_items')) return route.fulfill({ status: 200, headers: J, body: JSON.stringify(db.items) });
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify(STOCK) });
  });
}
const OLD = { id: 'q-old', customer_id: 'c1', session_id: 's-old', name: 'Spec Rider', status: 'done', type_preference: 'Hybrid', joined_at: '2026-11-01T10:00:00Z' };
async function rider(page: Page, db: Db, lang = 'en') {
  await stubSupabase(page, { bikes: [], customers: [], sessions: [], queue_entries: [OLD], 'rpc:my_bookings': [OLD] }); // a rider who has booked before: the pop-up waits for that (2026-12-27)
  await lookDb(page, db);
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); }, lang);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
}
const box = (page: Page) => page.locator('#mch-page .mch-box');

test.describe('@customer:merch the merch page look', () => {
  test('a look: words, banner, accent, item words and pictures, colour label, hidden pickup, switches', async ({ page }) => {
    await rider(page, newDb({ pub: pub(LOOK, TEE_LOOK) }));
    const card = page.locator('#land-events .mch-card');
    await expect(card).toHaveClass(/mch-acc-orange/);
    await expect(card.locator('.mch-card-title')).toHaveText('Spec Card');
    await expect(card.locator('.mch-card-meta')).toHaveText('Spec card words');
    await expect(card.locator('.mch-card-kick')).toHaveText('Limited');
    const pop = page.locator('#mch-pop .mch-pop');
    await expect(pop.locator('.mch-pop-t')).toHaveText('Spec Pop');
    await expect(pop.locator('.mch-pop-p')).toContainText('T-shirts and hoodies'); // popup_text not set: the built-in line
    await pop.locator('.mch-pop-go').click();
    const b = box(page);
    await expect(b).toHaveClass(/mch-acc mch-acc-orange/);
    await expect(b.locator('.mch-title')).toHaveText('Spec Drop');
    await expect(b.locator('.mch-intro')).toHaveText('Spec intro line');
    await expect(b.locator('img.mch-hero')).toHaveAttribute('src', PHOTO);
    const tee = b.locator('.mch-item[data-item="tee"]');
    await expect(tee.locator('.mch-name')).toHaveText('Spec Tee');
    await expect(tee.locator('.mch-desc')).toHaveText('Soft cotton');
    await expect(tee.locator('.mch-badge')).toHaveText('New');
    await expect(tee.locator('.mch-pic img')).toHaveAttribute('src', PHOTO);
    await expect(tee.locator('.mch-sides .mch-tog')).toHaveText(['1', '2']); // the third (off the allow-list) dropped
    await tee.locator('.mch-sides .mch-tog', { hasText: '2' }).click();
    await expect(tee.locator('.mch-pic img')).toHaveAttribute('src', SITE_PHOTO);
    await expect(tee.locator('.mch-colors')).toContainText('Night');
    await tee.locator('.mch-colors .mch-tog', { hasText: 'White' }).click(); // white has no pictures set: the built-in ones
    await expect(tee.locator('.mch-pic img')).toHaveAttribute('src', '/assets/merch/tee-white-front.webp');
    const hood = b.locator('.mch-item[data-item="hoodie"]');
    await expect(hood.locator('.mch-name')).toHaveText('Hoodie');
    await expect(hood.locator('.mch-desc')).toHaveCount(0);
    await expect(b.locator('.mch-chartbox')).toHaveCount(0);
    await expect(b.locator('.mch-pickup input[value="jcc"]')).toHaveCount(0);
    await expect(b.locator('.mch-pickup input[value="ktri"]')).toHaveCount(1);
    await expect(b.locator('.mch-pickup')).toContainText('Spec branch, 4 to 10 pm');
    await expect(b.locator('.mch-pknote')).toHaveText('Bring your reference');
    await expect(b.locator('.mch-mine')).toContainText('Spec branch, 4 to 10 pm');
    await expect(b.locator('.mch-legal')).not.toContainText('Size exchange only');
    await expect(b.locator('.mch-legal')).not.toContainText('VAT number');
    await expect(b.locator('.mch-legal')).not.toContainText('Seller');
  });

  test('Arabic words where set, English where not; the home card and pop-up switched off', async ({ page }) => {
    await rider(page, newDb({ pub: pub({ ...LOOK, show: { home_card: false, popup: false } }, TEE_LOOK) }), 'ar');
    await page.locator('html[dir="rtl"]').waitFor();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(page.locator('.mch-card')).toHaveCount(0);
    await expect(page.locator('#mch-pop .mch-pop')).toHaveCount(0);
    await page.evaluate('_mchOpen()');
    const b = box(page);
    await expect(b.locator('.mch-title')).toHaveText('إصدار تجريبي');
    await expect(b.locator('.mch-intro')).toHaveText('Spec intro line');
    await expect(b.locator('.mch-item[data-item="tee"] .mch-name')).toHaveText('تيشيرت تجريبي');
    await expect(b.locator('.mch-item[data-item="hoodie"] .mch-name')).toHaveText('هودي');
    await expect(b.locator('.mch-chartbox')).toHaveCount(1); // size_chart not switched off here
    await expect(b.locator('.mch-legal')).toContainText('300000000000003');
  });

  test('an empty look is the page as built; a banner off the allow-list is dropped', async ({ page }) => {
    await rider(page, newDb({ pub: pub({ hero: 'https://evil.example/banner.webp', accent: 'pink' }) }));
    const card = page.locator('#land-events .mch-card');
    await expect(card.locator('.mch-card-title')).toHaveText('MMC x KAUST');
    await expect(card.locator('.mch-card-kick')).toHaveText('New collection');
    await expect(card).not.toHaveClass(/mch-acc/);
    await page.locator('#mch-pop .mch-pop-go').click();
    const b = box(page);
    await expect(b.locator('.mch-title')).toHaveText('MMC x KAUST collection');
    await expect(b).not.toHaveClass(/mch-acc/);
    await expect(b.locator('.mch-hero')).toHaveCount(0);
    await expect(b.locator('.mch-item[data-item="tee"] .mch-name')).toHaveText('T-shirt');
    await expect(b.locator('.mch-item[data-item="tee"] .mch-sides .mch-tog')).toHaveText(['Front', 'Back']);
    await expect(b.locator('.mch-pickup input[type=radio]')).toHaveCount(4); // KAUST Triathlon, branch, JCC, Saturday Social Ride (2026-12-03)
    await expect(b.locator('.mch-pickup')).toContainText('At the Saturday Social Ride');
    await expect(b.locator('.mch-chartbox')).toHaveCount(1);
    await expect(b.locator('.mch-legal')).toContainText('Size exchange only');
    await expect(b.locator('.mch-legal')).toContainText('Seller');
    await expect(b.locator('.mch-legal')).toContainText('300000000000003');
  });
});

async function staff(page: Page, db: Db) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [] });
  await lookDb(page, db);
  await unlockStaff(page);
  await page.goto('/merch-orders');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'`);
}
const tab = (page: Page) => page.locator('#tab-merch');

test.describe('@staff:merch the Merch section, Page tab', () => {
  test('staff set words, switches, accent, a pickup, a price and a picture; Save writes only what changed', async ({ page }) => {
    const db = newDb({ settings: { id: 1, open: true, ...BANK, ktri_until: '2026-12-04', look: { text: { intro: { en: 'Old intro' } } } } });
    await staff(page, db);
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Page' }).click();
    const t = tab(page);
    await expect(t.locator('#mlk-s-intro-en')).toHaveValue('Old intro');
    await t.locator('#mlk-s-title-en').fill('Spec Drop');
    await t.locator('#mlk-s-title-ar').fill('إصدار تجريبي');
    await t.locator('#mlk-s-card_title-en').fill('Spec Card');
    await expect(t.locator('#mlk-prev .mch-card-title')).toHaveText('Spec Card'); // the card repaints as staff type
    await t.locator('.mlk-tx[data-mlk="s.intro"] .mlk-reset').click();
    await expect(t.locator('#mlk-s-intro-en')).toHaveValue('');
    await t.locator('#mlk-sh-popup').uncheck();
    await t.locator('.mlk-swc[data-acc="blue"]').click();
    await expect(t.locator('#mlk-prev .mch-card')).toHaveClass(/mch-acc-blue/);
    await t.locator('#mlk-pk-jcc').uncheck();
    await t.locator('#mlk-tee-price_member').fill('120');
    await t.locator('#mlk-url-ph-tee-black').fill('https://evil.example/x.webp');
    await t.locator('.mlk-imgs[data-mlk="ph.tee.black"] .mlk-url-add').click();
    await expect(t.locator('.mlk-imgs[data-mlk="ph.tee.black"] .mlk-ph')).toHaveCount(0);
    await t.locator('#mlk-url-ph-tee-black').fill(PHOTO);
    await t.locator('.mlk-imgs[data-mlk="ph.tee.black"] .mlk-url-add').click();
    await expect(t.locator('.mlk-imgs[data-mlk="ph.tee.black"] .mlk-ph img')).toHaveAttribute('src', PHOTO);
    // the preview opens the rider page with the unsaved look
    await t.locator('.mlk-pv').click();
    await expect(box(page).locator('.mch-title')).toHaveText('Spec Drop');
    await expect(box(page)).toHaveClass(/mch-acc-blue/);
    await expect(box(page).locator('.mch-pickup input[value="jcc"]')).toHaveCount(0);
    await box(page).locator('.mch-x').click();
    await t.locator('.mlk-save').click();
    await expect.poll(() => db.writes.length).toBe(2);
    const s = db.writes.find((w) => w.url.includes('merch_settings'))!;
    expect(s.url).toContain('id=eq.1');
    expect(s.body.look).toEqual({ text: { title: { en: 'Spec Drop', ar: 'إصدار تجريبي' }, card_title: { en: 'Spec Card' } }, show: { popup: false }, accent: 'blue', pickups: { jcc: false } });
    const i = db.writes.find((w) => w.url.includes('merch_items'))!;
    expect(i.url).toContain('id=eq.tee');
    expect(i.body).toEqual({ look: { photos: { black: [PHOTO] } }, price_member: 120 });
  });

  // Full review 2026-12-25 (app-06#5): a Settings save took the row's new stamp for the Page tab too, so a colleague's page
  // saved in between was written over with no word.
  test('a Settings save keeps the Page tab\'s stamp when a colleague changed the page meanwhile, and moves it when nobody did', async ({ page }) => {
    const db = newDb({ settings: { ...newDb().settings, updated_at: 'T1', look: { text: { intro: { en: 'Old intro' } } } } });
    await staff(page, db);
    let at = 'T2';
    await page.route(/\/rest\/v1\/merch_settings\b/, (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      db.settings = { ...db.settings, ...(r.request().postDataJSON() as Row), updated_at: at };
      return r.fulfill({ status: 200, headers: J, body: JSON.stringify([db.settings]) });
    });
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Page' }).click();
    await expect(tab(page).locator('#mlk-s-intro-en')).toHaveValue('Old intro');
    expect(await page.evaluate(`S._mlk.at`)).toBe('T1');
    await tab(page).locator('#mlk-s-title-en').fill('Spec Drop'); // typed and not saved: the page is not read again
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Settings' }).click();
    await page.waitForFunction(`!!S._mrcCfg`);
    const save = (v: string) => page.evaluate(`(async()=>{S._mrcSetD={bank_name:'${v}'};await _mrcSetSave();})()`);
    await save('Spec Bank');
    expect(await page.evaluate(`S._mlk.at`)).toBe('T2'); // this person's own save: the page is still the one read
    db.settings = { ...db.settings, look: { text: { intro: { en: 'Their intro' } } } };
    at = 'T3';
    await save('Spec Bank Two');
    expect(await page.evaluate(`S._mlk.at`)).toBe('T2'); // the page changed: the next Page save is refused and read again
  });

  // full review 2026-12-22 app30-5, 2026-12-25: an item carries updated_at since 20261225200200
  test('an item someone else saved meanwhile is not written over: said, their price loaded, the typed change kept', async ({ page }) => {
    const db = newDb({ items: ITEM_ROWS().map((i) => ({ ...i, updated_at: '2026-12-20T10:00:00+00:00' })) });
    await staff(page, db);
    const urls: string[] = [];
    let peer = true;
    await page.route(/\/rest\/v1\/merch_items\b/, async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      urls.push(decodeURIComponent(route.request().url()));
      if (!peer) return route.fallback();
      peer = false; // the other person's save got there first: this one matches no row
      db.items = db.items.map((i) => (i.id === 'tee' ? { ...i, price_full: 170, updated_at: '2026-12-20T10:05:00+00:00' } : i));
      return route.fulfill({ status: 200, headers: J, body: '[]' });
    });
    const t = tab(page);
    await t.locator('.mrc-seg .filter-pill', { hasText: 'Page' }).click();
    await t.locator('#mlk-tee-price_member').fill('120');
    await t.locator('.mlk-save').click();
    await expect(page.locator('.toast.error').filter({ hasText: 'Someone else saved this page meanwhile' }).first()).toBeAttached(); // said beside Save (_actSaid)
    expect(urls[0]).toContain('updated_at=eq.2026-12-20T10:00:00+00:00');
    expect(db.writes).toEqual([]);
    await expect(t.locator('#mlk-tee-price_full')).toHaveValue('170');
    await expect(t.locator('#mlk-tee-price_member')).toHaveValue('120');
    await t.locator('.mlk-save').click();
    await expect.poll(() => db.writes.length).toBe(1);
    expect(db.writes[0].body).toEqual({ price_member: 120 });
    expect(urls[1]).toContain('updated_at=eq.2026-12-20T10:05:00+00:00');
  });

  test('nothing changed: nothing written', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await tab(page).locator('.mrc-seg .filter-pill', { hasText: 'Page' }).click();
    await tab(page).locator('#mlk-s-title-en').fill('  ');
    await tab(page).locator('.mlk-save').click();
    await page.waitForTimeout(300);
    expect(db.writes).toEqual([]);
  });
});
