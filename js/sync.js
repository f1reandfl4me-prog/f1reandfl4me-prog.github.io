// Sicherung: Datei, Bericht für Claude, optional privater GitHub-Gist (Token gibt der Nutzer selbst ein, bleibt auf dem Gerät).
import { state, save, merge, kv, FRESH } from './store.js';
import { db } from './pipeline.js';
import { analysed, basis, profile, weights, mainTc } from './plan.js';
import { metrics, METRICS } from './core/profile.js';
import { CATS } from './core/motifs.js';
import { setCoach } from './coach.js';
import { dayKey } from './ui/dom.js';

const NAME = 'schach-stand.json', API = 'https://api.github.com';
export const exportDoc = () => { const { sync, ...rest } = state; return { app: 'schach', ...rest }; };
export function importDoc(d) { if (d?.app !== 'schach' && !d?.cards) throw new Error('Das ist keine Sicherung dieser App.'); const sync = state.sync; Object.assign(state, merge(state, d), { sync }); return save(true); }

export function report() {
  const p = profile(), now = metrics(basis().slice(0, 20), db.sums), f = (x) => (x == null ? '-' : +x.toFixed(3)), L = [];
  L.push(`Schach-Bericht ${dayKey()} (${state.user})`, `Partien: ${db.games.length}, ausgewertet: ${analysed().length}`);
  for (const tc of ['rapid', 'blitz']) { const g = db.games.filter((x) => x.tc === tc); if (g.length) L.push(`${tc}: ${g[0].rating}, letzte 20: ${g.slice(0, 20).map((x) => (x.score === 1 ? 'S' : x.score ? 'R' : 'N')).join('')}`); }
  L.push('Messwerte (letzte 20 ' + mainTc() + '): ' + Object.keys(METRICS).map((k) => `${k} ${f(now[k].v)}`).join(', ') + `, clock ${f(now.clock.v)}`);
  L.push('Kosten: ' + Object.entries(p.share).map(([k, v]) => `${k} ${f(v)}`).join(', '), 'Ursachen: ' + Object.entries(p.cats).slice(0, 8).map(([k, v]) => `${k} ${f(v)}`).join(', '), 'Gewichte: ' + Object.entries(weights(p)).map(([k, v]) => `${k} ${f(v)}`).join(', '));
  L.push('Einstufung: ' + Object.entries(state.skills).map(([k, s]) => `${k} ${s.r} (${s.n})`).join(', '));
  const by = {}; for (const [, d, , ok, ms] of state.log) { const x = (by[d] ??= [0, 0, 0]); x[0]++; x[1] += ok; x[2] += ms; } L.push('Training: ' + Object.entries(by).map(([k, x]) => `${k} ${x[1]}/${x[0]} ${Math.round(x[2] / 60000)}min`).join(', '));
  L.push(`Tage: ${Object.entries(state.days).slice(-14).map(([k, d]) => `${k.slice(5)} ${Math.round(d.sec / 60)}min`).join(', ')}`, `Einheiten: ${state.sessions.length}, abgebrochen: ${state.sessions.filter((s) => s.quit).length}`, `Lektionen: ${Object.keys(state.lessons).join(', ') || '-'}`);
  if (state.missions.length) L.push('Aufträge: ' + state.missions.slice(-6).map((m) => `${m.id} ${f(m.before)}>${f(m.after)}`).join(', '));
  const wrong = Object.entries(state.cards).filter(([k, c]) => k.startsWith('g:') && c.l >= 2).sort((a, b) => b[1].l - a[1].l).slice(0, 10); if (wrong.length) L.push('Hartnäckige Stellen: ' + wrong.map(([k, c]) => `${k.slice(2)} (${c.l}x falsch)`).join(', '));
  return L.join('\n');
}

const api = async (path, token, opt = {}) => { const r = await fetch(API + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token }, cache: 'no-store' }); if (!r.ok) throw new Error(r.status === 401 ? 'Der Schlüssel wird nicht angenommen.' : 'GitHub antwortet mit ' + r.status); return r.json(); };
export async function connect(token) {
  const list = await api('/gists?per_page=100', token), hit = list.find((g) => g.files[NAME]);
  const g = hit || await api('/gists', token, { method: 'POST', body: JSON.stringify({ description: 'Schachtraining', public: false, files: { [NAME]: { content: JSON.stringify(exportDoc()) } } }) });
  state.sync = { token, gist: g.id, t: 0 }; await save(true); return sync();
}
let busy = null;
export const sync = () => (busy ??= (async () => {
  const s = state.sync; if (!s?.token) return; const g = await api('/gists/' + s.gist, s.token);
  const read = async (f) => (f ? JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content) : null);
  const remote = await read(g.files[NAME]).catch(() => null), coach = await read(g.files['coach.json']).catch(() => null);
  if (coach) { setCoach(coach); await kv.set('coach', coach); }
  if (remote) Object.assign(state, merge(state, remote), { sync: s });
  await api('/gists/' + s.gist, s.token, { method: 'PATCH', body: JSON.stringify({ files: { [NAME]: { content: JSON.stringify(exportDoc()) } } }) });
  s.t = Date.now(); await save(true);
})().finally(() => { busy = null; }));
export const wipe = async () => { Object.assign(state, FRESH()); await save(true); indexedDB.deleteDatabase('schach'); };
