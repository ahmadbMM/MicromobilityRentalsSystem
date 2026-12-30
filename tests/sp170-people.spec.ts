import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner's picks of 30 December 2026 for the bell, Bookings, WhatsApp and the lockers' keys: 1, 5, 6, 9, 10, 11, 12, 23, 25.
// Invented riders only; the clock stands on a circuit night.

type Row = Record<string, unknown>;
const D = '2027-01-12', NEXT = '2027-01-19';
const night = (id: string, o: Row = {}): Row => ({ id, day: 'Tuesday', session_date: id, capacity: 20, status: 'open', auto_full: false, wl_closed_at: null, created_at: 1, lockers: true,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20 }), ...o });
const NAMES = ['', 'Amal Noor', 'Bader Saleh', 'Carim Aziz', 'Dana Omar', 'Eyad Sami', 'Farah Adel', 'Ghada Majed', 'Hani Tariq', 'Iman Zaki', 'Jana Wael'];
const qe = (n: number, o: Row = {}): Row => ({ id: 'e' + n, session_id: D, session_date: D, session_day: 'Tuesday', queue_num: n, name: NAMES[n], phone: '05000000' + String(n).padStart(2, '0'), customer_id: null, group_id: null,
  type_preference: 'Hybrid', size: 'M', height: 170, status: 'waiting', registered_at: '2027-01-05T10:00:00Z', price: 75, paid: false, wa_at: null, wa_by: null, late_msg_at: null, ...o });
