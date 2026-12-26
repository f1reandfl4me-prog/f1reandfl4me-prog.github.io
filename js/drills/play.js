// Übung 4: Verwerten. Gewonnene Stellungen gegen Stockfish zu Ende spielen.
import { h } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { sleep } from '../ui/stage.js';
import { state, logItem, save } from '../store.js';
import { analyse } from '../engine.js';
import { review } from '../core/srs.js';
import { clampCp } from '../core/motifs.js';
import { sanOf, mateNote } from '../core/explain.js';
import { Chess } from '../../lib/chess.js';
import { judge } from './judge.js';
import { ENDINGS } from '../content/endings.js';
import { analysed, nextEnding } from '../plan.js';
import { db } from '../pipeline.js';
import { fensOf } from '../core/motifs.js';

/** Verteidiger: starker Zug, aber mit Vorliebe für Pattfallen. */
async function defend(fen) {
  const L = await analyse(fen, { nodes: 60000, multipv: 5 }); if (!L.length) return null;
  const best = clampCp(L[0]); let pick = L[0], score = -1;
  for (const l of L) {
    if (clampCp(l) < best - 60) continue;
    const c = new Chess(fen); c.move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] }); let traps = 0, all = 0;
    for (const m of c.moves()) { c.move(m); all++; if (c.isStalemate()) traps++; c.undo(); }
    const s = all ? traps / all : 0; if (s > score + 0.02) { score = s; pick = l; }
  }
  return pick.pv[0];
}

/** Spielt bis zum Ende. Rückgabe {won, moves, how} */
export async function playOut(stage, { fen, me, title, tip, par, id }) {
  let start = fen, moves = 0, undo = 0;
  stage.title(title); stage.bars({}); stage.badge(null); stage.position(fen, me); stage.say(h('span', tip || 'Du stehst auf Gewinn. Mach es fertig.'));
  if (stage.chess.turn() !== me) { await sleep(400); const u = await defend(stage.chess.fen()); if (u) await stage.play(u); }
  for (;;) {
    const before = stage.chess.fen(), a = await stage.ask({ move: true, buttons: [{ id: 'hint', label: 'Tipp', icon: 'hint' }, { id: 'stop', label: 'Aufhören' }] });
    if (a.id === 'stop') return { won: false, moves, how: 'stop' };
    if (a.id === 'hint') { const L = await analyse(before, { nodes: 150000 }); stage.arrows([{ from: L[0].pv[0].slice(0, 2), to: L[0].pv[0].slice(2, 4), brush: 'green' }]); stage.say(`${sanOf(before, L[0].pv[0])} hält den Druck.`, 'info'); undo++; continue; }
    moves++; const c = stage.chess;
    if (c.isCheckmate()) { sfx.right(); return { won: true, moves, clean: !undo, how: 'matt' }; }
    if (c.isStalemate() || c.isInsufficientMaterial() || c.isThreefoldRepetition() || c.isDrawByFiftyMoves()) {
      sfx.wrong(); stage.badge(a.uci.slice(2, 4), 'bad'); const st = c.isStalemate();
      stage.say(h('span', h('b', st ? 'Stalemate. ' : 'Remis. '), st ? 'Er hat keinen Zug mehr und steht nicht im Schach. Genau so sind in deinen Partien gewonnene Punkte verschwunden.' : 'Die Stellung lässt sich nicht mehr gewinnen.'), 'bad');
      const x = await stage.ask({ buttons: [{ id: 'undo', label: 'Zug zurück', kind: 'primary' }, { id: 'stop', label: 'Aufhören' }] }); if (x.id === 'stop') return { won: false, moves, how: st ? 'patt' : 'remis' };
      stage.position(before, me); stage.badge(null); undo++; stage.say('Schau zuerst, welche Felder sein König nach deinem Zug noch hat.', 'info'); continue;
    }
    const u = await defend(c.fen()); if (!u) return { won: false, moves, how: 'fehler' };
    await sleep(180); const m = await stage.play(u);
    if (m.captured && m.captured !== 'p') {
      const L = await analyse(c.fen(), { nodes: 60000 }), v = clampCp(L[0]);
      if (v < 200) { stage.badge(m.to, 'bad'); stage.say(h('span', h('b', 'Das war deine Figur. '), 'Der Gewinn ist weg.'), 'bad'); const x = await stage.ask({ buttons: [{ id: 'undo', label: 'Zug zurück', kind: 'primary' }, { id: 'stop', label: 'Aufhören' }] }); if (x.id === 'stop') return { won: false, moves, how: 'verloren' }; stage.position(before, me); stage.badge(null); undo++; stage.say('Noch einmal: Was ist nach deinem Zug angegriffen?', 'info'); continue; }
    }
    if (c.isGameOver()) return { won: false, moves, how: 'remis' };
    if (par && moves === Math.ceil(par * 1.7)) stage.say(tip || 'Du bist noch auf Gewinn, aber es geht schneller.', 'info');
    else if (moves % 6 === 0) stage.say(`${moves} Züge.`);
  }
}

/** Eigene Partien, die gewonnen waren und nicht gewonnen wurden. */
export function ownWins() {
  return analysed().filter((g) => { const s = db.sums[g.id]; return s.wasWon && g.score < 1; }).map((g) => {
    const s = db.sums[g.id], mine = (i) => (i % 2 === 0) === (g.color === 'w'); let best = -1;
    for (let i = s.winIdx; i < Math.min(g.uci.length, s.cp.length); i++) if (mine(i) && s.cp[i] >= 600 && (best < 0 || i > best) && (g.ev[i][0]?.mate == null || g.ev[i][0].mate > 2)) best = i;
    return best < 0 ? null : { id: `w:${g.id}`, g, i: best, fen: fensOf(g)[best] };
  }).filter(Boolean);
}

