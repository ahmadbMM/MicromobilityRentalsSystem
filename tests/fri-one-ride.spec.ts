import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// More ride details and the Friday Ride's one-ride dates (the user, 2026-12-21, from the 25 Dec message: "75km with 475m
// Elevation Gain (Difficulty Level: Hard, experienced Riders only) (3Hr Ride, arrange Nutrition/Hydration accordingly) ...
// Meeting point (Location is 1hr out of the City)"). bike_slots._one 1: no 60/80 to pick, its distance _km.all;
// bike_slots._more {el, hr, be/ba, me/ma, ie/ia}: said in Details.

const ONE = '2099-01-09-fr', TWO = '2099-01-16-fr';
const MORE = { el: 475, hr: 3, be: 'Arrange nutrition/hydration accordingly', me: 'Location is 1hr out of the City', ie: 'No Registration & QR Code = No Participation' };
const base = { day: 'Friday', status: 'open', capacity: 500, spots: 500, created_at: 1, event_kind: 'community', ride_kind: 'fri',
  needs_approval: true, hide_queue: true, paid_ride: false, open_to_all: false, title_ar: 'جولة الجمعة', meet_url: 'https://maps.app.goo.gl/UTnJEZMaN8QTM3ar6?g_st=iw' };
const one = { ...base, id: ONE, session_date: '2099-01-09', bike_slots: JSON.stringify({ _time: '06:00 - 06:30', _km: { all: 75 }, _one: 1,
  _lvl: { all: { t: ['exp'], d: 4, ce: 'Experienced riders only' } }, _more: MORE }) };
const two = { ...base, id: TWO, session_date: '2099-01-16', bike_slots: JSON.stringify({ _time: '06:00 - 06:30', _km: { f60: 60, f80: 80 }, _more: { el: 300 } }) };
const txt = (fn: string) => `${fn}.map(r=>[r[0],r[1].replace(/<br>/g,' | ').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\\s+/g,' ').trim()])`;

test.describe('@customer:fri-one more ride details', () => {
  test('a one-ride date has no groups; Details say its distance, climb, time, notes', async ({ page }) => {
    await stubSupabase(page, { sessions: [one, two], bikes: [], queue_entries: [] });
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate(`[_hasRideGroups(_sessGet('${ONE}')),_hasRideGroups(_sessGet('${TWO}')),_rideKm(_sessGet('${ONE}'))]`)).toEqual([false, true, 75]);
    const f = await page.evaluate(txt(`_infoFacts(_sessGet('${ONE}'))`)) as string[][];
    expect(f).toContainEqual(['Distance', '75 km · 475 m elevation gain']);
    expect(f).toContainEqual(['Ride time', 'About 3 hours']);
    expect(f).toContainEqual(['What to bring', 'Arrange nutrition/hydration accordingly']);
    expect(f).toContainEqual(['Important', 'No Registration & QR Code = No Participation']);
    expect(f.find(r => r[0] === 'Where')?.[1]).toContain('| Location is 1hr out of the City');
    expect(f.map(r => r[0])).not.toContain('Groups');
    const g = await page.evaluate(txt(`_infoFacts(_sessGet('${TWO}'))`)) as string[][];
    expect(g).toContainEqual(['Elevation gain', '300 m']);
    expect(g.map(r => r[0])).not.toContain('Distance');
    expect(await page.evaluate(`[1,2,3,1.5].map(_moreDurTxt)`)).toEqual(['About 1 hour', 'About 2 hours', 'About 3 hours', 'About 1.5 hours']);
    expect(await page.evaluate(`_moreClean({el:'99999',hr:'0.2',be:'  a  '})`)).toEqual({ el: 0, hr: 0, be: 'a', ba: '', me: '', ma: '', ie: '', ia: '' });
    expect(await page.evaluate(`_moreClean({el:''})`)).toBeNull();
    // booking: a one-ride date asks no 60/80 step and books with no group picked (the user, 2026-12-22: "it still shows 2 options")
    expect(await page.evaluate(`[_regSteps(_sessGet('${ONE}')).includes(2),_regSteps(_sessGet('${TWO}')).includes(2)]`)).toEqual([false, true]);
  });
});

