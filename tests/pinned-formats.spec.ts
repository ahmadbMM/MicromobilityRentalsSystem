import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubSupabase, waitForSb, loadStaffHalf } from './helpers/supabase';

// The eleven languages (UX round 2026-12-08): every date, time and number the app prints goes through one helper
// family (_dtf, _fmtD, _fmtN) that pins the Gregorian calendar, Western digits, Riyadh's clock and a stated hour
// cycle, whatever the phone's own language says. ar-SA defaults to Arabic-Indic digits (and to the Hijri calendar
// on older engines), Bengali and Nepali to their own digits: a booking code, a price and a time must read the same
// for the rider and for the desk.

const fixtures = { sessions: [], bikes: [], queue_entries: [] };
const OTHER_DIGITS = /[٠-٩۰-۹०-९০-৯]/;
const LRI = String.fromCharCode(0x2066), PDI = String.fromCharCode(0x2069);
const AT = '2026-12-05T03:00:00Z'; // Saturday 06:00 in Riyadh; 5 December 2026 is in Jumada II 1448

for (const locale of ['ar', 'ar-SA', 'bn', 'ne', 'hi', 'ur']) {
  test.describe(`a phone set to ${locale}`, () => {
    test.use({ locale, timezoneId: 'America/Los_Angeles' });
    test('prints Western digits, the Gregorian year and Riyadh time', async ({ page }) => {
      await stubSupabase(page, fixtures);
      await page.goto('/');
      await waitForSb(page);
      await loadStaffHalf(page);
      expect(await page.evaluate('navigator.language')).toBe(locale);
      expect(await page.evaluate('S.lang')).toBe(locale.slice(0, 2));
      const out = (await page.evaluate(`[
        shortDate('2026-12-05'),
        _fmtD(new Date('${AT}'),{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}),
        _fmtD(new Date('${AT}'),{},navigator.language),
        _fmtD(new Date('${AT}'),{dateStyle:'medium',timeStyle:'short'}),
        fmtStamp('${AT}'),
        _fmtN(12345.5),
        _sar(57.5),
        _money(12450,{isolate:false}),
        fmt12h('06:00 - 06:30'),
      ]`)) as string[];
      for (const s of out) expect(s, s).not.toMatch(OTHER_DIGITS);
      for (const i of [0, 1, 2, 3, 4]) { expect(out[i], out[i]).toContain('2026'); expect(out[i], out[i]).not.toContain('1448'); }
      for (const i of [1, 2, 3, 4]) expect(out[i], out[i]).toMatch(/(^|\D)0?6:00/); // 06:00 in Riyadh, not 19:00 on the phone's own clock
      expect(out[5]).toMatch(/12.?345/);
      expect(out[6]).toContain('57.50');
      expect(out[7]).toBe('SAR 12,450');
      // A locale written by hand, with no -u- extension, is pinned by the helper all the same.
      const ro = (await page.evaluate(`(()=>{const o=_dtf(navigator.language,{hour:'numeric',minute:'2-digit'}).resolvedOptions();return{c:o.calendar,n:o.numberingSystem,z:o.timeZone,h:o.hourCycle,want:_hcOf(navigator.language)};})()`)) as Record<string, string>;
      expect(ro.c).toBe('gregory');
      expect(ro.n).toBe('latn');
      expect(ro.z).toBe('Asia/Riyadh');
      expect(['h12', 'h23']).toContain(ro.h);
      expect(ro.h).toBe(ro.want);
    });
  });
}

test('the week starts on Sunday in every language, and no grid asks the locale', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await page.goto('/');
  await waitForSb(page);
  await loadStaffHalf(page);
  for (const lang of ['es', 'ms', 'fr', 'ar']) { // Monday-first (es, ms, fr) and Saturday-first (ar) by their own data
    await page.evaluate(`setLang('${lang}')`);
    await expect.poll(() => page.evaluate('S.lang')).toBe(lang);
    const [first, sunday, last, saturday] = (await page.evaluate(`[_dayShort(0),dayLabel('Sunday'),_dayShort(6),dayLabel('Saturday')]`)) as string[];
    expect(sunday.toLowerCase().startsWith(first.toLowerCase().replace(/\.$/, '').slice(0, 2)), `${lang}: ${first} / ${sunday}`).toBe(true);
    expect(saturday.toLowerCase().startsWith(last.toLowerCase().replace(/\.$/, '').slice(0, 2)), `${lang}: ${last} / ${saturday}`).toBe(true);
  }
  const src = readFileSync(resolve(__dirname, '../app.src.html'), 'utf8');
  expect(src).not.toMatch(/weekInfo|getWeekInfo|firstDay/);
});

