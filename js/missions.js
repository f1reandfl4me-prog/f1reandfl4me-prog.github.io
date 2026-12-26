// Aufträge: eine Regel für die nächsten echten Partien, danach automatisch an den Partien gemessen.
import { state, save } from './store.js';
import { db } from './pipeline.js';
import { analysed, mainTc, profile, weights, basis } from './plan.js';
import { metrics, METRICS } from './core/profile.js';

export const MISSIONS = {
  matt: { m: 'mate', title: 'Jedes Schach ansehen', rule: 'Wenn du ziehen willst, dann schau dir zuerst alle Schachgebote an. Ist eins davon matt?' },
  veto: { m: 'hung', title: 'Erst seine Antwort', rule: 'Wenn du dich für einen Zug entschieden hast, dann stell ihn dir gespielt vor: Was kann er jetzt schlagen?' },
  beute: { m: 'loot', title: 'Was steht frei?', rule: 'Wenn er gezogen hat, dann such zuerst eine ungedeckte Figur. Auch weit weg, auch rückwärts.' },
  verwerten: { m: 'conv', title: 'Punkt nach Hause bringen', rule: 'Wenn du klar vorne liegst, dann tausch Figuren. Hat er nur noch den König, prüf vor jedem Zug, welches Feld ihm bleibt.' },
  eroeffnung: { m: 'open', title: 'Ruhig aus der Eröffnung', rule: 'Wenn er 1.e4 spielt, dann e5 und danach Nc6, auch gegen Qh5. Rochade vor dem ersten Angriff.' },
  uhr: { m: 'clock', title: 'Nutz deine Uhr', rule: 'Wenn etwas geschlagen werden kann oder Schach möglich ist, dann nimm dir zehn Sekunden. Am Ende dürfen weniger als drei Minuten übrig sein.' },
};
export const NEED = 3;
export const since = (t) => analysed(mainTc()).filter((g) => g.end * 1000 > t);
const val = (list, m) => metrics(list, db.sums)[m];

/** Aktuellen Auftrag prüfen und bei Bedarf den nächsten setzen. */
export function tick() {
  let mi = state.mission;
  if (mi) {
    const g = since(mi.since);
    if (g.length >= NEED) { const v = val(g, MISSIONS[mi.id].m); state.missions.push({ ...mi, end: Date.now(), after: v.v, n: g.length, done: true }); state.mission = null; mi = null; save(); }
  }
  if (!mi && basis().length >= 5) {
    const recent = state.missions.slice(-2).map((x) => x.id), w = { ...weights() }, p = profile();
    if ((p.now.clock.v ?? 0) > 0.42) w.uhr = 0.22;
    const id = Object.entries(w).filter(([k]) => !recent.includes(k)).sort((a, b) => b[1] - a[1])[0][0];
    state.mission = { id, since: Date.now(), before: p.now[MISSIONS[id].m].v }; save();
  }
  return state.mission;
}
export const progress = () => (state.mission ? since(state.mission.since).length : 0);
export const last = () => state.missions.at(-1);
export const better = (m) => { const M = METRICS[MISSIONS[m.id].m]; if (m.after == null || m.before == null) return null; const up = M ? M.up : false; return up ? m.after > m.before : m.after < m.before; };
