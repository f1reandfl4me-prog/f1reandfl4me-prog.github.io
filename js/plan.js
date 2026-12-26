// Die tägliche Einheit zusammenstellen: Was bringt gerade am meisten?
import { costs, metrics, METRICS, SKILLS } from './core/profile.js';
import { isDue, isSolid, DAY } from './core/srs.js';
import { state } from './store.js';
import { db } from './pipeline.js';
import { LESSONS } from './content/lessons.js';
import { OPENINGS } from './content/openings.js';
import { ENDINGS } from './content/endings.js';
import { pct, num, signed } from './ui/dom.js';

export const mainTc = () => state.set.clock || 'rapid';
export const played = (tc) => db.games.filter((g) => g.tc !== 'daily' && (!tc || g.tc === tc));
export const analysed = (tc) => played(tc).filter((g) => db.sums[g.id]);

/** Partien, auf denen das Profil beruht: Hauptzeitkontrolle zuerst, sonst alles. */
export function basis() { const r = analysed(mainTc()); return r.length >= 8 ? r : analysed(); }

export function profile() {
  const g = basis(), c = costs(g.slice(0, 60), db.sums), now = metrics(g.slice(0, 20), db.sums), old = metrics(g.slice(20, 50), db.sums);
  return { ...c, now, old, n: g.length };
}

// Wie schnell lässt sich das Feld erfahrungsgemäß verbessern? (Matts und Eröffnungsfallen schnell, Rechnen langsamer)
const LEARN = { matt: 2.1, veto: 1, beute: 1.25, verwerten: 1.7, eroeffnung: 1.35 };
const gapOf = (k, m) => {
  const r = { matt: ['mate'], veto: ['seen', 'hung'], beute: ['loot'], verwerten: ['conv'], eroeffnung: ['open'] }[k];
  const x = r.map((id) => { const v = m[id].v, M = METRICS[id]; if (v == null) return 0.5; return M.up ? (M.goal - v) / (M.fmt === 'signed' ? 3 : M.goal) : (v - M.goal) / 2.5; });
  return Math.max(0.12, Math.min(1, Math.max(...x) + 0.15));
};

/** Gewicht je Übungsfeld (Summe 1). Kosten × Abstand zum Ziel × Lernbarkeit, zuletzt viel Geübtes tritt etwas zurück. */
export function weights(p = profile()) {
  const since = Date.now() - 2 * DAY, rec = {}; let tot = 0;
  for (const [t, d, , , ms] of state.log) if (t > since) { rec[d] = (rec[d] || 0) + ms; tot += ms; }
  const w = {};
  for (const k in SKILLS) {
    let v = (p.share[k] || 0.05) * LEARN[k] * gapOf(k, p.now);
    if (tot > 600e3) v *= 1 - 0.45 * Math.min(1, ((rec[k] || 0) / tot) * 1.6);
    w[k] = v;
  }
  if (!p.n) Object.assign(w, { matt: 0.3, veto: 0.3, beute: 0.2, verwerten: 0.1, eroeffnung: 0.1 });
  const s = Object.values(w).reduce((a, b) => a + b, 0);
  for (const k in w) w[k] = Math.max(0.07, w[k] / s);
  const s2 = Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) w[k] /= s2;
  return w;
}

export function reason(k, p) {
  const m = p.now;
  switch (k) {
    case 'matt': return m.mate.v == null ? 'Matts sind die billigsten Siege.' : `Mate in 1 siehst du in deinen Partien zu ${pct(m.mate.v)} sofort.`;
    case 'veto': return `Du verlierst ${num(m.hung.v)} Figuren je 40 Züge und erkennst ${pct(m.seen.v)} der Drohungen.`;
    case 'beute': return `Von den freien Figuren nimmst du ${pct(m.loot.v)}.`;
    case 'verwerten': return `Klar gewonnene Stellungen gewinnst du zu ${pct(m.conv.v)}.`;
    case 'eroeffnung': return `Nach acht Zügen stehst du im Schnitt bei ${signed(m.open.v)}.`;
    default: return '';
  }
}

// ---- Eigene Stellen ("Revanche") ----
export const cardKey = (g, e) => `g:${g.id}:${e.i}`;
export function ownItems() {
  const out = [];
  const list = analysed();
  list.forEach((g, idx) => { for (const e of db.sums[g.id].keys) out.push({ key: cardKey(g, e), g, e, v: e.w * 0.5 ** (idx / 40) * (g.tc === mainTc() ? 1.25 : 1) }); });
  return out.sort((a, b) => b.v - a.v);
}
export function dueOwn() {
  const by = new Map(ownItems().map((x) => [x.key, x])), due = [];
  for (const k in state.cards) if (k.startsWith('g:') && isDue(state.cards[k]) && by.has(k)) due.push(by.get(k));
  return due.sort((a, b) => state.cards[a.key].due - state.cards[b.key].due);
}
export const newOwn = () => ownItems().filter((x) => !state.cards[x.key]);
/** Noch nicht durchgesehene neue Partien (nur seit Beginn des Trainings, sonst wären es alle). */
export const unseenGames = () => analysed().filter((g) => !state.seen[g.id] && g.end * 1000 > state.created - 2 * DAY && db.sums[g.id].keys.length);

