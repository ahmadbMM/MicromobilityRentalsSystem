import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The nightly look at what the public key alone reaches (scripts/public-doors.mjs). What matters most: it can only ever send
// the two requests that change nothing, and its public log never says what it found.
const ROOT = resolve(__dirname, '..');
type Verdict = 'open' | 'shut' | 'gone' | 'none';
type Doors = {
  neededArgs: (a: string) => string[] | null; doors: () => { relations: string[]; functions: [string, string[]][] };
  verdict: (kind: string, status: number, range: string | null, code: string) => Verdict; strangers: (out: [string, string, Verdict][], t: string[], f: string[]) => string[];
};
const mod = () => import(pathToFileURL(join(ROOT, 'scripts/public-doors.mjs')).href) as Promise<Doors>;
const allow = (f: string) => JSON.parse(readFileSync(join(ROOT, 'scripts', f), 'utf8'));

test.describe('@build the public doors', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'one browser is enough'); });

  test('a call names what the function needs, with a value of its kind', async () => {
    const { neededArgs } = await mod();
    expect(neededArgs('')).toEqual([]);
    expect(neededArgs("p_id text, p_n integer default 1, p_when timestamp with time zone, p_ids bigint[], p_j jsonb, p_say text default 'a, b'")).toEqual(['p_id=x', 'p_when=2000-01-01', 'p_ids=%7B%7D', 'p_j=%7B%7D']);
    expect(neededArgs('in p_u uuid, out n int')).toEqual(['p_u=00000000-0000-0000-0000-000000000000']);
    expect(neededArgs('q queue_entries')).toBeNull(); // a whole row: only another function calls it
  });

  test('the answers are read for what they are', async () => {
    const { verdict, strangers } = await mod();
    expect([verdict('relation', 200, '0-0/*', ''), verdict('relation', 200, '*/*', ''), verdict('relation', 401, null, ''), verdict('relation', 404, null, ''), verdict('relation', 503, null, '')]).toEqual(['open', 'shut', 'shut', 'gone', 'none']);
    expect([verdict('function', 200, null, ''), verdict('function', 204, null, ''), verdict('function', 401, null, '42501'), verdict('function', 404, null, 'PGRST202'), verdict('function', 500, null, '0A000'), verdict('function', 400, null, '22P02')]).toEqual(['open', 'open', 'shut', 'gone', 'gone', 'none']);
    expect(strangers([['relation', 'a', 'open'], ['relation', 'b', 'open'], ['function', 'a', 'open'], ['function', 'c', 'shut']], ['a'], [])).toEqual(['a', 'b']);
  });

  test('it asks for everything the SQL names, and only ever with the two requests that change nothing', async () => {
    test.setTimeout(90_000); // it asks for some 2,250 names three times over; 20 s on a desk's computer, 30 on CI (2027-01-01)
    const { doors } = await mod(), list = doors(), tables: string[] = allow('public-doors-allow.json').tables, fns = new Set<string>(allow('anon-functions-allow.json'));
    for (const t of [...tables, 'customers', 'staff', 'ops_keys']) expect(list.relations).toContain(t);
    for (const f of ['staff_people', 'customer_login']) expect(list.functions.map(([n]) => n)).toContain(f);
    const asked = new Set<string>(); let extra = '';
    const s = createServer((q, r) => {
      const u = new URL(q.url || '', 'http://x'), fn = /^\/rpc\/(\w+)$/.exec(u.pathname)?.[1], rel = u.pathname.slice(1), odd = !!extra && (fn || rel) === extra;
      asked.add(fn ? `${q.method} rpc limit=${u.searchParams.get('limit')}` : `${q.method} table limit=${u.searchParams.get('limit')} select=${u.searchParams.get('select')}`);
      if (q.headers['content-length'] || q.headers['transfer-encoding']) asked.add('a body');
      const open = odd || (fn ? fns.has(fn) : tables.includes(rel));
      r.writeHead(open ? 200 : 401, { 'content-type': 'application/json', ...(open ? { 'content-range': '0-0/*' } : {}) });
      r.end(q.method === 'HEAD' ? '' : open ? 'null' : '{"code":"42501"}');
    });
    await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', () => ok()); });
    const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`, dir = mkdtempSync(join(tmpdir(), 'mm-doors-')), out = join(dir, 'doors.json');
    const run = (db = at, to = out) => new Promise<{ code: number | null; said: string }>((done) => {
      const p = spawn(process.execPath, [join(ROOT, 'scripts/public-doors.mjs')], { env: { ...process.env, PROBE_DB: db, DOORS_OUT: to } });
      let said = ''; p.stdout.on('data', (d) => { said += d; }); p.stderr.on('data', (d) => { said += d; }); p.on('close', (code) => done({ code, said }));
    });
    // the database away is no clean night; asked beside the others, as most of it is waiting between tries (port 9 answers nobody)
    const gone = run('http://127.0.0.1:9', join(dir, 'away.json'));
    try {
      const fine = await run();
      expect(fine).toMatchObject({ code: 0 }); expect(fine.said).toContain('only what is meant to answers');
      expect([...asked].sort()).toEqual(['GET rpc limit=0', 'HEAD table limit=1 select=*', 'HEAD table limit=1 select=id']);
      expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual({ open: [], n: 0 });
      for (extra of ['customers', 'staff_people']) {
        const bad = await run();
        expect(bad.code).toBe(1); expect(bad.said).toContain('something answered that should not have'); expect(bad.said).not.toContain(extra);
        expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual({ open: [extra], n: 1 });
      }
    } finally { await new Promise((ok) => { s.close(ok); s.closeAllConnections(); }); }
    const away = await gone;
    expect(away.code).toBe(2); expect(away.said).toContain('too few answers to tell');
  });

  test('the names go to the admins by a file, never through the workflow’s own words', () => {
    const y = readFileSync(join(ROOT, '.github/workflows/public-doors.yml'), 'utf8');
    expect(y).toContain('OPS_DATA: ${{ runner.temp }}/doors.json'); expect(y).not.toMatch(/upload-artifact|GITHUB_STEP_SUMMARY|GITHUB_OUTPUT|\bcat\b/);
    expect(existsSync(join(ROOT, 'scripts/public-doors-allow.json'))).toBe(true);
  });
});
