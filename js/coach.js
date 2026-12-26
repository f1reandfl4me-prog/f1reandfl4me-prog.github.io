// Persönliches von Claude: Notizen zu einzelnen Stellen, das Gesamtbild, eigene Begründungen und Stellungen für Lektionen und Eröffnungen.
// Kommt nur über den Code-Link oder lokal aufs Gerät. Im öffentlichen Code stehen allgemeine Fassungen.
import { LESSONS } from './content/lessons.js'; import { OPENINGS } from './content/openings.js';
let data = { notes: {}, focus: null };
export const setCoach = (d) => {
  if (!d?.notes) return; data = d;
  for (const [k, t] of Object.entries(d.why || {})) { const x = k.startsWith('o:') ? OPENINGS.find((o) => o.id === k.slice(2)) : LESSONS.find((l) => l.id === k); if (x) x.why = t; }
  for (const [id, s] of Object.entries(d.steps || {})) { const l = LESSONS.find((x) => x.id === id); if (l) for (const [i, step] of Object.entries(s)) if (l.steps[i]?.t === step.t) l.steps[i] = step; }
};
export const noteFor = (key) => data.notes[key.replace(/^g:/, '')] || null;
export const focus = () => data.focus;