export async function verwerten(stage, block, ctx) {
  for (let k = 0; k < block.n; k++) {
    const own = ownWins().filter((w) => !(state.conv[w.id]?.wins)); const en = block.ending ? ENDINGS.find((e) => e.id === block.ending) : null;
    const basicsOpen = ENDINGS.filter((e) => e.lvl <= 2 && !(state.conv[e.id]?.wins)).length;
    const useOwn = !en && own.length && (basicsOpen === 0 ? Math.random() < 0.7 : k % 2 === 1), t0 = Date.now();
    const o = useOwn ? own[0] : null, e = en || (!o && nextEnding()), id = o ? o.id : e.id;
    const r = await playOut(stage, o ? { fen: o.fen, me: o.g.color, title: 'Verwerten · deine Partie', tip: `Gegen ${o.g.opp} stand das auf dem Brett, und es wurde nicht gewonnen. Hol den Punkt jetzt.` } : { fen: e.fen, me: e.fen.split(' ')[1], title: 'Verwerten · ' + e.name, tip: e.tip, par: e.par });
    const c = (state.conv[id] ??= { tries: 0, wins: 0 }); c.tries++; c.t = Date.now(); const ok = r.won && r.clean !== false;
    if (r.won) { c.best = Math.min(c.best || 999, r.moves); if (ok) c.wins++; }
    if (!o) state.cards['e:' + id] = review(state.cards['e:' + id], ok);
    logItem('verwerten', 'e:' + id, ok, Math.min(600000, Date.now() - t0)); save(); ctx.tick(ok);
    if (r.won) stage.say(h('span', h('b', `Matt nach ${r.moves} Zügen. `), mateNote(stage.chess.fen()), !ok ? h('small', 'Mit Hilfe geschafft. Beim nächsten Mal ohne.') : c.best === r.moves && c.wins > 1 ? h('small', 'Dein schnellstes bisher.') : null), 'good');
    if (r.how === 'stop') return {}; await stage.next();
  }
  return {};
}

/** Gegner auf menschlichem Niveau: wählt unter guten Zügen, macht ab und zu einen Fehler. */
async function humanMove(fen, level) {
  const L = await analyse(fen, { nodes: 30000, multipv: 8 }); if (!L.length) return null;
  const T = level < 500 ? 170 : level < 800 ? 110 : level < 1200 ? 70 : 35, best = clampCp(L[0]); if (L[0].mate === 1 && Math.random() < 0.6 + level / 3000) return L[0].pv[0];
  const w = L.map((l) => Math.exp(-(best - clampCp(l)) / T)), s = w.reduce((a, b) => a + b, 0); let x = Math.random() * s;
  for (let i = 0; i < L.length; i++) if ((x -= w[i]) <= 0) return L[i].pv[0]; return L[0].pv[0];
}
/** Sparring: freie Partie mit Einspruch bei teuren Zügen. */
export async function sparring(stage, { fen, me, title, level = 600 }) {
  const START = new Chess().fen(); stage.title(title); stage.bars({}); stage.badge(null); stage.position(fen || START, me); stage.say('Ernst nehmen: Schachs, Schläge, Drohungen vor jedem Zug.');
  let stops = 0, moves = 0;
  for (;;) {
    if (stage.chess.isGameOver()) break;
    if (stage.chess.turn() !== me) { const [u] = await Promise.all([humanMove(stage.chess.fen(), level), sleep(500)]); if (!u) break; await stage.play(u); continue; }
    const before = stage.chess.fen(), a = await stage.ask({ move: true, buttons: [{ id: 'stop', label: 'Beenden' }] }); if (a.id === 'stop') return { stop: true, moves, stops };
    moves++; if (stage.chess.isGameOver()) break;
    const L = await analyse(before, { nodes: 60000, multipv: 3 }), j = await judge(before, a.uci, L, { nodes: 60000, tol: 0.13 });
    if (!j.ok) {
      stops++; stage.badge(a.uci.slice(2, 4), 'bad'); stage.say(h('span', h('b', 'Einspruch. '), j.text), 'bad');
      const x = await stage.ask({ buttons: [{ id: 'undo', label: 'Zug zurück', kind: 'primary' }, { id: 'go', label: 'Stehen lassen' }] }); stage.badge(null);
      if (x.id === 'undo') { stage.undo(); stage.say('Was ist nach deinem Zug alles angegriffen?', 'info'); } else stage.say('');
    } else if (moves % 5 === 0) stage.say('');
  }
  const c = stage.chess, won = c.isCheckmate() && c.turn() !== me; won ? sfx.right() : sfx.wrong();
  logItem('sparring', 'x:' + Date.now(), won, 0); save();
  stage.say(h('span', h('b', c.isCheckmate() ? (won ? 'Matt. ' : 'Matt gegen dich. ') : c.isStalemate() ? 'Stalemate. ' : 'Remis. '), `${moves} Züge, ${stops} ${stops === 1 ? 'Einspruch' : 'Einsprüche'}.`), won ? 'good' : 'info'); await stage.next('Fertig');
  return { won, moves, stops };
}
