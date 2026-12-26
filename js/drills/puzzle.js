// Gemeinsamer Ablauf für Bibliotheksaufgaben + die Übungen Matt-Blick und Scan.
import { h } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { sleep } from '../ui/stage.js';
import { state, logItem, save } from '../store.js';
import { review, updateSkill } from '../core/srs.js';
import { mateNote, whatItDoes, lineSan, sanOf, nota } from '../core/explain.js';
import { Chess } from '../../lib/chess.js';
import { fresh, dueFrom, mateMix, lootMix, rows } from '../lib.js';
import { judge, full } from './judge.js';
import { analyse } from '../engine.js';

export const NAMES = { m1: 'Mate in 1', m2: 'Mate in 2', m3: 'Mate in 3', frei: 'Hanging Piece', gabel: 'Fork', fesselung: 'Pin', spiess: 'Skewer', abzug: 'Discovered Attack', fang: 'Trapped Piece', abwehr: 'Defense', endspiel: 'Promotion' };
export const slowMs = { m1: 12000, m2: 30000, m3: 50000 };

/** Bucht ein Ergebnis: Protokoll, Einstufung, Wiederholungskarte. */
export function book(drill, item, ok, ms) {
  const slow = ms > (slowMs[item.cat] || 35000);
  logItem(drill, item.key, ok, ms);
  if (item.r && item.cat && !item.again) state.skills[item.cat] = updateSkill(state.skills[item.cat], item.r, ok, slow);
  if (!ok || item.again) { const c = review(state.cards[item.key], ok, { slow }); if (item.cat) c.c = item.cat; if (ok && c.s >= 4) delete state.cards[item.key]; else state.cards[item.key] = c; }
  save();
}

/** Spielt eine Aufgabe durch. opts.extra: zusätzliche Knöpfe. Rückgabe {ok, ms, via} */
export async function solve(stage, it, { prompt, extra = [], reveal = true } = {}) {
  const start = new Chess(full(it.fen)), me = start.turn() === 'w' ? 'b' : 'w';
  stage.bars({}); stage.position(it.fen, me); stage.badge(null); stage.say(prompt || '');
  await sleep(320); await stage.play(it.moves[0]);
  let ok = true, first = null, tries = 0;
  for (let i = 1; i < it.moves.length; i += 2) {
    const fen = stage.chess.fen(), want = it.moves[i];
    for (;;) {
      const hint = tries ? [{ id: 'show', label: 'Lösung zeigen', icon: 'hint' }] : [];
      const a = await stage.ask({ move: true, buttons: tries ? hint : extra });
      first ??= a.ms;
      if (a.type === 'btn') {
        if (a.id !== 'show') return { ok: false, ms: first, via: a.id, fen, want };
        stage.arrows([{ from: want.slice(0, 2), to: want.slice(2, 4), brush: 'green' }]); stage.say(whatItDoes(fen, it.moves.slice(i), mateIn(it, i)), 'info'); tries = 3; ok = false; continue;
      }
      if (a.uci === want || stage.chess.isCheckmate()) { stage.badge(want === a.uci || true ? a.uci.slice(2, 4) : null, 'good'); break; }
      // Ein anderes, genauso schnelles Matt zählt genauso.
      if (/^m[23]$/.test(it.cat) && mateIn(it, i) > 1) {
        const R = await analyse(stage.chess.fen(), { nodes: 60000, multipv: 1 });
        if (R[0]?.mate < 0 && -R[0].mate < mateIn(it, i)) { it = { ...it, moves: [...it.moves.slice(0, i), a.uci, ...R[0].pv.slice(0, 2 * -R[0].mate)] }; stage.badge(a.uci.slice(2, 4), 'good'); break; }
      }
      ok = false; tries++; sfx.wrong(); stage.badge(a.uci.slice(2, 4), 'bad'); await sleep(420); stage.undo(); stage.badge(null);
      if (tries >= 2) { stage.arrows([{ from: want.slice(0, 2), to: want.slice(2, 4), brush: 'green' }]); stage.say(h('span', whatItDoes(fen, it.moves.slice(i), mateIn(it, i)), ' Spiel ihn.'), 'info'); }
      else stage.say(h('span', a.san ? wrongText(it, fen, a) : 'Nicht das.', ' ', h('b', 'Noch ein Versuch.')), 'bad');
    }
    if (stage.chess.isCheckmate()) break;
    if (it.moves[i + 1]) { if (tries < 2) stage.say(i === 1 ? 'Richtig. Weiter.' : 'Und weiter.', 'good'); await sleep(260); stage.badge(null); await stage.play(it.moves[i + 1]); }
  }
  if (ok) sfx.right();
  return { ok, ms: first, me };
}
const mateIn = (it, i) => (/^m\d/.test(it.cat) ? Math.ceil((it.moves.length - i) / 2) : 0);
function wrongText(it, fen, a) {
  const c = new Chess(fen); c.move({ from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] });
  if (c.isStalemate()) return 'Das wäre Stalemate.';
  if (/^m/.test(it.cat)) {
    if (c.inCheck()) { const r = c.moves(); return r.length === 1 ? `Schach, aber ${de(r[0])} ist noch möglich.` : `Schach, aber der König kommt mit ${de(r[0])} davon.`; }
    return it.cat === 'm1' ? 'Kein Schach, also kein Matt.' : 'Das lässt ihm zu viel Zeit.';
  }
  return 'Da ist mehr drin.';
}
const de = nota;

