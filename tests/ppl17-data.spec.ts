import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// People round (2026-12-17), the data slice: one account finder ranked and in bold (1), every held referral counted (2),
// New nationalities' Got it shared by every desk (3), Duplicates on the whole record and joined groups (4), the
// follow-ups pill as the bell (6), Monthly active that counts riders (7), Flagged read by what changed and paged (8),
// select mode on string ids (9) and the account window's Stats from the server (10). Invented people only.

const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const customers = [
  { id: 'c1', name: 'Amer Hayan Tulimat', phone: '+966551230001', email: 'amer@example.test', created_at: '2026-01-05T10:00:00Z' },
  { id: 'c2', name: 'Amer Tulimat', phone: '0551230001', email: 'amer2@example.test', created_at: '2026-02-05T10:00:00Z' },
  { id: 'c3', name: 'Amer T', phone: '0559990003', email: 'amer2@example.test', created_at: '2026-03-05T10:00:00Z' },
  { id: 'c4', name: 'Samira Hamer', phone: '0559990004', email: 'samira@example.test', created_at: '2026-03-05T10:00:00Z', nationality: 'Iceland' },
];
const held = Array.from({ length: 250 }, (_, i) => ({ friend_id: `f${i}`, referrer_id: 'c1', created_at: ago(i % 20), device: 'd1', held: true }));
const flags = [
  { id: 'fl1', customer_id: 'c1', fields: ['name'], status: 'pending', flagged_by: 'Spec', flagged_at: ago(2), answered_at: null, changes: {} },
  { id: 'fl2', customer_id: 'c2', fields: ['email'], status: 'answered', flagged_by: 'Spec', flagged_at: ago(3), answered_at: ago(1), changes: {} },
];
// staff_customer_stats, the new shape: ten figures, then the favourite type, the average rating, how many rated, the first booking
const stats = [
  ['c1', 2, 2, 0, '2026-01-10', ago(5).slice(0, 10), 0, 0, 60, 100, 'Mountain', 8.5, 2, '2026-01-09T10:00:00Z'],
  ['c2', 9, 9, 0, '2026-01-10', '2026-02-10', 0, 0, 60, 100, 'Road', null, 0, '2026-01-09T10:00:00Z'],
];

async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await stubSupabase(page, {
    sessions: [], queue_entries: [], bikes: [], customers, tags: [], customer_tags: [], referrals: held, customer_flags: flags,
    staff_options: [], 'rpc:staff_customer_stats': stats, 'rpc:staff_last_seen': [], ...extra,
  });
  await page.addInitScript(() => localStorage.setItem('cq_role', 'admin'));
  await unlockStaff(page);
  await page.goto('/bookings');
  await staffReady(page);
  await waitForSb(page);
  await page.evaluate('window.__S = S'); // the app's state object, for the checks below
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ev = <T>(page: Page, fn: () => T) => page.evaluate(fn as any) as Promise<T>;