test('no formatter is built outside the shared helper', () => {
  const code = readFileSync(resolve(__dirname, '../app.src.html'), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  expect(code.match(/\.toLocale(Date|Time)String\(/g) || []).toEqual([]);
  expect((code.match(/new Intl\.DateTimeFormat\(/g) || []).length).toBe(1); // _dtf itself
  expect(code).not.toMatch(/en-CA/); // a day key is _ksaYmd's arithmetic, never a formatted date read back
});

test('a filled-in WhatsApp message isolates names, codes, phones and times in an Arabic text only', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await page.goto('/');
  await waitForSb(page);
  await loadStaffHalf(page);
  const vars = `{first_name:'Ali',ar_name:'علي',code:'BD-12AB',phone:'+966 55 123 4567',time:'6:30 م',link:'https://x.sa/'}`;
  const ar = await page.evaluate(`_tplFill('مرحبا {first_name} و{ar_name}، رمزك {code}، {phone}، {time}\\n{link}\\nhttps://x.sa/t/{code}',${vars})`);
  expect(ar).toBe(`مرحبا ${LRI}Ali${PDI} وعلي، رمزك ${LRI}BD-12AB${PDI}، ${LRI}+966 55 123 4567${PDI}، 6:30 م\nhttps://x.sa/\nhttps://x.sa/t/BD-12AB`);
  const en = await page.evaluate(`_tplFill('Hi {first_name}, your code is {code}, {phone}',${vars})`);
  expect(en).toBe('Hi Ali, your code is BD-12AB, +966 55 123 4567');
});

test('Arabic and Hindi text is not tracked and its controls have room for marks', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stubSupabase(page, fixtures);
  for (const [lang, min] of [['ar', 1.5], ['hi', 1.45]] as const) {
    await page.goto('/?lang=' + lang);
    await waitForSb(page);
    const m = (await page.evaluate(`(()=>{const d=document.createElement('button');d.className='btn-primary';d.style.letterSpacing='3px';d.textContent='x';document.body.appendChild(d);
      const c=getComputedStyle(d),r={ls:c.letterSpacing,lh:parseFloat(c.lineHeight)/parseFloat(c.fontSize)};d.remove();
      const b=document.querySelector('.cust-bnav-btn span');r.ws=b?getComputedStyle(b).whiteSpace:'normal';return r;})()`)) as { ls: string; lh: number; ws: string };
    expect(['0px', 'normal']).toContain(m.ls);
    expect(m.lh).toBeGreaterThanOrEqual(min - 0.01);
    expect(m.ws).toBe('normal');
  }
});

test('times, codes and numbers sit in a left-to-right wrapper the translator skips; the staff page alone is open to translation', async ({ page }) => {
  await stubSupabase(page, fixtures);
  await page.goto('/');
  await waitForSb(page);
  expect(await page.evaluate(`_ltrH('6:00 AM - 6:30 AM')`)).toBe('<bdi dir="ltr" translate="no">6:00 AM - 6:30 AM</bdi>');
  expect(await page.evaluate(`_ltrH('#12')`)).toBe('<bdi dir="ltr" translate="no">#12</bdi>');
  expect(await page.evaluate(`_ltrH('6 ص - 8 ص')`)).toBe('<bdi translate="no">6 ص - 8 ص</bdi>'); // its own marks give it its own direction
  const doc = () => page.evaluate(`[document.documentElement.getAttribute('translate'),document.documentElement.classList.contains('notranslate'),!!document.querySelector('meta[name="google"]')]`);
  expect(await doc()).toEqual(['no', true, true]);
  await loadStaffHalf(page);
  await page.evaluate(`showView('staff')`);
  expect(await doc()).toEqual(['yes', false, false]);
  await page.evaluate(`showView('customer')`);
  expect(await doc()).toEqual(['no', true, true]);
});
