import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Every Saturday Social Ride booking carries an envelope beside call and WhatsApp (back on 2026-12-15) and "Messages
// for this rider" in its ⋯ menu. It opens three messages - ride details, the photo and privacy reminder, road etiquette - each to
// copy or send on WhatsApp. The ride details read the day, the gathering and start times and the
// meeting point off the session. A JCC booking has no such item.

const SAT = 'sat-1', JCC = 'jcc-1';
const MEET = 'https://maps.app.goo.gl/spec-meet';
const sessions = [
  { id: SAT, session_date: '2099-10-03', day: 'Saturday', status: 'open', capacity: 30, created_at: 1,
    event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, spots: 30,
    bike_slots: JSON.stringify({ _time: '05:45-06:15' }), meet_url: MEET },
  { id: JCC, session_date: '2099-10-04', day: 'Sunday', status: 'open', capacity: 12, created_at: 1, location: 'JCC' },
];
const e = (id: string, sid: string, x: Record<string, unknown> = {}) => ({
  id, session_id: sid, session_day: 'Saturday', session_date: '2099-10-03', queue_num: 1,
  name: 'R ' + id, phone: '0550000009', type_preference: 'Any', size: 'M', status: 'waiting',
  paid: false, price: 0, registered_at: '2099-01-01T10:00:00Z', approval: 'approved', customer_id: 'cust-' + id, ...x });

const rmItem = (page: import('@playwright/test').Page) => page.locator('.row-sheet .pay-menu-opt', { hasText: 'Messages for this rider' });
async function openMenu(page: import('@playwright/test').Page) {
  await page.locator('#tab-queue .rq-more').filter({ visible: true }).first().click();
}

async function boot(page: import('@playwright/test').Page, sid: string, rows: Record<string, unknown>[]) {
  await stubSupabase(page, { sessions, queue_entries: rows, bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getQueue().length>0`);
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';renderStaffQueue()`);
  await page.waitForTimeout(250);
}

test('a Saturday booking opens its three messages, ride details read off the session', async ({ page }) => {
  await boot(page, SAT, [e('a', SAT), e('p', SAT, { approval: 'pending' }), e('w', SAT, { status: 'waitlist', waitlist_num: 1 })]);
  // one envelope per booking, whatever its status
  await expect(page.locator('#tab-queue .rq-msg').filter({ visible: true })).toHaveCount(3);
  await page.locator('#tab-queue .rq-msg').filter({ visible: true }).first().click();
  const box = page.locator('#confirm-modal .ca-msg-box');
  await expect(box.locator('.rm-opt')).toHaveText([/Ride details/, /Photo & privacy reminder/, /Road etiquette/]);

  await box.locator('.rm-opt[data-rm="ride"]').click();
  const txt = await box.locator('#rm-msg-text').inputValue();
  // the booking link sits just above the meeting point (the user, 2026-11-14), still the first link, so WhatsApp's preview is the booking app
  expect(txt.startsWith('*MicroMobility’s Saturday Social Ride*')).toBe(true);
  expect(txt).toContain('Intermediate Group *40km*\n\nBooking:\nhttps://experiences.micromobility.sa/\n\nMeet Up Location:\n' + MEET);
  expect(txt.indexOf('https://experiences.micromobility.sa/')).toBeLessThan(txt.indexOf(MEET));
  expect(txt.match(/experiences\.micromobility\.sa/g)).toHaveLength(1);
  expect(txt).toContain('See you there,\n*MicroMobility Team*');
  expect(txt).toContain('*Saturday, 3rd of October*');
  expect(txt).toContain('Meet up time: *5:45AM*');
  expect(txt).toContain('Start time: *6:15AM*');
  expect(txt).toContain(MEET);
  expect(txt).toContain('https://experiences.micromobility.sa/');
  const wa = await box.locator('a.rm-wa').getAttribute('href');
  await expect(box.locator('a.rm-wa')).toHaveAttribute('data-wa-t', 'rm_ride'); // the template's id: the shared log names it (bug hunt 2026-11-18)
  expect(wa).toMatch(/^https:\/\/wa\.me\/966550000009\?text=/);
  expect(decodeURIComponent(wa!.split('text=')[1])).toBe(txt);

  // back to the list, then the etiquette, emoji intact
  await box.locator('.rm-back').click();
  await box.locator('.rm-opt[data-rm="etiq"]').click();
  const et = await box.locator('#rm-msg-text').inputValue();
  expect(et.startsWith('MicroMobility’s Public Road Cycling Etiquette')).toBe(true); // no link, none on top (2026-11-18)
  expect(et).toContain('\u{1F4DE} *+966 56 666 8818*');
  await box.locator('.rm-back').click();
  await box.locator('.rm-opt[data-rm="privacy"]').click();
  expect(await box.locator('#rm-msg-text').inputValue()).toMatch(/^\u{1F512} \*A Friendly Privacy Reminder\*/u);
  await box.locator('.ca-x').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toHaveCount(0);
});

test('a JCC booking has no ride messages in its menu', async ({ page }) => {
  await boot(page, JCC, [e('j', JCC, { session_day: 'Sunday', session_date: '2099-10-04', approval: null })]);
  await expect(page.locator('#tab-queue .rq-msg')).toHaveCount(0); // no envelope either
  await openMenu(page);
  await expect(page.locator('.row-sheet .pay-menu-opt').first()).toBeVisible();
  await expect(rmItem(page)).toHaveCount(0);
});

test('the ⋯ menu opens the same messages as the envelope', async ({ page }) => {
  await boot(page, SAT, [e('a', SAT)]);
  await openMenu(page);
  await rmItem(page).click();
  await expect(page.locator('#confirm-modal .ca-msg-box .rm-opt')).toHaveCount(3);
});
