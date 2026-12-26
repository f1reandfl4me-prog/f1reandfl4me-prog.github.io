// Stockfish 19 (WASM, ein Thread) als kleiner Pool von Web-Workern.
const URL_ = new URL('../lib/stockfish/stockfish-19-lite-single.js', import.meta.url);

class Engine {
  constructor() { this.w = new Worker(URL_); this.busy = false; this.q = []; this.mpv = 0; this.w.onmessage = (e) => this.on?.(typeof e.data === 'string' ? e.data : e.data?.data ?? ''); this.w.onerror = (e) => this.fail?.(e); this.ready = new Promise((ok, no) => { this.fail = no; this.on = (l) => { if (l === 'uciok') { this.send('setoption name Hash value 16'); this.send('isready'); } else if (l === 'readyok') ok(); }; }); this.send('uci'); }
  send(s) { this.w.postMessage(s); }
  async go(fen, { nodes, depth, movetime, multipv = 1, searchmoves } = {}) {
    await this.ready;
    if (this.mpv !== multipv) { this.send('setoption name MultiPV value ' + multipv); this.mpv = multipv; }
    return new Promise((res, rej) => {
      const lines = []; this.fail = rej;
      this.on = (l) => {
        if (l.startsWith('info') && l.includes(' pv ')) {
          const s = l.match(/ score (cp|mate) (-?\d+)/); if (!s || / (lower|upper)bound/.test(l)) return;
          lines[+(l.match(/ multipv (\d+)/) || [0, 1])[1] - 1] = { [s[1]]: +s[2], depth: +l.match(/ depth (\d+)/)[1], pv: l.split(' pv ')[1].trim().split(' ') };
        } else if (l.startsWith('bestmove')) { this.on = null; res(lines.filter(Boolean)); }
      };
      this.send('position fen ' + fen);
      this.send('go' + (nodes ? ' nodes ' + nodes : '') + (depth ? ' depth ' + depth : '') + (movetime ? ' movetime ' + movetime : '') + (searchmoves ? ' searchmoves ' + searchmoves.join(' ') : ''));
    });
  }
  kill() { this.w.terminate(); }
}

let main;                                            // für Antworten im Training
export async function analyse(fen, opts) {
  main ??= new Engine();
  const prev = main.lock || Promise.resolve();
  let free; main.lock = new Promise((r) => (free = r));
  await prev;
  try { return await main.go(fen, opts); } catch (e) { main.kill(); main = null; throw e; } finally { free(); }
}
export const warmUp = () => analyse('4k3/8/8/8/8/8/8/4K2Q w - - 0 1', { depth: 4 }).catch(() => {});

/** Viele Stellungen parallel (Hintergrund-Auswertung). onDone(i, linien) */
export async function batch(fens, opts, onDone, { workers = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)), stop } = {}) {
  let next = 0; const es = [];
  await Promise.all(Array.from({ length: Math.min(workers, fens.length) }, async () => {
    const e = new Engine(); es.push(e);
    try { while (next < fens.length && !stop?.()) { const i = next++; if (fens[i] == null) { onDone(i, []); continue; } onDone(i, await e.go(fens[i], opts)); } } finally { e.kill(); }
  }));
}
