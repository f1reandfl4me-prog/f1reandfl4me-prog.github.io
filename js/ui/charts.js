// Diagramme als SVG, ohne Bibliothek. Farben sind auf Farbfehlsichtigkeit geprüft.
import { h, day, num, pct, signed } from './dom.js';
import { wp } from '../core/motifs.js';
export const C = { rapid: '#5f9a3c', blitz: '#4a90c9', grid: '#3a3733', ink: '#a9a59f' };
const NS = 'http://www.w3.org/2000/svg';
const s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); for (const c of k) e.append(c); return e; };
const responsive = (el, draw) => { let w = 0; const ro = new ResizeObserver(() => { const n = el.clientWidth; if (n && n !== w) { w = n; draw(n); } }); ro.observe(el); return el; };

/** Bewertungsverlauf einer Partie; heller Bereich = Gewinnchance für dich. */
export function evalGraph(cp, { h: H = 90, marks = [], good = [], cur = null, onpick } = {}) {
  const box = h('div.evalg', { style: { height: H + 'px' }, role: 'img', 'aria-label': 'Bewertungsverlauf' }); let curI = cur;
  const draw = (W) => {
    const n = cp.length - 1 || 1, x = (i) => (i / n) * W, y = (i) => H - wp((cp[i] ?? 0) * 1.6) * H;
    let d = `M0,${H}`; for (let i = 0; i <= n; i++) d += `L${x(i).toFixed(1)},${y(i).toFixed(1)}`; d += `L${W},${H}Z`;
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, s('rect', { width: W, height: H, fill: '#1b1a18' }), s('path', { d, fill: '#e6e4df' }), s('line', { x1: 0, x2: W, y1: H / 2, y2: H / 2, stroke: '#8a857c', 'stroke-width': 1 }));
    for (const m of good) g.append(s('circle', { cx: x(m), cy: y(m), r: 5, fill: '#81b64c', stroke: '#262421', 'stroke-width': 2 }));
    for (const m of marks) g.append(s('circle', { cx: x(m), cy: y(m), r: 5, fill: '#e0483e', stroke: '#262421', 'stroke-width': 2 }));
    if (curI != null) g.append(s('line', { x1: x(curI), x2: x(curI), y1: 0, y2: H, stroke: C.rapid, 'stroke-width': 2 }));
    box.replaceChildren(g);
  };
  box.setCur = (i) => { curI = i; if (box.clientWidth) draw(box.clientWidth); };
  if (onpick) { const p = (e) => { const r = box.getBoundingClientRect(); onpick(Math.max(0, Math.min(cp.length - 1, Math.round(((e.clientX - r.left) / r.width) * (cp.length - 1))))); }; box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); p(e); }); box.addEventListener('pointermove', (e) => { if (e.buttons) p(e); }); box.classList.add('pick'); }
  return responsive(box, draw);
}

const nice = (a, b, n = 4) => { const r = (b - a) / n, p = 10 ** Math.floor(Math.log10(r || 1)), st = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= r) || p * 10; const o = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-9; v += st) o.push(+v.toFixed(6)); return o; };

