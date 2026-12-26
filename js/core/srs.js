// Wiederholungsplan: erst in derselben Einheit erneut abrufen, dann in wachsenden Abständen.
// Bewusst einfach und nachvollziehbar gehalten (verteiltes, erfolgreiches Abrufen).
export const DAY = 86400e3;
const STEPS = [1, 3, 7, 16, 35, 80, 160];            // Tage

/** card: {s: Stufe, due: ms, n: Wiederholungen, l: Fehler, t: letzte Änderung} */
export function review(card, ok, { slow = false, now = Date.now() } = {}) {
  const c = card ? { ...card } : { s: -1, n: 0, l: 0 };
  c.n++; c.t = now;
  if (!ok) { c.l++; c.s = Math.max(-1, Math.min(c.s, 2) - 2); c.due = now + 0.6 * DAY; return c; }
  c.s = Math.min(STEPS.length - 1, c.s + (slow && c.s >= 0 ? 0 : 1));
  const d = STEPS[c.s] * (slow ? 0.7 : 1);
  // leichte Streuung, damit nicht alles am selben Tag fällig wird
  c.due = now + d * DAY * (0.92 + 0.16 * (((c.t / 1000) | 0) % 17) / 17) - 0.25 * DAY;
  return c;
}
export const isDue = (c, now = Date.now()) => !!c && c.due <= now;
export const isSolid = (c) => !!c && c.s >= 3;       // hat mindestens zwei Wochen gehalten

/** Elo-artige Einstufung je Übung. Ziel: rund 85 % Erfolgsquote. */
export const TARGET = 0.85;
export function updateSkill(sk, itemRating, ok, slow) {
  const s = sk ? { ...sk } : { r: 650, n: 0 };
  const e = 1 / (1 + 10 ** ((itemRating - s.r) / 400));
  const k = s.n < 15 ? 60 : s.n < 50 ? 32 : 20;
  s.r = Math.round(Math.max(350, Math.min(2400, s.r + k * ((ok ? (slow ? 0.9 : 1) : 0) - e))));
  s.n++; s.t = Date.now();
  return s;
}
/** Aufgabenstufe, bei der die Zielquote zu erwarten ist. */
export const targetRating = (sk, target = TARGET) => (sk?.r ?? 650) - 400 * Math.log10(target / (1 - target));
