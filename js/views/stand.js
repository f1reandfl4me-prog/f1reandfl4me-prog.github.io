// Fortschritt: Wertung, Messwerte aus echten Partien, wo die Punkte liegen, Training.
import { h, day, num, pct, signed, dayKey, mins } from '../ui/dom.js';
import { lineChart, bars, spark, fmtOf, C } from '../ui/charts.js';
import { state } from '../store.js';
import { db } from '../pipeline.js';
import { played, analysed, basis, mainTc, profile } from '../plan.js';
import { metrics, METRICS, SKILLS, blindspots } from '../core/profile.js';
import { CATS } from '../core/motifs.js';
import { PIECE_DE } from '../core/board.js';
import * as M from '../missions.js';
import { mVal } from './heute.js';

let mode = null, span = 'alles', table = false;
const N = 20;
const clockM = { name: 'Restzeit auf der Uhr am Ende', fmt: 'pct', up: false, goal: 0.25 };
export function stand(app) {
  mode ??= mainTc(); const g = played(mode), color = C[mode] || C.rapid, cut = { woche: 7, monat: 30 }[span], from = cut ? Date.now() - cut * 86400e3 : 0;
  const pts = g.slice().reverse().filter((x) => x.end * 1000 > from).map((x, i) => ({ x: i, d: x.end * 1000, y: x.rating, label: `${x.score === 1 ? 'Sieg' : x.score === 0 ? 'Niederlage' : 'Remis'} gegen ${x.opp}` }));
  const best = g.reduce((a, x) => Math.max(a, x.rating), 0), last20 = g.slice(0, N), d20 = g.length > N ? g[0].rating - g[N].rating : null, sc = last20.length ? last20.reduce((a, x) => a + x.score, 0) / last20.length : null, next = g.length ? (Math.floor(g[0].rating / 100) + 1) * 100 : null;
  const box = h('main.view.stand', h('div.head', h('h1', 'Fortschritt'), h('div.seg', [['rapid', 'Rapid'], ['blitz', 'Blitz']].map(([k, n]) => h('button', { class: mode === k ? 'on' : '', 'aria-pressed': String(mode === k), onclick: () => { mode = k; app.render(); } }, n)))), app.statusLine());
  if (!g.length) return box.append(h('p.dim', 'Noch keine Partien in dieser Bedenkzeit.')), box;
  const chart = table ? h('div.tablewrap', h('table', h('thead', h('tr', h('th', 'Datum'), h('th', 'Wertung'), h('th', 'Ergebnis'))), h('tbody', pts.slice().reverse().map((p) => h('tr', h('td', day(p.d)), h('td', p.y), h('td', p.label)))))) : lineChart([{ key: mode, name: mode, color, pts }], { h: 230, goal: next, goalName: '', xfmt: (v) => day(pts[Math.max(0, Math.min(pts.length - 1, Math.round(v)))].d) });
  box.append(h('section.card', h('div.elo', h('div', h('strong', g[0].rating), h('span', 'jetzt')), h('div', h('strong', best), h('span', 'Bestwert')), h('div', h('strong', { class: d20 > 0 ? 'up' : d20 < 0 ? 'down' : '' }, signed(d20, 0)), h('span', `über ${N} Partien`)), h('div', h('strong', pct(sc)), h('span', 'Punkte zuletzt'))), chart,
    h('div.head.foot', h('div.seg', [['alles', 'Alles'], ['monat', '30 Tage'], ['woche', '7 Tage']].map(([k, n]) => h('button', { class: span === k ? 'on' : '', 'aria-pressed': String(span === k), onclick: () => { span = k; app.render(); } }, n))), h('button.link', { onclick: () => { table = !table; app.render(); } }, table ? 'Diagramm' : 'Tabelle'))));

  const A = analysed(mode); if (A.length >= 6) {
    const now = metrics(A.slice(0, N), db.sums), old = A.length >= N + 10 ? metrics(A.slice(N, 2 * N), db.sums) : null, start = state.sessions[0]?.t;
    const series = (id) => { const o = []; for (let k = Math.max(0, A.length - 12); k >= 0; k -= Math.max(2, Math.ceil(A.length / 24))) { const v = metrics(A.slice(k, k + N), db.sums)[id].v; if (v != null) o.push(v); } return o; };
    box.append(h('section.card', h('h2', 'Was in deinen Partien passiert'), h('p.dim', `Deine letzten ${Math.min(N, A.length)} Partien${old ? `, daneben die ${N} davor` : ''}. Farbig ist nur, was über die übliche Schwankung hinausgeht.`),
      h('div.metrics', Object.entries({ ...METRICS, clock: clockM }).map(([id, m]) => { const v = now[id].v, o = old?.[id].v, f = fmtOf(m.fmt), real = o != null && v != null && Math.abs(v - o) >= { pct: 0.1, num: 0.4, signed: 0.7 }[m.fmt], b = m.up ? v > o : v < o; return h('div.metric', h('span.mn', m.name), h('strong', f(v)), h('span.md', o != null ? h('span', { class: !real ? 'dim' : b ? 'up' : 'down' }, `vorher ${f(o)}`) : '', h('small', `Ziel ${f(m.goal)}`)), spark(series(id), { color })); }))));
    const p = mode === mainTc() ? profile() : null; if (p) {
      const sh = Object.entries(p.share).filter(([k]) => k !== 'plan').sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ name: SKILLS[k].name, v })), ct = Object.entries(p.cats).filter(([k]) => k !== 'other').slice(0, 6).map(([k, v]) => ({ name: CATS[k].name, v }));
      box.append(h('section.card', h('h2', 'Wo deine Punkte liegen'), h('p.dim', 'Anteil an der Gewinnchance, die du in deinen letzten Partien verloren hast. Danach richtet sich, was du trainierst.'), bars(sh, { color }), h('h3', 'Die häufigsten Ursachen'), bars(ct, { color })));
    }
    const bl = blind(A); if (bl.length) box.append(h('section.card', h('h2', 'Blinde Flecken'), h('p.dim', 'Was du auf dem Brett seltener siehst als den Rest. Diese Formen kommen im Training öfter dran.'), h('ul.blind', bl.map((b) => h('li', h('b', b.t), h('span', `gesehen ${b.ok} von ${b.n}`), h('em', pct(b.ok / b.n)))))));
  }
  const ms = state.missions.slice(-6).reverse(); if (ms.length) box.append(h('section.card', h('h2', 'Aufträge'), h('ul.res', ms.map((m) => h('li', h('span', M.MISSIONS[m.id].title), h('b', { class: M.better(m) ? 'up' : '' }, `${mVal(M.MISSIONS[m.id].m, m.before)} vorher, ${mVal(M.MISSIONS[m.id].m, m.after)} danach`))))));
  if (state.sessions.length) box.append(training());
  return box;
}
function training() {
  const W = 12, end = new Date(); end.setHours(12, 0, 0, 0); const dow = (end.getDay() + 6) % 7, first = end.getTime() - (dow + (W - 1) * 7) * 86400e3, cells = [];
  for (let i = 0; i < W * 7; i++) { const t = first + i * 86400e3, d = state.days[dayKey(t)], m = (d?.sec || 0) / 60; cells.push(h('i', { class: t > end.getTime() ? 'fut' : 'l' + (m <= 0 ? 0 : m < 8 ? 1 : m < 20 ? 2 : m < 40 ? 3 : 4), title: `${day(t)}: ${Math.round(m)} min` })); }
  const D = Object.values(state.days), sec = D.reduce((a, d) => a + d.sec, 0), n = D.reduce((a, d) => a + d.n, 0), solid = Object.entries(state.cards).filter(([k, c]) => c.s >= 3).length, own = Object.entries(state.cards).filter(([k, c]) => k.startsWith('g:') && c.s >= 2).length;
  return h('section.card', h('h2', 'Training'), h('div.elo', h('div', h('strong', mins(sec)), h('span', 'gesamt')), h('div', h('strong', n), h('span', 'Aufgaben')), h('div', h('strong', own), h('span', 'eigene Stellen sitzen')), h('div', h('strong', solid), h('span', 'Muster gefestigt'))), h('div.heat', cells), h('div.levels', Object.entries({ m1: 'Mate in 1', m2: 'Mate in 2', frei: 'Material', veto: 'Veto' }).filter(([k]) => state.skills[k]?.n >= 8).map(([k, n]) => h('span', n, h('b', state.skills[k].r)))));
}
const NM = { p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' };
function blind(A) {
  const b = blindspots(A.slice(0, 60).flatMap((g) => db.sums[g.id].evs)), out = [];
  const T = { matt1: { all: 'Matt', contact: 'Matt direkt am König', far: 'Matt aus der Ferne', backward: 'Matt mit einem Zug zurück', piece: (v) => `Matt mit ${NM[v]}` }, beute: { all: 'Beute', far: 'Freie Figur weit weg', backward: 'Freie Figur hinter dir', with: (v) => `Schlagen mit ${NM[v]}` }, drohung: { all: 'Drohung', far: 'Angriff aus der Ferne', by: (v) => `Angriff mit ${NM[v]}`, fresh: 'Frische Drohung, gerade entstanden' } };
  for (const t in T) { if (!b[t]) continue; const base = b[t].ok / b[t].n; for (const k in T[t]) { if (k === 'all' || !b[t].by[k]) continue; for (const v in b[t].by[k]) { if (typeof T[t][k] === 'string' && v !== 'true') continue; const a = b[t].by[k][v]; if (a.n >= 8 && a.ok / a.n < base - 0.05) out.push({ t: typeof T[t][k] === 'string' ? T[t][k] : T[t][k](v), ...a, d: (base - a.ok / a.n) * Math.sqrt(a.n) }); } } }
  return out.sort((x, y) => y.d - x.d).slice(0, 5);
}
