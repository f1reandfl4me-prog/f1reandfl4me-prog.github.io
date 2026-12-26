// Persönliche Notizen von Claude zu einzelnen Stellen und zum Gesamtbild (data/coach.json, wird im Ordner gepflegt).
let data = { notes: {}, focus: null };
export const setCoach = (d) => { if (d?.notes) data = d; };
export const noteFor = (key) => data.notes[key.replace(/^g:/, '')] || null;
export const focus = () => data.focus;
