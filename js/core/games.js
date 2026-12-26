// chess.com-Partien (öffentliche API) in ein kompaktes, einheitliches Format bringen.
import { Chess } from '../../lib/chess.js';

const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

const clkSec = (s) => { const [h, m, x] = s.split(':'); return +h * 3600 + +m * 60 + +x; };

export function parseGame(g, username) {
  if (g.rules !== 'chess' || !g.pgn) return null;
  const me = username.toLowerCase();
  const color = g.white.username.toLowerCase() === me ? 'w' : 'b';
  const mine = color === 'w' ? g.white : g.black;
  const opp = color === 'w' ? g.black : g.white;
  const body = g.pgn.slice(g.pgn.lastIndexOf(']\n') + 2).trim();
  const chess = new Chess();
  const uci = [], san = [], clk = [];
  const re = /\{\[%clk ([\d:.]+)\]\}|\d+\.+|(1-0|0-1|1\/2-1\/2|\*)|(\S+)/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[1]) { clk.push(clkSec(m[1])); continue; }
    if (m[3] && !m[3].startsWith('{')) {
      const mv = chess.move(m[3]);
      uci.push(mv.from + mv.to + (mv.promotion || '')); san.push(mv.san);
    }
  }
  const [base, inc] = g.time_control.includes('/') ? [null, 0] : g.time_control.split('+').map(Number);
  const res = mine.result === 'win' ? 1 : DRAWS.has(mine.result) ? 0.5 : 0;
  return {
    id: g.uuid, url: g.url, end: g.end_time, tc: g.time_class, base, inc: inc || 0, rated: g.rated,
    color, rating: mine.rating, oppRating: opp.rating, opp: opp.username,
    score: res, how: res === 1 ? opp.result : mine.result,
    eco: (g.pgn.match(/\[ECO "([^"]+)"/) || [])[1] || null,
    opening: ((g.eco || '').split('/openings/')[1] || '').replace(/-/g, ' '),
    uci, san, clk,
  };
}

export const API = 'https://api.chess.com/pub/player/';

/** Lädt alle Monatsarchive; bereits bekannte abgeschlossene Monate werden übersprungen. */
export async function fetchGames(username, { knownMonths = [], signal } = {}) {
  const u = username.toLowerCase();
  const j = async (url) => {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error('chess.com antwortet mit ' + r.status);
    return r.json();
  };
  const { archives } = await j(`${API}${u}/games/archives`);
  const out = [];
  for (let i = 0; i < archives.length; i++) {
    const month = archives[i].split('/games/')[1];
    if (knownMonths.includes(month) && i < archives.length - 2) continue;   // der Vormonat kann seit dem letzten Abruf noch gewachsen sein
    const { games } = await j(archives[i]);
    out.push({ month, games: games.map((g) => { try { return parseGame(g, u); } catch { return null; } }).filter(Boolean) });
  }
  return out;
}
export async function fetchStats(username) {
  const r = await fetch(`${API}${username.toLowerCase()}/stats`);
  return r.ok ? r.json() : null;
}
