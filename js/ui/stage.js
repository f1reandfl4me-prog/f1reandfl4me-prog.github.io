// Die Trainingsfläche: Brett, Spielerleisten, Hinweistext, Knöpfe.
// Übungen steuern sie mit async/await: `const a = await stage.ask({ move: true, buttons: [...] })`.
import { Chessground } from '../../lib/chessground.min.js';
import { Chess } from '../../lib/chess.js';
import { h, clear, icon, clock } from './dom.js';
import { moveSound } from './sound.js';

export class Quit extends Error {}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COL = { w: 'white', b: 'black' };
const BRUSH = { green: { key: 'g', color: '#5d9f3a', opacity: 0.85, lineWidth: 10 }, red: { key: 'r', color: '#e0483e', opacity: 0.85, lineWidth: 12 }, blue: { key: 'b', color: '#4f9fd6', opacity: 0.85, lineWidth: 12 }, yellow: { key: 'y', color: '#f2a72e', opacity: 0.88, lineWidth: 12 } };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

export class Stage {
  constructor({ title = '', onQuit, bars = true } = {}) {
    this.onQuit = onQuit; this.dead = false; this.pending = null; this.ply = 0;
    this.top = h('header.st-top',
      h('button.icon-btn', { onclick: () => this.requestQuit(), 'aria-label': 'Beenden' }, icon('x')),
      this.progress = h('div.st-prog', { role: 'progressbar' }, this.fill = h('i')),
      this.count = h('span.st-count'));
    this.titleEl = h('div.st-title', title);
    this.oppBar = h('div.st-bar'); this.meBar = h('div.st-bar');
    this.boardEl = h('div.cg-wrap'); this.boardBox = h('div.st-board', this.boardEl);
    this.msg = h('div.st-msg', { 'aria-live': 'polite' }); this.btns = h('div.st-btns');
    this.panel = h('section.st-panel', this.titleEl, this.msg, this.btns);
    this.el = h('main.stage', this.top, h('div.st-mid', h('div.st-col', bars && this.oppBar, this.boardBox, bars && this.meBar), this.panel));
    this.chess = new Chess();
  }
  mount(root) { clear(root, this.el); this.attach(); }
  /** Brett starten, sobald boardBox im Dokument haengt. */
  attach() {
    this.cg = Chessground(this.boardEl, {
      coordinates: true, animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 180 },
      highlight: { lastMove: true, check: true }, movable: { free: false, showDests: true, events: { after: (a, b) => this.#moved(a, b) } },
      premovable: { enabled: false }, draggable: { showGhost: true, distance: 2 }, drawable: { enabled: false, brushes: BRUSH }, disableContextMenu: true,
    });
    // Chessground merkt sich die Lage des Bretts. Verschiebt sich das Brett (Spielerleisten), wäre sie veraltet und Züge landeten auf falschen Feldern.
    for (const t of ['touchstart', 'mousedown', 'pointerdown']) this.boardBox.addEventListener(t, () => this.cg.state.dom.bounds.clear(), { capture: true, passive: true });
    this.boardBox.addEventListener('click', (e) => {
      const r = this.boardBox.getBoundingClientRect(); let f = Math.floor(((e.clientX - r.left) / r.width) * 8), k = Math.floor(((e.clientY - r.top) / r.height) * 8);
      if (f < 0 || f > 7 || k < 0 || k > 7) return; if (this.me === 'b') { f = 7 - f; k = 7 - k; }
      this.pending?.tap?.('abcdefgh'[f] + (8 - k));
    });
    this.ro = new ResizeObserver(() => this.cg.redrawAll()); this.ro.observe(this.boardBox);
  }
  destroy() { this.dead = true; this.ro?.disconnect(); this.cg?.destroy(); this.pending?.reject(new Quit()); this.pending = null; }
  requestQuit() { this.onQuit ? this.onQuit() : this.destroy(); }
  check() { if (this.dead) throw new Quit(); }

  setProgress(p, label = '') { this.fill.style.width = Math.round(100 * Math.min(1, p)) + '%'; this.count.textContent = label; }
  title(t) { this.titleEl.textContent = t; }
  /** tone: '' | 'good' | 'bad' | 'info' */
  say(content, tone = '') { this.msg.className = 'st-msg ' + tone; clear(this.msg, content); }

  bars({ opp, me } = {}) {
    const mk = (el, p) => { el.classList.toggle('empty', !p); clear(el, p && [h('span.av', { class: p.color === 'w' ? 'lt' : 'dk' }), h('span.nm', p.name, p.rating && h('small', ` (${p.rating})`)), h('span.mt'), p.clock != null && h('span.ck', { class: p.color === 'w' ? 'lt' : 'dk' }, clock(p.clock))]); };
    this.players = { opp, me }; mk(this.oppBar, opp); mk(this.meBar, me); this.#material();
  }
  #material() {
    if (!this.players) return;
    let d = 0; for (const r of this.chess.board()) for (const p of r) if (p && p.type !== 'k') d += (p.color === this.me ? 1 : -1) * VAL[p.type];
    const a = this.meBar.querySelector('.mt'), b = this.oppBar.querySelector('.mt');
    if (a) a.textContent = d > 0 ? '+' + d : ''; if (b) b.textContent = d < 0 ? '+' + -d : '';
  }

