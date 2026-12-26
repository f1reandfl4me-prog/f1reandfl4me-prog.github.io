// Aufgaben-Bibliothek: laden, passend auswählen, wiederholen.
import { state } from './store.js';
import { targetRating, isDue } from './core/srs.js';
import { variant } from './core/variants.js';
import { blindspots } from './core/blind.js';
import { db } from './pipeline.js';
import { basis } from './plan.js';

const cache = {};
export const loadLib = (name) => (cache[name] ??= fetch(new URL(`../data/lib-${name}.json`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('Bibliothek fehlt: ' + name); return r.json(); }));
const file = (cat) => (/^m\d$/.test(cat) ? 'matt' : cat === 'veto' || cat === 'ruhig' ? 'veto' : 'beute');
export const rows = async (cat) => (await loadLib(file(cat)))[cat];

const seenIds = () => new Set(state.log.slice(-2500).map((e) => e[2]));
const pickW = (arr, w) => { let s = 0; const ws = arr.map((x) => (s += w(x))); const r = Math.random() * s; return arr[ws.findIndex((x) => x >= r)]; };

/** Faktor je Merkmal aus den eigenen Partien: Was dort übersehen wird, kommt hier öfter. */
function featureBias(cat) {
  const ev = basis().slice(0, 60).flatMap((g) => db.sums[g.id]?.evs || []), b = blindspots(ev), t = cat === 'm1' ? b.matt1 : b.beute;
  if (!t || t.n < 12) return () => 1;
  const miss = (k, v) => { const a = t.by[k]?.[v]; return a && a.n >= 4 ? (1 - a.ok / a.n) / Math.max(0.05, 1 - t.ok / t.n) : 1; };
  if (cat === 'm1') return (f) => miss('piece', f[0]) * miss('contact', String(f.includes('c'))) * miss('far', String(f.includes('f'))) * miss('backward', String(f.includes('b'))) * miss('edge', String(f.includes('e')));
  return (f) => miss('with', f[0]) * miss('far', String(f.includes('f'))) * miss('backward', String(f.includes('b'))) * (f.includes('r') ? 0.35 : 1);
}

const toItem = (cat, p) => ({ key: 'p:' + p[0], cat, fen: p[1], moves: p[2].split(' '), r: p[3], f: p[4] || '' });
/** Wählt eine frische Aufgabe nahe der Zielschwierigkeit. */
export async function fresh(cat, { filter = '', used = new Set(), target } = {}) {
  const all = await rows(cat), seen = seenIds(), goal = target ?? targetRating(state.skills[cat]);
  const bias = cat === 'm1' || cat === 'frei' ? featureBias(cat) : () => 1;
  const okF = (p) => [...filter].every((x) => (p[4] || '').includes(x));
  for (const span of [70, 140, 260, 500, 3000]) {
    const c = all.filter((p) => Math.abs(p[3] - goal) <= span && okF(p) && !seen.has('p:' + p[0]) && !used.has(p[0]) && !state.cards['p:' + p[0]]);
    if (c.length >= 12 || span === 3000) { if (!c.length) break; const p = pickW(c, (x) => Math.max(0.1, bias(x[4] || ''))); used.add(p[0]); return toItem(cat, p); }
  }
  const p = all[Math.floor(Math.random() * all.length)]; used.add(p[0]); return toItem(cat, p);
}
/** Früher falsch gelöste Aufgaben, die heute dran sind; gespiegelt, damit das Muster zählt. */
export async function dueFrom(cats, max) {
  const out = [];
  for (const cat of cats) {
    const ids = Object.keys(state.cards).filter((k) => k.startsWith('p:') && state.cards[k].c === cat && isDue(state.cards[k]));
    if (!ids.length) continue; const m = new Map((await rows(cat)).map((p) => ['p:' + p[0], p]));
    for (const k of ids) if (m.has(k)) out.push({ ...toItem(cat, m.get(k)), again: true });
  }
  return out.sort((a, b) => state.cards[a.key].due - state.cards[b.key].due).slice(0, max).map(vary);
}
export function vary(it) { const n = state.cards[it.key]?.n || 0; if (!n) return it; const v = variant(it.fen, it.moves, 1 + ((n - 1) % 3)); return { ...it, fen: v.fen, moves: v.moves, v: v.v }; }

/** Mischung für Matt-Blick: erst Matt in 1 sicher, dann Schritt für Schritt tiefer. */
export function mateMix() {
  const a = state.skills.m1?.r ?? 650, b = state.skills.m2?.r ?? 600, m2 = Math.max(0.15, Math.min(0.6, (a - 700) / 700)), m3 = Math.max(0, Math.min(0.3, (b - 1000) / 900));
  return () => { const x = Math.random(); return x < m3 ? 'm3' : x < m3 + m2 ? 'm2' : 'm1'; };
}
export function lootMix() {
  const r = state.skills.frei?.r ?? 650, t = Math.max(0.2, Math.min(0.65, (r - 550) / 900)), T = ['gabel', 'gabel', 'fesselung', 'spiess', 'abzug', 'fang', 'abwehr', 'endspiel'];
  return () => (Math.random() < t ? T[Math.floor(Math.random() * T.length)] : 'frei');
}
