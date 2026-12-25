import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';

// scripts/uptime.mjs against a stand-in site and database: it names what is down, after three tries, and prints no answer.
test('the uptime check tells a page that is up from a database that is not', async () => {
  test.skip(test.info().project.name !== 'chromium', 'no browser in it');
  const S = { page: '<title>MicroMobility</title><script src="/app.js?v=ab12"></script>', app: 'x'.repeat(200000), fn: '{"ok":false}', db: 200, failFirst: 0, dbHits: 0 };
  const server = createServer((q, r) => {
    const url = q.url || '';
    if (url === '/') r.end(S.page);
    else if (url.startsWith('/app.js')) r.end(S.app);
    else if (url === '/api/log-error') r.end(S.fn);
    else { S.dbHits++; r.statusCode = S.failFirst-- > 0 ? 503 : S.db; r.end('[{"id":"secret-row"}]'); }
  });
  await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', () => ok()); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const run = () => new Promise<{ code: number | null; out: string }>((done) => {
    const p = spawn(process.execPath, [resolve(__dirname, '../scripts/uptime.mjs')], { env: { ...process.env, UPTIME_SITE: base, UPTIME_DB: base, UPTIME_WAIT: '0' } });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => done({ code, out }));
  });
  try {
    const ok = await run();
    expect(ok, ok.out).toEqual({ code: 0, out: 'the page: up\nthe Functions: up\nthe database: up\n' });
    S.failFirst = 2;
    expect((await run()).code, 'a stumble is not an outage').toBe(0);
    S.failFirst = 0; S.db = 540; S.dbHits = 0;
    const paused = await run();
    expect(paused.code).toBe(1);
    expect(paused.out).toContain('::error::Down: the database: 540');
    expect(paused.out).not.toContain('secret-row');
    expect(S.dbHits).toBe(3);
    S.db = 200; S.fn = S.page; S.page = 'parked';
    expect((await run()).out).toContain("::error::Down: the page: 200, not the app's page; the Functions: 200, not its answer");
  } finally { server.close(); }
});
