import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Who a ride suits (the user, 2026-12-21): staff set the experience levels it suits, how hard it is, the pace, the card's
// own words and a note, per group on a ride with groups (the Beginners' apart from the Intermediates'), else once. It is
// kept in bike_slots._lvl ({<group>|all: {t,d,p,ce,ca,en,ar}}, _lvlh 1 = Details only) and said on the ride's cards and
// in its Details.

const SAT = 'sat-1', JCC = 'jcc-1';
const LVL = { beg: { t: ['first', 'beg'], d: 1, p: 20, en: 'No clip-in pedals needed.' }, int: { t: ['int', 'adv'], d: 3, p: 26 } };
const sat = { id: SAT, session_date: '2099-01-10', day: 'Saturday', status: 'open', capacity: 30, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, spots: 30,
  bike_slots: JSON.stringify({ _time: '05:45 - 06:15', _lvl: LVL }), title: 'Saturday Social Ride' };
const jcc = { id: JCC, session_date: '2099-01-11', day: 'Sunday', status: 'open', capacity: 12, created_at: 1, location: 'JCC',
  bike_slots: JSON.stringify({ _time: '17:00 - 19:00', _total: 12, _lvl: { all: { t: ['first', 'beg', 'int', 'adv', 'exp'], d: 1 } } }) };

