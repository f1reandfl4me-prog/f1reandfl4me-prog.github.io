// Kurze, selbst erzeugte Brettgeräusche (keine fremden Audiodateien).
let ctx, on = true;
export const setSound = (v) => { on = v; };
function ac() { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
addEventListener('pointerdown', () => { try { ac(); } catch { /* egal */ } }, { once: true, passive: true });
function knock(f, vol, dur, noise = 0.6, at = 0) {
  if (!on) return;
  try {
    const a = ac(), t = a.currentTime + at, g = a.createGain(); g.connect(a.destination);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + dur); o.connect(g); o.start(t); o.stop(t + dur);
    const n = Math.floor(a.sampleRate * 0.03), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = a.createBufferSource(), fl = a.createBiquadFilter(), ng = a.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f * 6; ng.gain.value = vol * noise; s.connect(fl).connect(ng).connect(a.destination); s.start(t);
  } catch { /* ohne Ton weiter */ }
}
function tone(f, vol, dur, at = 0) {
  if (!on) return;
  try { const a = ac(), t = a.currentTime + at, g = a.createGain(), o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur); } catch { /* egal */ }
}
export const sfx = {
  move: () => knock(210, 0.5, 0.09), capture: () => { knock(150, 0.65, 0.12, 1); knock(260, 0.3, 0.06, 0.8, 0.035); },
  check: () => { knock(230, 0.5, 0.09); tone(620, 0.06, 0.16, 0.03); }, mate: () => { knock(120, 0.7, 0.22, 0.8); tone(392, 0.07, 0.5, 0.05); tone(587, 0.06, 0.6, 0.12); },
  right: () => { tone(523, 0.06, 0.14); tone(784, 0.06, 0.2, 0.08); }, wrong: () => { tone(196, 0.09, 0.22); tone(155, 0.08, 0.3, 0.09); },
};
export const moveSound = (m, chess) => (chess?.isCheckmate() ? sfx.mate() : chess?.inCheck() ? sfx.check() : m.captured ? sfx.capture() : sfx.move());
