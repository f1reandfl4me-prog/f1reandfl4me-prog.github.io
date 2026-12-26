// Erster Start, Einstellungen, Quellen.
import { h, clear, toast, when } from '../ui/dom.js';
import { state, save } from '../store.js';
import { db, loadGames } from '../pipeline.js';
import { setSound } from '../ui/sound.js';
import * as S from '../sync.js';
import { decode, looksLikeCode } from '../code.js';
import { setCoach } from '../coach.js';
import { kv } from '../store.js';
import { QUOTES } from '../content/legends.js';

/** Code von Claude übernehmen: setzt die Trainernotizen und liefert den Namen. */
export async function takeCode(text) { const d = await decode(text); if (d.c) { setCoach(d.c); await kv.set('coach', d.c).catch(() => {}); } return d.u; }
const iosBrowser = () => /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;

export function start(app, preset = '') {
  const inp = h('input', { type: 'text', value: preset, placeholder: 'Benutzername oder Code', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'chess.com-Benutzername oder Code' }), msg = h('p.err'), btn = h('button.btn.primary.big', { type: 'submit' }, 'Los');
  if (iosBrowser() && !app.inBrowser) return h('main.start', h('div.hero', { style: { '--img': 'url(../img/legends/tal.webp)' } }, h('div.hero-t', h('blockquote', 'Nicht nur ich war nervös. Mein Gegner war es auch.'), h('cite', 'Michail Tal'))),
    h('form', { onsubmit: (e) => e.preventDefault() }, h('h1', 'Zuerst auf den Home-Bildschirm'), h('ol.steps', h('li', 'Tippe in Safari auf Teilen. Das Quadrat mit Pfeil steckt in iOS 26 hinter den drei Punkten.'), h('li', 'Wähle „Zum Home-Bildschirm“ und tippe auf „Hinzufügen“.'), h('li', 'Öffne die App dort. Sie läuft dann im Vollbild, auch offline.')), h('button.link', { type: 'button', onclick: () => { app.inBrowser = true; app.render(); } }, 'Lieber hier im Browser weitermachen')));
  return h('main.start', h('div.hero', { style: { '--img': 'url(../img/legends/tal.webp)' } }, h('div.hero-t', h('blockquote', 'Nicht nur ich war nervös. Mein Gegner war es auch.'), h('cite', 'Michail Tal'))),
    h('form', { onsubmit: async (e) => { e.preventDefault(); let u = inp.value.trim(); if (!u) return; btn.disabled = true; msg.textContent = ''; try { if (looksLikeCode(u)) u = await takeCode(u); const r = await fetch('https://api.chess.com/pub/player/' + encodeURIComponent(u.toLowerCase())); if (r.status === 404) throw new Error('Diesen Namen gibt es auf chess.com nicht.'); state.user = r.ok ? (await r.json()).username : u.toLowerCase(); await save(true); app.begin(); } catch (x) { msg.textContent = x.message === 'Failed to fetch' || x.message === 'Load failed' ? 'Keine Verbindung zu chess.com.' : x.message; btn.disabled = false; } } },
      h('h1', 'Dein Training kommt aus deinen Partien'), h('p', 'Die App holt deine Partien von chess.com, prüft jeden Zug und baut daraus deine Übungen. Alles passiert auf diesem Gerät.'), inp, msg, btn));
}

