// Beurteilt einen beliebigen Zug mit der Engine und erklärt ihn in einem Satz.
import { analyse } from '../engine.js';
import { classifyMove, clampCp, wp } from '../core/motifs.js';
import { whyBad, whatItDoes, sanOf } from '../core/explain.js';
import { Chess } from '../../lib/chess.js';

const full = (f) => (f.split(' ').length < 5 ? f + ' 0 1' : f);
/** lines: bekannte Engine-Linien der Ausgangsstellung (optional) */
export async function judge(fen, uci, lines, { nodes = 180000, tol = 0.045 } = {}) {
  fen = full(fen); const L = lines?.length ? lines : await analyse(fen, { nodes, multipv: 3 });
  const c = new Chess(fen), side = c.turn(), m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }), after = c.fen();
  const best = L[0], cb = clampCp(best), done = c.isCheckmate();
  if (done) return { ok: true, mate: true, best, L, after, text: 'Matt.' };
  const draw = c.isStalemate() || c.isInsufficientMaterial();
  const R = draw ? [] : await analyse(after, { nodes: nodes * 0.8, multipv: 1 });
  const ca = draw ? 0 : -clampCp(R[0]), loss = Math.max(0, wp(cb) - wp(ca));
  let ok = loss <= tol || uci === best.pv[0];
  if (best.mate > 0 && best.mate <= 2) ok = R[0]?.mate < 0 && -R[0].mate <= best.mate;      // kurzes Matt soll gefunden werden
  if (c.isStalemate() && cb > 150) ok = false;
  const e = ok ? null : classifyMove({ color: side, uci: [uci], san: [m.san], ev: [L, R] }, 0, [fen, after]);
  return { ok, loss, best, L, R, after, e, cb, ca, uci, san: m.san, text: ok ? '' : e ? whyBad(e, fen, after) : 'Es gab deutlich Besseres.' };
}
export const bestText = (fen, L) => whatItDoes(full(fen), L[0].pv, L[0].mate > 0 ? L[0].mate : 0);
export { sanOf, full };
