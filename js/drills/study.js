// Übung 5: Eröffnungslinien, dazu Kurzlektionen und der Legendenzug.
import { h, icon } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { sleep } from '../ui/stage.js';
import { state, logItem, save } from '../store.js';
import { review } from '../core/srs.js';
import { nota, whatItDoes, mateNote } from '../core/explain.js';
import { Chess } from '../../lib/chess.js';
import { OPENINGS } from '../content/openings.js';
import { ENDINGS } from '../content/endings.js';
import { LEGENDS } from '../content/legends.js';
import { dueOpenings } from '../plan.js';
import { fresh } from '../lib.js';
import { solve, book, after0, NAMES } from './puzzle.js';
import { pickVeto, veto } from './veto.js';
import { playOut } from './play.js';
import { judge } from './judge.js';

const START = new Chess().fen();
export const uciLine = (op) => { const c = new Chess(); return op.moves.split(' ').map((s) => { const m = c.move(s); return { uci: m.from + m.to + (m.promotion || ''), san: m.san }; }); };

/** Eine Linie zeigen (learn) oder abfragen. */
export async function openingLine(stage, op, learn) {
  const line = uciLine(op), off = op.side === 'w' ? 0 : 1; let ok = true;
  stage.title(`Eröffnung · ${op.name}`); stage.bars({}); stage.badge(null); stage.position(START, op.side); stage.say(learn ? op.why : 'Jetzt ohne Hilfe.'); if (learn) await stage.next('Zeigen');
  for (let i = 0; i < line.length; i++) {
    const L = line[i], note = op.notes?.[i];
    if (i % 2 !== off) { await sleep(learn ? 350 : 220); await stage.play(L.uci); if (note && learn) stage.say(note); continue; }
    const hint = () => stage.arrows([{ from: L.uci.slice(0, 2), to: L.uci.slice(2, 4), brush: 'green' }]); if (learn) hint(); let miss = 0;
    if (!learn && !note) stage.say('Dein Zug.');
    for (;;) {
      const fen = stage.chess.fen(), a = await stage.ask({ move: true, buttons: miss ? [{ id: 'show', label: 'Zeigen', icon: 'hint' }] : [] });
      if (a.type === 'btn') { hint(); continue; }
      if (a.uci === L.uci) break;
      if (op.alt?.[i]?.includes(a.san)) { stage.say(`${nota(a.san)} geht auch. Für die Linie nehmen wir ${nota(L.san)}.`, 'info'); await sleep(900); stage.undo(); hint(); continue; }
      ok = false; miss++; sfx.wrong(); stage.badge(a.uci.slice(2, 4), 'bad'); const j = await judge(fen, a.uci, null, { nodes: 70000 }); stage.say(j.ok ? `Spielbar, aber nicht unsere Linie. Hier kommt ${nota(L.san)}.` : h('span', j.text), j.ok ? 'info' : 'bad'); await sleep(j.ok ? 900 : 1800); stage.undo(); stage.badge(null); hint();
    }
    if (note) stage.say(note, learn ? '' : 'good'); if (learn && note) await sleep(Math.min(2600, 700 + note.length * 22));
  }
  return ok;
}
export async function eroeffnung(stage, block, ctx) {
  const list = block.opening ? [OPENINGS.find((o) => o.id === block.opening)] : dueOpenings().slice(0, block.n);
  for (const op of list) {
    const k = 'o:' + op.id, t0 = Date.now(); if (!state.cards[k]) { await openingLine(stage, op, true); await stage.next('Jetzt ohne Pfeile'); }
    const ok = await openingLine(stage, op, false); state.cards[k] = review(state.cards[k], ok); logItem('eroeffnung', k, ok, Math.min(180000, Date.now() - t0)); save(); ctx.tick(ok);
    stage.say(ok ? 'Sitzt. Kommt in ein paar Tagen wieder.' : 'Kommt morgen noch einmal.', ok ? 'good' : 'info'); if (ok) sfx.right(); await stage.next();
  }
  return {};
}

