// Kurze, konkrete Erklärungen auf Deutsch. Regel: immer sagen, was auf dem Brett passiert.
import { Chess } from '../../lib/chess.js';
import { parseFen, sqIndex, sqName, attacksFrom, attackers, seeSquare, seeMove, VAL, PIECE_DE, PIECE_AKK, PIECE_DAT } from './board.js';
import { applyUci, lineMaterial, tacticType } from './motifs.js';

const P1 = { p: 'S', n: 'S', b: 'L', r: 'T', q: 'D', k: 'K' };
/** Züge erscheinen wie in der englischen chess.com-App (Nf3, Qxg7#): gleiche Zeichen im Training und in der Partie. Hier ließe sich die Schreibweise zentral ändern. */
export const nota = (san) => san;
export const sanOf = (fen, u) => { const c = new Chess(fen); return nota(applyUci(c, u).san); };
export function lineSan(fen, pv, n = 4) {
  const c = new Chess(fen), out = [];
  for (const u of pv.slice(0, n)) { try { out.push(nota(applyUci(c, u).san)); } catch { break; } }
  return out.join(' ');
}
const art = { p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König' };
const dein = { p: 'Dein Bauer', n: 'Dein Springer', b: 'Dein Läufer', r: 'Dein Turm', q: 'Deine Dame', k: 'Dein König' };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const gain = (v) => (v >= 9 ? 'die Dame' : v >= 5 ? 'einen Turm' : v >= 3 ? 'eine Leichtfigur' : v === 2 ? 'Material im Wert von zwei Bauern' : 'einen Bauern');

const loss = (e) => (e.lost < VAL[e.piece] ? 'unterm Strich ' : '') + gain(e.lost);

/** Was bringt der Zug `pv[0]` für die Seite am Zug? */
export function whatItDoes(fen, pv, mate) {
  const c = new Chess(fen), me = c.turn(), B = parseFen(fen).b, m = applyUci(c, pv[0]), s = nota(m.san), A = parseFen(c.fen()).b, to = sqIndex(m.to);
  if (c.isCheckmate()) return `${s} setzt matt.`;
  if (mate) return `${s} führt zu Mate in ${mate}.`;
  if (m.captured) {
    const net = seeMove(B, sqIndex(m.from), to);
    if (net >= VAL[m.captured] && net > 0) return `${s}: ${cap(art[m.captured])} auf ${m.to} ist frei, niemand schlägt zurück.`;
    if (net > 0) return `${s} schlägt ${PIECE_AKK[m.captured]} und kostet dich höchstens ${PIECE_AKK[m.piece]}.`;
  }
  const opp = me === 'w' ? 'b' : 'w', t = tacticType(fen, pv[0]);
  const hits = attacksFrom(A, to).filter((i) => A[i] && A[i].c === opp && A[i].t !== 'p' && (A[i].t === 'k' || VAL[A[i].t] > VAL[A[to].t] || seeSquare(A, i, me) > 0));
  const g = lineMaterial(fen, pv, me, 5);
  if (t === 'gabel' && hits.length >= 2) return `${s} greift ${PIECE_AKK[A[hits[0]].t]} auf ${sqName(hits[0])} und ${PIECE_AKK[A[hits[1]].t]} auf ${sqName(hits[1])} gleichzeitig an: eine Fork.`;
  if (t === 'abzug') return `${s} öffnet die Linie für eine Figur dahinter: ein Discovered Attack.`;
  if (t === 'fesselung') return `${s} ist ein Pin: Die Figur kann nicht weg, weil dahinter etwas Wertvolleres steht.`;
  if (t === 'spiess') return `${s} ist ein Skewer: Weicht die vordere Figur aus, fällt die dahinter.`;
  if (g >= 1) return `${s} gewinnt in der Folge ${gain(g)}.`;
  if (c.inCheck()) return `${s} gibt Schach und behält die Initiative.`;
  return `${s} ist hier der stärkste Zug.`;
}

/** Warum war der eigene Zug schlecht? */
export function whyBad(e, fenBefore, fenAfter) {
  const rep = e.reply?.length ? sanOf(fenAfter, e.reply[0]) : null, s = nota(e.san);
  switch (e.cat) {
    case 'stalemate': return `Nach ${s} hat der Gegner keinen einzigen Zug mehr und steht nicht im Schach. Das ist Stalemate, also nur ein halber Punkt.`;
    case 'mate_missed': return `${s} lässt ein Mate in ${e.n} liegen.`;
    case 'mate_allowed': return e.n === 1 ? `Nach ${s} setzt ${rep} dich sofort matt.` : `Nach ${s} gibt es ein erzwungenes Mate in ${e.n}, es beginnt mit ${rep}.`;
    case 'hung_moved': return `${dein[e.piece]} steht nach ${s} auf ${e.sq} im Schlag. ${rep} kostet dich ${loss(e)}.`;
    case 'threat_ignored': return `${dein[e.piece]} auf ${e.sq} war schon angegriffen. ${s} ändert daran nichts, und ${rep} kostet dich ${loss(e)}.`;
    case 'uncovered': return `${s} nimmt ${PIECE_DAT[e.piece]} auf ${e.sq} den Schutz. ${rep} kostet dich ${loss(e)}.`;
    case 'bad_trade': return `Beim Tausch auf ${e.sq} gibst du mehr, als du bekommst. ${rep} schlägt zurück.`;
    case 'tactic_allowed': return `${s} erlaubt ${rep}. ${cap(whatItDoes(fenAfter, e.reply).replace(/^[^ ]+ /, (x) => (x.endsWith(': ') ? 'Damit: ' : 'Der Zug ')))}`;
    case 'free_missed': return `${s} lässt etwas liegen: ${cap(art[e.piece])} auf ${e.sq} war zu haben.`;
    case 'tactic_missed': return `${s} lässt einen Materialgewinn liegen.`;
    default: return rep ? `Auf ${s} ist ${rep} stark.` : `${s} verschlechtert deine Stellung.`;
  }
}

/** Matt-Erklärung: wer deckt, wer nimmt die Fluchtfelder. */
export function mateNote(fenAfter) {
  const { b, turn } = parseFen(fenAfter), k = b.findIndex((p) => p && p.t === 'k' && p.c === turn), me = turn === 'w' ? 'b' : 'w';
  const checkers = attackers(b, k, me); if (!checkers.length) return '';
  const c = checkers[0], d = Math.max(Math.abs((c & 7) - (k & 7)), Math.abs((c >> 3) - (k >> 3)));
  if (d === 1) {
    const x = b.slice(); x[c] = null; const guard = attackers(x, c, me).filter((i) => i !== c)[0];
    if (guard != null) return `${cap(art[b[c].t])} steht direkt vor dem König und ist ${PIECE_DAT[b[guard].t].replace(/^dem/, 'vom').replace(/^der/, 'von der')} auf ${sqName(guard)} gedeckt. Deshalb darf er nicht schlagen.`;
  }
  if (b[c].t === 'n') return 'Der Springer springt über alles hinweg, der König ist von eigenen Figuren eingesperrt.';
  const own = []; for (let i = 0; i < 64; i++) if (i !== k && b[i]?.c === turn && Math.max(Math.abs((i & 7) - (k & 7)), Math.abs((i >> 3) - (k >> 3))) === 1) own.push(sqName(i));
  const list = own.length > 1 ? own.slice(0, -1).join(', ') + ' und ' + own.at(-1) : '';
  return `${cap(art[b[c].t])} auf ${sqName(c)} gibt ${d >= 4 ? 'von weit weg ' : ''}Schach. ${own.length >= 3 ? `Seine eigenen Figuren auf ${list} sperren den König ein.` : 'Kein Feld ist mehr frei, und niemand kann dazwischen.'}`;
}
export { P1 };
