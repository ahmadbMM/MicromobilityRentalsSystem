import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The rehearsal before a big opening (31 December 2026): it can reach the staging database and nothing else, deletes only
// what carries its mark, and its page says what gave way first. Every address and key here is invented.
const token = (o: object) => `eyJh.${Buffer.from(JSON.stringify(o)).toString('base64url')}.x`;
const ROOT = resolve(__dirname, '..');
type Target = { here: boolean; api: string; key: string; pg: Record<string, string> };
type Row = { step: string; ok: boolean; ms: number; end: number; why?: string };
type Mod = { CLEAR: string; MARK: RegExp; STAGING: string; target: (env: Record<string, string>) => Target; summary: (log: Row[]) => { steps: unknown[]; first: string }; page: (d: object) => string };
const mod = () => import(pathToFileURL(join(ROOT, 'scripts/rehearsal.mjs')).href) as Promise<Mod>;

test.describe('@build the rehearsal', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'one browser is enough'); });

  test('it goes to staging, or to a copy on this machine, and to no other database', async () => {
    const { target, STAGING } = await mod(), KEY = token({ ref: STAGING, role: 'anon' }), DIRECT = `postgresql://postgres:x@db.${STAGING}.supabase.co:5432/postgres`;
    expect(target({ REHEARSAL_DB_URL: DIRECT, STAGING_SUPABASE_ANON_KEY: KEY })).toMatchObject({ here: false, api: `https://${STAGING}.supabase.co/rest/v1`, pg: { PGSSLMODE: 'require' } });
    expect(target({ REHEARSAL_DB_URL: `postgresql://postgres.${STAGING}:x@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require`, STAGING_SUPABASE_ANON_KEY: KEY }).here).toBe(false);
    expect(target({ REHEARSAL_DB_URL: 'postgres://me@127.0.0.1:5432/copy', REHEARSAL_API: 'http://127.0.0.1:3000' }).here).toBe(true);
    const other = 'a'.repeat(20);
    for (const url of ['', 'nonsense', `postgresql://postgres:x@db.${other}.supabase.co/postgres`, `postgresql://postgres.${other}:x@aws-0-eu-central-1.pooler.supabase.com/postgres`,
      `postgresql://postgres.${other}:${STAGING}@aws-0-eu-central-1.pooler.supabase.com/${STAGING}`, `postgresql://postgres:x@db.${STAGING}.supabase.co.example.com/postgres`,
      `${DIRECT}?host=db.${other}.supabase.co`, `${DIRECT}?host=/tmp`, `${DIRECT}?options=x`, 'postgres://me@127.0.0.1/copy?host=example.com', 'postgres://me@127.0.0.1/copy?hostaddr=192.0.2.1'])
      expect(() => target({ REHEARSAL_DB_URL: url, STAGING_SUPABASE_ANON_KEY: KEY, REHEARSAL_API: '' }), url).toThrow();
    for (const key of ['', 'x', token({ ref: other, role: 'anon' }), token({ ref: STAGING, role: 'service_role' })])
      expect(() => target({ REHEARSAL_DB_URL: DIRECT, STAGING_SUPABASE_ANON_KEY: key }), key).toThrow();
    expect(() => target({ REHEARSAL_DB_URL: DIRECT, STAGING_SUPABASE_ANON_KEY: KEY, REHEARSAL_API: 'http://127.0.0.1:3000' })).toThrow();
    expect(() => target({ REHEARSAL_DB_URL: 'postgres://me@127.0.0.1/copy', REHEARSAL_API: `https://${other}.supabase.co` })).toThrow();
  });

  test('only what carries its mark is deleted, and the riders cannot be written to', async () => {
    const { CLEAR, MARK } = await mod();
    expect(MARK.test('rhs0a1b2c')).toBe(true); for (const m of ['rhs', 'rhs0a1b2', '%', 'rhs0a1b2c%']) expect(MARK.test(m), m).toBe(false);
    const dels = CLEAR.split('\n').filter((l) => /delete/.test(l));
    expect(dels.length).toBe(5); for (const l of dels) expect(l).toMatch(/where .*(= :'mark' \|\| '-s'|like :'mark' \|\| '-%')/);
    expect(CLEAR).not.toMatch(/truncate|drop /i);
    expect(readFileSync(join(ROOT, 'scripts/rehearsal.mjs'), 'utf8')).toContain('@example.invalid');
  });

  test('the page names the first thing that failed, or the slowest step when nothing did', async () => {
    const { page, summary } = await mod();
    const row = (step: string, ok: boolean, ms: number, end: number, why?: string): Row => ({ step, ok, ms, end, why });
    expect(summary([row('dates', true, 100, 100), row('book', false, 900, 4200, '500 57014'), row('book', false, 900, 3100, 'no answer in 30 seconds')]).first).toBe('Books: no answer in 30 seconds, 3.10 seconds after the opening');
    expect(summary([row('dates', true, 100, 100), row('book', true, 6000, 6100)]).first).toContain('The slowest step was "Books"');
    const d = { ...summary([row('book', true, 300, 400)]), when: 'now', riders: 1, places: 1, within: 2, where: 'the staging copy', booked: 1, waiting: 0, twice: 0, last: 400 };
    expect(page(d)).toContain('No more places were given than there are.'); expect(page({ ...d, booked: 2 })).toContain('More places were given than there are.');
  });
});