const CUST = [
  { id: 'c1', name: 'Amal Noor', phone: '+966500000001', height: 165, type_preference: 'Hybrid', nationality: 'SA', created_at: '2026-01-01T10:00:00Z' },
  { id: 'c2', name: 'Bader Saleh', phone: '+966500000002', height: 178, nationality: 'IN', created_at: '2026-01-02T10:00:00Z' },
];
async function open(page: Page, fx: Row = {}, at = `${D}T22:20:00+03:00`, lang = '') {
  await page.clock.setFixedTime(new Date(at));
  if (lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await stubSupabase(page, { sessions: [night(D), night(NEXT)], queue_entries: [], bikes: [], customers: CUST, staff_options: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true&&getCustomers().length>0&&typeof _wmText==='function'`);
  await page.evaluate(`window.__opened=[];window.open=(u)=>{window.__opened.push(String(u));return null;}`);
}
const queue = (page: Page, sid = D) => page.evaluate(`S.staffTab='queue';S.queueView='bookings';S.sfStatus='all';setStaffTab('queue');setSfSession('${sid}')`);
const opened = async (page: Page) => (await page.evaluate('window.__opened') as string[]).map((u) => decodeURIComponent(u).replace(/[\u2066-\u2069]/g, ''));

test.describe('@staff:shell a full night in the bell', () => {
  const full = { sessions: [night(D, { capacity: 3, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 3, Hybrid: 3 }) })],
    queue_entries: [qe(1), qe(2), qe(3), qe(4, { status: 'waitlist', waitlist_num: 1 })],
    'rpc:staff_safe_places': { ok: true, can: true, nights: [], rows: [{ type: 'Hybrid', places: 3, ready: 3, booked: 3, waiting: 1, also: 0, more: 12 }] } };
  const kind = (page: Page) => page.evaluate(`((_ntKinds().find(x=>x.k==='safepl')||{}).items||[]).map(x=>x.txt)`);

  test('the bell and the Dashboard say how many places are safe, and open the session', async ({ page }) => {
    await open(page, full, `${D}T15:00:00+03:00`);
    await page.evaluate(`setStaffTab('dashboard')`);
    const row = page.locator('#tab-dashboard .dash-alert', { hasText: 'Tonight is full: 12 more places are safe' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Open');
    await page.locator('#nt-btn').click();
    const it = page.locator('#nt-panel .nt-row[data-nt="safepl"]');
    await expect(it).toContainText('Tonight is full: 12 more places are safe');
    await it.click();
    await expect(page.locator('#tab-sessions .sfp')).toContainText('Safe to open: 12');
  });

  test('nothing before midday, with nobody waiting, or without a number', async ({ page }) => {
    await open(page, full, `${D}T10:00:00+03:00`);
    await page.waitForLoadState('networkidle');
    expect(await kind(page)).toEqual([]);
    await page.clock.setFixedTime(new Date(`${D}T15:00:00+03:00`));
    await page.evaluate(`S.queue=getQueue().filter(e=>e.status!=='waitlist');_ntSync()`);
    await page.waitForLoadState('networkidle');
    expect(await kind(page)).toEqual([]);
  });
});

test.describe('@staff:bookings a walk-in by number or from the search', () => {
  test('a whole number finds the account; Use fills the form; another number lets it go; New rider', async ({ page }) => {
    await open(page, { queue_entries: [qe(2, { id: 'old', customer_id: 'c2', status: 'done', paid: true, session_id: '2026-12-29', session_date: '2026-12-29', size: 'L' })] });
    await queue(page);
    await page.evaluate('showWalkinModal()');
    const hit = page.locator('#wi-ph-hit'), ph = page.locator('#wi-phone');
    await ph.fill('050000000');
    await expect(hit).toBeEmpty();
    await ph.fill('0500000002');
    await expect(hit).toContainText('Bader Saleh');
    await expect(hit).toContainText('178 cm · last rode Hybrid L');
    await hit.getByRole('button', { name: 'Use Bader Saleh' }).click();
    await expect(page.locator('#wi-name')).toHaveValue('Bader Saleh');
    await expect(page.locator('#wi-height')).toHaveValue('178');
    await expect(page.locator('[data-wi-type="Hybrid"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(hit).toBeEmpty();
    expect(await page.evaluate('S._wiCustId')).toBe('c2');
    await ph.fill('0500000098');
    await expect(hit).toBeEmpty(); // the riders are not whole yet: nobody is called new
    await page.evaluate('_listOk.riders=true'); // the rider lists count as whole only under staff sign-in
    await ph.fill('0500000099');
    await expect(hit).toHaveText('New rider');
    await expect(page.locator('#wi-name')).toHaveValue('');
    expect(await page.evaluate('S._wiCustId')).toBeNull();
  });

  test('a search that finds nobody carries the name or number into Add walk-in', async ({ page }) => {
    await open(page, { queue_entries: [qe(5)] });
    await queue(page);
    const go = async (q: string) => { await page.evaluate(`S.sfSearch=${JSON.stringify(q)};renderStaffQueue()`); await page.locator('#q-results .empty-illustration').getByRole('button', { name: 'Add walk-in' }).click(); };
    await go('0500000001');
    await expect(page.locator('#wi-name')).toHaveValue('Amal Noor');
    await expect(page.locator('#wi-phone')).toHaveValue('0500000001');
    expect(await page.evaluate('S._wiCustId')).toBe('c1');
    await page.evaluate('closeWalkinModal()');
    await go('Salma Karim');
    await expect(page.locator('#wi-name')).toHaveValue('Salma Karim');
    expect(await page.evaluate('S._wiCustId||null')).toBeNull();
    await page.evaluate('closeWalkinModal()');
    await page.evaluate('_listOk.riders=true'); // whole only under staff sign-in
    await go('0511111111');
    await expect(page.locator('#wi-phone')).toHaveValue('0511111111');
    await expect(page.locator('#wi-ph-hit')).toHaveText('New rider');
  });
});

test.describe('@staff:bookings the waitlist before the day', () => {
  test('riders whose bike has a place come first, the rest fold under Waiting for another type', async ({ page }) => {
    const wl = (n: number, ty: string) => qe(n, { session_id: NEXT, session_date: NEXT, status: 'waitlist', waitlist_num: n, type_preference: ty });
    await open(page, { sessions: [night(NEXT, { capacity: 4, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 4, Hybrid: 1, Road: 1 }) })],
      queue_entries: [qe(10, { session_id: NEXT, session_date: NEXT, type_preference: 'Road' }), wl(1, 'Road'), wl(2, 'Road'), wl(3, 'Hybrid'), wl(4, 'Road'), wl(5, 'Hybrid')],
      staff_options: [{ key: 'biz', items: { wl_offer_mode: 'staff' } }] });
    // a rider's own booking counts in the type's places, so the types are read as the page reads them
    await page.evaluate(`window._capLeft=(s,ty)=>ty==='Hybrid'?1:0;openWlOffers('${NEXT}')`);
    const dlg = page.locator('[aria-labelledby="wlo-title"]');
    await expect(dlg.locator('.rem-row')).toHaveCount(2);
    await expect(dlg.locator('.rem-row').nth(0)).toContainText('Carim Aziz');
    await expect(dlg.locator('.rem-row').nth(1)).toContainText('Eyad Sami');
    await dlg.getByRole('button', { name: 'Waiting for another type (3)' }).click();
    await expect(dlg.locator('.rem-row')).toHaveCount(5);
    await expect(dlg.locator('.rem-row').nth(2)).toContainText('Amal Noor');
  });
});

test.describe('@staff:bookings WhatsApp that fits the moment', () => {
  const rows = [
    qe(1, { customer_id: 'c1', session_id: NEXT, session_date: NEXT }),                               // another day
    qe(2, { customer_id: 'c2' }),                                                                     // not here once it began
    qe(3, { status: 'active', paid: true, checked_in_at: `${D}T17:05:00Z` }),                          // out past its time
    qe(4, { status: 'done', paid: false, checked_in_at: `${D}T18:05:00Z`, returned_at: `${D}T19:00:00Z` }),
    qe(5, { status: 'done', paid: true, checked_in_at: `${D}T18:05:00Z`, returned_at: `${D}T19:00:00Z` }),
    qe(6, { status: 'waitlist', waitlist_num: 1 }),
  ];
  const tap = (page: Page, id: string) => page.evaluate((i) => {
    const d = document.createElement('div'); document.body.appendChild(d);
    // @ts-expect-error app globals
    d.innerHTML = _contactCell('0550000001', _qGet(i));
    const a = d.querySelector('a[href*="wa.me"]') as HTMLAnchorElement; a.addEventListener('click', (e) => e.preventDefault()); a.click();
    const r = [a.getAttribute('data-wa-t'), decodeURIComponent(a.href.split('?text=')[1] || '').replace(/[\u2066-\u2069]/g, '')]; d.remove(); return r;
  }, id);

  test('another day, not here, out past the time, to pay, finished; nothing for the waitlist', async ({ page }) => {
    await open(page, { queue_entries: rows });
    const a = await tap(page, 'e1');
    expect(a[0]).toBe('wm_later');
    expect(a[1]).toContain('مرحبًا Amal، معك مايكروموبيليتي بخصوص حجزك'); // a Saudi rider reads Arabic
    expect((await tap(page, 'e2'))[0]).toBe('remind_late');
    const out = await tap(page, 'e3');
    expect(out).toEqual(['wm_out', 'Hi Carim, this is MicroMobility.\nYour ride time is over. Please bring the bike back to the booth.']);
    const pay = await tap(page, 'e4');
    expect(pay[0]).toBe('wm_pay');
    expect(pay[1]).toContain('still has SAR 75 to pay');
    const done = await tap(page, 'e5');
    expect(done[0]).toBe('wm_done');
    expect(done[1]).toMatch(/Rate it here: https:\/\//);
    expect(await tap(page, 'e6')).toEqual([null, '']);
  });

  test('a text changed in Settings is the one sent', async ({ page }) => {
    await open(page, { queue_entries: rows, site_content: [{ key: 'msg.templates', value: { wm_out: { en: 'Bike back please, {first_name}' } } }] });
    await page.evaluate('_tplLoad(true)');
    expect((await tap(page, 'e3'))[1]).toBe('Bike back please, Carim');
  });
});

test.describe('@staff:bookings writing to ticked riders and to those still out', () => {
  test('Message: a ready text or the desk’s own, one chat after another, each in the rider’s language', async ({ page }) => {
    await open(page, { queue_entries: [qe(1, { customer_id: 'c1' }), qe(2, { customer_id: 'c2' }), qe(3), qe(4, { phone: '' })] });
    await queue(page);
    await page.evaluate(`S.sfSelected=['e1','e2','e3','e4'];S._bkMore=true;renderStaffQueue()`);
    await page.locator('#bulk-msg').click();
    const dlg = page.locator('[aria-labelledby="rem-title"]');
    await expect(dlg.locator('.rem-row')).toHaveCount(4);
    await expect(dlg.locator('#wm-go')).toBeDisabled(); // nothing written yet
    await dlg.locator('#wm-tpl').selectOption('wm_start');
    await expect(dlg.locator('#wm-go')).toHaveText('Send one after another (3)');
    await dlg.locator('#wm-go').click();
    await expect(dlg.locator('.wm-prev')).toContainText('أصبح الساعة');
    await dlg.getByRole('button', { name: 'Open WhatsApp' }).click();
    await dlg.getByRole('button', { name: 'Skip' }).click();
    await dlg.getByRole('button', { name: 'Open WhatsApp' }).click();
    const u = await opened(page);
    expect(u).toHaveLength(2);
    expect(u[0]).toContain('wa.me/966500000001');
    expect(u[0]).toContain('مرحبًا Amal');
    expect(u[1]).toContain('Hi Carim, this is MicroMobility.');
    expect(u[1]).toMatch(/now starts at 9:00 pm/i);
  });

  test('the desk’s own words reach every language that has none of its own', async ({ page }) => {
    await open(page, { queue_entries: [qe(1, { customer_id: 'c1' }), qe(3)] });
    await queue(page);
    await page.evaluate(`S.sfSelected=['e1','e3'];_remMsgOpen()`);
    const dlg = page.locator('[aria-labelledby="rem-title"]');
    await dlg.getByRole('button', { name: 'English', exact: true }).click();
    await dlg.locator('#wm-txt').fill('Hi {first_name},\nThe start moved by 20 minutes.');
    await dlg.locator('.rem-send').nth(0).click();
    expect((await opened(page))[0]).toContain('Hi Amal,\nThe start moved by 20 minutes.');
    await expect(dlg.locator('.rem-row').nth(0)).toContainText('Messaged');
  });

  test('Still out: the longest on a bike first, with the closing hour, from the overdue line', async ({ page }) => {
    await open(page, { queue_entries: [qe(1, { customer_id: 'c1', status: 'active', checked_in_at: `${D}T18:30:00Z` }), qe(2, { customer_id: 'c2', status: 'active', checked_in_at: `${D}T17:00:00Z` }), qe(3)] });
    await queue(page);
    await page.locator('.overdue-banner .od-msg').click();
    const dlg = page.locator('[aria-labelledby="rem-title"]');
    await expect(dlg.getByRole('button', { name: 'Still out' })).toHaveAttribute('aria-pressed', 'true');
    await expect(dlg.locator('.rem-row')).toHaveCount(2);
    await expect(dlg.locator('.rem-row').nth(0)).toContainText('Bader Saleh');
    await expect(dlg.locator('.rem-row').nth(0)).toContainText('Out for 2 h 20 min');
    await dlg.locator('.rem-send').nth(1).click();
    const u = (await opened(page))[0];
    expect(u).toContain('نغلق الساعة');
    expect(u).toContain('يُرجى إعادة الدراجة إلى الكشك');
    await expect(dlg.locator('.rem-row').nth(1)).toContainText('Messaged 10:20 PM');
  });
});

test.describe('@staff:bookings one number on two bookings', () => {
  const two = [qe(1, { phone: '0500000001' }), qe(2, { phone: '0500000001' }), qe(3)];
  const sign = (page: Page) => page.locator('#q-results button.rq-dup').first();

  test('Same party joins them in one write', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /queue_entries/.test(r.url())) writes.push(decodeURIComponent(r.url()) + ' ' + r.postData()); });
    await open(page, { queue_entries: two });
    await queue(page);
    await sign(page).click();
    const dlg = page.locator('#desk-sheet [role="dialog"]');
    await expect(dlg).toContainText('Same phone number twice');
    await expect(dlg.locator('.dk-dup-c')).toHaveCount(2);
    await dlg.getByRole('button', { name: 'Same party' }).click();
    await expect.poll(() => writes.filter((w) => /group_id/.test(w)).length).toBe(1);
    expect(writes.find((w) => /group_id/.test(w))).toMatch(/id=in\.\(e1,e2\)|id=in\.\("?e1"?,"?e2"?\)/);
  });

  test('Same person twice asks which to cancel; Leave as it is takes the sign away', async ({ page }) => {
    await open(page, { queue_entries: two });
    await queue(page);
    await sign(page).click();
    const dlg = page.locator('#desk-sheet [role="dialog"]');
    await dlg.getByRole('button', { name: 'Same person twice' }).click();
    await dlg.getByRole('button', { name: 'Cancel this one #2' }).click();
    await expect(page.locator('#confirm-modal')).toContainText('Bader Saleh');
    await page.evaluate('closeConfirm()');
    await sign(page).click();
    await dlg.getByRole('button', { name: 'Leave as it is' }).click();
    await expect(page.locator('#q-results .rq-dup')).toHaveCount(0);
  });
});

test.describe('@staff:lockers keys still out', () => {
  const fx = { lockers: [{ id: 'L1', code: '1', status: 'available' }, { id: 'L2', code: '2', status: 'available' }], queue_entries: [qe(1, { customer_id: 'c1', status: 'active', checked_in_at: `${D}T18:30:00Z` })],
    locker_rentals: [{ id: 'R1', day: D, period: 'late', status: 'in_use', locker_id: 'L1', booking_id: 'e1', session_id: D, customer_id: 'c1', name: 'Amal Noor', price: 15, created_at: `${D}T10:00:00Z` },
      { id: 'R2', day: D, period: 'late', status: 'in_use', locker_id: 'L2', booking_id: null, session_id: D, customer_id: null, name: 'Walk Up', price: 15, created_at: `${D}T10:00:00Z` }] };

  test('who has the key, with call and WhatsApp: at closing, on the board and in the pop-up', async ({ page }) => {
    await open(page, fx);
    await page.evaluate(`_lkLoad(true,'${D}')`);
    const co = await page.evaluate(`_lkCoHtml('${D}')`) as string;
    expect(co).toContain('Amal Noor');
    expect(co).toContain('tel:+966500000001');
    expect(co).toContain('https://wa.me/966500000001');
    expect(co).toContain('Walk Up'); // no number held: the name alone
    await page.evaluate(`setStaffTab('lockers')`);
    const keys = page.locator('#tab-lockers .lk-keys');
    await expect(keys).toContainText('Keys still out (2)');
    await expect(keys.getByRole('link', { name: 'WhatsApp · Amal Noor' })).toBeVisible();
    await page.evaluate(`_lkSheetOpen('1','${D}')`);
    const wa = page.locator('#lk-modal').getByRole('link', { name: 'WhatsApp · Amal Noor' });
    await expect(wa).toBeVisible();
    await wa.evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault()); (a as HTMLElement).click(); });
    expect(decodeURIComponent(await wa.getAttribute('href') || '')).toContain('bring the key back to the desk');
  });
});

test('@staff:bookings Arabic: the two bookings of one number, Still out and the keys', async ({ page }) => {
  await open(page, { queue_entries: [qe(1, { phone: '0500000001' }), qe(2, { phone: '0500000001' }), qe(3, { status: 'active', checked_in_at: `${D}T17:00:00Z` })],
    lockers: [{ id: 'L1', code: '1', status: 'available' }],
    locker_rentals: [{ id: 'R1', day: D, period: 'late', status: 'in_use', locker_id: 'L1', booking_id: 'e3', session_id: D, customer_id: null, name: 'Carim Aziz', price: 15, created_at: `${D}T10:00:00Z` }] }, undefined, 'ar');
  await queue(page);
  await page.locator('#q-results button.rq-dup').first().click();
  const dup = page.locator('#desk-sheet [role="dialog"]');
  await expect(dup).toContainText('رقم الهاتف نفسه مرتين');
  await expect(dup.getByRole('button')).toContainText(['مجموعة واحدة', 'الشخص نفسه مرتين', 'إبقاء الحجزين كما هما']);
  await dup.getByRole('button', { name: 'إبقاء الحجزين كما هما' }).click();
  await page.locator('.overdue-banner .od-msg').click();
  await expect(page.locator('[aria-labelledby="rem-title"]').getByRole('button', { name: 'لم تُعد بعد' })).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(`_remClose();setStaffTab('lockers')`);
  await expect(page.locator('#tab-lockers .lk-keys')).toContainText('مفاتيح لم تُعد بعد (1)');
});
