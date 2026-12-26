// Eigene Partien: Revanche (Wiederholung) und Durchsicht neuer Partien.
import { h, when, clock, evalText, signed } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { sleep } from '../ui/stage.js';
import { state, logItem, save } from '../store.js';
import { review } from '../core/srs.js';
import { variant } from '../core/variants.js';
import { fensOf } from '../core/motifs.js';
import { whyBad, whatItDoes, lineSan, nota, mateNote } from '../core/explain.js';
import { cardKey } from '../plan.js';
import { db } from '../pipeline.js';
import { judge } from './judge.js';
import { evalGraph } from '../ui/charts.js';
import { noteFor } from '../coach.js';

const HOW = { checkmated: 'matt', resigned: 'Aufgabe', timeout: 'Zeit', abandoned: 'Partie verlassen', stalemate: 'Stalemate', repetition: 'Stellungswiederholung', insufficient: 'zu wenig Material', timevsinsufficient: 'Zeit, zu wenig Material', agreed: 'Einigung' };
export const result = (g) => (g.score === 1 ? 'Sieg' : g.score === 0 ? 'Niederlage' : 'Remis');
export const how = (g) => HOW[g.how] || g.how;

/** Eine eigene Stelle abfragen. Gibt true/false zurück. */
export async function ask(stage, g, e, { intro, ctx, first = false } = {}) {
  const fens = fensOf(g), key = cardKey(g, e), card = state.cards[key], n = card?.n || 0;
  const pre = e.i > 0 ? fens[e.i - 1] : null, v = n >= 1 ? 1 + ((n - 1) % 3) : 0;
  const base = variant(fens[e.i], [e.u, e.best, ...(pre ? [g.uci[e.i - 1]] : [])], v), use = base.v, map = (u) => variant(fens[e.i], [u], use).moves[0];
  const lines = g.ev[e.i].map((l) => ({ ...l, pv: l.pv.map(map) })), fen = base.fen, me = fen.split(' ')[1], original = use === 0;
  stage.title(intro || 'Revanche'); stage.badge(null);
  stage.bars(original ? { opp: { name: g.opp, rating: g.oppRating, color: g.color === 'w' ? 'b' : 'w', clock: g.clk[e.i - 1] }, me: { name: 'Du', rating: g.rating, color: g.color, clock: g.clk[e.i - 2] ?? g.base } } : {});
  if (original && pre) { stage.position(pre, me); await sleep(350); await stage.play(g.uci[e.i - 1]); } else stage.position(fen, me);
  const no = Math.floor(e.i / 2) + 1;
  stage.say(h('span', original ? `Zug ${no}. ` : 'Eine deiner Stellungen, gespiegelt. ', standText(e), ' ', h('b', 'Was spielst du?')));
  const a = await stage.ask({ move: true, buttons: [{ id: 'idk', label: 'Weiß nicht' }] });
  let ok = false, j = null;
  if (a.type === 'move') { stage.say('…'); j = await judge(fen, a.uci, lines); ok = j.ok; if (e.cat === 'mate_missed' && e.n === 1) ok = !!j.mate; }
  if (ok) {
    sfx.right(); stage.badge(a.uci.slice(2, 4), 'good');
    const w = j.mate ? mateNote(stage.chess.fen()) || 'Matt.' : a.uci === lines[0].pv[0] ? whatItDoes(fen, lines[0].pv, lines[0].mate > 0 ? lines[0].mate : 0) : `Gut. Noch genauer war ${lineSan(fen, lines[0].pv, 1)}.`;
    stage.say(h('span', w, original && first ? h('small', `In der Partie kam ${nota(e.san)}.`) : null, original ? coachLine(key) : null), 'good');
  } else {
    sfx.wrong(); if (a.type === 'move') { stage.badge(a.uci.slice(2, 4), 'bad'); const same = a.uci === map(e.u); stage.say(h('span', same && original ? h('b', 'Derselbe Zug wie in der Partie. ') : null, original && same ? whyBad(e, fens[e.i], fens[e.i + 1]) : j.text), 'bad'); if (j.R?.[0]) { await sleep(650); await stage.play(j.R[0].pv[0]); } await stage.next('Und richtig?'); }
    stage.position(fen, me); stage.badge(null); const b = lines[0], show = () => stage.arrows([{ from: b.pv[0].slice(0, 2), to: b.pv[0].slice(2, 4), brush: 'green' }]); show();
    stage.say(h('span', whatItDoes(fen, b.pv, b.mate > 0 ? b.mate : 0), h('b', ' Spiel ihn.'), original ? coachLine(key) : null), 'info');
    for (;;) { const x = await stage.ask({ move: true }); if (x.uci === b.pv[0] || stage.chess.isCheckmate()) break; await sleep(200); stage.undo(); show(); }
    stage.badge(b.pv[0].slice(2, 4), 'good');
  }
  logItem('revanche', key, ok, a.ms); state.cards[key] = review(card, ok, { slow: a.ms > 60000 }); save(); ctx?.tick(ok);
  ok ? await stage.next() : (await sleep(300), await stage.next());
  return ok;
}
const coachLine = (key) => { const t = noteFor(key); return t ? h('small.coach', t) : null; };
function standText(e) {
  if (e.cb >= 1600) return 'Du kannst matt setzen.'; if (e.cb >= 500) return `Du stehst klar auf Gewinn (${evalText(e.cb)}).`; if (e.cb >= 150) return `Du stehst besser (${evalText(e.cb)}).`;
  if (e.cb > -150) return 'Die Stellung ist ausgeglichen.'; return `Du stehst schlechter (${evalText(e.cb)}), aber es gibt einen guten Zug.`;
}

