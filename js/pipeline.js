// Neue Partien holen, auswerten, verdichten. Läuft komplett auf dem Gerät.
import { fetchGames } from './core/games.js';
import { fensOf } from './core/motifs.js';
import { summarize } from './core/profile.js';
import { batch } from './engine.js';
import { gamesDb, kv, state, save } from './store.js';

export const NODES = 60000;                          // je Stellung; reicht auf diesem Niveau sicher
const listeners = new Set();
export const status = { phase: 'idle', done: 0, total: 0, error: null, fresh: 0 };
export const onStatus = (f) => { listeners.add(f); return () => listeners.delete(f); };
const emit = (o) => { Object.assign(status, o); listeners.forEach((f) => f(status)); };

export const db = { games: [], sums: {} };            // neueste zuerst
const slim = (ls) => ls.map((l) => ({ ...(l.mate != null ? { mate: l.mate } : { cp: l.cp }), pv: l.pv.slice(0, 7) }));

export async function loadGames() {
  let all = []; try { all = (await gamesDb.all()) || []; } catch { /* leer */ }
  db.games = all.sort((a, b) => b.end - a.end); db.sums = {};
  for (const g of db.games) if (g.ev) db.sums[g.id] = g.sum?.v === SUMV ? g.sum : (g.sum = withV(g));
}
const SUMV = 4; const withV = (g) => ({ ...summarize(g), v: SUMV });

/** Vorberechnete Auswertungen übernehmen (vom PC oder aus dem persönlichen Paket). */
export async function importGames(list) {
  const have = new Map(db.games.map((g) => [g.id, g])); const put = [];
  for (const g of list) if (!have.get(g.id)?.ev) { g.sum = withV(g); put.push(g); }
  if (put.length) { await gamesDb.putMany(put).catch(() => {}); await loadGames(); }
  return put.length;
}

let running = null;
export const refresh = (opts) => (running ??= run(opts).finally(() => { running = null; }));
async function run({ quiet = false } = {}) {
  if (!state.user) return;
  try {
    emit({ phase: 'fetch', error: null });
    const months = (await kv.get('months').catch(() => null)) || [];
    const got = await fetchGames(state.user, { knownMonths: months });
    const known = new Set(db.games.map((g) => g.id));
    const fresh = got.flatMap((m) => m.games).filter((g) => !known.has(g.id) && g.uci.length >= 2);
    if (fresh.length) { await gamesDb.putMany(fresh).catch(() => {}); db.games = [...db.games, ...fresh].sort((a, b) => b.end - a.end); }
    await kv.set('months', got.map((m) => m.month).concat(months).filter((x, i, a) => a.indexOf(x) === i)).catch(() => {});
    emit({ fresh: fresh.length });
    await analyseMissing();
    emit({ phase: 'idle' });
  } catch (e) { emit({ phase: 'idle', error: navigator.onLine === false ? 'Offline. Neue Partien kommen, sobald du wieder Netz hast.' : 'chess.com ist gerade nicht erreichbar (' + e.message + ').' }); if (!quiet) console.warn(e); }
}
async function analyseMissing() {
  const todo = db.games.filter((g) => !g.ev && g.tc !== 'daily');
  if (!todo.length) return;
  emit({ phase: 'analyse', done: 0, total: todo.length });
  // in Paketen, neueste zuerst, damit sofort trainiert werden kann
  for (let k = 0; k < todo.length; k += 4) {
    const pack = todo.slice(k, k + 4), idx = [];
    for (const g of pack) { const f = fensOf(g); g._ev = new Array(f.length); f.forEach((x, i) => idx.push([g, i, x])); }
    await batch(idx.map((x) => x[2]), { nodes: NODES, multipv: 3 }, (j, L) => { idx[j][0]._ev[idx[j][1]] = slim(L); });
    for (const g of pack) { g.ev = g._ev; delete g._ev; g.sum = withV(g); db.sums[g.id] = g.sum; }
    await gamesDb.putMany(pack).catch(() => {});
    emit({ done: Math.min(todo.length, k + 4) });
  }
  save();
}