/** Übung 1: Matt-Blick */
export async function matt(stage, block, ctx) {
  const mix = mateMix(), used = new Set(), items = await dueFrom(['m1', 'm2', 'm3'], Math.ceil(block.n * 0.35)), times = [];
  while (items.length < block.n) items.splice(items.length ? 1 + Math.floor(Math.random() * items.length) : 0, 0, await fresh(block.cat || mix(), { used }));
  for (let k = 0; k < items.length; k++) {
    const it = items[k]; stage.title(`Matt-Blick · ${NAMES[it.cat]}`);
    const r = await solve(stage, it, { prompt: it.again ? 'Dieses Muster hattest du schon einmal falsch.' : it.cat === 'm1' ? 'Ein Zug, matt.' : `Mate in ${it.cat[1]}. Erst zu Ende denken, dann ziehen.` });
    book('matt', it, r.ok, r.ms); if (r.ok) times.push(r.ms); ctx.tick(r.ok);
    const note = stage.chess.isCheckmate() ? mateNote(stage.chess.fen()) : '';
    if (r.ok) { stage.say(note || 'Matt.', 'good'); await stage.pause(it.cat === 'm1' ? 1100 : 1500); }
    else { stage.say(note || 'So geht es.', 'info'); if (!it.repeat) items.splice(Math.min(items.length, k + 4), 0, { ...it, again: true, repeat: true }); await stage.next(); }
  }
  times.sort((a, b) => a - b); return { med: times[times.length >> 1] };
}

/** Übung 2: Scan. Ohne Ansage, ob es etwas gibt. */
export async function scan(stage, block, ctx) {
  const used = new Set(), mate = () => (Math.random() < 0.7 ? 'm1' : 'm2'), loot = lootMix(), quiet = await rows('ruhig'), items = await dueFrom(['frei', 'gabel', 'fesselung', 'spiess', 'abzug', 'fang', 'abwehr', 'endspiel'], Math.ceil(block.n * 0.3));
  const plan = Array.from({ length: Math.max(0, block.n - items.length) }, (_, i) => ['L', 'Q', 'L', 'M', 'L', 'Q', 'M', 'L'][i % 8]).sort(() => Math.random() - 0.5);
  const recent = new Set(state.log.slice(-400).map((e) => e[2]));
  for (const t of plan) {
    if (t === 'Q') { const c = quiet.filter((q) => !recent.has('q:' + q[0]) && !used.has(q[0])); const q = (c.length ? c : quiet)[Math.floor(Math.random() * (c.length || quiet.length))]; used.add(q[0]); items.push({ key: 'q:' + q[0], cat: 'ruhig', fen: q[1], moves: [q[2]] }); } else items.push(await fresh(t === 'M' ? mate() : loot(), { used }));
  }
  items.sort(() => Math.random() - 0.5);
  for (let k = 0; k < items.length; k++) {
    const it = items[k]; stage.title('Scan'); const ask = 'Der Gegner hat gezogen. Gibt es etwas zu holen?';
    if (it.cat === 'ruhig') {
      const me = it.fen.split(' ')[1] === 'w' ? 'b' : 'w'; stage.bars({}); stage.badge(null); stage.position(it.fen, me); stage.say(ask); await sleep(320); await stage.play(it.moves[0]);
      const fen = stage.chess.fen(), a = await stage.ask({ move: true, buttons: [{ id: 'none', label: 'Nichts Zwingendes' }] }); let ok = true;
      if (a.type === 'btn') { stage.say('Stimmt. Hier ist nichts frei, also in Ruhe weiterentwickeln.', 'good'); sfx.right(); } else {
        const j = await judge(fen, a.uci, null, { nodes: 90000, tol: 0.08 }); ok = j.ok; stage.badge(a.uci.slice(2, 4), ok ? 'good' : 'bad');
        if (ok) { stage.say('Es gab nichts zu holen, und dein Zug hält alles zusammen.', 'good'); sfx.right(); } else { sfx.wrong(); stage.say(j.text, 'bad'); if (j.R?.[0]) { await sleep(500); await stage.play(j.R[0].pv[0]); } }
      }
      book('beute', { ...it, r: 0, cat: '' }, ok, a.ms); if (!ok) delete state.cards[it.key]; ctx.tick(ok); ok ? await stage.pause(1300) : await stage.next(); continue;
    }
    const r = await solve(stage, it, { prompt: ask, extra: [{ id: 'none', label: 'Nichts Zwingendes' }] });
    if (r.via === 'none') {
      sfx.wrong(); const i = it.moves.indexOf(r.want); stage.arrows([{ from: r.want.slice(0, 2), to: r.want.slice(2, 4), brush: 'green' }]);
      stage.say(h('span', h('b', 'Doch. '), whatItDoes(r.fen, it.moves.slice(i), /^m\d/.test(it.cat) ? +it.cat[1] : 0), ' Spiel ihn.'), 'bad');
      for (;;) { const a = await stage.ask({ move: true }); if (a.uci === r.want || stage.chess.isCheckmate()) break; await sleep(200); stage.undo(); stage.arrows([{ from: r.want.slice(0, 2), to: r.want.slice(2, 4), brush: 'green' }]); }
    }
    book('beute', it, r.ok, r.ms); ctx.tick(r.ok);
    const fen0 = after0(it);
    if (r.ok) { stage.say(/^m/.test(it.cat) ? mateNote(stage.chess.fen()) || 'Matt.' : whatItDoes(fen0, it.moves.slice(1)), 'good'); await stage.pause(1500); } else { stage.say(h('span', 'Die Idee: ', h('b', lineSan(fen0, it.moves.slice(1), 5))), 'info'); await stage.next(); }
  }
  return {};
}
const after0 = (it) => { const c = new Chess(full(it.fen)); c.move({ from: it.moves[0].slice(0, 2), to: it.moves[0].slice(2, 4), promotion: it.moves[0][4] }); return c.fen(); };
export { after0, sanOf };