  /** Stellung setzen. me = Farbe unten. */
  position(fen, me, { last, animate = false } = {}) {
    this.check(); this.chess = new Chess(fen.split(' ').length < 5 ? fen + ' 0 1' : fen); this.me = me ?? this.chess.turn();
    this.cg.set({ animation: { enabled: animate }, fen: this.chess.fen(), orientation: COL[this.me], turnColor: COL[this.chess.turn()], lastMove: last ? [last.slice(0, 2), last.slice(2, 4)] : undefined, check: this.chess.inCheck() ? COL[this.chess.turn()] : false, movable: { color: undefined, dests: new Map() }, selected: undefined });
    this.cg.set({ animation: { enabled: true } }); this.arrows([]); this.#material();
  }
  /** Zug ausführen (animiert). */
  async play(uci, { quiet = false, wait = 230 } = {}) {
    this.check();
    const m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    this.#sync(m); if (!quiet) moveSound(m, this.chess); if (wait) await sleep(wait); this.check(); return m;
  }
  undo() { const m = this.chess.undo(); this.#sync(this.chess.history({ verbose: true }).at(-1)); return m; }
  #sync(m) {
    this.cg.set({ fen: this.chess.fen(), turnColor: COL[this.chess.turn()], lastMove: m ? [m.from, m.to] : undefined, check: this.chess.inCheck() ? COL[this.chess.turn()] : false, movable: { color: undefined, dests: new Map() } });
    this.arrows([]); this.#material();
  }
  /** [{from,to,brush}] oder [{sq,brush}] */
  arrows(list) { this.cg.state.dom.bounds.clear(); this.cg.setAutoShapes(list.map((a) => (a.sq ? { orig: a.sq, brush: a.brush || 'yellow' } : { orig: a.from, dest: a.to, brush: a.brush || 'yellow' }))); }
  mark(cls, ...sq) { this.cg.set({ highlight: { lastMove: true, check: true, custom: new Map(sq.map((s) => [s, cls])) } }); }
  badge(sq, kind) {
    this.boardBox.querySelectorAll('.badge').forEach((b) => b.remove()); if (!sq) return;
    let f = sq.charCodeAt(0) - 97, r = 8 - +sq[1]; if (this.me === 'b') { f = 7 - f; r = 7 - r; }
    this.boardBox.append(h('span.badge.' + kind, { style: { left: (f + 1) * 12.5 + '%', top: r * 12.5 + '%', transform: `translate(${f === 7 ? -100 : -62}%, ${r === 0 ? 0 : -38}%)` } }, kind === 'good' ? icon('check', 14) : kind === 'bad' ? '??' : '!'));
  }

  #dests() { const d = new Map(); for (const m of this.chess.moves({ verbose: true })) d.has(m.from) ? d.get(m.from).push(m.to) : d.set(m.from, [m.to]); return d; }
  async #moved(from, to) {
    const ms = this.chess.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
    let promo; if (ms[0]?.promotion) { promo = await this.#promotion(to); if (!promo) { this.#sync(this.chess.history({ verbose: true }).at(-1)); this.#enable(); return; } }
    const p = this.pending; if (!p?.move) return;
    const m = this.chess.move({ from, to, promotion: promo }); this.#sync(m); moveSound(m, this.chess);
    this.pending = null; clear(this.btns); p.resolve({ type: 'move', uci: m.from + m.to + (m.promotion || ''), san: m.san, m, ms: performance.now() - p.t0 });
  }
  #promotion(to) {
    return new Promise((res) => {
      const c = this.chess.turn(), f = to.charCodeAt(0) - 97, x = this.me === 'w' ? f : 7 - f, atTop = c === this.me;
      const done = (v) => { box.remove(); res(v); };
      const box = h('div.promo', { onclick: () => done(null) }, h('div.promo-col', { style: { left: x * 12.5 + '%', [atTop ? 'top' : 'bottom']: 0 } }, 'qnrb'.split('').map((t) => h('button', { 'aria-label': t, onclick: (e) => { e.stopPropagation(); done(t); }, style: { backgroundImage: `url(img/pieces/${c}${t.toUpperCase()}.svg)` } }))));
      this.boardBox.append(box);
    });
  }
  #enable() { this.cg.set({ turnColor: COL[this.chess.turn()], movable: { color: COL[this.chess.turn()], dests: this.#dests() } }); }

  /** Wartet auf einen Zug, einen Knopf oder ein angetipptes Feld. */
  ask({ move = false, tap = false, buttons = [] } = {}) {
    this.check(); this.buttons(buttons);
    if (move) this.#enable();
    return new Promise((resolve, reject) => {
      this.pending = { move, resolve, reject, t0: performance.now(), tap: tap ? (sq) => { this.pending = null; this.cg.set({ selected: undefined }); clear(this.btns); resolve({ type: 'tap', sq }); } : null };
    });
  }
  buttons(list) {
    clear(this.btns, list.filter(Boolean).map((b) => h('button.btn', { class: b.kind || '', onclick: () => { const p = this.pending; if (!p) return b.fn?.(); this.pending = null; if (p.move) this.cg.set({ movable: { color: undefined } }); clear(this.btns); p.resolve({ type: 'btn', id: b.id, ms: performance.now() - p.t0 }); } }, b.icon && icon(b.icon, 18), b.label)));
  }
  /** Kurz stehen lassen; Tippen überspringt. */
  pause(ms) { this.check(); return new Promise((resolve, reject) => { const t = setTimeout(() => { if (this.pending?.skip) { this.pending = null; clear(this.btns); resolve(); } }, ms); const p = { skip: true, resolve: () => { clearTimeout(t); resolve(); }, reject: (e) => { clearTimeout(t); reject(e); } }; this.buttons([{ id: 'n', label: 'Weiter', kind: 'primary' }]); this.pending = p; }); }
  async next(label = 'Weiter', extra = []) { return this.ask({ buttons: [...extra, { id: 'next', label, kind: 'primary' }] }); }
}