export function mehr(app) {
  const tgl = (k, n, f) => h('label.set', h('span', n), h('input', { type: 'checkbox', role: 'switch', checked: !!state.set[k], onchange: (e) => { state.set[k] = e.target.checked; save(); f?.(e.target.checked); } }));
  const tok = h('input', { type: 'password', placeholder: 'GitHub-Schlüssel (nur „gist“)', autocomplete: 'off', 'aria-label': 'GitHub-Schlüssel' });
  const codeIn = h('input', { type: 'text', placeholder: 'Code oder Link', autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Code von Claude' });
  const file = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async () => { try { await S.importDoc(JSON.parse(await file.files[0].text())); toast('Sicherung übernommen'); app.render(); } catch (e) { toast(e.message); } } });
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast('Kopiert'); } catch { clear(out, h('textarea', { readOnly: true, rows: 10 }, t)); } }, out = h('div');
  return h('main.view.mehr', h('h1', 'Einstellungen'),
    h('section.card', h('label.set', h('span', 'chess.com-Name'), h('b', state.user)), h('label.set', h('span', 'Schwerpunkt'), h('div.seg', [['rapid', 'Rapid'], ['blitz', 'Blitz']].map(([k, n]) => h('button', { type: 'button', class: state.set.clock === k ? 'on' : '', onclick: () => { state.set.clock = k; state.mission = null; save(); app.render(); } }, n)))), tgl('sound', 'Töne', setSound),
      h('p.dim', `${db.games.length} Partien geladen, ${db.games.filter((g) => g.ev).length} ausgewertet.`), h('button.btn', { onclick: () => { app.refresh(); toast('Suche neue Partien'); } }, 'Jetzt nach neuen Partien sehen')),
    h('section.card', h('h2', 'Notizen von Claude'), h('p.dim', 'Bekommst du von Claude einen neuen Code oder Link, füg ihn hier ein.'), codeIn, h('button.btn', { onclick: () => takeCode(codeIn.value).then(() => { toast('Übernommen'); app.render(); }, (e) => toast(e.message)) }, 'Übernehmen')),
    h('section.card', h('h2', 'Bericht für Claude'), h('p.dim', 'Kopiert deinen Stand als kurzen Text. Schick ihn Claude, dann kann es das Training nachschärfen.'), h('button.btn', { onclick: () => copy(S.report()) }, 'Bericht kopieren'), out),
    h('section.card', h('h2', 'Sicherung'), h('div.row', h('button.btn', { onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S.exportDoc())], { type: 'application/json' })), download: 'schach-sicherung.json' }); a.click(); } }, 'Speichern'), h('button.btn', { onclick: () => file.click() }, 'Laden'), file),
      h('h3', 'Automatisch zwischen Geräten'), state.sync ? [h('p.dim', state.sync.t ? `Zuletzt abgeglichen: ${when(state.sync.t)}` : 'Verbunden.'), h('div.row', h('button.btn', { onclick: () => S.sync().then(() => { toast('Abgeglichen'); app.render(); }, (e) => toast(e.message)) }, 'Jetzt abgleichen'), h('button.btn', { onclick: () => { state.sync = null; save(true); app.render(); } }, 'Trennen'))]
        : [h('p.dim', 'Legt deinen Trainingsstand in einem privaten Gist deines GitHub-Kontos ab. ', h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=Schach', target: '_blank', rel: 'noopener' }, 'Schlüssel erstellen'), ', hier einfügen, fertig. Er bleibt auf diesem Gerät.'), tok, h('button.btn', { onclick: () => S.connect(tok.value.trim()).then(() => { toast('Verbunden'); app.render(); }, (e) => toast(e.message)) }, 'Verbinden')]),
    h('section.card.credits', h('h2', 'Quellen'), h('p', 'Aufgaben aus der Lichess-Datenbank (CC0). Brett: chessground (GPL-3.0). Regeln: chess.js (BSD-2-Clause). Analyse: Stockfish (GPL-3.0). Figuren: „Staunty“ von sadsnake1 (CC BY-NC-SA 4.0). Schrift: Archivo (OFL).'),
      h('p', 'Porträts, in Graustufen umgewandelt: Emanuel Lasker, Bundesarchiv, Bild 102-00457 (CC BY-SA 3.0 DE). Michail Tal, Harry Pot, Anefo (CC BY-SA 3.0 NL). Garri Kasparow, Fryta 73 (CC BY-SA 2.0). Magnus Carlsen, Frans Peeters (CC BY-SA 2.0). Übrige gemeinfrei.'), h('p', 'Zitate, ins Deutsche übertragen: ' + QUOTES.map((q) => `${q.who} (${q.src})`).filter((x, i, a) => a.indexOf(x) === i).join('; ') + '.'), h('p', h('a', { href: 'LIZENZEN.txt', target: '_blank' }, 'Alle Lizenzen'), '. Diese App ist nicht mit chess.com verbunden.')));
}
