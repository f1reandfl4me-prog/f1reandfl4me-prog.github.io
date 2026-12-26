// Aus den ausgewerteten Partien ein Profil bilden: Messwerte, Kosten je Schwäche, Trainingsanteile.
import { digest, wp, clampCp, CATS } from './motifs.js';
import { events, blindspots } from './blind.js';

export const SKILLS = {
  matt: { name: 'Matt-Blick', why: 'Matts sofort sehen' },
  veto: { name: 'Veto', why: 'Fehler vor dem Zug stoppen' },
  beute: { name: 'Scan', why: 'Freie Figuren und Taktik ohne Hinweis finden' },
  verwerten: { name: 'Verwerten', why: 'Gewonnene Stellungen gewinnen' },
  eroeffnung: { name: 'Eröffnung', why: 'Gesund aus den ersten Zügen kommen' },
};
const HANG = new Set(['hung_moved', 'threat_ignored', 'uncovered', 'bad_trade']);
export const OPENING_PLIES = 16;

const won = (cp, i) => cp[i] >= 500 && (cp[i + 1] ?? cp[i]) >= 500 && (cp[i + 2] ?? cp[i]) >= 450;

/** Verdichtet eine Partie auf das, was Profil, Listen und Training brauchen. */
export function summarize(g) {
  const { fens, cp, errs } = digest(g);
  const evs = events(g, fens);
  const winIdx = cp.findIndex((_, i) => won(cp, i));
  const mine = (i) => (i % 2 === 0) === (g.color === 'w');
  const left = g.clk.filter((_, i) => mine(i)).at(-1) ?? null;
  const m1 = evs.filter((e) => e.type === 'matt1');
  const s = {
    id: g.id, cp, errs, evs,
    moves: Math.ceil(g.uci.length / 2),
    winIdx, wasWon: winIdx >= 0, converted: winIdx >= 0 && g.score === 1,
    hung: errs.filter((e) => HANG.has(e.cat) && e.lost >= 3 && e.cb > -900).length,
    mateFirst: m1.length ? (m1[0].ok ? 1 : 0) : null,
    beute: evs.filter((e) => e.type === 'beute'), drohung: evs.filter((e) => e.type === 'drohung'),
    op: cp[Math.min(OPENING_PLIES, cp.length - 1)] ?? 0,
    leftShare: g.base ? left / g.base : null,
  };
  s.keys = keyMoments(g, s); s.top = topMoves(g, cp);
  return s;
}

/** Starke eigene Züge: der beste Zug, während fast alles andere deutlich schlechter war. Zurückschlagen und erzwungene Züge zählen nicht. */
export function topMoves(g, cp, max = 3) {
  const out = [];
  for (let i = g.color === 'w' ? 0 : 1; i < g.uci.length; i += 2) {
    const L = g.ev[i]; if (i < 8 || !L?.[1] || g.uci[i] !== L[0].pv[0]) continue;
    const back = i > 0 && g.san[i - 1].includes('x') && g.san[i].includes('x') && g.uci[i].slice(2, 4) === g.uci[i - 1].slice(2, 4); if (back) continue;
    const a = cp[i], b = clampCp(L[1]), gap = wp(a) - wp(b); if (gap < 0.17 || b > 900 || a < -300) continue;
    out.push({ i, san: g.san[i], gap: +gap.toFixed(3) });
  }
  return out.sort((x, y) => y.gap - x.gap).slice(0, max);
}

/** Die lehrreichsten Stellen einer Partie. */
export function keyMoments(g, s, max = 3) {
  const cand = s.errs.filter((e) => e.cat !== 'other' && (e.loss >= 0.1 || e.cat === 'mate_missed' || e.cat === 'stalemate'));
  const w = (e) => e.loss + (e.cat === 'stalemate' ? 0.8 : 0) + (e.cat === 'mate_missed' ? (g.score < 1 ? 0.55 : 0.18) / Math.sqrt(e.n) : 0) + (e.cat === 'mate_allowed' ? 0.1 : 0);
  const out = [];
  for (const e of cand.map((e) => ({ ...e, w: +w(e).toFixed(3) })).sort((a, b) => b.w - a.w)) {
    if (out.some((x) => Math.abs(x.i - e.i) < 5)) continue;
    out.push(e); if (out.length >= max) break;
  }
  return out;
}

