// Kleine Helfer für DOM, Formatierung und Icons.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'html') el.innerHTML = v;             // nur für eigene, feste Texte
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
export function add(el, kids) {
  for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
export const clear = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };

export const pct = (v) => (v == null ? '–' : Math.round(v * 100) + '\u00a0%');
export const num = (v, d = 1) => (v == null ? '–' : v.toFixed(d).replace('.', ','));
export const signed = (v, d = 1) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(d).replace('.', ','));
export const clock = (s) => { if (s == null) return ''; s = Math.max(0, s); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
export const mins = (sec) => { const m = Math.round(sec / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const DF = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const TF = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
export const day = (ms) => DF.format(ms).replace('.', '.');
export const dayKey = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function when(ms) {
  const k = dayKey(ms), t = TF.format(ms);
  if (k === dayKey()) return 'Heute, ' + t;
  if (k === dayKey(Date.now() - 86400e3)) return 'Gestern, ' + t;
  return day(ms) + ', ' + t;
}
export const evalText = (cp) => (cp == null ? '' : cp >= 1600 ? 'Matt für dich' : cp <= -1600 ? 'Matt gegen dich' : signed(cp / 100));

const I = {
  heute: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z', partien: 'M5 4h14v16H5zM8.5 8h7M8.5 12h7M8.5 16h4',
  ueben: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3M15 5v4M9 10v4M15 15v4', stand: 'M4 19h16M6 15l4-5 4 3 5-7',
  x: 'M6 6l12 12M18 6 6 18', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  mehr: 'M5 12h.01M12 12h.01M19 12h.01', bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', check: 'M5 12.5 10 17.5 19 7', first: 'M18 5l-7 7 7 7M7 5v14', last: 'M6 5l7 7-7 7M17 5v14', flip: 'M8 4v14M8 4 4.5 7.5M8 4l3.5 3.5M16 20V6M16 20l3.5-3.5M16 20l-3.5-3.5', hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z', link: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
};
export function icon(name, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', I[name]); s.append(p); return s;
}

let toastT;
export function toast(msg) {
  let t = document.querySelector('.toast'); if (!t) { t = h('div.toast', { role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}