export const nextLesson = (skill) => LESSONS.filter((l) => l.skill === skill && !state.lessons[l.id]).sort((a, b) => b.prio - a.prio)[0];
export const dueOpenings = () => OPENINGS.map((o) => ({ o, c: state.cards['o:' + o.id] })).filter((x) => !x.c || isDue(x.c)).sort((a, b) => (a.c ? 0 : 1) - (b.c ? 0 : 1) || b.o.prio - a.o.prio).map((x) => x.o);
export function nextEnding() {
  const s = (e) => state.conv[e.id] || {}; const open = ENDINGS.filter((e) => !(s(e).wins >= 2) || isDue(state.cards['e:' + e.id]));
  return open.sort((a, b) => a.lvl - b.lvl || (s(a).tries || 0) - (s(b).tries || 0))[0] || ENDINGS[Math.floor(Math.random() * ENDINGS.length)];
}

export const SEC = { matt: 14, revanche: 40, review: 45, veto: 20, beute: 24, verwerten: 150, eroeffnung: 45, legende: 45 };

/** Liefert Blöcke [{drill, sec, n, reason, ...}] */
export function compose(minutes) {
  const p = profile(), w = weights(p), total = minutes * 60, blocks = []; let left = total;
  const push = (b) => { blocks.push(b); left -= b.sec; };
  const fresh = unseenGames().slice(0, minutes >= 35 ? 4 : minutes >= 18 ? 3 : 1);
  if (fresh.length) push({ drill: 'review', games: fresh, sec: Math.min(total * 0.35, fresh.length * 2.2 * SEC.review), reason: fresh.length === 1 ? 'Eine neue Partie ist ausgewertet.' : `${fresh.length} neue Partien sind ausgewertet.` });
  const due = dueOwn(), nw = newOwn();
  const nOwn = Math.max(2, Math.round((total * (fresh.length ? 0.15 : 0.27)) / SEC.revanche));
  if (due.length || nw.length) { const items = [...due.slice(0, nOwn), ...nw.slice(0, Math.max(1, nOwn - Math.min(nOwn, due.length)))].slice(0, nOwn); push({ drill: 'revanche', items, n: items.length, sec: items.length * SEC.revanche, reason: due.length ? `${Math.min(due.length, nOwn)} Stellen sind zur Wiederholung fällig.` : 'Die teuersten Stellen aus deinen Partien.' }); }
  // eine Lektion zum teuersten Feld, solange es dort noch eine neue gibt
  const order = Object.entries(w).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  if (minutes >= 10) { const lastL = Math.max(0, ...Object.values(state.lessons).map((l) => l.t || 0)); if (Date.now() - lastL > 5 * 3600e3) { const l = order.map(nextLesson).filter(Boolean).sort((a, b) => b.prio * w[b.skill] - a.prio * w[a.skill])[0]; if (l && l.min * 60 < left * 0.8) push({ drill: 'lektion', lesson: l, sec: l.min * 60, reason: l.why }); } }
  const maxB = minutes <= 10 ? 2 : minutes <= 25 ? 3 : 4, chosen = order.slice(0, maxB);
  // Ein Platz rotiert, damit kein Feld ganz verschwindet: teure Eröffnungsfallen zuerst, dann das am längsten nicht Geübte
  const lastT = (k) => { for (let i = state.log.length - 1; i >= 0; i--) if (state.log[i][1] === k) return state.log[i][0]; return 0; };
  const trap = dueOpenings().find((o) => o.prio >= 8 && !state.cards['o:' + o.id]), other = order.slice(maxB).filter((k) => (k !== 'eroeffnung' || dueOpenings().length) && (k !== 'verwerten' || minutes >= 15));
  const extra = trap && !chosen.includes('eroeffnung') ? 'eroeffnung' : other.sort((a, b) => lastT(a) - lastT(b))[0];
  if (extra) { const n = extra === 'verwerten' || extra === 'eroeffnung' ? 1 : 4, b = { drill: extra, n, sec: n * SEC[extra] * (extra === 'eroeffnung' ? 2 : 1), reason: extra === 'eroeffnung' && trap ? trap.why : reason(extra, p) }; push(b); }
  const sw = chosen.reduce((a, k) => a + w[k], 0);
  const rest = Math.max(120, left - (minutes >= 10 ? SEC.legende : 0));
  for (const k of chosen) {
    const sec = (rest * w[k]) / sw, b = { drill: k, sec, reason: reason(k, p) };
    if (k === 'verwerten') b.n = Math.max(1, Math.round(sec / SEC.verwerten)); else if (k === 'eroeffnung') { b.n = Math.max(1, Math.min(4, Math.round(sec / SEC.eroeffnung))); if (!dueOpenings().length) continue; } else b.n = Math.max(4, Math.round(sec / SEC[k]));
    b.sec = b.n * SEC[k];
    // Lange Blöcke in zwei Runden teilen: verteilt und gemischt bleibt mehr hängen als am Stück
    if (b.sec > 330 && b.n >= 8) { const h = Math.ceil(b.n / 2); blocks.push({ ...b, n: h, sec: h * SEC[k] }, { ...b, n: b.n - h, sec: (b.n - h) * SEC[k], round: 2, reason: 'Zweite Runde, jetzt aus dem Abstand.' }); } else blocks.push(b);
  }
  // Matt zuerst (schnelle Erfolge, gleicher Einstieg jeden Tag), dann die Partien, dann der Rest
  const rank = (b) => (b.round === 2 ? 6 : { matt: 0, review: 1, revanche: 2, lektion: 3 }[b.drill] ?? 4);
  blocks.sort((a, b) => rank(a) - rank(b));
  if (minutes >= 10) blocks.push({ drill: 'legende', n: 1, sec: SEC.legende, reason: 'Ein Zug, den man kennen muss.' });
  return { blocks, minutes, weights: w, profile: p };
}
export { isDue, isSolid };