test.describe('@staff:sessions fri-one', () => {
  test('the announcement reads the fields; the forms write _one and _more', async ({ page }) => {
    await stubSupabase(page, { sessions: [one, two], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`typeof _nsSlots==='function'&&typeof _annOne==='function'`);
    const ann = await page.evaluate(`_annOne(_sessGet('${ONE}'),'en').txt`) as string;
    expect(ann).toContain('Meet up: *6:00 AM*\nRide starts: *6:30 AM*\n*75 km with 475 m elevation gain* (Difficulty level: Hard, *Experienced riders only*) (3 hr ride, Arrange nutrition/hydration accordingly)');
    expect(ann).toContain('Meeting point (Location is 1hr out of the City):\nhttps://maps.app.goo.gl/UTnJEZMaN8QTM3ar6?g_st=iw');
    const ann2 = await page.evaluate(`_annOne(_sessGet('${TWO}'),'en').txt`) as string;
    expect(ann2).toContain('Choose your ride when you book:\n*60 km* · average 28 km/h\n*80 km* · average 32 km/h');
    expect(ann2).toContain('Meeting point:\n');
    // each group's pace is its ride level's, as the cards show it (full review 2026-12-22, app42-3)
    const ann3 = await page.evaluate(`(()=>{const s=_sessGet('${TWO}'),o=JSON.parse(s.bike_slots);o._lvl={f60:{p:26},f80:{p:30}};return _annOne({...s,bike_slots:JSON.stringify(o)},'en').txt;})()`) as string;
    expect(ann3).toContain('Choose your ride when you book:\n*60 km* · average 26 km/h\n*80 km* · average 30 km/h');
    // another language's message has that language's words, fetched when the desk's screen is in English (full review 2026-12-25, words-1#1)
    await page.evaluate(`_annOpen('2099-01-11');_annLang('fr')`);
    await page.waitForFunction(`_langLoaded('fr')`);
    const fr = await page.evaluate(`_annFriVars(_sessGet('${TWO}'),'fr').ride`) as string;
    expect(fr).toContain('*60 km*');
    expect(fr).not.toContain('Choose your ride');
    await page.evaluate(`_annLang('ar')`);
    await page.waitForFunction(`_langLoaded('ar')`);
    expect(await page.evaluate(`_annFriVars(_sessGet('${ONE}'),'ar').ride`)).not.toContain('elevation gain');
    await page.evaluate(`_annClose();_msgLangKeep('en')`);
    // the new-session form: One ride writes _one and _km.all; More writes _more
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;S.newSessEvent='fri';S.newSessOne=true;S.newSessKm={all:'75'};S.newSessLvl={};S.newSessMore={el:'475',hr:'3',me:'1 hr out'};S._moreOpen='newSessMore';renderSessions()`);
    await expect(page.locator('#newSessOne-one')).toBeChecked();
    await expect(page.locator('#newSessMore-more-el')).toHaveValue('475');
    const slots = await page.evaluate(`(()=>{S.newSessSpots='500';return _nsSlots('06:00 - 06:30','').slots;})()`) as Record<string, unknown>;
    expect(slots._one).toBe(1);
    expect(slots._km).toEqual({ all: 75 });
    expect(slots._more).toEqual({ el: 475, hr: 3, me: '1 hr out' });
    // a copy of the one-ride date offers the options again, and keeps its details
    const T = await page.evaluate(`(()=>{const T={};_nsCopy(_sessGet('${ONE}'),T);return [T.newSessOne,T.newSessMore.el];})()`);
    expect(T).toEqual([false, '475']);
    // the edit form opens with the switch on and the details filled
    expect(await page.evaluate(`[_friOne(_sessGet('${ONE}')),_moreStateOf(_sessGet('${ONE}')).hr]`)).toEqual([true, '3']);
  });
});
