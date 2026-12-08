import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// The UX round of 2026-12-08, the staff side on touch (the report "Staff and booking app UX review": "The roster's small
// controls and 11 px labels are the outdoor risk"). Under a coarse pointer every control on Bookings is a 44px target at
// every width (the row's own marks as a larger hit area, so a row keeps its columns) and the roster stays in its box;
// a staff phone shows no words under 12px; .btn-muted is .btn-secondary's look; a locked Remove says why when tapped;
// the simple phone view keeps Lockers and the Waitlist; the booth's charts and Merch > Look read the theme's tokens.
// All traffic stubbed; invented data on a fixed clock.

const NOW = Date.parse('2026-09-24T17:30:00Z'); // Thursday 24 September 2026, 20:30 in Riyadh
const RUN = '2026-09-26';
const TODAY = '2026-09-24';
const sess = (d: string, o: Record<string, unknown> = {}) => ({ id: d, day: 'Thursday', session_date: d, capacity: 40, status: 'open', location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), created_at: 1, ...o });
const sessions = [sess(TODAY)];
const q = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, session_id: TODAY, session_day: 'Thursday', session_date: TODAY, queue_num: n, name: 'Rider ' + n, status: 'waiting', paid: false,
  price: 80, type_preference: 'Hybrid', size: 'M', height: 172, phone: '05500000' + String(n).padStart(2, '0'), registered_at: '2026-09-15T10:00:00Z', ...o,
});
const G = { group_id: 'g1', group_name: 'Two Friends' };
const queue_entries = [
  q('w1', 1, { name: 'Wafa Waiting', walk_in: true }),
  q('w2', 2, { name: 'Walid Paid', paid: true, desk_note: 'Bring the blue helmet from the van, the one with the long strap' }),
  q('r1', 3, { name: 'Rana Reserved', reserved: true, reserved_bike_no: '12' }),
  q('a1', 4, { name: 'Adel Onbike', status: 'active', paid: true, checked_in_at: '2026-09-24T17:00:00Z' }),
  q('d1', 5, { name: 'Dina Done', status: 'done', paid: true, ride_duration: 60 }),
  q('n1', 6, { name: 'Nour Noshow', status: 'noshow' }),
  q('l1', 8, { name: 'Lina Waitlist', status: 'waitlist', waitlist_num: 1 }),
  q('p1', 9, { ...G, name: 'Party One' }),
  q('p2', 10, { ...G, name: 'Party Two' }),
];

async function open(page: Page, width: number, o: { theme?: string; data?: Record<string, unknown> } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, queue_entries, ...(o.data || {}) });
  await unlockStaff(page);
  if (o.theme) await page.addInitScript((th) => localStorage.setItem('cq_staff_theme', th), o.theme);
  await page.goto('/');
  await waitForSb(page);
  await staffReady(page);
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${TODAY}';S._sfPicked=true;S.sfStatus='all';S.sfSearch='';S.sfSelected=[];S.sfShowFinished=true;renderStaffQueue()`);
  await expect(page.locator('#q-results [data-id="w1"]').first()).toBeVisible();
}

// A control's tap area: its own box, or the larger ::after laid over it (a row's marks keep their drawn size).
const hits = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('#tab-queue')!;
  const small: string[] = [];
  root.querySelectorAll('button,a[href]').forEach((e) => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width || !r.height || cs.visibility === 'hidden') return;
    const a = getComputedStyle(e, '::after');
    const over = a.content !== 'none' && a.position === 'absolute';
    const w = Math.max(r.width, over ? parseFloat(a.width) || 0 : 0), h = Math.max(r.height, over ? parseFloat(a.height) || 0 : 0);
    if (w < 43.5 || h < 43.5) small.push(`${e.tagName}.${e.getAttribute('class') || ''} ${Math.round(w)}x${Math.round(h)}`);
  });
  const wrap = root.querySelector('.queue-table-desktop-wrap') as HTMLElement | null;
  const shown = !!wrap && wrap.offsetWidth > 0;
  return { coarse: matchMedia('(pointer:coarse)').matches, small: [...new Set(small)], page: document.documentElement.scrollWidth - document.documentElement.clientWidth, box: shown ? wrap!.scrollWidth - wrap!.clientWidth : 0 };
});

