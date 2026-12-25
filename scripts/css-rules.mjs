// A CSS reader that keeps offsets, for the design checks (scripts/check-design.mjs) and for scripts that edit styles.css:
// every rule with its groups (@media, @supports, @container) and every declaration with where it starts and ends.
/** Where the string, comment or bracket that starts at i ends (the index after it). */
function skip(s, i) {
  if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 2; }
  const q = s[i];
  if (q === '"' || q === "'") { let j = i + 1; while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; } return j + 1; }
  return i;
}
/** Every rule of the sheet: { sel, selStart, bodyStart, bodyEnd, end, at: ['@media ...'], decls: [{ prop, value, start, vStart, vEnd, end }] }. */
export function rules(css) {
  const out = [];
  (function block(i, stop, at) {
    while (i < stop) {
      if (/\s/.test(css[i])) { i++; continue; }
      if (css.startsWith('/*', i)) { i = skip(css, i); continue; }
      const st = i;
      while (i < stop && css[i] !== '{' && css[i] !== ';' && css[i] !== '}') { const j = skip(css, i); i = j > i ? j : i + 1; }
      if (i >= stop) return;
      if (css[i] === ';' || css[i] === '}') { i++; continue; }
      const prelude = css.slice(st, i), bs = i + 1;
      let d = 0;
      for (; i < stop;) { const j = skip(css, i); if (j > i) { i = j; continue; } if (css[i] === '{') d++; else if (css[i] === '}' && --d === 0) break; i++; }
      const be = i; i++;
      const clean = prelude.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
      if (clean.startsWith('@')) {
        if (/^@(media|supports|layer|container)\b/i.test(clean)) block(bs, be, [...at, normAt(clean)]);
        else out.push({ sel: clean, atRule: true, selStart: st, bodyStart: bs, bodyEnd: be, end: i, at, decls: [] });
      } else out.push({ sel: clean, selStart: st, bodyStart: bs, bodyEnd: be, end: i, at, decls: decls(css, bs, be) });
    }
  })(0, css.length, []);
  return out;
}
export const normAt = (a) => a.replace(/\s+/g, ' ').replace(/\s*:\s*/g, ':').replace(/^@(\w+)\s*/, (_, n) => '@' + n.toLowerCase() + ' ').trim();
export function decls(css, bs, be) {
  const out = [];
  let i = bs;
  while (i < be) {
    if (/[\s;]/.test(css[i])) { i++; continue; }
    if (css.startsWith('/*', i)) { i = skip(css, i); continue; }
    const st = i; let d = 0, colon = -1;
    while (i < be) {
      const j = skip(css, i); if (j > i) { i = j; continue; }
      if (css[i] === '(' || css[i] === '[') d++; else if (css[i] === ')' || css[i] === ']') d--;
      if (css[i] === ':' && colon < 0) colon = i;
      if (css[i] === ';' && !d) break;
      i++;
    }
    if (colon > 0) {
      let vs = colon + 1, ve = Math.min(i, be);
      while (vs < ve && /\s/.test(css[vs])) vs++;
      while (ve > vs && /\s/.test(css[ve - 1])) ve--;
      const prop = css.slice(st, colon).trim();
      out.push({ prop: prop.startsWith('--') ? prop : prop.toLowerCase(), value: css.slice(vs, ve), start: st, vStart: vs, vEnd: ve, end: css[i] === ';' ? i + 1 : ve });
    }
  }
  return out;
}
export function splitSel(sel) {
  const r = []; let d = 0, cur = '';
  for (const c of sel) { if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ',' && !d) { r.push(cur.trim()); cur = ''; } else cur += c; }
  r.push(cur.trim()); return r.filter(Boolean);
}