/** Liniendiagramm. series: [{key,name,color,pts:[{x,y,label}]}] x = ms */
export function lineChart(series, { h: H = 220, fmt = (v) => Math.round(v), xfmt = day, goal = null, goalName = 'Ziel', min, max, area = true } = {}) {
  const wrap = h('div.chart'), plot = h('div.plot', { style: { height: H + 'px' } }), tip = h('div.tip', { hidden: true });
  if (series.length > 1) wrap.append(h('div.legend', series.map((x) => h('span', h('i', { style: { background: x.color } }), x.name))));
  plot.append(tip); wrap.append(plot);
  const all = series.flatMap((x) => x.pts); if (!all.length) return h('p.dim', 'Noch keine Daten.');
  let x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x)); if (x0 === x1) { x0 -= 1; x1 += 1; }
  let y0 = min ?? Math.min(...all.map((p) => p.y), goal ?? Infinity), y1 = max ?? Math.max(...all.map((p) => p.y), goal ?? -Infinity); const pad = (y1 - y0 || 1) * 0.1; if (min == null) y0 -= pad; if (max == null) y1 += pad;
  const L = 38, R = 46, T = 10, B = 24;
  responsive(plot, (W) => {
    plot.querySelector('svg')?.remove();
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const g = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    for (const v of nice(y0, y1)) g.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: C.grid, 'stroke-width': 1 }), txt(L - 8, Y(v) + 4, fmt(v), 'end'));
    const k = Math.min(4, Math.max(2, Math.floor(W / 130))); for (let i = 0; i < k; i++) { const v = x0 + ((x1 - x0) * i) / (k - 1); g.append(txt(X(v), H - 6, xfmt(v), i === 0 ? 'start' : i === k - 1 ? 'end' : 'middle')); }
    if (goal != null) g.append(s('line', { x1: L, x2: W - R, y1: Y(goal), y2: Y(goal), stroke: C.ink, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), txt(W - R + 6, Y(goal) + 4, goalName));
    for (const z of series) {
      if (!z.pts.length) continue; const d = z.pts.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('');
      if (area && series.length === 1) g.append(s('path', { d: d + `L${X(z.pts.at(-1).x)},${H - B}L${X(z.pts[0].x)},${H - B}Z`, fill: z.color, opacity: 0.1 }));
      g.append(s('path', { d, fill: 'none', stroke: z.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      const e = z.pts.at(-1); g.append(s('circle', { cx: X(e.x), cy: Y(e.y), r: 5, fill: z.color, stroke: '#262421', 'stroke-width': 2 })); const t = txt(X(e.x) + 9, Y(e.y) + 4, fmt(e.y)); t.setAttribute('class', 'end'); g.append(t);
    }
    const cross = s('line', { y1: T, y2: H - B, stroke: C.ink, 'stroke-width': 1, visibility: 'hidden' }); g.append(cross); plot.prepend(g);
    const move = (e) => {
      const r = plot.getBoundingClientRect(), px = e.clientX - r.left, v = x0 + ((px - L) / (W - L - R)) * (x1 - x0), rows = series.map((z) => [z, z.pts.reduce((a, p) => (!a || Math.abs(p.x - v) < Math.abs(a.x - v) ? p : a), null)]).filter((q) => q[1]); if (!rows.length) return;
      const near = rows.reduce((a, b) => (Math.abs(b[1].x - v) < Math.abs(a[1].x - v) ? b : a)), cx = X(near[1].x); cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.replaceChildren(h('b', xfmt(near[1].x)), ...rows.filter((q) => series.length === 1 || Math.abs(X(q[1].x) - cx) < 14).map(([z, p]) => h('span', series.length > 1 && h('i', { style: { background: z.color } }), series.length > 1 ? z.name + ' ' : '', h('strong', fmt(p.y)), p.label && h('em', p.label)))); const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - tw, cx - tw / 2)) + 'px';
    };
    plot.onpointermove = move; plot.onpointerdown = move; plot.onpointerleave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  });
  return wrap;
}
const txt = (x, y, t, anchor = 'start') => { const e = s('text', { x, y, 'text-anchor': anchor, fill: C.ink, 'font-size': 12 }); e.textContent = t; return e; };

/** Waagerechte Balken: [{name, v (0..1), note}] */
export const bars = (rows, { fmt = pct, color = C.rapid } = {}) => { const mx = Math.max(...rows.map((r) => r.v), 0.01); return h('div.bars', rows.map((r) => h('div.bar', { title: r.note || '' }, h('span.bn', r.name, r.note && h('small', r.note)), h('span.bt', h('i', { style: { width: (100 * r.v) / mx + '%', background: r.color || color } })), h('span.bv', fmt(r.v))))); };
export const fmtOf = (f) => (f === 'pct' ? pct : f === 'signed' ? signed : num);
export function spark(ys, { w = 120, h: H = 34, color = C.rapid } = {}) {
  if (ys.length < 2) return h('span'); const a = Math.min(...ys), b = Math.max(...ys), X = (i) => 3 + (i / (ys.length - 1)) * (w - 9), Y = (v) => 4 + (1 - (v - a) / (b - a || 1)) * (H - 8);
  return s('svg', { viewBox: `0 0 ${w} ${H}`, width: w, height: H, 'aria-hidden': 'true' }, s('path', { d: ys.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(''), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }), s('circle', { cx: X(ys.length - 1), cy: Y(ys.at(-1)), r: 3.5, fill: color }));
}