test.describe('@staff:bookings the roster on touch', () => {
  test.use({ hasTouch: true });
  for (const width of [390, 768, 1024, 1280]) {
    test(`at ${width}px every control on Bookings is a 44px target and the page does not scroll sideways`, async ({ page }) => {
      await open(page, width);
      const m = await hits(page);
      expect(m.coarse).toBe(true);
      expect(m.small).toEqual([]);
      expect(m.page).toBeLessThanOrEqual(0);
      if (width >= 1280) expect(m.box, 'the roster inside its box').toBeLessThanOrEqual(0); // under 1280px the table scrolls in its box, as before
    });
  }
  test('the roster stays in its box at 1280px in the booth too, the widest theme', async ({ page }) => {
    await open(page, 1280, { theme: 'booth' });
    const m = await hits(page);
    expect(m.small).toEqual([]);
    expect(m.page).toBeLessThanOrEqual(0);
    expect(m.box).toBeLessThanOrEqual(0);
  });
  test('a mouse keeps the desk sizes: the row action is 38px, the figure chips 28px', async ({ browser }) => {
    const ctx = await browser.newContext({ hasTouch: false, viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await open(page, 1280);
    expect(await page.locator('#tab-queue .queue-table .rq-act').first().evaluate((e) => e.getBoundingClientRect().height)).toBe(38);
    expect(await page.locator('#tab-queue .stat-chip-clickable').first().evaluate((e) => e.getBoundingClientRect().height)).toBe(28); // the figures' first line is 28px since the Bookings layout round (2026-12-08)
    await ctx.close();
  });
  // The header's tools already fold on a phone. On a tablet they were measured before folding them there too: the
  // buttons sit on one row from 768px, an approval night's included, so the tablet keeps them in sight.
  for (const width of [768, 1023]) {
    test(`at ${width}px the Bookings header keeps its buttons on one row (no Desk tools fold needed)`, async ({ page }) => {
      const on = { session_id: RUN, session_day: 'Saturday', session_date: RUN, price: 0 };
      await open(page, width, { data: {
        sessions: [sess(TODAY), sess(RUN, { day: 'Saturday', event_kind: 'community', ride_kind: 'runher', spots: 20, bike_slots: JSON.stringify({ _time: '06:00 - 08:00' }) })],
        queue_entries: [...queue_entries, q('x1', 1, { ...on, name: 'Runner Rida', approval: 'pending' }), q('x2', 2, { ...on, name: 'Runner Two', approval: 'approved' })],
      } });
      for (const sid of [TODAY, RUN]) {
        await page.evaluate(`S.sfSession='${sid}';renderStaffQueue()`);
        const btns = page.locator('#tab-queue .rq-hacts').locator('button:visible');
        await expect(btns.first()).toBeVisible();
        const tops = await btns.evaluateAll((l) => [...new Set(l.map((b) => Math.round(b.getBoundingClientRect().top)))]);
        expect(tops, sid).toHaveLength(1);
      }
      await expect(page.locator('#tab-queue .rq-hacts .sh-more .sh-ml')).toBeVisible(); // More actions, not the phone's Desk tools
    });
  }
});

test.describe('@staff:bookings staff words on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('nothing on Bookings is under 12px, nor a label hint, a tab count or the sponsor report\'s tags', async ({ page }) => {
    await open(page, 390);
    const tiny = await page.evaluate(() => {
      const o: string[] = [], root = document.querySelector('#view-staff')!, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const t = w.currentNode as Text, p = t.parentElement!;
        if (!t.data.trim() || !p.getBoundingClientRect().width) continue;
        if (parseFloat(getComputedStyle(p).fontSize) < 12) o.push(p.className + ': ' + t.data.trim().slice(0, 20));
      }
      for (const k of ['label-hint', 'tab-badge', 'sp-an-grp', 'sp-an-tag']) {
        const e = document.createElement('span'); e.className = k; e.textContent = '1'; document.querySelector('#tab-queue')!.appendChild(e);
        if (parseFloat(getComputedStyle(e).fontSize) < 12) o.push(k);
        e.remove();
      }
      return o;
    });
    expect(tiny).toEqual([]);
  });
});

test.describe('@staff:bookings one quiet button, locked controls, booth tokens', () => {
  test('.btn-muted draws as .btn-secondary: the same edge, lift and fill', async ({ page }) => {
    await open(page, 1280);
    const look = await page.evaluate(() => ['btn-sm btn-muted', 'btn-sm btn-secondary'].map((c) => {
      const b = document.createElement('button'); b.className = c; b.textContent = 'x'; document.querySelector('#tab-queue')!.appendChild(b);
      const s = getComputedStyle(b), v = [s.borderTopColor, s.borderTopWidth, s.boxShadow, s.backgroundColor, s.color, s.minHeight, s.fontSize].join('|');
      b.remove(); return v;
    }));
    expect(look[0]).toBe(look[1]);
  });
  test('a locked control says why when tapped, as an error, and looks disabled', async ({ page }) => {
    await open(page, 1280);
    await page.evaluate(`(()=>{const b=document.createElement('button');b.className='btn-sm btn-red';b.id='ux8-lock';b.setAttribute('aria-disabled','true');b.setAttribute('data-on-click',JSON.stringify(['_whyLocked','hasBookingsTitle']));b.textContent='Delete';document.querySelector('#tab-queue').appendChild(b);})()`);
    const b = page.locator('#ux8-lock');
    await expect(b).toBeDisabled();
    expect(await b.evaluate((e) => getComputedStyle(e).opacity)).toBe('0.3');
    await b.dispatchEvent('click'); // on the button itself: a phone's floating Walk-in and Scan pair can lie over a forced tap's point
    await expect(page.locator('#toast-container .toast.error[role="alert"]')).toHaveText('Has bookings');
  });
  test('the booth has its own chart colours, each readable on white, and Merch > Look reads the desk\'s tokens', async ({ page }) => {
    await open(page, 1280, { theme: 'booth' });
    const r = await page.evaluate(() => {
      const cs = getComputedStyle(document.body), lum = (hex: string) => { const n = parseInt(hex.slice(1), 16), f = (v: number) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
      const out: Record<string, number> = {};
      for (const k of ['--ck-1', '--ck-2', '--ck-3', '--ck-4', '--ck-5', '--ck-6', '--ck-cmp', '--ck-tick', '--ck-st-warn', '--ck-st-bad']) out[k] = 1.05 / (lum(cs.getPropertyValue(k).trim()) + .05);
      const m = getComputedStyle(document.querySelector('#tab-merch')!);
      return { out, merch: ['--ink', '--ink-2', '--ink-3', '--line', '--line-2', '--card'].map((k) => m.getPropertyValue(k).trim()) };
    });
    for (const [k, v] of Object.entries(r.out)) expect(v, k).toBeGreaterThanOrEqual(k === '--ck-tick' ? 7 : 6.5);
    expect(r.merch).toEqual(['#000000', '#2e2e2e', '#2e2e2e', '#4d4d4d', '#333333', '#ffffff']);
  });
});
