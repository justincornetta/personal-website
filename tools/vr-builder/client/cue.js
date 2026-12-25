// Builder mode's own little sounds
let ctx = null;
const NOTES = { listen: [[523, 0], [784, 0.07]], mark: [[1175, 0]], send: [[784, 0], [587, 0.07]], open: [[660, 0]], ready: [[587, 0], [784, 0.09], [1047, 0.18]], sorry: [[440, 0], [349, 0.13]] };
export function cue(name) {
  if (!ctx) return;
  for (const [f, at] of NOTES[name]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.01 + at;
    o.type = "triangle"; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.26);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.3);
  }
}
// Browsers only let sound start once you've clicked something
export function wake() { if (!ctx) ctx = new AudioContext(); if (ctx.state === "suspended") ctx.resume().catch(() => {}); }
