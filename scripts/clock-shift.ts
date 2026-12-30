// The nightly run's clock (.github/workflows/nightly.yml): NIGHTLY_CLOCK=late starts the suite at 23:30 Saudi time,
// month-end at 23:30 on the last day of the month, an ISO time at that moment. Time then runs on as usual. The specs' own
// Date (this process) and every page's Date move together; a spec that sets its page's clock itself keeps that.
// Without NIGHTLY_CLOCK nothing is touched. Loaded by playwright.config.ts, in the runner and in every worker.
import { chromium, webkit, type Browser, type BrowserType } from '@playwright/test';

const RIYADH = 3 * 3600_000; // UTC+3, no summer time

export function shiftFor(want: string, now: number): number {
  const d = new Date(now + RIYADH); // read with getUTC*: Saudi wall time
  if (want === 'late') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 30) - RIYADH - now;
  if (want === 'month-end') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 30) - RIYADH - now;
  const at = Date.parse(want);
  if (Number.isNaN(at)) throw new Error(`NIGHTLY_CLOCK: "${want}" is not late, month-end or a time`);
  return at - now;
}

// Runs as it is in the page too, so it may use nothing from outside itself.
// The moved clock is Date.now itself, not an answer given in its place: a spec that puts its own there (Date.now = () => t0 + 2000)
// or builds one on the one it found (const n = Date.now; Date.now = () => n() + 31000) gets what it wrote. Until 2026-12-30 the
// first was moved once more and the second called itself for ever: twelve specs were red every night for no fault of the app.
export function moveDate(ms: number) {
  const g = globalThis as { Date: DateConstructor };
  const Real = g.Date, tick = Real.now.bind(Real);
  const now = () => tick() + ms;
  Real.now = now;
  g.Date = new Proxy(Real, {
    construct: (t, args, self) => Reflect.construct(t, args.length ? args : [now()], self === g.Date ? t : self),
    apply: () => new Real(now()).toString(),
  });
}

export function startClock() {
  const want = process.env.NIGHTLY_CLOCK;
  if (!want) return;
  // One shift for the whole run: the runner works it out and the workers inherit it.
  process.env.NIGHTLY_CLOCK_MS ||= String(shiftFor(want, Date.now()));
  const ms = Number(process.env.NIGHTLY_CLOCK_MS);
  const g = globalThis as { __clockMoved?: boolean };
  if (g.__clockMoved) return;
  g.__clockMoved = true;
  moveDate(ms);
  for (const type of [chromium, webkit] as BrowserType[]) {
    const launch = type.launch.bind(type);
    type.launch = async (o) => {
      const browser: Browser = await launch(o);
      const open = browser.newContext.bind(browser);
      browser.newContext = async (c) => {
        const context = await open(c);
        await context.addInitScript(moveDate, ms);
        return context;
      };
      return browser;
    };
  }
}