export async function revanche(stage, block, ctx) {
  const items = block.items.slice();
  for (let k = 0; k < items.length; k++) {
    const { g, e, repeat } = items[k];
    const ok = await ask(stage, g, e, { intro: `Revanche · ${when(g.end * 1000).split(',')[0]} gegen ${g.opp}`, ctx, first: !state.cards[cardKey(g, e)] });
    if (!ok && !repeat) items.splice(Math.min(items.length, k + 3), 0, { g, e, repeat: true });
  }
  return {};
}

export async function reviewGames(stage, block, ctx) {
  for (const g of block.games) {
    const s = db.sums[g.id], loot = s.beute, got = loot.filter((x) => x.ok).length;
    stage.title('Neue Partie'); stage.badge(null); stage.bars({ opp: { name: g.opp, rating: g.oppRating, color: g.color === 'w' ? 'b' : 'w' }, me: { name: 'Du', rating: g.rating, color: g.color } });
    stage.position(fensOf(g).at(-1), g.color, { last: g.uci.at(-1) });
    stage.say(h('div.rev',
      h('b', `${result(g)} (${how(g)})`), h('span.dim', ` · ${when(g.end * 1000)} · ${s.moves} Züge`), evalGraph(s.cp, { h: 64, marks: s.keys.map((k) => k.i), good: s.top.map((k) => k.i) }),
      s.top.length ? h('p.up', `Stark: ${topText(s)}.`) : null, h('p', factLine(g, s, got, loot.length)), h('p.dim', s.keys.length === 1 ? 'Eine Stelle hat die Partie geprägt.' : `${s.keys.length} Stellen haben die Partie geprägt.`)));
    await stage.next('Ansehen');
    for (const e of s.keys.slice().sort((a, b) => a.i - b.i)) await ask(stage, g, e, { intro: `Schlüsselstelle · gegen ${g.opp}`, ctx, first: true });
    state.seen[g.id] = { t: Date.now() }; save();
  }
  return {};
}
export const topText = (s) => s.top.slice(0, 2).map((t) => `${nota(t.san)} in Zug ${Math.floor(t.i / 2) + 1}`).join(' und ') + (s.top.length > 1 ? ' waren jeweils der einzige gute Zug' : ' war der einzige gute Zug');
export function factLine(g, s, got = s.beute.filter((x) => x.ok).length, all = s.beute.length) {
  const p = []; if (s.wasWon && g.score < 1) p.push(`Ab Zug ${Math.floor(s.winIdx / 2) + 1} war die Partie für dich gewonnen.`);
  if (all) p.push(`Er hat dir ${all === 1 ? 'eine Figur' : all + ' Mal etwas'} angeboten, genommen hast du ${got === all ? (all === 1 ? 'sie' : 'alles') : got === 0 ? 'nichts' : got}.`);
  if (s.mateFirst === 0) p.push('Ein Mate in 1 blieb liegen.'); else if (s.mateFirst === 1) p.push('Das Matt hast du sofort gesehen.');
  if (s.leftShare > 0.45 && g.score < 1 && g.tc === 'rapid') p.push(`Auf deiner Uhr waren noch ${clock(s.leftShare * g.base)}.`);
  if (!p.length) p.push(`Stand nach acht Zügen: ${signed(s.op / 100)}.`);
  return p.join(' ');
}
