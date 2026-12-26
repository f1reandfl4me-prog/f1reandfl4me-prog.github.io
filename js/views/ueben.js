// Freier Zugriff auf alles: Übungen, Lektionen, Endspiele, Eröffnungen, Legenden.
import { h, icon, pct } from '../ui/dom.js';
import { state } from '../store.js';
import { profile, weights, reason, newOwn, dueOwn, isDue } from '../plan.js';
import { SKILLS } from '../core/profile.js';
import { LESSONS } from '../content/lessons.js';
import { ENDINGS } from '../content/endings.js';
import { OPENINGS } from '../content/openings.js';
import { LEGENDS } from '../content/legends.js';
import { NAMES } from '../drills/puzzle.js';

const BLOCK = { matt: { n: 12, sec: 170 }, veto: { n: 8, sec: 170 }, beute: { n: 10, sec: 240 }, verwerten: { n: 1, sec: 150 }, eroeffnung: { n: 2, sec: 100 } };
const last = (d) => { const e = state.log.filter((x) => x[1] === d).slice(-30); return e.length >= 5 ? pct(e.filter((x) => x[3]).length / e.length) : null; };
export function ueben(app) {
  const p = profile(), w = weights(p), order = Object.keys(SKILLS).sort((a, b) => w[b] - w[a]), due = dueOwn(), nw = newOwn();
  const run = (b, l) => app.train([].concat(b), l, false);
  const items = [...due, ...nw].slice(0, 6);
  return h('main.view.ueben', h('h1', 'Üben'),
    h('ul.drills', order.map((k, i) => h('li', h('button', { onclick: () => run({ drill: k, ...BLOCK[k], reason: reason(k, p) }, SKILLS[k].name) }, h('span', h('b', SKILLS[k].name), h('span', SKILLS[k].why)), h('span.dr', i === 0 && h('i.tag', 'bringt dir am meisten'), last(k) && h('em', last(k)))))),
      items.length ? h('li', h('button', { onclick: () => run({ drill: 'revanche', items, n: items.length, sec: items.length * 40 }, 'Revanche') }, h('span', h('b', 'Revanche'), h('span', 'Stellen aus deinen Partien noch einmal, besser')), h('span.dr', due.length ? h('i.tag', `${due.length} fällig`) : null, h('em', `${nw.length} offen`)))) : null),
    h('h2', 'Mates gezielt'), h('div.chips', ['m1', 'm2', 'm3'].map((c) => h('button', { onclick: () => run({ drill: 'matt', cat: c, n: c === 'm1' ? 12 : 8, sec: 200 }, NAMES[c]) }, NAMES[c]))),
    h('h2', 'Lektionen'), h('ul.list', LESSONS.map((l) => { const d = state.lessons[l.id]; return h('li', h('button', { onclick: () => run({ drill: 'lektion', lesson: l, sec: l.min * 60, reason: l.why }, l.title) }, h('span', h('b', l.title), h('span', l.why)), h('em', d ? icon('check', 18) : `${l.min} min`))); })),
    h('h2', 'Gewinnen lernen'), h('ul.list', ENDINGS.map((e) => { const c = state.conv[e.id]; return h('li', h('button', { onclick: () => run({ drill: 'verwerten', ending: e.id, n: 1, sec: 150 }, e.name) }, h('span', h('b', e.name)), h('em', c?.best ? `${c.best} Züge` : c?.tries ? 'offen' : `in ${e.par}`))); })),
    h('h2', 'Eröffnungen'), Object.entries(Object.groupBy ? Object.groupBy(OPENINGS, (o) => o.group) : OPENINGS.reduce((a, o) => ((a[o.group] ??= []).push(o), a), {})).map(([g, l]) => [h('h3', g), h('ul.list', l.map((o) => { const c = state.cards['o:' + o.id]; return h('li', h('button', { onclick: () => run({ drill: 'eroeffnung', opening: o.id, n: 1, sec: 60 }, o.name) }, h('span', h('b', o.name)), h('em', !c ? 'neu' : isDue(c) ? 'fällig' : c.s >= 2 ? icon('check', 18) : 'in Arbeit'))); }))]),
    h('h2', 'Legenden'), h('ul.list.legends', LEGENDS.map((l) => h('li', h('button', { onclick: () => run({ drill: 'legende', legend: l.id, n: 1, sec: 45 }, l.name) }, l.img ? h('img', { src: `img/legends/${l.img}.webp`, alt: '', loading: 'lazy' }) : h('i.noimg'), h('span', h('b', l.name), h('span', l.game)), h('em', state.seen['l:' + l.id] ? icon('check', 18) : ''))))),
    h('h2', 'Sparring'), h('p.dim', 'Eine ganze Partie gegen Stockfish auf deiner Stärke. Er meldet sich, wenn ein Zug etwas kostet, und du darfst ihn zurücknehmen.'), h('div.row', h('button.btn', { onclick: () => app.spar(null, 'w', 'Sparring') }, 'Mit Weiß'), h('button.btn', { onclick: () => app.spar(null, 'b', 'Sparring') }, 'Mit Schwarz')));
}