/** Was kostet welche Schwäche? Anteil je Übungsfeld, neuere Partien zählen mehr. */
export function costs(games, sums, { half = 25 } = {}) {
  const c = { matt: 0, veto: 0, beute: 0, verwerten: 0, eroeffnung: 0, plan: 0 }, cats = {};
  games.forEach((g, idx) => {
    const s = sums[g.id]; if (!s) return;
    const w = 0.5 ** (idx / half);                    // idx 0 = neueste Partie
    for (const e of s.errs) {
      const L = Math.max(0, e.loss) * w; if (!L) continue;
      cats[e.cat] = (cats[e.cat] || 0) + L;
      const sk = CATS[e.cat].skill;
      if (e.i < OPENING_PLIES) { c.eroeffnung += L * 0.55; c[sk] += L * 0.45; } else c[sk] += L;
    }
    if (s.wasWon && g.score < 1) {                    // verschenkte Punkte sind echte Kosten
      const miss = 1 - g.score, mateGone = s.errs.some((e) => e.cat === 'mate_missed' && e.i >= s.winIdx);
      c.verwerten += w * miss * (mateGone ? 0.5 : 0.9);
      if (mateGone) c.matt += w * miss * 0.6;
    }
  });
  const sum = Object.values(c).reduce((a, b) => a + b, 0) || 1;
  const share = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v / sum]));
  const cs = Object.values(cats).reduce((a, b) => a + b, 0) || 1;
  return { share, cats: Object.fromEntries(Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v / cs])) };
}

const ratio = (a) => { const n = a.length; return { n, v: n ? a.filter(Boolean).length / n : null }; };
const mean = (a) => { const x = a.filter((v) => v != null); return { n: x.length, v: x.length ? x.reduce((p, q) => p + q, 0) / x.length : null }; };

/** Messwerte aus echten Partien über ein Fenster (neueste zuerst). */
export function metrics(games, sums) {
  const S = games.map((g) => sums[g.id]).filter(Boolean);
  return {
    n: S.length,
    mate: ratio(S.map((s) => s.mateFirst).filter((x) => x != null)),
    hung: mean(S.filter((s) => s.moves >= 8).map((s) => (40 * s.hung) / Math.max(20, s.moves))),
    loot: ratio(S.flatMap((s) => s.beute.map((e) => e.ok))),
    seen: ratio(S.flatMap((s) => s.drohung.map((e) => e.ok))),
    conv: ratio(S.filter((s) => s.wasWon).map((s) => s.converted)),
    open: mean(S.filter((s) => s.moves >= 8).map((s) => s.op / 100)),
    clock: mean(S.filter((s) => s.moves >= 15).map((s) => s.leftShare)),
    score: mean(games.map((g) => g.score)),
  };
}
export const METRICS = {
  mate: { name: 'Mate in 1 sofort gesehen', fmt: 'pct', up: true, skill: 'matt', goal: 0.9 },
  hung: { name: 'Figuren eingestellt je 40 Züge', fmt: 'num', up: false, skill: 'veto', goal: 1 },
  loot: { name: 'Freie Figuren genommen', fmt: 'pct', up: true, skill: 'beute', goal: 0.9 },
  seen: { name: 'Drohungen erkannt', fmt: 'pct', up: true, skill: 'veto', goal: 0.85 },
  conv: { name: 'Gewonnene Stellungen gewonnen', fmt: 'pct', up: true, skill: 'verwerten', goal: 0.9 },
  open: { name: 'Stand nach 8 Zügen (Bauern)', fmt: 'signed', up: true, skill: 'eroeffnung', goal: 0.5 },
};

export { blindspots, wp };
