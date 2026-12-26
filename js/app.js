// Start, Navigation, gemeinsame Aktionen.
import { h, clear, icon, toast } from './ui/dom.js';
import { state, load, save, kv, onChange } from './store.js';
import { loadGames, refresh, onStatus, status, importGames, db } from './pipeline.js';
import { setSound } from './ui/sound.js';
import { Stage, Quit } from './ui/stage.js';
import { run, running, setActive } from './session.js';
import { sparring } from './drills/play.js';
import { heute } from './views/heute.js';
import { partien, partie } from './views/partien.js';
import { ueben } from './views/ueben.js';
import { stand } from './views/stand.js';
import { start, mehr, takeCode } from './views/mehr.js';
import { setCoach } from './coach.js';
import { sync } from './sync.js';
import { played, mainTc } from './plan.js';
import * as M from './missions.js';

const root = document.getElementById('app'), nav = document.getElementById('nav'), VIEWS = { heute, partien, partie, ueben, stand, mehr };
let view = null, slots = [], presetUser = '';
const TABS = [['heute', 'Heute'], ['partien', 'Partien'], ['ueben', 'Üben'], ['stand', 'Fortschritt'], ['mehr', 'Mehr']];

export const app = {
  render() {
    if (running()) return;
    const [, name = 'heute', a, b] = location.hash.startsWith('#/') ? location.hash.split('/') : ['', 'heute']; const f = VIEWS[name] || heute, y = scrollY, same = app.at === location.hash;
    view?.onremoved?.(); slots = []; view = state.user ? f(app, a && decodeURIComponent(a), b) : start(app, presetUser); clear(root, view); document.body.classList.toggle('setup', !state.user); view.onmounted?.();
    nav.querySelectorAll('a').forEach((x) => { const on = x.dataset.v === (name === 'partie' ? 'partien' : name in VIEWS ? name : 'heute'); x.classList.toggle('on', on); on ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'); });
    app.at = location.hash; scrollTo(0, same ? y : 0);
  },
  /** Zeile mit Ladezustand, aktualisiert sich selbst. */
  statusLine() { const el = h('div.status', { 'aria-live': 'polite' }); slots.push(el); paint(el); return el; },
  train(blocks, label, intro = true) { view?.onremoved?.(); view = null; return run(root, blocks, { label, intro, onDone: (e) => { if (e) toast('Da ist etwas schiefgegangen. Dein Stand ist gespeichert.'); app.at = ''; app.render(); bgSync(); } }); },
  async spar(fen, me, title) {
    view?.onremoved?.(); view = null; document.body.classList.add('in-stage'); const end = () => { setActive(null); document.body.classList.remove('in-stage'); app.at = ''; app.render(); };
    const st = new Stage({ onQuit: () => { st.destroy(); end(); } }); st.mount(root); setActive(st); st.el.classList.add('noprog');
    try { await sparring(st, { fen, me, title, level: played(mainTc())[0]?.rating || 600 }); st.destroy(); end(); } catch (e) { if (!(e instanceof Quit)) { console.error(e); st.destroy(); end(); } }
  },
  refresh: () => refresh().then(() => { M.tick(); if (!running()) app.render(); }),
  async begin() { location.hash = '#/heute'; app.render(); app.refresh(); },
};
function paint(el) {
  const s = status; let t = null;
  if (s.phase === 'fetch' && !db.games.length) t = 'Partien werden geladen …'; else if (s.phase === 'analyse') t = h('span', `Partien werden ausgewertet: ${s.done} von ${s.total}`, h('i.pbar', h('i', { style: { width: (100 * s.done) / s.total + '%' } }))); else if (s.error) t = s.error;
  el.hidden = !t; clear(el, t);
}
let lastR = 0;
onStatus((s) => { slots.forEach(paint); if (s.phase === 'analyse' && s.done && Date.now() - lastR > 9000 && !running() && !view?.onremoved && scrollY < 40) { lastR = Date.now(); app.render(); } });
let sT = 0; const bgSync = () => { if (!state.sync || Date.now() - sT < 60e3) return; sT = Date.now(); sync().then(() => { if (!running() && !view?.onremoved) app.render(); }, () => {}); };

nav.append(...TABS.map(([k, n]) => h('a', { href: '#/' + k, 'data-v': k }, icon(k), h('span', n))));
addEventListener('hashchange', () => { if (running()) { running().requestQuit(); return; } app.render(); });
addEventListener('keydown', (e) => { if (!e.target.matches('input,textarea')) view?.onkey?.(e); });
let seen = Date.now(); addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !state.user) return; if (Date.now() - seen > 120e3) app.refresh(); seen = Date.now(); bgSync(); });

(async () => {
  const m = location.hash.match(/^#u=([\w-]+)/); if (m) presetUser = m[1];
  await load(); setSound(state.set.sound); setCoach(await kv.get('coach').catch(() => null)); if (/^#c=/.test(location.hash)) presetUser = await takeCode(location.hash).catch(() => '');
  await loadGames(); app.render();
  // Auf dem PC liegen fertige Auswertungen neben der App; auf dem Handy gibt es die Datei nicht.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { const c = await fetch('data/local/coach.json').then((r) => r.ok && r.json()).catch(() => null); if (c) setCoach(c); const s = await fetch('data/local/seed.json').then((r) => r.ok && r.json()).catch(() => null); if (s && state.user && s.user.toLowerCase() === state.user.toLowerCase()) { await importGames(s.games); app.render(); } }
  if (state.user) { app.refresh(); bgSync(); }
  if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
