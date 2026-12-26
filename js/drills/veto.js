// Übung 3: Veto. Ein Zug liegt auf dem Tisch. Durchwinken oder stoppen, und beweisen, warum.
import { h } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { sleep } from '../ui/stage.js';
import { state } from '../store.js';
import { targetRating, isDue } from '../core/srs.js';
import { flipFen, flipUci } from '../core/variants.js';
import { whatItDoes, sanOf } from '../core/explain.js';
import { rows } from '../lib.js';
import { book } from './puzzle.js';
import { judge, full } from './judge.js';

export async function pickVeto(n) {
  const all = await rows('veto'), goal = targetRating(state.skills.veto, 0.8), seen = new Set(state.log.slice(-2000).map((e) => e[2])), out = [];
  const by = new Map(all.map((p) => ['v:' + p[0], p]));
  for (const k in state.cards) if (k.startsWith('v:') && isDue(state.cards[k]) && by.has(k) && out.length < n * 0.3) out.push([by.get(k), true]);
  for (const span of [80, 160, 320, 3000]) { if (out.length >= n) break; const c = all.filter((p) => Math.abs(p[5] - goal) <= span && !seen.has('v:' + p[0]) && !out.some((o) => o[0] === p)); while (out.length < n && c.length) out.push([c.splice(Math.floor(Math.random() * c.length), 1)[0], false]); }
  // genau gemischt, damit Raten nichts bringt
  const flags = out.map((_, i) => i % 2 === 0).sort(() => Math.random() - 0.5);
  return out.map(([p, again], i) => { const bad = again ? true : flags[i]; let fen = p[1], mv = bad ? p[2] : p[4], ref = p[3].split(' '); if (again && Math.random() < 0.6) { fen = flipFen(fen); mv = flipUci(mv); ref = ref.map(flipUci); } return { key: 'v:' + p[0], cat: 'veto', fen, mv, bad, ref, r: p[5], again, by: p[6] }; });
}

export async function veto(stage, block, ctx) {
  const items = block.items || await pickVeto(block.n); let hit = 0, bads = 0, fa = 0, goods = 0;
  for (const it of items) {
    const fen = full(it.fen), me = fen.split(' ')[1]; stage.title('Veto'); stage.bars({}); stage.badge(null); stage.position(fen, me);
    const san = sanOf(fen, it.mv), arrow = () => stage.arrows([{ from: it.mv.slice(0, 2), to: it.mv.slice(2, 4), brush: 'yellow' }]); arrow();
    stage.say(h('span', 'Du willst ', h('b', san), ' spielen. Was antwortet er?'));
    const a = await stage.ask({ buttons: [{ id: 'ok', label: 'Sicher', kind: 'choice' }, { id: 'no', label: 'Fehler', kind: 'choice' }] });
    let ok = (a.id === 'no') === it.bad; it.bad ? bads++ : goods++;
    if (it.bad) {
      await stage.play(it.mv); const f2 = stage.chess.fen(); stage.badge(it.mv.slice(2, 4), 'bad');
      if (ok) {
        // Beweis verlangen: Wer "Fehler" sagt, zeigt die Widerlegung.
        stage.say(h('span', h('b', 'Stimmt. '), 'Zeig, wie er dich bestraft. Du ziehst jetzt für ihn.'), 'good');
        const b = await stage.ask({ move: true, buttons: [{ id: 'show', label: 'Zeigen' }] });
        const right = b.type === 'move' && (b.uci === it.ref[0] || stage.chess.isCheckmate() || (await judge(f2, b.uci, null, { nodes: 60000, tol: 0.06 })).ok);
        if (right) { hit++; sfx.right(); stage.badge(b.uci.slice(2, 4), 'good'); stage.say(whatItDoes(f2, b.uci === it.ref[0] ? it.ref : [b.uci]), 'good'); await stage.pause(1300); }
        else { ok = false; if (b.type === 'move') { sfx.wrong(); await sleep(350); stage.undo(); } await reveal(stage, f2, it); }
      } else { sfx.wrong(); await sleep(300); await reveal(stage, f2, it); }
    } else if (ok) { sfx.right(); await stage.play(it.mv); stage.badge(it.mv.slice(2, 4), 'good'); stage.say('Sicher. Kein Schach, kein Schlag, der dir weh tut.', 'good'); await stage.pause(1100); }
    else { fa++; sfx.wrong(); await stage.play(it.mv); stage.badge(it.mv.slice(2, 4), 'good'); stage.say(h('span', h('b', san), ' war in Ordnung. Er hat hier keinen Schlag und kein Schach, das etwas gewinnt. Zu viel Vorsicht kostet auch.'), 'bad'); await stage.next(); }
    book('veto', it, ok, a.ms); ctx.tick(ok);
  }
  return { hit, bads, fa, goods };
}
async function reveal(stage, f2, it) {
  stage.say(whatItDoes(f2, it.ref), 'bad'); stage.badge(null); await stage.play(it.ref[0]);
  for (const u of it.ref.slice(1, 3)) { await sleep(500); await stage.play(u); }
  await stage.next();
}
