import { test, expect } from '@playwright/test';
import { stubSupabase, waitForSb } from './helpers/supabase';
import { readFileSync } from 'fs';
import { join } from 'path';

// The owner's answers of 2026-12-25 to the questions left by the full review: six hours of Need help? and Report a bike
// problem on a Saturday ride, heights from 80 cm on the account, passes for three more kinds, English for an Urdu reader
// where a text is kept in Arabic and English only.
const D = '2099-02-07';
const sat = { id: D + '-sr', session_date: D, day: 'Saturday', status: 'open', capacity: 40, created_at: 1, event_kind: 'community', ride_kind: 'saturday', bike_slots: '{"_time":"06:00 - 06:30"}' };

test.describe('@customer:bookings the owner\u2019s answers of 25 December', () => {
  test.beforeEach(async ({ page }) => {
    await stubSupabase(page, { sessions: [sat], 'rpc:list_sessions': [sat], bikes: [], customers: [], queue_entries: [] });
    await page.goto('/');
    await waitForSb(page);
  });

  test('help and the bike report stay six hours on a Saturday ride, three on another', async ({ page }) => {
    const n = (kind: string, at: string) => page.evaluate(`(()=>{
      const s={id:'x',session_date:'${D}',event_kind:'community',ride_kind:'${kind}',bike_slots:'{"_time":"06:00 - 06:30"}'},now=Date.now;
      Date.now=()=>Date.parse('${D}T${at}:00+03:00');
      try{return _rhRows(s,[{status:'done'}]).length;}finally{Date.now=now;}
    })()`);
    expect(await n('saturday', '12:29')).toBe(1);
    expect(await n('saturday', '12:30')).toBe(0);
    expect(await n('wed', '09:29')).toBe(1);
    expect(await n('wed', '09:30')).toBe(0);
  });

  test('a height of 80 to 99 cm is taken, 79 is not', async ({ page }) => {
    expect(await page.evaluate(`[HEIGHT_MIN,_ktHIn(80),_ktHIn(79)]`)).toEqual([80, true, false]);
    expect(await page.evaluate(`t('errValidHeightCm')`)).toBe('Enter a height between 80 and 250 cm.');
  });

  test('Victory Lap, the DEFE run and the blood donation offer a pass; the Arena race, the Build Up Race, the bus and the T100 do not', async ({ page }) => {
    const ok = await page.evaluate(`['vlap','defe5k','blood','arena','rm10k','ktbus','t100r'].map(k=>_walletOk({id:'x',event_kind:'community',ride_kind:k,needs_approval:false},[{status:'waiting'}]))`);
    expect(ok).toEqual([true, true, true, false, false, false, false]);
  });

  test('an Urdu reader reads the English of a text kept in Arabic and English', async ({ page }) => {
    // staff code, not on a rider's page: the source's own lines, run with the page's language
    const src = readFileSync(join(__dirname, '../app.src.html'), 'utf8');
    const line = (fn: string) => { const l = src.split('\n').find((x) => x.startsWith(`function ${fn}(`)); if (!l) throw new Error(fn); return l; };
    const names = (l: string) => page.evaluate(`(()=>{const S={lang:'${l}'};${['_mkArName', '_mksCatName', '_tgCfg', '_tgName'].map(line).join('\n')}
      return [_mkArName(),_mksCatName({name_ar:'\u062f',name_en:'Bikes'}),_tgName({name:'Banker',settings:{ar:'\u062f'}})];})()`);
    expect(await names('ur')).toEqual([false, 'Bikes', 'Banker']);
    expect(await names('ar')).toEqual([true, '\u062f', '\u062f']);
  });
});
