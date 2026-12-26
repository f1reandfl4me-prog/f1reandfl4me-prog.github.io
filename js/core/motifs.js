// Fehler erkennen und einordnen. Arbeitet auf Partien mit Engine-Bewertungen
// (g.ev[i] = Linien [{cp|mate, pv}] aus Sicht der Seite am Zug in Stellung i).
import { Chess } from '../../lib/chess.js';
import { parseFen, sqIndex, sqName, seeMove, seeSquare, hanging, attacksFrom, attackers, material, VAL } from './board.js';

export const CATS = {
  mate_missed: { name: 'Missed Mate', skill: 'matt', kind: 'miss' },
  mate_allowed: { name: 'Matt zugelassen', skill: 'veto', kind: 'allow' },
  stalemate: { name: 'Stalemate statt Sieg', skill: 'verwerten', kind: 'allow' },
  hung_moved: { name: 'Figur auf ein geschlagenes Feld gestellt', skill: 'veto', kind: 'allow' },
  threat_ignored: { name: 'Angriff des Gegners übersehen', skill: 'veto', kind: 'allow' },
  uncovered: { name: 'Eigene Deckung aufgelöst', skill: 'veto', kind: 'allow' },
  bad_trade: { name: 'Schlechter Tausch', skill: 'veto', kind: 'allow' },
  tactic_allowed: { name: 'In eine Taktik gelaufen', skill: 'veto', kind: 'allow' },
  free_missed: { name: 'Hanging Piece liegen gelassen', skill: 'beute', kind: 'miss' },
  tactic_missed: { name: 'Materialgewinn übersehen', skill: 'beute', kind: 'miss' },
  other: { name: 'Stellung verschlechtert', skill: 'plan', kind: 'other' },
};

export const clampCp = (l) => {
  if (!l) return null;
  if (l.mate != null) return l.mate > 0 ? 2000 - 10 * Math.min(l.mate, 40) : -2000 + 10 * Math.min(-l.mate, 40);
  return Math.max(-1500, Math.min(1500, l.cp));
};
// Gewinnchance. Die Steilheit liegt bewusst zwischen dem, was auf Einsteigerniveau
// gemessen wurde (0.0007) und dem, was für starke Spieler gilt (0.0037).
export const K = 0.0018;
export const wp = (cp) => 1 / (1 + Math.exp(-K * cp));

const other = (c) => (c === 'w' ? 'b' : 'w');
export const applyUci = (chess, u) => chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

/** Materialbilanz aus Sicht `c`, nachdem `plies` Züge der Linie gespielt wurden (ruhige Stellung bevorzugt). */
export function lineMaterial(fen, pv, c, plies = 5) {
  const ch = new Chess(fen);
  const s = c === 'w' ? 1 : -1;
  const start = material(parseFen(fen).b).diff * s;
  let last = start;
  for (let i = 0; i < Math.min(plies, pv.length); i++) {
    let m; try { m = applyUci(ch, pv[i]); } catch { break; }
    last = material(parseFen(ch.fen()).b).diff * s;
    if (m.captured && i + 1 < pv.length && pv[i + 1].slice(2, 4) === pv[i].slice(2, 4)) continue;
  }
  return last - start;
}

/** Welches taktische Motiv steckt hinter dem Zug? */
export function tacticType(fen, u) {
  const ch = new Chess(fen); let mv;
  try { mv = applyUci(ch, u); } catch { return null; }
  const before = parseFen(fen).b, after = parseFen(ch.fen()).b;
  const me = mv.color, opp = other(me), to = sqIndex(mv.to), from = sqIndex(mv.from);
  if (mv.promotion) return 'umwandlung';
  const worth = (i) => after[i] && after[i].c === opp && (after[i].t === 'k' || VAL[after[i].t] > VAL[after[to].t] || seeSquare(after, i, me) > 0) && after[i].t !== 'p';
  const hits = attacksFrom(after, to).filter(worth);
  if (hits.length >= 2) return 'gabel';
  // Abzug: eine andere eigene Figur greift jetzt etwas an, was vorher verdeckt war
  for (let i = 0; i < 64; i++) {
    const p = after[i];
    if (!p || p.c !== opp || p.t === 'p') continue;
    const now = attackers(after, i, me).filter((x) => x !== to), was = attackers(before, i, me);
    if (now.some((x) => !was.includes(x) && 'brq'.includes(after[x].t)) && (p.t === 'k' || seeSquare(after, i, me) > 0)) return 'abzug';
  }
  // Fesselung / Spieß entlang der Linie
  if ('brq'.includes(after[to].t)) {
    for (const h of attacksFrom(after, to)) {
      const p = after[h]; if (!p || p.c !== opp) continue;
      const c2 = after.slice(); c2[h] = null;
      const behind = attacksFrom(c2, to).filter((x) => !attacksFrom(after, to).includes(x) && c2[x] && c2[x].c === opp);
      for (const x of behind) {
        if (c2[x].t === 'k' || VAL[c2[x].t] > VAL[p.t]) return 'fesselung';
        if (p.t === 'k' || VAL[p.t] > VAL[c2[x].t]) return 'spiess';
      }
    }
  }
  if (mv.captured) return 'schlagen';
  if (ch.isCheck()) return 'schach';
  return 'drohung';
}

