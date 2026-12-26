// Speicher: Partien + Auswertungen in IndexedDB, Trainingsstand als ein JSON-Dokument.
const DB = 'schach', V = 1;
let dbp;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open(DB, V);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('games', { keyPath: 'id' }); d.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
const tx = async (store, mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
export const kv = { get: (k) => tx('kv', 'readonly', (s) => s.get(k)), set: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)) };
export const gamesDb = { all: () => tx('games', 'readonly', (s) => s.getAll()), putMany: (l) => tx('games', 'readwrite', (s) => { l.forEach((g) => s.put(g)); }) };

export const FRESH = () => ({
  v: 1, user: '', created: Date.now(), t: 0,
  cards: {}, skills: {}, log: [], days: {}, sessions: [], lessons: {}, conv: {}, mission: null, missions: [], seen: {},
  set: { sound: true, minutes: 20, dests: true, clock: 'rapid' }, sync: null,
});
export let state = FRESH();
let timer; const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };

export async function load() {
  try { const s = await kv.get('state'); if (s) state = { ...FRESH(), ...s, set: { ...FRESH().set, ...s.set } }; } catch { /* privater Modus: ohne Speicher weiter */ }
  try { navigator.storage?.persist?.(); } catch { /* egal */ }
  return state;
}
export function save(now = false) {
  state.t = Date.now(); clearTimeout(timer);
  const go = () => kv.set('state', JSON.parse(JSON.stringify(state))).catch(() => {}).then(() => subs.forEach((f) => f()));
  if (now) return go(); timer = setTimeout(go, 300);
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });

/** Zwei Stände zusammenführen (Handy + PC). Pro Eintrag gewinnt der neuere, Trainingstage werden nicht doppelt gezählt. */
export function merge(a, b) {
  if (!a) return b; if (!b) return a;
  const [o, n] = (a.t || 0) <= (b.t || 0) ? [a, b] : [b, a], out = { ...o, ...n };
  const newer = (x = {}, y = {}) => { const r = { ...x }; for (const k in y) if (!r[k] || (y[k].t || 0) >= (r[k].t || 0)) r[k] = y[k]; return r; };
  for (const k of ['cards', 'skills', 'lessons', 'conv', 'seen']) out[k] = newer(o[k], n[k]);
  const ses = new Map([...(o.sessions || []), ...(n.sessions || [])].map((s) => [s.t, s])); out.sessions = [...ses.values()].sort((x, y) => x.t - y.t);
  const lg = new Map([...(o.log || []), ...(n.log || [])].map((e) => [e[0] + e[2], e])); out.log = [...lg.values()].sort((x, y) => x[0] - y[0]).slice(-4000);
  const mi = new Map([...(o.missions || []), ...(n.missions || [])].map((m) => [m.since, m])); out.missions = [...mi.values()].sort((x, y) => x.since - y.since);
  out.days = {}; for (const e of out.log) addDay(out.days, e);
  for (const src of [o, n]) for (const k in src.days || {}) if (!out.days[k] || src.days[k].n > out.days[k].n) out.days[k] = src.days[k];
  out.created = Math.min(o.created, n.created); out.user = n.user || o.user;
  return out;
}
const dk = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const addDay = (days, [t, , , ok, ms]) => { const d = (days[dk(t)] ??= { n: 0, ok: 0, sec: 0 }); d.n++; if (ok) d.ok++; d.sec += Math.min(180, ms / 1000); };
/** Jede gelöste Aufgabe protokollieren: [Zeit, Übung, Schlüssel, richtig, ms] */
export function logItem(drill, key, ok, ms) {
  const e = [Date.now(), drill, key, ok ? 1 : 0, Math.round(ms)]; state.log.push(e); if (state.log.length > 4000) state.log.splice(0, state.log.length - 4000);
  addDay(state.days, e); save();
}
