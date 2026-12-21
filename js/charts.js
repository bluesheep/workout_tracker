'use strict';
/* ===== Tiny dependency-free SVG charts ===== */
const Charts = (() => {
  const W = 340, H = 170, PL = 40, PR = 10, PT = 12, PB = 24;
  const r6 = n => Math.round(n * 1e6) / 1e6;

  function ticks(min, max, n = 3) {
    if (max === min) { const p = Math.abs(max) * 0.1 || 1; min -= p; max += p; }
    const raw = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step + 1e-9) * step, hi = Math.ceil(max / step - 1e-9) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(r6(v));
    return out;
  }
  const empty = msg => `<div class="empty">${msg || 'No data yet'}</div>`;
  const ax = (tk, Y, fmtY) => tk.map(v =>
    `<line class="grid" x1="${PL}" x2="${W - PR}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${PL - 6}" y="${Y(v) + 3}" text-anchor="end">${fmtY(v)}</text>`).join('');

  /** points: [{x: ms, y: number, tip: string}] ascending by x */
  function line(points, o = {}) {
    if (!points.length) return empty(o.empty);
    const fmtY = o.fmtY || (v => String(v)), fmtX = o.fmtX || (t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
    const ys = points.map(p => p.y);
    const tk = ticks(Math.min(...ys), Math.max(...ys), 3), lo = tk[0], hi = tk[tk.length - 1];
    const t0 = points[0].x, t1 = points[points.length - 1].x, span = (t1 - t0) || 1;
    const X = p => points.length === 1 ? PL + (W - PL - PR) / 2 : PL + (p.x - t0) / span * (W - PL - PR);
    const Y = v => r6(PT + (1 - (v - lo) / ((hi - lo) || 1)) * (H - PT - PB));
    const pts = points.map(p => [r6(X(p)), Y(p.y)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    const area = pts.length > 1 ? `<path class="area" d="${d} L${pts[pts.length - 1][0]} ${H - PB} L${pts[0][0]} ${H - PB}Z"/>` : '';
    const dots = points.map((p, i) =>
      `<circle class="dot" cx="${pts[i][0]}" cy="${pts[i][1]}" r="3.4"/><circle class="hit" data-act="chartpt" data-txt="${(p.tip || '').replace(/"/g, '&quot;')}" cx="${pts[i][0]}" cy="${pts[i][1]}" r="11"/>`).join('');
    const last = points[points.length - 1];
    return `<div class="chart"><div class="chart-readout">${last.tip || ''}</div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || 'Chart'}">${ax(tk, Y, fmtY)}
      <text x="${PL}" y="${H - 6}" text-anchor="start">${fmtX(t0)}</text>${points.length > 1 ? `<text x="${W - PR}" y="${H - 6}" text-anchor="end">${fmtX(t1)}</text>` : ''}
      ${area}${pts.length > 1 ? `<path class="line" d="${d}"/>` : ''}${dots}</svg></div>`;
  }

  /** items: [{label, value, tip?}] */
  function bars(items, o = {}) {
    if (!items.length) return empty(o.empty);
    const fmtY = o.fmtY || (v => String(v));
    const mx = Math.max(o.goal || 0, ...items.map(i => i.value), 1);
    const tk = ticks(0, mx, 3), hi = tk[tk.length - 1];
    const Y = v => r6(PT + (1 - v / hi) * (H - PT - PB));
    const bw = (W - PL - PR) / items.length, w = bw * 0.62, every = items.length > 8 ? 2 : 1;
    const rects = items.map((it, i) => {
      const x = PL + i * bw + (bw - w) / 2, y = Y(it.value), h = Math.max(it.value > 0 ? 2 : 0, H - PB - y);
      const lab = (items.length - 1 - i) % every === 0 ? `<text x="${r6(x + w / 2)}" y="${H - 6}" text-anchor="middle">${it.label}</text>` : '';
      return `<rect class="bar${i === items.length - 1 ? ' cur' : ''}" x="${r6(x)}" y="${y}" width="${r6(w)}" height="${h}" rx="3" data-act="chartpt" data-txt="${(it.tip || '').replace(/"/g, '&quot;')}"/>${lab}`;
    }).join('');
    const goal = o.goal ? `<line class="goal" x1="${PL}" x2="${W - PR}" y1="${Y(o.goal)}" y2="${Y(o.goal)}"/>` : '';
    const lastTip = items[items.length - 1].tip || '';
    return `<div class="chart"><div class="chart-readout">${lastTip}</div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || 'Chart'}">${ax(tk, Y, fmtY)}${rects}${goal}</svg></div>`;
  }

  /** tiny trend line, no axes. values oldest -> newest */
  function spark(values, o = {}) {
    const w = o.w || 84, h = o.h || 30, p = 3;
    if (!values.length) return '';
    const lo = Math.min(...values), hi = Math.max(...values), rng = hi - lo;
    const X = i => values.length === 1 ? w / 2 : r6(p + i / (values.length - 1) * (w - 2 * p));
    const Y = v => rng ? r6(h - p - (v - lo) / rng * (h - 2 * p)) : h / 2;
    const d = values.map((v, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(v)).join(' '), n = values.length - 1;
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${n ? `<path d="${d}"/>` : ''}<circle cx="${X(n)}" cy="${Y(values[n])}" r="3"/></svg>`;
  }

  return { line, bars, ticks, spark };
})();