/** Analysiert einen eigenen Zug. Gibt null zurück, wenn der Zug in Ordnung war. */
export function classifyMove(g, i, fens) {
  const fen = fens[i], c = g.color, opp = other(c);
  const lines = g.ev[i], after = g.ev[i + 1];
  if (!lines?.length) return null;
  const u = g.uci[i], san = g.san[i];
  const best = lines[0], cb = clampCp(best);
  const nxt = new Chess(fens[i + 1]);
  const stale = nxt.isStalemate(), isMate = nxt.isCheckmate();
  if (isMate) return null;
  let ca = stale || nxt.isDraw() ? 0 : after?.length ? -clampCp(after[0]) : null;
  if (ca == null) return null;
  if (u === best.pv[0] && !stale) return null;
  const loss = wp(cb) - wp(ca), drop = cb - ca;
  const B = parseFen(fen).b, A = parseFen(fens[i + 1]).b;
  const out = { i, u, san, best: best.pv[0], pv: best.pv, cb, ca, loss: +loss.toFixed(3), drop, reply: after?.[0]?.pv || [] };
  const hadMate = best.mate > 0 ? best.mate : 0;
  const mateNow = after?.[0]?.mate;                    // <0: Gegner wird mattgesetzt
  if (stale && cb > 150) return { ...out, cat: 'stalemate', sev: 3 };
  if (hadMate && hadMate <= 3) {
    const still = mateNow != null && mateNow < 0 ? -mateNow : null;
    if (hadMate === 1 || still == null || still > hadMate) {
      if (ca > -1000 || mateNow == null) return { ...out, cat: 'mate_missed', n: hadMate, sev: still ? 1 : 2, still };
    }
    if (still != null) return null;
  }
  if (loss < 0.05 && drop < 200) return null;
  if (mateNow > 0 && mateNow <= 3 && !(best.mate < 0)) {
    return { ...out, cat: 'mate_allowed', n: mateNow, sev: 3 };
  }
  const l3 = clampCp(lines[lines.length - 1]);
  const missed = lines.length > 1 && ca >= l3 - 90;     // Alternativen waren kaum besser => Chance verpasst
  const to = sqIndex(u.slice(2, 4)), from = sqIndex(u.slice(0, 2));
  const rep = after?.[0]?.pv?.[0];
  const repTo = rep ? sqIndex(rep.slice(2, 4)) : -1;
  const allowedHang = () => {
    const h = hanging(A, c, 1);
    const hit = h.find((x) => x.sq === repTo) || (h[0]?.loss >= 3 ? h[0] : null);
    if (B[to] && B[to].c === opp && seeMove(B, from, to) < 0 && (!hit || hit.sq === to)) return { cat: 'bad_trade', piece: A[to].t, sq: sqName(to), lost: -seeMove(B, from, to) };
    if (!hit) return null;
    if (hit.sq === to) return { cat: 'hung_moved', piece: hit.piece, sq: sqName(to), lost: hit.loss };
    const was = seeSquare(B, hit.sq, opp);
    if (was >= hit.loss - 0.5 && was > 0) return { cat: 'threat_ignored', piece: hit.piece, sq: sqName(hit.sq), lost: hit.loss };
    return { cat: 'uncovered', piece: hit.piece, sq: sqName(hit.sq), lost: hit.loss };
  };
  const missedGain = () => {
    const b = best.pv[0], bf = sqIndex(b.slice(0, 2)), bt = sqIndex(b.slice(2, 4));
    if (B[bt] && B[bt].c === opp) {
      const s = seeMove(B, bf, bt);
      if (s >= 1) return { cat: 'free_missed', piece: B[bt].t, sq: sqName(bt), won: s };
    }
    const gain = lineMaterial(fen, best.pv, c, 5);
    if (gain >= 2) return { cat: 'tactic_missed', won: gain, tac: tacticType(fen, b) };
    return null;
  };
  const allowedTac = () => {
    if (!rep) return null;
    const gain = lineMaterial(fens[i + 1], after[0].pv, opp, 5);
    if (gain >= 2) return { cat: 'tactic_allowed', lost: gain, tac: tacticType(fens[i + 1], rep) };
    return null;
  };
  const x = missed ? missedGain() || allowedHang() || allowedTac() : allowedHang() || allowedTac() || missedGain();
  const sev = loss >= 0.2 ? 3 : loss >= 0.1 ? 2 : 1;
  return { ...out, sev, ...(x || { cat: 'other' }) };
}

export function fensOf(g) {
  const ch = new Chess(), f = [ch.fen()];
  for (const u of g.uci) { applyUci(ch, u); f.push(ch.fen()); }
  return f;
}

/** Alle Fehler einer Partie plus Eckdaten. */
export function digest(g) {
  const fens = fensOf(g), c = g.color, first = c === 'w' ? 0 : 1;
  const errs = [], cp = [];
  for (let i = 0; i < fens.length; i++) {
    const v = clampCp(g.ev[i]?.[0]);
    const t = fens[i].split(' ')[1];
    cp.push(v == null ? null : t === c ? v : -v);
  }
  for (let i = first; i < g.uci.length; i += 2) {
    const e = classifyMove(g, i, fens);
    if (!e) continue;
    const prev = i >= 2 ? g.clk[i - 2] : g.base;
    e.t = g.clk[i] != null && prev != null ? Math.max(0, +(prev - g.clk[i] + g.inc).toFixed(1)) : null;
    e.left = g.clk[i];
    errs.push(e);
  }
  return { fens, cp, errs };
}
