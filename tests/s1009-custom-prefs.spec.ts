import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Personal customisation (2026-10-09, the staff research report section 4): a staffer's own choices kept on the
// account (staff.prefs through staff_my_prefs, migration 20261009190000) with this device's copy read at once,
// and this device's text size and density. Without the function everything stays on the device.

const sent: Record<string, unknown>[] = [];
async function open(page: Page, x: Record<string, unknown> = {}, path = '/settings') {
  sent.length = 0;
  page.on('request', (r) => {
    if (/\/rest\/v1\/rpc\/staff_my_prefs/.test(r.url()) && r.method() === 'POST') sent.push(r.postDataJSON());
  });
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [], ...x });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
// The same browser opened again: its storage is shared with the page before it, its stubs are not.
async function secondTab(context: BrowserContext, path: string) {
  const p = await context.newPage();
  await stubSupabase(p, { sessions: [], bikes: [], queue_entries: [] });
  await p.goto(path);
  await waitForSb(p);
  return p;
}

test.describe('@staff:settings personal customisation', () => {
  test('Start on opens the chosen section when no address names one; an address still wins', async ({ page, context }) => {
    await open(page);
    await page.selectOption('#set-start', 'inventory');
    expect(await page.evaluate(`_pref('start')`)).toBe('inventory');
    const p2 = await secondTab(context, '/');
    await expect.poll(() => p2.evaluate('S.staffTab')).toBe('inventory');
    const p3 = await secondTab(context, '/history');
    expect(await p3.evaluate('S.staffTab')).toBe('history');
    // a section the account may not open is not a start
    await p2.evaluate(`S._myView=['queue'];`);
    expect(await p2.evaluate('_startTab()')).toBe('');
  });

  test('the phone tab bar shows the sections picked, at most four', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    const box = (k: string) => page.locator(`#tab-settings input[data-set-tb="${k}"]`);
    await expect(box('queue')).toBeChecked();
    await box('sessions').uncheck(); // an admin's usual four: Bookings, Sessions, People, Sales (2026-11-06)
    await box('history').check();
    await expect(page.locator('#staff-tabbar .tb-btn[data-tb]')).toHaveCount(5); // the four, and Forgot password, always on the bar (2026-12-11)
    expect(await page.locator('#staff-tabbar .tb-btn[data-tb]').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.tb)))
      .toEqual(['queue', 'community', 'cashier', 'history', 'forgotpw']);
    expect(await page.evaluate(`_pref('tabbar')`)).toEqual(['queue', 'community', 'cashier', 'history']);
    // four picked: the rest cannot be ticked until one goes
    await expect(box('team')).toBeDisabled();
    await page.click('#set-tb-reset');
    expect(await page.evaluate(`_pref('tabbar',null)`)).toBeNull();
    await expect(page.locator('#staff-tabbar .tb-btn[data-tb]')).toHaveCount(5); // the four, and Forgot password, always on the bar (2026-12-11)
    await expect(page.locator('#staff-tabbar .tb-btn[data-tb="sessions"]')).toBeAttached();
  });

  test('filters are kept per section across a reload, and Reset filters puts them back', async ({ page, context }) => {
    await open(page, {}, '/history');
    await page.evaluate(`S.histStatus='noshow';S.histSort='name';setStaffTab('queue')`);
    expect(await page.evaluate(`_pref('state.history')`)).toEqual({ histStatus: 'noshow', histSort: 'name' });
    const p2 = await secondTab(context, '/history');
    await expect.poll(() => p2.evaluate('S.histStatus')).toBe('noshow');
    await p2.evaluate(`setStaffTab('settings')`);
    await p2.click('#set-st-reset');
    expect(await p2.evaluate('S.histStatus')).toBe('all');
    expect(await p2.evaluate(`_pref('state.history',null)`)).toBeNull();
  });

  test('the Bikes layout (grid or table) is remembered like Inventory\'s', async ({ page }) => {
    await open(page, {}, '/inventory');
    await page.evaluate(`_stLoad('bikes');S.bkView=S.bkView==='grid'?'table':'grid';_stSaveAll()`);
    const v = await page.evaluate('S.bkView');
    expect(await page.evaluate(`_pref('state.bikes')`)).toEqual({ bkView: v });
  });

  test('text size zooms the staff page, and 130% at 320px never scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page);
    await page.click('#tab-settings [data-set-fs="130"]');
    await expect(page.locator('html')).toHaveAttribute('data-staff-fs', '130');
    await expect(page.locator('#tab-settings [data-set-fs="130"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(`getComputedStyle(document.body).zoom`)).toBe('1.3');
    for (const tab of ['settings', 'queue']) {
      await page.evaluate(`setStaffTab('${tab}')`);
      const over = await page.evaluate(`document.documentElement.scrollWidth-document.documentElement.clientWidth`);
      expect(over, tab).toBeLessThanOrEqual(1);
    }
    await page.evaluate(`setStaffTab('settings')`);
    await page.click('#tab-settings [data-set-fs="100"]');
    expect(await page.evaluate(`document.documentElement.hasAttribute('data-staff-fs')`)).toBe(false);
  });

  // full review 2026-12-25 css-1#2: a zoomed page grows vh by the zoom too, so a long dialog ran off the top and the bottom
  test('at 130% a long dialog stays on the screen: lockers, store, volunteers, questions and the plain boxes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.click('#tab-settings [data-set-fs="130"]');
    for (const h of [800, 700]) for (const w of [1280, 390]) {
      await page.setViewportSize({ width: w, height: h });
      const out = await page.evaluate(() => {
        const kinds: [string, string][] = [...['lk-ed', 'lk-as', 'sto-pe', 'sto-dlg', 'pay-rf', 'sps-dlg', 'sps-sup', 'spc-dlg', 'mks-pop'].map((i) => [i, 'confirm-box'] as [string, string]),
          ['ask-pop', 'confirm-box ask-box'], ['z-vm', 'confirm-box vm-dlg'], ['z-cm', 'cm-box'], ['z-mb', 'modal-box']];
        const bad: string[] = [];
        for (const [id, cls] of kinds) {
          const old = document.getElementById(id), m = document.createElement('div'); if (old) old.id = id + '-old'; m.id = id;
          m.innerHTML = `<div class="modal-backdrop"><div class="${cls}"><div class="chrome-dbody">${'<p>A long line of a long dialog</p>'.repeat(80)}</div></div></div>`;
          document.body.appendChild(m);
          m.getAnimations({ subtree: true }).forEach((x) => x.finish()); // where it settles, not where it slides in from
          const r = m.querySelector('.modal-backdrop')!.firstElementChild!.getBoundingClientRect();
          if (r.top < -0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.right > innerWidth + 0.5 || r.height < 300) bad.push(`${id} ${Math.round(r.top)}..${Math.round(r.bottom)} ${Math.round(r.left)}..${Math.round(r.right)}`);
          m.remove(); if (old) old.id = id;
        }
        return bad;
      });
      expect(out, `${w}x${h}`).toEqual([]);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#tab-settings [data-set-fs="100"]');
  });

  // the review of f7: a max-height with a var() in it is not dropped for an unknown unit, it becomes none, and the vh line before it is lost
  test('a browser without the dvh unit still keeps a long dialog inside the screen', async ({ page }) => {
    // an old browser is stood in for by a unit no browser knows, in every rule and in the @supports question
    let seen = 0;
    await page.route(/\/(styles|app)\.css(\?|$)/, async (route) => {
      const res = await route.fetch();
      const css = await res.text();
      seen += (css.match(/\ddvh/g) || []).length;
      await route.fulfill({ response: res, body: css.replace(/(\d)dvh/g, '$1zzh') });
    });
    await open(page);
    expect(seen).toBeGreaterThan(0);
    for (const w of [1280, 390]) {
      await page.setViewportSize({ width: w, height: 700 });
      const out = await page.evaluate(() => {
        const bad: string[] = [];
        for (const [id, cls] of [['z-cb', 'confirm-box'], ['lk-ed', 'confirm-box'], ['sto-pe', 'confirm-box'], ['sps-dlg', 'confirm-box'], ['spc-dlg', 'confirm-box'], ['mks-pop', 'confirm-box'],
          ['ask-pop', 'confirm-box ask-box'], ['z-cm', 'cm-box'], ['z-cmc', 'confirm-box cm-box'], ['z-mb', 'modal-box']]) {
          const old = document.getElementById(id), m = document.createElement('div'); if (old) old.id = id + '-old'; m.id = id;
          m.innerHTML = `<div class="modal-backdrop"><div class="${cls}"><div class="chrome-dbody">${'<p>A long line of a long dialog</p>'.repeat(80)}</div></div></div>`;
          document.body.appendChild(m);
          m.getAnimations({ subtree: true }).forEach((x) => x.finish());
          const el = m.querySelector('.modal-backdrop')!.firstElementChild!, r = el.getBoundingClientRect();
          if (getComputedStyle(el).maxHeight === 'none' || r.top < -0.5 || r.bottom > innerHeight + 0.5) bad.push(`${id} ${getComputedStyle(el).maxHeight} ${Math.round(r.top)}..${Math.round(r.bottom)}`);
          m.remove(); if (old) old.id = id;
        }
        return bad;
      });
      expect(out, `${w}`).toEqual([]);
    }
  });

  // The last look of 2026-12-25 (css-1, css-2): what is sized on the window, not only the dialogs, is divided by the zoom
  test('at 115% and 130% the sections menu and the rail end inside the window, their last entry in reach', async ({ page }) => {
    await open(page);
    for (const fs of ['115', '130']) for (const [w, h] of [[390, 700], [1024, 700], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(`localStorage.setItem('cq_text_size','${fs}');_uiApply();scrollTo(0,0)`);
      if (w < 1024) await page.click('#snav-burger');
      const at = await page.evaluate(() => {
        const nav = document.getElementById('staff-tab-nav')!;
        nav.getAnimations({ subtree: true }).forEach((x) => { try { x.finish(); } catch { /* an endless one */ } });
        nav.scrollTop = nav.scrollHeight;
        const last = [...nav.querySelectorAll('button')].filter((b) => b.getClientRects().length).pop()!, r = last.getBoundingClientRect();
        return { ends: Math.round(nav.getBoundingClientRect().bottom), last: Math.round(r.bottom), hit: last.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
      });
      expect(at.ends, `${w}x${h} ${fs}`).toBeLessThanOrEqual(w < 1024 ? h - 48 : h); // the phone's menu leaves room under it: a tap there closes it
      expect(at.last, `${w}x${h} ${fs}`).toBeLessThanOrEqual(at.ends);
      expect(at.hit, `${w}x${h} ${fs}`).toBe(true);
      if (w < 1024) await page.keyboard.press('Escape');
    }
  });
  test('at 115% and 130% the search, the bell, the scanner and a photo stay between the sides of the screen', async ({ page }) => {
    await open(page);
    for (const lang of ['en', 'ar']) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.selectOption('#set-lang', lang);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      for (const fs of ['115', '130']) for (const [w, h] of [[390, 700], [1024, 700]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(`localStorage.setItem('cq_text_size','${fs}');_uiApply()`);
        const out = await page.evaluate(async () => {
          const w = window as unknown as Record<string, (x?: unknown) => void>, bad: string[] = [];
          const box = (name: string, sel: string) => {
            const el = document.querySelector(sel)!;
            el.parentElement!.getAnimations({ subtree: true }).forEach((x) => { try { x.finish(); } catch { /* an endless one */ } });
            const r = el.getBoundingClientRect();
            if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.width < 250) bad.push(`${name} ${Math.round(r.left)}..${Math.round(r.right)}`);
          };
          w._gsOpen(); box('search', '#gs-panel .gs-box'); w._gsClose();
          w._ntOpen(); box('bell', '#nt-panel .nt-box'); w._ntClose();
          w.openScanModal(); box('scanner', '#scan-modal .bkm-sbox'); w.closeScanModal();
          const img = new Image(); img.src = '/icon-512.png'; await img.decode();
          w._photoZoom(img);
          const big = document.querySelector('#photo-lightbox img') as HTMLImageElement; await big.decode();
          box('photo', '#photo-lightbox img'); big.click();
          return bad;
        });
        expect(out, `${lang} ${w}x${h} ${fs}`).toEqual([]);
      }
    }
  });

  test('compact density packs tables on a laptop and leaves a phone\'s targets alone', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page);
    await page.click('#tab-settings [data-set-dn="compact"]');
    await expect(page.locator('html')).toHaveAttribute('data-staff-density', 'compact');
    expect(await page.evaluate('S.queueDensity')).toBe('compact');
    const pad = () => page.evaluate(`getComputedStyle(document.querySelector('#tab-settings .set-tog')).paddingTop`);
    expect(await pad()).toBe('6px');
    await page.setViewportSize({ width: 390, height: 800 });
    expect(await pad()).toBe('10px');
    const seg = await page.locator('#tab-settings [data-set-dn="compact"]').boundingBox();
    expect(seg!.height).toBeGreaterThanOrEqual(44);
  });

  test('the language can be changed on Settings too', async ({ page }) => {
    await open(page);
    await page.selectOption('#set-lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('#set-h-pers')).toHaveText('تفضيلاتي');
    expect(await page.evaluate(`document.getElementById('lang-btn').value`)).toBe('ar');
  });

  test('without the database function the choices stay on the device and nothing complains', async ({ page }) => {
    await open(page);
    await page.evaluate(`S._staffAuthed=true`);
    await page.selectOption('#set-start', 'history');
    await expect.poll(() => sent.length, { timeout: 5000 }).toBe(1);
    await expect.poll(() => page.evaluate('!!S._prefNoDb')).toBe(true);
    await expect(page.locator('#toast-container .toast.error')).toHaveCount(0);
    const c = JSON.parse(await page.evaluate(`localStorage.getItem('cq_prefs')`) as string);
    expect(c.v.start).toBe('history');
    expect(c.dirty).toContain('start');
  });

  test('with the function the changed keys go up, and the account\'s copy comes back over the device\'s', async ({ page }) => {
    await open(page, { 'rpc:staff_my_prefs': { start: 'history', tabbar: ['queue', 'history'] } });
    await page.evaluate(`S._staffAuthed=true`);
    await page.selectOption('#set-start', 'history');
    await expect.poll(() => sent.length, { timeout: 5000 }).toBe(1);
    expect(sent[0]).toEqual({ p_set: { start: 'history' } });
    await expect.poll(() => page.evaluate(`JSON.stringify(_pref('tabbar'))`)).toBe('["queue","history"]');
    expect(await page.evaluate(`Object.keys(S._prefDirty)`)).toEqual([]);
    // the row read at sign-in carries the account's prefs; a key changed here and not yet sent stays this device's
    await page.evaluate(`S._prefDirty.start=1;S._prefs.start='workshop';S._prefSrv={start:'queue',tabbar:['cashier']};_ntSync()`);
    expect(await page.evaluate(`_pref('start')`)).toBe('workshop');
    expect(await page.evaluate(`JSON.stringify(_pref('tabbar'))`)).toBe('["cashier"]');
  });
});
