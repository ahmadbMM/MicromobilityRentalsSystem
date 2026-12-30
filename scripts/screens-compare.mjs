// Two folders of the same screens (visual/screens.shots.ts), before and after a change: which look different, side by side.
//   node scripts/screens-compare.mjs <before> <after> <report folder>
// Writes <report>/index.html with the changed pictures only, and one line a screen in GitHub's run summary. It informs: the
// exit code is 0 whatever changed. A few dozen pixels one shade apart are the renderer's, not the change's (LOOSE, FEW).
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [A, B, OUT] = process.argv.slice(2), LOOSE = 24, FEW = 40;
if (!A || !B || !OUT) { console.error('screens-compare <before> <after> <report folder>'); process.exit(2); }
const list = (d) => (existsSync(d) ? readdirSync(d).filter((f) => /^[a-z-]+\.png$/.test(f)) : []);
const a = list(A), b = list(B), all = [...new Set([...a, ...b])].sort(), rows = [];
const browser = await chromium.launch(), page = await browser.newPage();
for (const f of all) {
  if (!a.includes(f)) { rows.push([f, 'new']); continue; }
  if (!b.includes(f)) { rows.push([f, 'gone']); continue; }
  const x = readFileSync(join(A, f)), y = readFileSync(join(B, f));
  if (x.equals(y)) continue;
  const n = await page.evaluate(async ([p, q, loose]) => {
    const px = async (u) => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const [m, k] = [await px(p), await px(q)];
    if (m.width !== k.width || m.height !== k.height) return -1;
    let d = 0; for (let i = 0; i < m.data.length; i += 4) if (Math.max(Math.abs(m.data[i] - k.data[i]), Math.abs(m.data[i + 1] - k.data[i + 1]), Math.abs(m.data[i + 2] - k.data[i + 2])) > loose) d++;
    return d;
  }, [x.toString('base64'), y.toString('base64'), LOOSE]);
  if (n < 0 || n > FEW) rows.push([f, 'changed']);
}
await browser.close();
mkdirSync(join(OUT, 'before'), { recursive: true }); mkdirSync(join(OUT, 'after'), { recursive: true });
const nm = (f) => f.replace('.png', '').replace(/-/g, ' '), pic = (d, on, f) => (on ? `<img src="${d}/${f}" alt="${d}: ${nm(f)}" loading="lazy">` : '<p>No picture</p>');
for (const [f] of rows) { if (a.includes(f)) copyFileSync(join(A, f), join(OUT, 'before', f)); if (b.includes(f)) copyFileSync(join(B, f), join(OUT, 'after', f)); }
writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Changed screens</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:24px;background:#f4f5f3;color:#16201a}section{margin:0 0 40px}h2{font-size:18px}div{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}figure{margin:0}img{max-width:100%;border:1px solid #c9cfca;background:#fff}</style>
<h1>${rows.length} of ${all.length} screens look different</h1>
${rows.map(([f, w]) => `<section><h2>${nm(f)}${w === 'changed' ? '' : ` (${w})`}</h2><div><figure><figcaption>Before</figcaption>${pic('before', a.includes(f), f)}</figure><figure><figcaption>After</figcaption>${pic('after', b.includes(f), f)}</figure></div></section>`).join('\n')}</html>`);
const say = `${rows.length} of ${all.length} screens look different${rows.length ? `:\n${rows.map(([f, w]) => `- ${nm(f)}${w === 'changed' ? '' : ` (${w})`}`).join('\n')}` : ''}`;
console.log(say);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Screens\n${say}\n`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${rows.length}\n`);
