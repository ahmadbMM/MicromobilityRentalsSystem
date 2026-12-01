import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The website Store's "Rent it first" sends a rider here with ?rent=<bike type>: the booking app opens a normal
// rental on the next date that rents that type, with the type picked for rider 1. A type it does not rent, or no
// such date, leaves the rider on the event picker. The parameter comes off the address either way.

const fixtures = {
  sessions: [
    // the first date has Road closed, so a Road link skips it
    { id: '2099-01-09', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1, closed_types: ['Road'], bike_slots: '{"_time":"21:00 - 23:00"}' },
    { id: '2099-01-11', day: 'Sunday', session_date: '2099-01-11', capacity: 12, status: 'open', created_at: 2, bike_slots: '{"_time":"21:00 - 23:00"}' },
  ],
  bikes: [{ id: 'b1', name: 'B1', size: 'M', type: 'Road', status: 'available', rental_price: 57.5 }],
  queue_entries: [],
};

test('?rent=Road opens the next date that rents Road, with Road picked', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', type_preference: 'Hybrid' });
  await page.goto('/?rent=road&lang=en');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='customer' && S.selSession==='2099-01-11'`);
  expect(await page.evaluate('S.selEvent')).toBe('jcc');
  expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Road');
  expect(new URL(page.url()).search).toBe('?lang=en');
  expect(await page.evaluate(`sessionStorage.getItem('cq_open_event')`)).toBeNull();
});

test('an unknown type falls back to the event picker', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/?rent=Unicycle&lang=en');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded`);
  await page.waitForTimeout(300);
  expect(await page.evaluate('S.view')).toBe('landing');
  expect(new URL(page.url()).search).toBe('?lang=en');
  expect(await page.evaluate(`sessionStorage.getItem('cq_open_event')`)).toBeNull();
});

test('a type no date rents leaves the rider on the event picker', async ({ page }) => {
  const fx = { ...fixtures, sessions: fixtures.sessions.map(s => ({ ...s, closed_types: ['Kids'] })) };
  await stubSupabase(page, fx);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/?rent=Kids');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded`);
  await page.waitForTimeout(300);
  expect(await page.evaluate('S.view')).toBe('landing');
  expect(await page.evaluate(`sessionStorage.getItem('cq_open_event')`)).toBeNull();
});

test('a signed-out visitor keeps the rental link for after signing in', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await page.goto('/?rent=Road%20Carbon');
  await waitForSb(page);
  expect(new URL(page.url()).search).toBe('');
  expect(JSON.parse(await page.evaluate(`sessionStorage.getItem('cq_open_event')`) as string)).toEqual({ ev: 'jcc', session: null, rent: 'Road Carbon' });
  await page.evaluate(`localStorage.setItem('cq_session', JSON.stringify({ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', session_token: 'tok-spec' })); S.loggedIn = getSession(); renderLandingAvail();`);
  await page.waitForFunction(`S.view==='customer' && S.selSession==='2099-01-09'`);
  expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Road Carbon');
});
