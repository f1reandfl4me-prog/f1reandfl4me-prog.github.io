// Leichte Brett-Hilfen auf Basis einer FEN. Läuft im Browser und in Node.
// Felder: 0 = a8 ... 63 = h1 (Reihenfolge wie in der FEN).

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = 'abcdefgh';
export const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));
export const sqIndex = (s) => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);

export function parseFen(fen) {
  const [place, turn, castling, ep] = fen.split(' ');
  const b = new Array(64).fill(null);
  let i = 0;
  for (const ch of place) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += +ch; continue; }
    const t = ch.toLowerCase();
    b[i++] = { t, c: ch === t ? 'b' : 'w' };
  }
  return { b, turn, castling, ep };
}

const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DI = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const OR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;

/** Alle Felder, von denen aus Farbe `by` das Feld `to` angreift. */
export function attackers(b, to, by) {
  const f = to & 7, r = to >> 3, out = [];
  const dir = by === 'w' ? 1 : -1; // weiße Bauern stehen "unter" dem Ziel
  for (const df of [-1, 1]) {
    if (on(f + df, r + dir)) {
      const i = (r + dir) * 8 + f + df, p = b[i];
      if (p && p.c === by && p.t === 'p') out.push(i);
    }
  }
  for (const [df, dr] of KN) if (on(f + df, r + dr)) {
    const i = (r + dr) * 8 + f + df, p = b[i];
    if (p && p.c === by && p.t === 'n') out.push(i);
  }
  for (const [set, types] of [[DI, 'bq'], [OR, 'rq']]) for (const [df, dr] of set) {
    let x = f + df, y = r + dr, step = 1;
    while (on(x, y)) {
      const i = y * 8 + x, p = b[i];
      if (p) {
        if (p.c === by && (types.includes(p.t) || (p.t === 'k' && step === 1))) out.push(i);
        break;
      }
      x += df; y += dr; step++;
    }
  }
  return out;
}

/** Felder, die die Figur auf `from` angreift (Pseudo, inkl. eigener Figuren = Deckung). */
export function attacksFrom(b, from) {
  const p = b[from]; if (!p) return [];
  const f = from & 7, r = from >> 3, out = [];
  if (p.t === 'p') {
    const d = p.c === 'w' ? -1 : 1;
    for (const df of [-1, 1]) if (on(f + df, r + d)) out.push((r + d) * 8 + f + df);
  } else if (p.t === 'n') {
    for (const [df, dr] of KN) if (on(f + df, r + dr)) out.push((r + dr) * 8 + f + df);
  } else {
    const dirs = p.t === 'b' ? DI : p.t === 'r' ? OR : [...DI, ...OR];
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr;
      while (on(x, y)) {
        const i = y * 8 + x; out.push(i);
        if (b[i] || p.t === 'k') break;
        x += df; y += dr;
      }
    }
  }
  return out;
}

const cheapest = (b, list) => list.reduce((m, i) => (m < 0 || VAL[b[i].t] < VAL[b[m].t] ? i : m), -1);

/** Statische Abtausch-Auswertung: Was gewinnt `by`, wenn er auf `to` schlägt? (>= 0) */
export function seeSquare(b0, to, by) {
  const victim = b0[to];
  if (!victim) return 0;
  const b = b0.slice();
  const atk = attackers(b, to, by);
  const a = cheapest(b, atk);
  if (a < 0) return 0;
  // König darf nicht in eine Deckung schlagen
  if (b[a].t === 'k' && attackers(removed(b, a), to, by === 'w' ? 'b' : 'w').length) return 0;
  const gain = VAL[victim.t];
  b[to] = b[a]; b[a] = null;
  return Math.max(0, gain - seeSquare(b, to, by === 'w' ? 'b' : 'w'));
}
const removed = (b, i) => { const c = b.slice(); c[i] = null; return c; };

/** Netto-Gewinn eines konkreten Schlagzugs (kann negativ sein). */
export function seeMove(b0, from, to) {
  const b = b0.slice(), me = b[from], v = b[to];
  const gain = v ? VAL[v.t] : 0;
  b[to] = me; b[from] = null;
  return gain - seeSquare(b, to, me.c === 'w' ? 'b' : 'w');
}

/** Figuren der Farbe `c`, die Material verlieren, wenn der Gegner am Zug wäre. */
export function hanging(b, c, min = 1) {
  const opp = c === 'w' ? 'b' : 'w', out = [];
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || p.c !== c || p.t === 'k') continue;
    const loss = seeSquare(b, i, opp);
    if (loss >= min) out.push({ sq: i, piece: p.t, loss });
  }
  return out.sort((a, d) => d.loss - a.loss);
}

export function material(b) {
  let w = 0, bl = 0, n = 0;
  for (const p of b) if (p) { n++; if (p.t !== 'k') p.c === 'w' ? (w += VAL[p.t]) : (bl += VAL[p.t]); }
  return { w, b: bl, count: n, diff: w - bl };
}

export const PIECE_DE = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
export const PIECE_AKK = { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' };
export const PIECE_DAT = { p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' };
