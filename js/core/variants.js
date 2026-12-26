// Spiegelungen einer Stellung. Beim Wiederholen sieht dieselbe Idee anders aus,
// damit das Muster gelernt wird und nicht das Bild.
const mirF = (s) => String.fromCharCode(201 - s.charCodeAt(0)) + s[1];       // a<->h
const mirR = (s) => s[0] + (9 - +s[1]);
const swap = (p) => (p === p.toLowerCase() ? p.toUpperCase() : p.toLowerCase());

export function mirrorFen(fen) {
  const [pl, t, ca, ep, ...rest] = fen.split(' ');
  if (ca !== '-') return null;                        // mit Rochaderechten nicht erlaubt
  return [pl.split('/').map((r) => [...r].reverse().join('')).join('/'), t, '-', ep === '-' ? '-' : mirF(ep), ...rest].join(' ');
}
export function flipFen(fen) {
  const [pl, t, ca, ep, ...rest] = fen.split(' ');
  const c2 = ca === '-' ? '-' : ['K', 'Q', 'k', 'q'].filter((x) => ca.includes(swap(x))).join('');
  return [pl.split('/').reverse().map((r) => [...r].map((x) => (/[a-z]/i.test(x) ? swap(x) : x)).join('')).join('/'), t === 'w' ? 'b' : 'w', c2, ep === '-' ? '-' : mirR(ep), ...rest].join(' ');
}
export const mirrorUci = (u) => mirF(u.slice(0, 2)) + mirF(u.slice(2, 4)) + (u[4] || '');
export const flipUci = (u) => mirR(u.slice(0, 2)) + mirR(u.slice(2, 4)) + (u[4] || '');

/** v: 0 original, 1 gespiegelt, 2 Farben getauscht, 3 beides */
export function variant(fen, moves, v) {
  let f = fen, m = moves, did = 0;
  if (v & 1) { const x = mirrorFen(f); if (x) { f = x; m = m.map(mirrorUci); did |= 1; } }
  if (v & 2) { f = flipFen(f); m = m.map(flipUci); did |= 2; }
  return { fen: f, moves: m, v: did };
}
