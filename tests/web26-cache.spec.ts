import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';

// perf-egress-13: the nights every visitor may see come from the shared edge cache; the ones behind a tag never do. Made-up data.
const night = (id: string, o: object = {}) => ({ id, session_date: id.slice(0, 10), day: 'Thursday', status: 'open', capacity: 10, created_at: 1, ...o });
const PUBLIC = [night('2099-01-01'), night('2099-01-08')], GATED = [night('2099-01-05', { required_tag_id: 'tag_vip', title: 'Secret night' })];

test('/api/pub hands out the open sessions and refuses every read that depends on who asks', async () => {
  const get = (await freshModule('functions/api/pub.js')).onRequestGet as (c: unknown) => Promise<Response>;
  const g = globalThis as unknown as { fetch: unknown; caches?: unknown }, was = [g.fetch, g.caches];
  const calls: { url: string; auth: string; body: string }[] = [], kept: string[] = [];
  g.fetch = async (url: string, o: { headers: Record<string, string>; body?: string }) => { calls.push({ url, auth: o.headers.Authorization || '', body: o.body || '' }); return new Response(JSON.stringify(PUBLIC), { status: 200 }); };
  g.caches = { default: { match: async () => undefined, put: async (k: Request) => { kept.push(k.url); } } };
  const ask = (p: string) => get({ request: new Request('https://site.test/api/pub?p=' + encodeURIComponent(p), { headers: { Authorization: 'Bearer someone', Cookie: 'x=1' } }), env: { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'eyJ.anon.key' }, waitUntil: () => {} });
  try {
    for (const p of ['rpc/my_gated_sessions', 'rpc/list_sessions', 'rpc/sessions_public?p_id=c1', 'sessions?select=*', 'sessions?select=*&required_tag_id=not.is.null', 'rpc/my_bookings', 'rpc/customer_given_places', 'rpc/customer_ride_albums', 'rpc/customer_my_export']) expect((await ask(p)).status, p).toBe(400);
    expect(calls).toHaveLength(0); expect(kept).toHaveLength(0);
    const r = await ask('rpc/sessions_public'); expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toBe('no-store');
    expect(calls).toEqual([{ url: 'https://db.test/rest/v1/rpc/sessions_public', auth: 'Bearer eyJ.anon.key', body: '{}' }]); // the public key, no arguments, whoever asked
  } finally { [g.fetch, g.caches] = was; }
});

test('the database\'s own rule: the shared half never holds a session with a tag, the other half needs a good token', () => {
  const sql = readFileSync(resolve(__dirname, '../supabase/migrations/20261228110000_web26_rider.sql'), 'utf8');
  const fn = (n: string) => { const i = sql.indexOf(`function public.${n}(`); return sql.slice(i, sql.indexOf('$f$;', i)); };
  expect(fn('sessions_public')).toMatch(/from list_sessions\(null::text, null::text,/); // the list a visitor with no account gets
  expect(fn('my_gated_sessions')).toMatch(/_cust_token_ok/);
});

test('the page puts the two halves together; the gated half goes to the database with the sign-in, never to the cache', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cq_edge', '1'); });
  const pub: string[] = [], mine: unknown[] = [];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
  await page.route(/\/api\/pub\?/, (r) => { const p = new URL(r.request().url()).searchParams.get('p') || ''; pub.push(p); return p === 'rpc/sessions_public' ? r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'x-pub': 'hit' }, body: JSON.stringify(PUBLIC) }) : r.fulfill({ status: 400, body: '{}' }); });
  await page.route(/\/rest\/v1\/rpc\/my_gated_sessions/, (r) => { if (r.request().method() === 'OPTIONS') return r.fallback(); mine.push(r.request().postDataJSON()); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(GATED) }); });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/'); await waitForSb(page);
  await page.evaluate('_pubBad.clear();_pubFails=0;_pubOffUntil=0;_pubHoldUntil=0;_sessOne=false');
  const out = await page.evaluate(`_sessSplit({id:'c1',session_token:'tok-spec'}).then(r=>r&&r.data.map(s=>s.id))`);
  expect(out).toEqual(['2099-01-01', '2099-01-05', '2099-01-08']);
  expect(pub).toContain('rpc/sessions_public'); expect(pub.some((p) => /gated|list_sessions|tok-spec|c1/.test(p))).toBe(false);
  expect(mine[mine.length - 1]).toEqual({ p_id: 'c1', p_token: 'tok-spec' });
  // signed out: only the open ones, and the gated half is not asked
  const n = mine.length; expect(await page.evaluate(`_sessSplit(null).then(r=>r.data.length)`)).toBe(2); expect(mine).toHaveLength(n);
  // a database without the halves: the one read as before
  await page.route(/\/rest\/v1\/rpc\/my_gated_sessions/, (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"code":"PGRST202","message":"Could not find the function"}' }));
  expect(await page.evaluate(`_sessSplit({id:'c1',session_token:'tok-spec'}).then(r=>[r,_sessOne])`)).toEqual([null, true]);
});