test.describe('@customer:levels who a ride suits', () => {
  test('the words: a run of tiers as a range, else a list; difficulty across the groups; card words win; _lvlh hides it from cards', async ({ page }) => {
    await stubSupabase(page, { sessions: [sat, jcc], bikes: [], queue_entries: [], 'rpc:community_member': true });
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate(`_lvlCardTxt(_sessGet('${SAT}'))`)).toBe('First-timers to Advanced · Easy to Challenging');
    expect(await page.evaluate(`_lvlCardTxt(_sessGet('${JCC}'))`)).toBe('First-timers to Experts · Easy');
    expect(await page.evaluate(`_lvlTiersTxt(['beg','adv'])`)).toBe('Beginners and Advanced');
    expect(await page.evaluate(`_lvlTiersTxt(['int'])`)).toBe('Intermediates');
    // bad values are dropped; an entry with nothing left is no entry
    expect(await page.evaluate(`_lvlClean({t:['beg','nope'],d:9,p:'200',en:'  a   b '})`)).toEqual({ t: ['beg'], d: 0, p: 0, ce: '', ca: '', en: 'a b', ar: '' });
    expect(await page.evaluate(`_lvlClean({t:[],d:0})`)).toBeNull();
    // the card's own words: said instead only when every group has them
    const own = (l: unknown, h = 0) => `_lvlCardTxt({...allSessions()[0],ride_kind:'saturday',event_kind:'community',bike_slots:${JSON.stringify(JSON.stringify({ _lvl: l, ...(h ? { _lvlh: 1 } : {}) }))}})`;
    expect(await page.evaluate(own({ beg: { ce: 'Relaxed', t: ['beg'] }, int: { ce: 'Steady', d: 3 } }))).toBe('Relaxed · Steady');
    expect(await page.evaluate(own({ beg: { ce: 'Relaxed', t: ['beg'] }, int: { d: 3 } }))).toBe('Beginners · Challenging');
    expect(await page.evaluate(own({ beg: { t: ['beg'] } }, 1))).toBe('');
    // Arabic reads the Arabic, falling back to the English
    await page.evaluate(`S.lang='ar'`);
    expect(await page.evaluate(own({ beg: { ce: 'Relaxed', ca: 'هادئة' }, int: { ce: 'Steady' } }))).toBe('هادئة · Steady');
  });

  test('a date’s card, the group pills and Details say it, each group its own', async ({ page }) => {
    await stubSupabase(page, { sessions: [sat], bikes: [], queue_entries: [], 'rpc:community_member': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.selEvent='community';setCustTab('register')`);
    const card = page.locator(`#sc-${SAT} .sess-card-lvl`);
    await expect(card).toHaveText('First-timers to Advanced · Easy to Challenging');
    await expect(card.locator('.lvl-meter i.on')).toHaveCount(3); // the hardest group's
    await page.evaluate(`S.selSession='${SAT}';S.regStep=2;S.regBikeHeights=['175'];S.regBikeTypes=['Own'];renderRegister()`);
    await expect(page.locator('#reg-group-wrap [data-rg]')).toHaveText([/Beginners’ group.*20 km · Easy/, /Intermediates’ group.*40 km · Challenging/]);
    const facts = await page.evaluate(`_infoFacts(_sessGet('${SAT}')).map(r=>[r[0],r[1].replace(/<[^>]+>/g,' ').replace(/\\s+/g,' ').trim()])`) as string[][];
    expect(facts).toContainEqual(['Beginners’ group', 'First-timers to Beginners · Easy · About 20 km/h No clip-in pedals needed.']);
    expect(facts).toContainEqual(['Intermediates’ group', 'Intermediates to Advanced · Challenging · About 26 km/h']);
  });
});

test.describe('@staff:sessions the Level block', () => {
  test('the Saturday form asks each group apart and writes only what staff set', async ({ page }) => {
    await stubSupabase(page, { sessions: [sat, jcc], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`typeof _nsSlots==='function'`);
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;S.newSessEvent='community';S.newSessLvl={};S._lvlOpen='newSessLvl';renderSessions()`);
    const box = page.locator('details.lvl-fld');
    await expect(box.locator('legend')).toHaveText(['Beginners’ group', 'Intermediates’ group']);
    const beg = box.locator('fieldset').nth(0), int = box.locator('fieldset').nth(1);
    await beg.getByRole('button', { name: 'Beginners', exact: true }).click();
    await expect(beg.getByRole('button', { name: 'Beginners', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await beg.getByRole('radio', { name: 'Easy' }).click();
    await int.getByRole('button', { name: 'Intermediates', exact: true }).click();
    await int.getByRole('radio', { name: 'Hard', exact: true }).click();
    await expect(int.getByRole('radio', { name: 'Hard', exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.locator('#newSessLvl-int-p').fill('28');
    await page.locator('#newSessLvl-int-ce').fill('Fast group');
    await page.locator('#newSessLvl-lvl-cards').uncheck();
    const slots = await page.evaluate(`(()=>{S.newSessSpots='30';return _nsSlots('05:45 - 06:15','').slots;})()`);
    expect(slots).toEqual({ _time: '05:45 - 06:15', _lvl: { beg: { t: ['beg'], d: 1 }, int: { t: ['int'], d: 4, p: 28, ce: 'Fast group' } }, _lvlh: 1 });
    // Same as the first group copies it over
    await int.getByRole('button', { name: 'Same as Beginners’ group' }).click();
    expect(await page.evaluate(`S.newSessLvl.int`)).toEqual({ t: ['beg'], d: 1, p: '', ce: '', ca: '', en: '', ar: '' });
    // nothing set: nothing written
    expect(await page.evaluate(`(()=>{S.newSessLvl={};return _nsSlots('05:45 - 06:15','').slots;})()`)).toEqual({ _time: '05:45 - 06:15' });
    // a circuit night has one block, no groups
    await page.evaluate(`S.newSessEvent='';renderSessions()`);
    await expect(page.locator('details.lvl-fld fieldset')).toHaveCount(1);
    await expect(page.locator('details.lvl-fld legend')).toHaveCount(0);
  });

  test('the edit form opens with the ride’s own levels, and a clone carries them', async ({ page }) => {
    await stubSupabase(page, { sessions: [sat, jcc], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`typeof _nsCopy==='function'`);
    expect(await page.evaluate(`_lvlStateOf(_sessGet('${SAT}'))`)).toEqual({
      beg: { t: ['first', 'beg'], d: 1, p: '20', ce: '', ca: '', en: 'No clip-in pedals needed.', ar: '' },
      int: { t: ['int', 'adv'], d: 3, p: '26', ce: '', ca: '', en: '', ar: '' } });
    const T = await page.evaluate(`(()=>{const T={};_nsCopy(_sessGet('${SAT}'),T);return T.newSessLvl;})()`);
    expect(T).toEqual(await page.evaluate(`_lvlStateOf(_sessGet('${SAT}'))`));
    expect(await page.evaluate(`(()=>{S.editSessLvl=_lvlStateOf(_sessGet('${SAT}'));const o={};_lvlSlot(o,'editSessLvl',_lvlGroups(_sessGet('${SAT}')));return o;})()`))
      .toEqual({ _lvl: LVL });
  });
});
