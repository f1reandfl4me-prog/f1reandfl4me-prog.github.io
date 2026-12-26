// Startseite: Wertung, heutige Einheit, Auftrag, Woche.
import { h, icon, pct, num, signed, dayKey, mins, when } from '../ui/dom.js';
import { spark, C, fmtOf } from '../ui/charts.js';
import { state, save } from '../store.js';
import { db, status } from '../pipeline.js';
import { compose, played, mainTc, analysed, unseenGames, dueOwn } from '../plan.js';
import { METRICS } from '../core/profile.js';
import { NAME } from '../session.js';
import * as M from '../missions.js';
import { QUOTES } from '../content/legends.js';
import { focus } from '../coach.js';
import { result } from '../drills/own.js';

const TCN = { rapid: 'Rapid', blitz: 'Blitz' };
export const mVal = (id, v) => { const f = METRICS[id === 'clock' ? 'mate' : id]?.fmt; return fmtOf(f)(v); };

export function heute(app) {
  const tc = mainTc(), g = played(tc), r = g[0]?.rating, week = g.filter((x) => x.end * 1000 > Date.now() - 7 * 86400e3), before = g.find((x) => x.end * 1000 <= Date.now() - 7 * 86400e3) || g.at(-1), diff = r != null && before && before !== g[0] ? r - before.rating : null;
  const Q = QUOTES[Math.floor(Date.now() / 86400e3) % QUOTES.length];
  const plan = compose(state.set.minutes), today = state.days[dayKey()];
  return h('main.view.heute',
    h('header.hero', { style: { '--img': `url(../img/legends/${Q.img}.webp)` } },
      h('div.hero-t', h('span.lbl', TCN[tc]), h('div.rate', h('strong', r ?? '–'), diff != null && diff !== 0 && h('span', { class: diff > 0 ? 'up' : 'down' }, signed(diff, 0))),
        h('span.dim', diff != null ? `${week.length} ${week.length === 1 ? 'Partie' : 'Partien'} in sieben Tagen` : g.length ? `${g.length} Partien` : 'Noch keine Partien'),
        h('blockquote', Q.q), h('cite', Q.who))),
    app.statusLine(),
    h('section.card.train',
      h('div.head', h('h2', today ? 'Noch eine Einheit' : 'Deine Einheit'), h('div.seg', [10, 20, 40].map((m) => h('button', { class: state.set.minutes === m ? 'on' : '', 'aria-pressed': String(state.set.minutes === m), onclick: () => { state.set.minutes = m; save(); app.render(); } }, m + ' min')))),
      h('button.btn.primary.big', { onclick: () => app.train(plan.blocks, 'Einheit') }, 'Trainieren'),
      h('ol.plan', plan.blocks.map((b) => h('li', h('b', b.drill === 'lektion' ? b.lesson.title : NAME[b.drill]), h('span', b.reason), h('em', mins(Math.max(60, b.sec))))))),
    h('button.card.warm', { onclick: () => app.train([{ drill: 'matt', n: 3, sec: 40, cat: 'm1' }, { drill: 'veto', n: 2, sec: 40 }], 'Aufwärmen', false) }, icon('bolt'), h('span', h('b', 'Vor der Partie'), h('span', 'Drei Matts, zwei Vetos, dann spielen.'))),
    mission(app), focus() && h('section.card', h('h2', 'Notiz vom Trainer'), h('p', focus())), week7());
}

function mission(app) {
  const mi = state.mission, l = M.last(); if (!mi && !l) return null;
  const out = [];
  if (mi) { const D = M.MISSIONS[mi.id], n = M.progress(); out.push(h('h2', 'Auftrag für echte Partien'), h('b.big', D.title), h('p', D.rule), h('div.dots', { 'aria-label': `${n} von ${M.NEED} Partien` }, Array.from({ length: M.NEED }, (_, i) => h('i', { class: i < n ? 'on' : '' })), h('span', n ? `${n} von ${M.NEED} Partien gespielt` : `Zählt ab deiner nächsten ${TCN[mainTc()]}-Partie`))); }
  if (l) { const D = M.MISSIONS[l.id], b = M.better(l), nm = l.id === 'uhr' ? 'Restzeit am Ende' : METRICS[D.m].name; out.push(h('p.last', h('span.dim', 'Letzter Auftrag: '), `${nm} ${mVal(D.m, l.before)} vorher, `, h('b', { class: b ? 'up' : '' }, mVal(D.m, l.after)), ` in ${l.n} Partien.`)); }
  return h('section.card.mission', out);
}
function week7() {
  const d = Array.from({ length: 7 }, (_, i) => Date.now() - (6 - i) * 86400e3), v = d.map((t) => (state.days[dayKey(t)]?.sec || 0) / 60), mx = Math.max(20, ...v), n = v.filter((x) => x >= 5).length;
  if (!state.sessions.length) return null;
  return h('section.card', h('div.head', h('h2', 'Sieben Tage'), h('span.dim', `${n} ${n === 1 ? 'Trainingstag' : 'Trainingstage'}, ${mins(v.reduce((a, b) => a + b, 0) * 60)}`)), h('div.week', d.map((t, i) => h('div', { title: `${Math.round(v[i])} min` }, h('span.wb', h('i', { style: { height: Math.max(v[i] ? 6 : 0, (100 * v[i]) / mx) + '%' } })), h('small', new Intl.DateTimeFormat('de-DE', { weekday: 'short' }).format(t).slice(0, 2))))));
}