test.describe('@staff People round: the data slice', () => {
  test('one account finder: phone forms, ranked, in bold; Wallets finds 05 for +9665', async ({ page }) => {
    await boot(page);
    const r = await ev(page, () => {
      const w = window as unknown as Record<string, (...a: unknown[]) => unknown>;
      const cs = (window as unknown as { __S: { customers: { id: string }[] } }).__S.customers;
      const byPhone = (w._pplAcctFind(cs, '0551230001', 8) as { id: string }[]).map((c) => c.id).sort();
      const ranked = (w._pplAcctFind(cs, 'amer tulimat', 8) as { id: string }[]).map((c) => c.id);
      return { byPhone, first: ranked[0], hl: w._pplHl('Amer Hayan Tulimat', 'amer tul'), hlNone: w._pplHl('Amer', '0555') };
    });
    expect(r.byPhone).toEqual(['c1', 'c2']);
    expect(r.first).toBe('c2'); // the name itself before the one with a middle name
    expect(r.hl).toBe('<mark class="ppl-hl">Amer</mark> Hayan <mark class="ppl-hl">Tul</mark>imat');
    expect(r.hlNone).toBe('Amer');
    const html = await ev(page, () => { const w = window as unknown as { __S: { _cwQ: string }; _cwListHtml: () => string }; w.__S._cwQ = '0551230001'; return w._cwListHtml(); });
    expect(html).toContain('Amer Hayan Tulimat');
  });

  test('every held referral is counted, past 200', async ({ page }) => {
    await boot(page);
    await ev(page, () => { const w = window as unknown as { __S: Record<string, unknown>; _refHeldPoll: () => void }; w.__S._refHeldBusy = false; w.__S._refAhOff = false; w._refHeldPoll(); });
    await expect.poll(() => ev(page, () => ((window as unknown as { __S: { _refHeld?: unknown[] } }).__S._refHeld || []).length)).toBe(250);
  });

  test('Got it on New nationalities goes on the shared list', async ({ page }) => {
    await boot(page);
    const sent: string[] = [];
    page.on('request', (q) => { if (/staff_options/.test(q.url()) && q.method() !== 'GET') sent.push(q.postData() || ''); });
    await ev(page, () => (window as unknown as { _natNewAck: () => Promise<void> })._natNewAck());
    await expect.poll(() => sent.join('|')).toContain('natnew_ok');
    expect(sent.join('|')).toContain('c4');
  });

  test('Duplicates: groups sharing an account are one, the keeper from the whole record', async ({ page }) => {
    await boot(page);
    await ev(page, () => (window as unknown as { _n6pCsEnsure: (f: boolean) => Promise<void> })._n6pCsEnsure(true));
    const g = await ev(page, () => {
      const w = window as unknown as { _dupGroupsNow: () => { key: string; whys: string[]; accts: { id: string }[] }[] };
      return w._dupGroupsNow().map((x) => ({ ids: x.accts.map((c) => c.id), whys: x.whys.slice().sort() }));
    });
    expect(g.length).toBe(1);
    expect(g[0].ids[0]).toBe('c2'); // 9 bookings on the server, none on this device
    expect(g[0].ids.slice().sort()).toEqual(['c1', 'c2', 'c3']);
    expect(g[0].whys).toEqual(['email', 'phone']);
  });

  test('the follow-ups pill counts mine and nobody\'s, as the bell', async ({ page }) => {
    await boot(page);
    const n = await ev(page, () => {
      const w = window as unknown as { _fup: () => { rows: Map<string, unknown> }; _fupDue: () => number; todayStr: () => string };
      localStorage.setItem('cq_role_uid', 'me');
      const d = w.todayStr(), rows = w._fup().rows;
      rows.clear();
      rows.set('1', { id: 1, customer_id: 'c1', due_on: d, assignee: null, done_at: null });
      rows.set('2', { id: 2, customer_id: 'c2', due_on: d, assignee: 'me', done_at: null });
      rows.set('3', { id: 3, customer_id: 'c3', due_on: d, assignee: 'someone-else', done_at: null });
      return w._fupDue();
    });
    expect(n).toBe(2);
  });

  test('Monthly active counts a rider who rode this month though the app was never opened', async ({ page }) => {
    await boot(page);
    const r = await ev(page, () => {
      const w = window as unknown as { _pplMauHit: (c: unknown, s: unknown) => boolean; _ksaDaysAgo: (n: number) => string };
      const c = { id: 'zz' };
      return [w._pplMauHit(c, { lastRide: w._ksaDaysAgo(3) }), w._pplMauHit(c, { active30: true }), w._pplMauHit(c, { lastRide: w._ksaDaysAgo(60) })];
    });
    expect(r).toEqual([true, true, false]);
  });

  test('Flagged reads its columns, then only what changed; it opens on Pending', async ({ page }) => {
    await boot(page);
    const urls: string[] = [];
    page.on('request', (q) => { if (/customer_flags/.test(q.url())) urls.push(decodeURIComponent(q.url())); });
    await ev(page, () => { const w = window as unknown as { __S: Record<string, unknown>; _loadFlags: () => Promise<void> }; w.__S._flags = null; w.__S._flagsBusy = false; return w._loadFlags(); });
    await ev(page, () => (window as unknown as { _loadFlags: () => Promise<void> })._loadFlags());
    expect(urls.length).toBeGreaterThanOrEqual(2);
    expect(urls[0]).toContain('select=id,customer_id,fields,status');
    expect(urls[0]).not.toContain('answered_at.gt');
    expect(urls[urls.length - 1]).toContain('answered_at.gt.');
    const html = await ev(page, () => (window as unknown as { _commFlagged: () => string })._commFlagged());
    expect(html).toContain('data-flag-id="fl1"');
    expect(html).not.toContain('data-flag-id="fl2"'); // answered: not under Pending
  });

  test('select mode keeps string ids', async ({ page }) => {
    await boot(page);
    const r = await ev(page, () => {
      const w = window as unknown as { __S: { amSel: Set<string> | null }; _amSelOn: (id: unknown) => boolean };
      w.__S.amSel = new Set(['42']);
      return [w._amSelOn(42), w._amSelOn('42'), w._amSelOn('7')];
    });
    expect(r).toEqual([true, true, false]);
  });

  test('the account window\'s Stats take the favourite type and rating from the server', async ({ page }) => {
    await boot(page);
    await ev(page, () => (window as unknown as { _n6pCsEnsure: (f: boolean) => Promise<void> })._n6pCsEnsure(true));
    await ev(page, () => (window as unknown as { openAccountHistory: (id: string) => void }).openAccountHistory('c1'));
    const box = page.locator('#cust-modal');
    await box.locator('.ah-tabs [data-ah-tab="stats"]').click(); // the window builds the part on show only (item 9)
    await expect(box).toContainText('8.5/10');
    await expect(box).toContainText(/Mountain/);
  });
});
