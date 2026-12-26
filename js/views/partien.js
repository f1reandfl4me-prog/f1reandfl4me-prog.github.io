// Partienliste und Partie-Ansicht mit Schlüsselstellen.
import { h, clear, icon, when, evalText, clock, pct } from '../ui/dom.js';
import { evalGraph } from '../ui/charts.js';
import { Stage } from '../ui/stage.js';
import { state } from '../store.js';
import { db } from '../pipeline.js';
import { played, cardKey } from '../plan.js';
import { fensOf, CATS } from '../core/motifs.js';
import { nota, whyBad, lineSan } from '../core/explain.js';
import { result, how, factLine, topText } from '../drills/own.js';
import { noteFor } from '../coach.js';

let filter = 'rapid', shown = 40;
const cls = (g) => (g.score === 1 ? 'win' : g.score === 0 ? 'loss' : 'draw');
export function partien(app) {
  const list = played(filter === 'alle' ? null : filter), box = h('main.view.partien',
    h('div.head', h('h1', 'Partien'), h('div.seg', [['rapid', 'Rapid'], ['blitz', 'Blitz'], ['alle', 'Alle']].map(([k, n]) => h('button', { class: filter === k ? 'on' : '', 'aria-pressed': String(filter === k), onclick: () => { filter = k; shown = 40; app.render(); } }, n)))), app.statusLine());
  if (!list.length) return box.append(h('p.dim', 'Hier stehen deine Partien, sobald sie geladen sind.')), box;
  const ul = h('ul.games', list.slice(0, shown).map((g) => row(g))); box.append(ul);
  if (list.length > shown) box.append(h('button.btn', { onclick: () => { shown += 60; app.render(); } }, `Weitere ${Math.min(60, list.length - shown)} zeigen`));
  return box;
}
function row(g) {
  const s = db.sums[g.id], turn = s && s.wasWon && g.score < 1;
  return h('li', h('a', { href: `#/partie/${g.id}` }, h('i.rz', { class: cls(g) }, g.score === 1 ? '+' : g.score === 0 ? '−' : '='), h('span.go', h('b', g.opp, h('small', ` (${g.oppRating})`)), h('span', `${when(g.end * 1000)}, ${how(g)}`)), h('span.gr', h('b', g.rating), h('span', { class: turn ? 'warn' : '' }, !s ? 'wird ausgewertet' : turn ? 'war gewonnen' : s.keys.length ? `${s.keys.length} ${s.keys.length === 1 ? 'Stelle' : 'Stellen'}` : 'sauber'))));
}

