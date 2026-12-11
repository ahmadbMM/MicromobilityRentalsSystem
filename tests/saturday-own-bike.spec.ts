import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, captureBookingRows } from './helpers/supabase';

// The Saturday ride asks "Do you own a bike?" instead of a bike type (the owner, 2026-12-11): Yes books the type Own, No
// books Any (the database takes it from a rider on a Saturday ride alone, migration 20261211230000) and says to come
// early. Every other ride keeps its bike types. Invented riders only.

const SAT = 'sat-1', JCC = 'jcc-1';
const sat = { id: SAT, session_date: '2099-01-10', day: 'Saturday', status: 'open', capacity: 30, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, spots: 30,
  bike_slots: '{"_time":"06:00 - 06:30"}', title: 'Saturday Social Ride' };
const jcc = { id: JCC, session_date: '2099-01-11', day: 'Sunday', status: 'open', capacity: 12, created_at: 1, location: 'JCC' };

async function step(page: Page, sid: string, types = '[]') {
  await stubSupabase(page, { sessions: [sat, jcc], bikes: [], queue_entries: [], 'rpc:community_member': true });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
  const rows = await captureBookingRows(page);
  await page.evaluate(`S.selEvent='${sid === SAT ? 'community' : 'jcc'}';S.selSession='${sid}';S.regStep=2;S.regBikeHeights=['175'];S.regBikeTypes=${types};setCustTab('register')`);
  return rows;
}

test.describe('@customer:reserve the Saturday ride asks whether the rider owns a bike', () => {
  test('Yes or No instead of bike types; No says to come early and books without a type', async ({ page }) => {
    const rows = await step(page, SAT);
    const wrap = page.locator('#reg-type-wrap-0');
    await expect(wrap.locator('label').first()).toHaveText('Do you own a bike?');
    await expect(wrap.locator('[data-type-slot="0"]')).toHaveText(['Yes', 'No']);
    await expect(wrap.locator('.own-no-note')).toHaveCount(0);
    expect(await page.evaluate('validateRegInputs()')).toBe(false); // not answered yet
    await wrap.locator('[data-type="Any"]').click();
    await expect(wrap.locator('[data-type="Any"]')).toHaveAttribute('aria-checked', 'true');
    await expect(wrap.locator('.own-no-note')).toHaveText('Come early to get the bike of your preference.');
    await page.locator('#reg-group-wrap [data-rg="beg"]').click();
    expect(await page.evaluate('validateRegInputs()')).toBe(true);
    await page.evaluate(`S.regRiderNames=['Spec Rider'];S.waiverOk=true;submitReg()`);
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0].type_preference).toBe('Any');
  });

  test('Yes books the rider’s own bike, with no note', async ({ page }) => {
    const rows = await step(page, SAT);
    const wrap = page.locator('#reg-type-wrap-0');
    await wrap.locator('[data-type="Own"]').click();
    await expect(wrap.locator('[data-type="Own"]')).toHaveAttribute('aria-checked', 'true');
    await expect(wrap.locator('.own-no-note')).toHaveCount(0);
    await page.locator('#reg-group-wrap [data-rg="int"]').click();
    await page.evaluate(`S.regRiderNames=['Spec Rider'];S.waiverOk=true;submitReg()`);
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0].type_preference).toBe('Own');
  });

  test('a type carried over from another ride is asked again; a circuit night still offers its bikes and never Any', async ({ page }) => {
    await step(page, SAT, `['Road']`);
    await expect(page.locator('#reg-type-wrap-0 [aria-checked="true"]')).toHaveCount(0);
    await page.evaluate(`S.selEvent='jcc';S.selSession='${JCC}';S.regBikeTypes=['Any'];renderRegister()`);
    const wrap = page.locator('#reg-type-wrap-0');
    await expect(wrap.locator('label').first()).not.toHaveText('Do you own a bike?');
    await expect(wrap.locator('[data-type="Road"]')).toHaveCount(1);
    await expect(wrap.locator('[data-type="Any"]')).toHaveCount(0);
    expect(await page.evaluate('validateRegInputs()')).toBe(false); // Any is not a rider's choice there
    expect(await page.evaluate(`(()=>{setBikeType(0,'Any');return S.regBikeTypes[0]||null;})()`)).toBeNull();
  });
});