export async function lektion(stage, block, ctx) {
  const L = block.lesson, res = [];
  stage.title(L.title); stage.badge(null); stage.bars({});
  for (const s of L.steps) {
    stage.title(L.title); stage.badge(null);
    if (s.fen) { stage.position(s.fen, s.side || s.fen.split(' ')[1]); if (s.arrows) stage.arrows(s.arrows.map((a, i) => ({ from: a.slice(0, 2), to: a.slice(2, 4), brush: i ? 'blue' : 'yellow' }))); }
    const own = s.own ? h('small', 'Aus deiner Partie.') : null;
    if (s.t === 'info') { stage.say(h('span', s.text, own)); await stage.next(); }
    else if (s.t === 'move' || s.t === 'avoid') {
      stage.say(h('span', s.text, own)); const fen = stage.chess.fen(); let miss = 0;
      for (;;) {
        const a = await stage.ask({ move: true, buttons: miss ? [{ id: 'show', label: 'Zeigen', icon: 'hint' }] : [] });
        if (a.type === 'btn') { const j = await judge(fen, stage.chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ''))[0], null, { nodes: 80000 }); const u = Array.isArray(s.accept) ? s.accept[0] : j.best.pv[0]; stage.arrows([{ from: u.slice(0, 2), to: u.slice(2, 4), brush: 'green' }]); continue; }
        let good; if (s.t === 'avoid') { const c = stage.chess; good = !c.isStalemate() && (c.isCheckmate() || (await judge(fen, a.uci, null, { nodes: 60000, tol: 0.08 })).ca > 900); } else good = s.accept === 'mate' ? stage.chess.isCheckmate() : s.accept.includes(a.uci);
        if (good) { stage.badge(a.uci.slice(2, 4), 'good'); sfx.right(); stage.say(s.good || (stage.chess.isCheckmate() ? mateNote(stage.chess.fen()) || 'Matt.' : s.after || 'Genau.'), 'good'); res.push(miss === 0); await stage.next(); break; }
        miss++; sfx.wrong(); stage.badge(a.uci.slice(2, 4), 'bad'); stage.say(stage.chess.isStalemate() ? 'Stalemate. Er hat kein Feld mehr und steht nicht im Schach.' : s.hint || (s.accept === 'mate' ? 'Noch kein Matt. Wohin kann der König?' : 'Noch nicht.'), 'bad'); await sleep(900); stage.undo(); stage.badge(null);
      }
    } else if (s.t === 'tap') {
      stage.say(h('span', s.text, h('small', 'Tippe das Feld an.')));
      for (let miss = 0; ;) { const a = await stage.ask({ tap: true }); if (s.squares.includes(a.sq)) { stage.badge(a.sq, 'good'); sfx.right(); stage.say(s.after || 'Genau.', 'good'); res.push(!miss); await stage.next(); break; } miss++; sfx.wrong(); if (miss >= 2) stage.arrows([{ sq: s.squares[0], brush: 'green' }]); stage.say(miss >= 2 ? 'Es ist das markierte Feld.' : 'Nicht dieses. Verfolge die Linien der Figuren.', 'bad'); }
    } else if (s.t === 'choice') {
      stage.say(s.text); let miss = 0;
      for (;;) { const a = await stage.ask({ buttons: s.options.map((o, i) => ({ id: String(i), label: o, kind: 'wide' })) }); if (+a.id === s.right) { sfx.right(); stage.say(s.after || 'Genau.', 'good'); res.push(!miss); await stage.next(); break; } miss++; sfx.wrong(); stage.say(h('span', `„${s.options[+a.id]}“ trifft es nicht. `, s.text), 'bad'); if (s.arrows) stage.arrows(s.arrows.map((x) => ({ from: x.slice(0, 2), to: x.slice(2, 4) }))); }
    } else if (s.t === 'set') {
      stage.say(s.text); await stage.next('Los'); const used = new Set();
      for (let i = 0; i < s.n; i++) { const it = await fresh(s.src, { filter: s.filter, used }); stage.title(`${L.title} · ${i + 1} von ${s.n}`); const r = await solve(stage, it, { prompt: /^m/.test(s.src) ? 'Setz matt.' : 'Was gewinnt hier?' }); book(L.skill, it, r.ok, r.ms); res.push(r.ok); ctx.tick(r.ok, true); const n = stage.chess.isCheckmate() ? mateNote(stage.chess.fen()) : whatItDoes(after0(it), it.moves.slice(1)); stage.say(n || 'Gut.', r.ok ? 'good' : 'info'); r.ok ? await stage.pause(1300) : await stage.next(); }
    } else if (s.t === 'veto') { stage.say(s.text); await stage.next('Los'); await veto(stage, { items: await pickVeto(s.n) }, { tick: (ok) => { res.push(ok); ctx.tick(ok, true); } }); }
    else if (s.t === 'play') { const e = ENDINGS.find((x) => x.id === s.id); stage.say(s.text); await stage.next('Los'); const r = await playOut(stage, { fen: e.fen, me: e.fen.split(' ')[1], title: e.name, tip: e.tip, par: e.par }), c = (state.conv[e.id] ??= { tries: 0, wins: 0 }); c.tries++; c.t = Date.now(); if (r.won && r.clean !== false) c.wins++; res.push(r.won); if (r.won) { stage.say(`Matt nach ${r.moves} Zügen.`, 'good'); await stage.next(); } }
    else if (s.t === 'opening') { const op = OPENINGS.find((o) => o.id === s.id), k = 'o:' + op.id; await openingLine(stage, op, true); await stage.next('Jetzt ohne Pfeile'); const ok = await openingLine(stage, op, false); state.cards[k] = review(state.cards[k], ok); res.push(ok); }
  }
  state.lessons[L.id] = { t: Date.now(), ok: res.filter(Boolean).length, n: res.length }; save(); ctx.tick(true); return {};
}

