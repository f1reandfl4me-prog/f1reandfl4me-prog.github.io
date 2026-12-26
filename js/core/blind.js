// Blinde Flecken: Welche Art von Drohung, Beute oder Matt wird übersehen, welche gesehen?
// Gezählt wird immer im Verhältnis zu den Gelegenheiten, nicht nur die Fehler.
import { Chess } from '../../lib/chess.js';
import { parseFen, sqIndex, seeMove, seeSquare, hanging, attackers, VAL, sqName } from './board.js';
import { applyUci, clampCp } from './motifs.js';

const dist = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
const backward = (from, to, c) => (c === 'w' ? (to >> 3) > (from >> 3) : (to >> 3) < (from >> 3));
const other = (c) => (c === 'w' ? 'b' : 'w');

export function mateFeatures(fen, u) {
  const ch = new Chess(fen), B = parseFen(fen).b;
  const from = sqIndex(u.slice(0, 2)), to = sqIndex(u.slice(2, 4)), c = B[from].c;
  const k = B.findIndex((p) => p && p.t === 'k' && p.c !== c);
  const mv = applyUci(ch, u);
  return { piece: u[4] || B[from].t, contact: dist(to, k) === 1, capture: !!mv.captured, backward: backward(from, to, c), far: dist(from, to) >= 4, edge: (k & 7) === 0 || (k & 7) === 7 || (k >> 3) === 0 || (k >> 3) === 7 };
}

/** Ereignisse einer Partie: {type:'matt1'|'drohung'|'beute', ok, f:{...}} */
export function events(g, fens) {
  const out = [], c = g.color, opp = other(c);
  for (let i = c === 'w' ? 0 : 1; i < g.uci.length; i += 2) {
    const lines = g.ev[i]; if (!lines?.length) continue;
    const best = lines[0], u = g.uci[i];
    const B = parseFen(fens[i]).b, A = parseFen(fens[i + 1]).b;
    if (best.mate === 1) {
      out.push({ type: 'matt1', i, ok: g.san[i].endsWith('#'), f: mateFeatures(fens[i], best.pv[0]) });
      continue;
    }
    if (best.mate != null && Math.abs(best.mate) <= 4) continue;
    const after = g.ev[i + 1]?.[0]; if (!after) continue;
    const drop = clampCp(best) + clampCp(after);
    // Drohung gegen eine eigene Figur (Wert >= 3 Verlust)
    const h = hanging(B, c, 2)[0];
    if (h && !(ch_inCheck(fens[i]))) {
      const atk = attackers(B, h.sq, opp).sort((a, b) => VAL[B[a].t] - VAL[B[b].t])[0];
      const fresh = i > 0 && !hanging(parseFen(fens[i - 1]).b, c, 2).some((x) => x.sq === h.sq);
      out.push({ type: 'drohung', i, ok: drop < 150, f: { piece: h.piece, by: B[atk].t, far: dist(atk, h.sq) >= 3, fresh, moved: i > 0 && sqIndex(g.uci[i - 1].slice(2, 4)) === atk } });
    }
    // Freie Beute (Wert >= 3), wenn das Schlagen der beste Zug ist
    const bf = sqIndex(best.pv[0].slice(0, 2)), bt = sqIndex(best.pv[0].slice(2, 4));
    if (B[bt] && B[bt].c === opp && seeMove(B, bf, bt) >= 3) {
      out.push({ type: 'beute', i, ok: sqIndex(u.slice(2, 4)) === bt || drop < 100, f: { target: B[bt].t, with: B[bf].t, far: dist(bf, bt) >= 3, backward: backward(bf, bt, c), recapture: i > 0 && sqIndex(g.uci[i - 1].slice(2, 4)) === bt && g.san[i - 1].includes('x') } });
    }
  }
  return out;
}
const ch_inCheck = (fen) => new Chess(fen).inCheck();

/** Fasst Ereignisse zusammen: je Merkmal Quote gesehen/Anzahl. */
export function blindspots(evs) {
  const res = {};
  for (const e of evs) {
    const t = (res[e.type] ??= { n: 0, ok: 0, by: {} });
    t.n++; if (e.ok) t.ok++;
    for (const [k, v] of Object.entries(e.f)) { const a = ((t.by[k] ??= {})[v] ??= { n: 0, ok: 0 }); a.n++; if (e.ok) a.ok++; }
  }
  return res;
}
