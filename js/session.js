// Ablauf einer Trainingseinheit: Blöcke nacheinander, Fortschritt, Abschluss.
import { h, clear, pct, num, icon, mins } from './ui/dom.js';
import { Stage, Quit } from './ui/stage.js';
import { state, save } from './store.js';
import { matt, scan } from './drills/puzzle.js';
import { veto } from './drills/veto.js';
import { revanche, reviewGames } from './drills/own.js';
import { verwerten } from './drills/play.js';
import { eroeffnung, lektion, legende } from './drills/study.js';
import { warmUp } from './engine.js';
import { QUOTES, LEGENDS } from './content/legends.js';
import * as M from './missions.js';

const RUN = { matt, veto, beute: scan, revanche, review: reviewGames, verwerten, eroeffnung, lektion, legende };
export const NAME = { matt: 'Matt-Blick', veto: 'Veto', beute: 'Scan', revanche: 'Revanche', review: 'Neue Partien', verwerten: 'Verwerten', eroeffnung: 'Eröffnung', lektion: 'Lektion', legende: 'Legendenzug' };
// Einmalige Erklärung, wie die Übung läuft.
const HOWTO = {
  matt: 'Du siehst eine Stellung, in der ein Matt steckt. Finde es. Falsch Gelöstes kommt gespiegelt wieder, bis das Muster sitzt.',
  veto: 'Ein Zug liegt auf dem Tisch. Entscheide, ob er sicher ist oder ein Fehler. Bei „Fehler“ zeigst du, wie der Gegner ihn bestraft.',
  beute: 'Wie in der echten Partie sagt dir niemand, ob es etwas gibt. Finde den Gewinn, oder tippe „Nichts Zwingendes“.',
  revanche: 'Stellungen aus deinen Partien, an denen viel hing. Diesmal machst du es besser.',
  verwerten: 'Du stehst auf Gewinn und spielst gegen Stockfish zu Ende. Er sucht das Stalemate.',
  eroeffnung: 'Nur Stellungen, die du wirklich bekommst. Erst mit Pfeilen, dann aus dem Kopf.',
  legende: 'Eine Stellung aus einer berühmten Partie, ein entscheidender Moment.',
};
async function introScreen(stage, b) {
  const first = HOWTO[b.drill] && !state.seen['d:' + b.drill]; stage.el.classList.add('intro'); stage.title(''); stage.bars({}); stage.badge(null); stage.arrows([]);
  stage.say(h('span.block', h('b', b.drill === 'lektion' ? b.lesson.title : NAME[b.drill]), h('span', b.reason || ''), first && h('span.how', HOWTO[b.drill])));
  try { await stage.next('Los'); } finally { stage.el.classList.remove('intro'); }
  if (first) { state.seen['d:' + b.drill] = { t: Date.now() }; save(); }
}
let active = null;
export const running = () => active;
export const setActive = (s) => { active = s; };

export async function run(root, blocks, { onDone, label = 'Einheit', intro = true } = {}) {
  document.body.classList.add('in-stage'); warmUp();
  const t0 = Date.now(), res = []; let bi = 0, inBlock = 0; const totalSec = blocks.reduce((a, b) => a + (b.sec || 60), 0) || 1; let doneSec = 0;
  const leave = () => { stage.destroy(); active = null; document.body.classList.remove('in-stage'); };
  const stage = new Stage({ onQuit: () => { leave(); finish(true); } }); active = stage; stage.mount(root);
  const prog = () => { const b = blocks[bi]; stage.setProgress((doneSec + Math.min(0.97, inBlock / Math.max(1, b?.n || b?.items?.length || b?.games?.length * 2 || 6)) * (b?.sec || 60)) / totalSec, `${Math.min(bi + 1, blocks.length)}/${blocks.length}`); };
  const finish = (quit) => { const items = res.reduce((a, r) => a + r.n, 0); if (items) { state.sessions.push({ t: t0, sec: Math.round((Date.now() - t0) / 1000), n: items, ok: res.reduce((a, r) => a + r.ok, 0), by: res.reduce((a, r) => { const x = (a[r.drill] ??= [0, 0]); x[0] += r.ok; x[1] += r.n; return a; }, {}), quit: !!quit }); save(true); } if (quit) onDone?.(); else summary(root, { t0, res, label, onDone }); };
  try {
    for (bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi], r = { drill: b.drill, n: 0, ok: 0 }; res.push(r); inBlock = 0; prog();
      if (b.drill !== 'review' && (intro || (HOWTO[b.drill] && !state.seen['d:' + b.drill]))) await introScreen(stage, b);
      const out = await RUN[b.drill](stage, b, { tick: (ok, soft) => { r.n++; if (ok) r.ok++; if (!soft) inBlock++; prog(); } }); Object.assign(r, { out }); doneSec += b.sec || 60; bi === blocks.length - 1 && stage.setProgress(1, '');
    }
    leave(); finish(false);
  } catch (e) { if (e instanceof Quit) return; console.error(e); leave(); onDone?.(e); }
}

function summary(root, { t0, res, label, onDone }) {
  const n = res.reduce((a, r) => a + r.n, 0), ok = res.reduce((a, r) => a + r.ok, 0), leg = res.find((r) => r.out?.legend), q = leg ? { img: LEGENDS.find((l) => l.id === leg.out.legend)?.img } : null, Q = QUOTES[Math.floor(Date.now() / 86400e3 + state.sessions.length) % QUOTES.length], img = q?.img || Q.img, mi = M.tick(), mate = res.find((r) => r.drill === 'matt');
  const facts = [[mins((Date.now() - t0) / 1000), 'trainiert'], [pct(ok / Math.max(1, n)), 'im ersten Versuch'], mate?.out?.med ? [num(mate.out.med / 1000) + ' s', 'bis zum Matt'] : [String(n), 'Aufgaben']];
  clear(root, h('main.sum', h('div.hero', { style: { '--img': `url(../img/legends/${img}.webp)` } }, h('div.hero-t', h('blockquote', Q.img === img ? Q.q : QUOTES.find((x) => x.img === img)?.q || Q.q), h('cite', (QUOTES.find((x) => x.img === img) || Q).who))),
    h('h1', label + ' fertig'), h('div.facts', facts.map(([a, b]) => h('div', h('strong', a), h('span', b)))),
    h('ul.res', Object.values(res.reduce((a, r) => { const x = (a[r.drill] ??= { drill: r.drill, n: 0, ok: 0 }); x.n += r.n; x.ok += r.ok; return a; }, {})).filter((r) => r.n).map((r) => h('li', h('span', NAME[r.drill]), h('b', `${r.ok} von ${r.n}`)))),
    mi && h('section.card.mission', h('h2', 'Auftrag für deine nächsten Partien'), h('b', M.MISSIONS[mi.id].title), h('p', M.MISSIONS[mi.id].rule), h('p.dim', `Wird an deinen nächsten ${M.NEED} Partien gemessen.`)),
    h('div.row', h('button.btn.primary', { onclick: () => onDone?.() }, 'Fertig'), h('a.btn', { href: 'https://www.chess.com/play/online', target: '_blank', rel: 'noopener' }, 'Auf chess.com spielen', icon('link', 18))))); scrollTo(0, 0);
}