export async function legende(stage, block, ctx) {
  const seen = (id) => state.seen['l:' + id]?.n || 0, L = block.legend ? LEGENDS.find((x) => x.id === block.legend) : LEGENDS.slice().sort((a, b) => seen(a.id) - seen(b.id))[0];
  const line = L.line.split(' '), me = L.fen.split(' ')[1]; stage.title(`${L.name} · ${L.game}`); stage.bars({}); stage.badge(null); stage.position(L.fen, me);
  stage.say(h('span', h('b', L.task || `Mate in ${Math.ceil(line.length / 2)}. `), ` ${L.name} hat es am Brett gesehen. Du auch?`)); let ok = true, ms = 0;
  for (let i = 0; i < line.length; i += 2) {
    const fen = stage.chess.fen(); let miss = 0;
    for (;;) { const a = await stage.ask({ move: true, buttons: miss ? [{ id: 'show', label: 'Zeigen', icon: 'hint' }] : [] }); ms ||= a.ms; if (a.type === 'btn') { stage.arrows([{ from: line[i].slice(0, 2), to: line[i].slice(2, 4), brush: 'green' }]); continue; } if (a.uci === line[i] || stage.chess.isCheckmate()) { stage.badge(a.uci.slice(2, 4), 'good'); break; } ok = false; miss++; sfx.wrong(); await sleep(350); stage.undo(); stage.say(miss > 1 ? whatItDoes(fen, line.slice(i)) : 'Er hat etwas Härteres gespielt.', 'bad'); }
    if (line[i + 1]) { await sleep(350); stage.badge(null); await stage.play(line[i + 1]); }
  }
  state.seen['l:' + L.id] = { t: Date.now(), n: seen(L.id) + 1 }; logItem('legende', 'l:' + L.id, ok, ms); ctx.tick(ok); stage.say(L.note, 'good'); await stage.next(); return { legend: L.id };
}
export { NAMES, icon };
