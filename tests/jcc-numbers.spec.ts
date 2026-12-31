import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The circuit's own numbers (the user, 2026-12-31): "JCC Day Lost & Found: 9200 21023", "JCC Ambulance: +966 55 278 7400",
// on every session held at the Jeddah Corniche Circuit, with bikes or without: its Details and its booking card.

const D = '2099-02-01';
const base = { session_date: D, day: 'Sunday', status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"18:00 - 20:00","_total":20}' };
const comm = { ...base, event_kind: 'community', needs_approval: false, hide_queue: true, spots: 20, open_to_all: true };
const osd = { ...base, id: D, location: null }; // Open Sports Day, as staff's rows hold it: no place written
const pm = { ...comm, id: D + '-pw', ride_kind: 'petromin', location: null };
const vl = { ...comm, id: D + '-vl', ride_kind: 'vlap', location: 'JCC' };
const yoga = { ...comm, id: D + '-yg', ride_kind: 'yoga', location: 'SILKDEER' };
const sat = { ...comm, id: '2099-02-07', session_date: '2099-02-07', day: 'Saturday', ride_kind: 'saturday', needs_approval: true, location: null, meet_url: null };
const SESS = [osd, pm, vl, yoga, sat];
const bk = (o: Record<string, unknown> = {}) => ({
  id: 'q1', session_id: D, session_date: D, session_day: 'Sunday', name: 'Spec Rider', customer_id: 'c1', queue_num: 7, status: 'waiting', paid: true, price: 75,
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', ...o,
});

async function rider(page: Page, rows: Record<string, unknown>[], at = '2099-01-30T12:00:00+03:00') {
  await page.clock.setFixedTime(new Date(at));
  await stubSupabase(page, { sessions: SESS, 'rpc:list_sessions': SESS, bikes: [], customers: [], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': true });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', birth_date: '1990-01-01' });
  await page.goto('/');
  await waitForSb(page);
}

test.describe('@customer:bookings the circuit\'s Lost and Found and Ambulance', () => {
  test('which sessions are at the circuit: Open Sports Day, Petromin and Victory Lap; never one elsewhere or at a place not known', async ({ page }) => {
    await rider(page, []);
    const at = (s: unknown) => page.evaluate(`_jccTkHtml(${JSON.stringify(s)})!==''`);
    for (const s of [osd, pm, vl]) expect(await at(s), s.id).toBe(true);
    for (const s of [yoga, sat]) expect(await at(s), s.id).toBe(false);
    expect(await at({ ...osd, location: 'Sharafeyah Branch' })).toBe(false);
    expect(await at(null)).toBe(false);
  });

  test('an Open Sports Day booking card shows both, each a number to call', async ({ page }) => {
    await rider(page, [bk()]);
    await page.evaluate(`setCustTab('myrides')`);
    const nums = page.locator('#tab-myrides .ticket-card .jcc-tk');
    await expect(nums).toHaveCount(2);
    await expect(nums.nth(0)).toContainText('JCC Lost and Found');
    await expect(nums.nth(0).locator('a')).toHaveAttribute('href', 'tel:920021023');
    await expect(nums.nth(0).locator('a')).toHaveText('9200 21023');
    await expect(nums.nth(1)).toContainText('JCC Ambulance');
    await expect(nums.nth(1).locator('a')).toHaveAttribute('href', 'tel:+966552787400');
    await expect(nums.nth(1).locator('a')).toHaveText('+966 55 278 7400');
    for (const i of [0, 1]) expect((await nums.nth(i).locator('a').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('a booking elsewhere has neither', async ({ page }) => {
    await rider(page, [bk({ session_id: yoga.id, type_preference: null })]);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect(page.locator('.jcc-tk')).toHaveCount(0);
  });

  test('Details of a Petromin night and of Victory Lap say them; a yoga date\'s do not', async ({ page }) => {
    await rider(page, []);
    await page.evaluate('renderLandingAvail()');
    await expect.poll(() => page.evaluate('_infoMember()')).toBe(true);
    const sheet = page.locator('#bike-info-modal .ev-info');
    for (const [s, n] of [[osd, 2], [pm, 2], [vl, 2], [yoga, 0]] as const) {
      await page.evaluate(`showSessInfo('${s.id}')`);
      await expect(sheet).toBeVisible();
      await expect(sheet.locator('.ev-info-facts .jcc-num')).toHaveCount(n);
    }
  });
});