export function partie(app, id, ply) {
  const g = db.games.find((x) => x.id === id); if (!g) return h('main.view', h('p', 'Diese Partie ist nicht geladen.'), h('a.btn', { href: '#/partien' }, 'Zur Liste'));
  const s = db.sums[g.id], fens = fensOf(g), n = g.uci.length; let i = ply != null ? +ply : s?.keys[0]?.i ?? 0;
  const st = new Stage({ bars: true }), box = h('main.view.partie'), errAt = new Map((s?.errs || []).map((e) => [e.i, e]));
  const graph = s ? evalGraph(s.cp, { h: 74, marks: s.keys.map((k) => k.i), good: s.top.map((k) => k.i), cur: i, onpick: (k) => go(k) }) : null, info = h('div.pinfo'), mv = h('div.moves');
  const go = (k, anim = true) => {
    k = Math.max(0, Math.min(n, k)); i = k; const me = g.color, op = me === 'w' ? 'b' : 'w', mineLast = (x) => (x % 2 === 0) === (me === 'w');
    const clkAt = (own) => { for (let q = k - 1; q >= 0; q--) if (mineLast(q) === own) return g.clk[q]; return g.base; };
    st.position(fens[k], me, { last: k ? g.uci[k - 1] : null, animate: anim }); st.bars({ opp: { name: g.opp, rating: g.oppRating, color: op, clock: clkAt(false) }, me: { name: 'Du', rating: g.rating, color: me, clock: clkAt(true) } });
    graph?.setCur(k); st.badge(null); const e = errAt.get(k), ev = g.ev?.[k]?.[0], arr = [];
    if (ev?.pv?.[0] && !g.ev[k][0].over) arr.push({ from: ev.pv[0].slice(0, 2), to: ev.pv[0].slice(2, 4), brush: 'green' });
    if (e) arr.push({ from: e.u.slice(0, 2), to: e.u.slice(2, 4), brush: 'red' }); st.arrows(e || !s ? arr : arr.slice(0, 1));
    const note = noteFor(`g:${g.id}:${k}`), tp = s?.top.find((q) => q.i === k); if (tp) st.arrows([{ from: g.uci[k].slice(0, 2), to: g.uci[k].slice(2, 4), brush: 'green' }]);
    clear(info, h('div.iline', h('b', k < n ? `${Math.floor(k / 2) + 1}${k % 2 ? '…' : '.'} ${nota(g.san[k])}` : 'Schlussstellung'), s && h('span.dim', evalText(s.cp[k]))),
      e ? h('p', whyBad(e, fens[k], fens[k + 1]), ' ', h('b', `Besser war ${lineSan(fens[k], g.ev[k][0].pv, 3)}.`)) : tp ? h('p.up', 'Der einzige gute Zug, und du hast ihn gefunden.') : null, note && h('small.coach', note));
    mv.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); const cur = mv.children[k]; if (cur) { cur.classList.add('on'); mv.scrollTo({ left: cur.offsetLeft - mv.clientWidth / 2 + 20, behavior: anim ? 'smooth' : 'auto' }); }
  };
  mv.append(...g.san.map((x, k) => h('button', { class: s?.top.some((q) => q.i === k) ? 'top' : errAt.has(k) ? (s.keys.some((q) => q.i === k) ? 'key' : 'err') : '', onclick: () => go(k) }, k % 2 === 0 ? h('small', Math.floor(k / 2) + 1 + '.') : null, nota(x))));
  box.append(h('header.ph', h('a.icon-btn', { href: '#/partien', 'aria-label': 'Zurück' }, icon('back')), h('div', h('b', `${result(g)} gegen ${g.opp}`), h('span.dim', `${when(g.end * 1000)}, ${how(g)}`)), h('a.icon-btn', { href: g.url, target: '_blank', rel: 'noopener', 'aria-label': 'Auf chess.com öffnen' }, icon('link'))));
  const col = h('div.st-col', st.oppBar, st.boardBox, st.meBar), panel = h('div.ppanel');
  box.append(h('div.pwrap', col, panel));
  panel.append(...[h('div.nav', [['first', 'Anfang', () => go(0)], ['back', 'Zurück', () => go(i - 1)], ['next', 'Vor', () => go(i + 1)], ['last', 'Ende', () => go(n)]].map(([ic, l, f]) => h('button.icon-btn', { 'aria-label': l, onclick: f }, icon(ic)))), info, graph, mv,
    s?.top.length ? h('p.up', `Stark: ${topText(s)}.`) : null, s && h('p.fact', factLine(g, s)),
    s?.keys.length ? h('section', h('h2', 'Schlüsselstellen'), h('ul.keys', s.keys.slice().sort((a, b) => a.i - b.i).map((e) => { const c = state.cards[cardKey(g, e)]; return h('li', h('button', { onclick: () => { go(e.i); scrollTo({ top: 0, behavior: 'smooth' }); } }, h('b', `Zug ${Math.floor(e.i / 2) + 1}, ${nota(e.san)}`), h('span', CATS[e.cat].name), h('em', c ? (c.s >= 3 ? 'sitzt' : c.s >= 0 ? 'in Arbeit' : 'fällig') : 'offen'))); })), h('button.btn.primary', { onclick: () => app.train([{ drill: 'revanche', items: s.keys.slice().sort((a, b) => a.i - b.i).map((e) => ({ key: cardKey(g, e), g, e })), n: s.keys.length, sec: 120 }], 'Revanche', false) }, 'Revanche: diese Stellen neu spielen')) : null,
    h('button.btn', { onclick: () => app.spar(fens[i], g.color, `Weiter ab Zug ${Math.floor(i / 2) + 1}`) }, 'Ab dieser Stellung gegen Stockfish spielen')].filter(Boolean));
  box.onmounted = () => { st.attach(); go(i, false); }; box.onremoved = () => st.destroy();
  box.onkey = (e) => { if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'ArrowRight') go(i + 1); else return; e.preventDefault(); };
  return box;
}
