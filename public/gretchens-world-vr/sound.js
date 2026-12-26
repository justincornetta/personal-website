// Every sound is made here with Web Audio: tones and filtered noise, no
// recordings. Built on the sound kit from the Gretchen's World card, with each
// sound placed in 3D so you hear who said it and where they are.
let ctx = null, master = null, noiseBuf = null, out = null, on = true;
const VOL = 0.75;

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = on ? VOL : 0;
  const soft = ctx.createWaveShaper(), curve = new Float32Array(1025);
  for (let k = 0; k < 1025; k++) { const x = k / 512 - 1; curve[k] = Math.tanh(x * 1.2) / Math.tanh(1.2); }
  soft.curve = curve;
  master.connect(soft).connect(ctx.destination);
  const n = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  out = master;
}

const T = (t) => ctx.currentTime + (t || 0);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const R = (a, b) => a + Math.random() * (b - a);
function env(g, t0, a, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, a + 0.01));
}
function tone({ f, f2, glide, t = 0, dur, type = "sine", vol = 0.3, a = 0.005, dest = out, vib, vibDepth = 0.03, lp }) {
  const t0 = T(t), o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + (glide || dur));
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * vibDepth; l.connect(lg).connect(o.frequency); l.start(t0); l.stop(t0 + dur + 0.05); }
  env(g, t0, a, vol, dur);
  o.connect(g);
  if (lp) { const q = ctx.createBiquadFilter(); q.type = "lowpass"; q.frequency.value = lp; g.connect(q).connect(dest); } else g.connect(dest);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise({ t = 0, dur, filter = "bandpass", f = 1000, f2, q = 1, vol = 0.2, a = 0.003, dest = out }) {
  const t0 = T(t), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  b.type = filter; b.frequency.setValueAtTime(f, t0); b.Q.value = q;
  if (f2) b.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  env(g, t0, a, vol, dur);
  s.connect(b).connect(g).connect(dest);
  s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
}
function bell(f, t, vol = 0.3) {
  [[0.5, 0.45, 3], [1, 1, 2.6], [1.19, 0.4, 1.7], [1.5, 0.3, 1.3], [2, 0.35, 1.1], [2.74, 0.18, 0.7], [3.76, 0.1, 0.45]].forEach((p) => tone({ f: f * p[0], t, dur: p[2], vol: vol * p[1], a: 0.002 }));
  noise({ t, dur: 0.04, filter: "highpass", f: 3000, vol: vol * 0.35 });
}
function jingle(t, vol = 0.08, dest = out) {
  for (let i = 0; i < 4; i++) tone({ f: R(2600, 5000), t: t + R(0, 0.03), dur: R(0.12, 0.27), vol, a: 0.001, dest });
  noise({ t, dur: 0.06, filter: "highpass", f: 6000, vol: vol * 0.9, dest });
}
function mbox(m, t, vol, dest) { // a music-box note
  const f = hz(m);
  tone({ f, t, dur: 1.3, vol, a: 0.002, dest });
  tone({ f: f * 4, t, dur: 0.22, vol: vol * 0.22, a: 0.001, dest });
}
const shimmer = (t, notes, gap, vol = 0.1) => notes.forEach((m, i) => tone({ f: hz(m), t: t + i * gap, dur: 0.5, vol, a: 0.002 }));
const hum = (t, f, len, end = 0.9, vol = 0.22) => { tone({ f, f2: f * end, t, dur: len, type: "triangle", vol, a: 0.05, lp: 700, vib: 5, vibDepth: 0.015 }); tone({ f: f * 2, f2: f * 2 * end, t, dur: len, vol: vol * 0.25, a: 0.05 }); };

const LIB = {
  quack() { [0, 0.2].forEach((t) => { tone({ f: 430, f2: 320, t, dur: 0.15, type: "sawtooth", vol: 0.3, lp: 1300 }); noise({ t, dur: 0.12, f: 1100, q: 3, vol: 0.24 }); }); },
  squeak() { tone({ f: R(1050, 1500), f2: R(1650, 2100), glide: 0.09, dur: 0.17, type: "triangle", vol: 0.22, vib: 30, vibDepth: 0.04 }); },
  boing() { tone({ f: 170, f2: 420, glide: 0.16, dur: 0.3, type: "triangle", vol: 0.32, vib: 22, vibDepth: 0.1 }); },
  crumble() { for (let i = 0; i < 16; i++) { const t = i * 0.035 + R(0, 0.03); tone({ f: R(300, 900), t, dur: 0.06, type: "square", vol: 0.06, lp: 2400 }); noise({ t, dur: 0.04, f: R(1500, 3200), q: 2, vol: 0.12 }); } },
  build() { for (let i = 0; i < 12; i++) tone({ f: 420 + i * 48, t: i * 0.085, dur: 0.06, type: "square", vol: 0.06, lp: 2600 }); shimmer(1.05, [79, 84, 88], 0.07, 0.12); },
  flame() { noise({ dur: 1.5, filter: "lowpass", f: 500, f2: 1500, vol: 0.5, a: 0.12 }); noise({ dur: 1.4, f: 2200, q: 0.7, vol: 0.12, a: 0.2 }); },
  tada() { shimmer(0, [67, 72, 76], 0.1, 0.16); shimmer(0.32, [72, 76, 79, 84], 0.015, 0.13); },
  huh() { tone({ f: 210, f2: 330, dur: 0.28, type: "triangle", vol: 0.34, lp: 900, glide: 0.25 }); },
  peel() { noise({ dur: 0.35, f: 900, f2: 3800, q: 1.5, vol: 0.28, a: 0.04 }); },
  slap() { noise({ dur: 0.09, filter: "lowpass", f: 900, vol: 0.6 }); tone({ f: 150, f2: 70, dur: 0.1, vol: 0.4 }); },
  slosh() { for (let i = 0; i < 8; i++) noise({ t: i * 0.13, dur: 0.12, f: 600 + (i % 2) * 400, f2: 900 - (i % 2) * 300, q: 2, vol: 0.5, a: 0.02 }); },
  squirt() { noise({ dur: 0.4, f: 1800, f2: 700, q: 1.4, vol: 0.32, a: 0.02 }); },
  clink() { [0, 0.14, 0.2, 0.42].forEach((t) => { const f = R(2100, 3000); tone({ f, t, dur: 0.5, vol: 0.12, a: 0.001 }); tone({ f: f * 1.52, t, dur: 0.3, vol: 0.06, a: 0.001 }); }); noise({ t: 0.05, dur: 0.3, filter: "highpass", f: 5000, vol: 0.06 }); },
  beepboop() { [[880, 0], [660, 0.12], [990, 0.24], [1320, 0.36]].forEach(([f, t]) => tone({ f, t, dur: 0.09, type: "square", vol: 0.1, lp: 3000 })); },
  launch() { noise({ dur: 0.22, filter: "lowpass", f: 700, vol: 0.4 }); tone({ f: 200, f2: 720, dur: 0.2, vol: 0.24 }); },
  fuse() { noise({ dur: 1.5, filter: "highpass", f: 3800, vol: 0.2, a: 0.1 }); for (let i = 0; i < 9; i++) tone({ f: 300 + i * 60, t: i * 0.16, dur: 0.06, type: "square", vol: 0.07, lp: 2500 }); },
  boom() { tone({ f: 120, f2: 34, dur: 0.8, vol: 0.9 }); noise({ dur: 0.7, filter: "lowpass", f: 1800, f2: 160, vol: 0.8 }); shimmer(0.12, [84, 88, 91, 96, 100], 0.05, 0.1); },
  giggle() { [0, 0.09, 0.18, 0.3].forEach((t, i) => tone({ f: 1250 + (i % 2) * 260, f2: 1500, t, dur: 0.08, vol: 0.14 })); },
  hush() { noise({ dur: 0.6, filter: "highpass", f: 2600, vol: 0.09, a: 0.08 }); },
  hum() { const f = R(130, 200); hum(0, f, 0.24, 1.1); hum(0.28, f * 1.15, 0.34, 0.86); },
  bighum() { hum(0, 74, 0.5, 1.12, 0.5); hum(0.55, 84, 0.8, 0.8, 0.5); },
  sparkle() { shimmer(0, [84, 88, 91, 96], 0.06, 0.09); },
  found() { shimmer(0, [72, 76, 79, 84, 88], 0.075, 0.13); jingle(0.35, 0.05); },
  bell3() { bell(523, 0, 0.42); bell(392, 0.62, 0.42); bell(523, 1.24, 0.36); },
  ding() { bell(659, 0, 0.3); },
  scoop() { noise({ dur: 0.16, f: 1500, f2: 2600, q: 0.8, vol: 0.3, a: 0.03 }); },
  throw() { noise({ dur: 0.22, f: 500, f2: 1700, q: 1.6, vol: 0.22, a: 0.05 }); },
  splat() { noise({ dur: 0.14, filter: "lowpass", f: 1500, vol: 0.6 }); noise({ dur: 0.2, f: 2600, q: 0.8, vol: 0.2 }); },
  step() { noise({ dur: 0.09, f: R(1500, 2300), q: 0.8, vol: 0.13 }); noise({ dur: 0.1, filter: "lowpass", f: 260, vol: 0.24 }); noise({ t: 0.05, dur: 0.07, f: R(2000, 2900), q: 1, vol: 0.07 }); },
  plank() { tone({ f: R(95, 125), f2: 70, dur: 0.1, vol: 0.32 }); noise({ dur: 0.05, f: 500, q: 1.4, vol: 0.2 }); },
  blink() { tone({ f: 520, f2: 880, dur: 0.1, vol: 0.12 }); noise({ dur: 0.14, f: 1200, f2: 2600, vol: 0.08, a: 0.03 }); },
  land() { noise({ dur: 0.12, filter: "lowpass", f: 420, vol: 0.4 }); },
  tick() { tone({ f: 1400, dur: 0.03, vol: 0.06 }); },
  crackle() { noise({ dur: R(0.01, 0.04), f: R(1200, 4200), q: 2, vol: R(0.08, 0.4) }); },
  burst() { noise({ dur: 0.6, filter: "lowpass", f: 1400, f2: 200, vol: 0.5 }); for (let i = 0; i < 10; i++) noise({ t: 0.15 + R(0, 0.7), dur: 0.03, filter: "highpass", f: 3500, vol: 0.14 }); },
  /* the pond folk */
  wham() { noise({ dur: 0.05, filter: "highpass", f: 1800, vol: 0.8, a: 0.001 }); tone({ f: 210, f2: 38, dur: 0.34, vol: 0.95, a: 0.001 }); noise({ dur: 0.3, filter: "lowpass", f: 2600, f2: 260, vol: 0.7, a: 0.002 }); for (let i = 0; i < 9; i++) { const f = R(420, 1300); tone({ f, f2: f * 1.7, t: 0.12 + i * 0.05 + R(0, 0.03), dur: 0.05, vol: 0.12, a: 0.004 }); } },
  yawn() { tone({ f: 150, f2: 92, dur: 1.15, type: "triangle", vol: 0.42, a: 0.22, lp: 620, vib: 4, vibDepth: 0.03 }); noise({ dur: 1.1, f: 620, f2: 300, q: 1.2, vol: 0.14, a: 0.3 }); },
  corkpop() { tone({ f: 340, f2: 980, dur: 0.06, vol: 0.5, a: 0.001 }); noise({ dur: 0.05, f: 1500, q: 1, vol: 0.5, a: 0.001 }); noise({ t: 0.05, dur: 0.35, filter: "highpass", f: 4200, vol: 0.08, a: 0.02 }); },
  tok() { tone({ f: 620, f2: 420, dur: 0.07, type: "triangle", vol: 0.5, a: 0.001 }); noise({ dur: 0.03, f: 1800, q: 2, vol: 0.35, a: 0.001 }); },
  lid() { [[1240, 0.3, 0.16], [1980, 0.22, 0.1], [2870, 0.15, 0.06]].forEach(([f, dur, vol]) => { tone({ f, dur, vol, a: 0.001 }); tone({ f: f * 0.99, t: 0.07, dur: dur * 0.7, vol: vol * 0.5, a: 0.001 }); }); noise({ dur: 0.03, f: 2400, q: 1, vol: 0.4, a: 0.001 }); },
  hiss() { noise({ dur: 1.2, filter: "highpass", f: 2500, vol: 0.3, a: 0.01 }); noise({ dur: 0.8, f: 700, f2: 2400, q: 0.7, vol: 0.36, a: 0.01 }); },
  kettle() { for (let i = 0; i < 10; i++) noise({ t: i * 0.1, dur: 0.09, f: R(300, 700), q: 3, vol: 0.12 + i * 0.02 }); noise({ dur: 1.9, filter: "highpass", f: 3000, vol: 0.12, a: 0.7 }); tone({ f: 900, f2: 2350, glide: 1.1, t: 0.35, dur: 1.45, vol: 0.13, a: 0.4, vib: 21, vibDepth: 0.02 }); tone({ f: 1350, f2: 3520, glide: 1.1, t: 0.35, dur: 1.45, vol: 0.05, a: 0.5, vib: 23, vibDepth: 0.02 }); },
  /* Commander */
  bark() { [0, 0.2].forEach((t, i) => { tone({ f: 250 - i * 20, f2: 118, t, dur: 0.15, type: "sawtooth", vol: 0.55, a: 0.008, lp: 1100, vib: 38, vibDepth: 0.08 }); tone({ f: 520, f2: 260, t, dur: 0.1, type: "triangle", vol: 0.25, a: 0.006 }); noise({ t, dur: 0.12, f: 760, f2: 420, q: 1.3, vol: 0.5, a: 0.006 }); }); },
  boof() { tone({ f: 165, f2: 92, dur: 0.15, type: "sawtooth", vol: 0.42, a: 0.012, lp: 620 }); noise({ dur: 0.13, f: 420, f2: 260, q: 1.2, vol: 0.35, a: 0.012 }); },
  howl() { tone({ f: 215, f2: 415, glide: 0.55, dur: 2.1, type: "triangle", vol: 0.4, a: 0.18, vib: 5, vibDepth: 0.018, lp: 1200 }); tone({ f: 430, f2: 830, glide: 0.55, dur: 1.9, vol: 0.12, a: 0.25, vib: 5, vibDepth: 0.018 }); noise({ dur: 1.7, f: 800, q: 2, vol: 0.05, a: 0.3 }); },
  sniff() { [0, 0.17, 0.32, 0.62, 0.78].forEach((t) => noise({ t, dur: 0.1, f: 1500, f2: 2500, q: 1.1, vol: 0.32, a: 0.03 })); },
  chomp() { noise({ dur: 0.05, filter: "lowpass", f: 1500, vol: 0.7, a: 0.001 }); tone({ f: 260, f2: 110, dur: 0.07, type: "triangle", vol: 0.4, a: 0.001 }); noise({ t: 0.09, dur: 0.08, f: 2400, q: 1, vol: 0.25 }); },
  /* the gate */
  ripple() { [523, 659, 784, 1047].forEach((f, i) => tone({ f: f * R(0.99, 1.01), f2: f * 1.03, t: i * 0.05, dur: 1.1 - i * 0.12, vol: 0.1, a: 0.03, vib: 5, vibDepth: 0.012 })); noise({ dur: 0.7, f: 1800, f2: 600, q: 1.2, vol: 0.12, a: 0.08 }); },
  gate() { noise({ dur: 1.5, f: 320, f2: 2600, q: 1, vol: 0.5, a: 0.5 }); [50, 57, 62, 66, 69].forEach((m, i) => tone({ f: hz(m), f2: hz(m + 0.1), t: i * 0.07, dur: 2.2, type: "triangle", vol: 0.13, a: 0.4, lp: 1800 })); shimmer(0.5, [74, 78, 81, 86, 90, 93], 0.09, 0.08); },
  glass() { tone({ f: 1976, dur: 0.5, vol: 0.09, a: 0.001 }); tone({ f: 3104, dur: 0.3, vol: 0.04, a: 0.001 }); },
  shake() { for (let i = 0; i < 9; i++) noise({ t: i * 0.05 + R(0, 0.02), dur: 0.07, filter: "highpass", f: R(3200, 5600), vol: 0.13, a: 0.004 }); [81, 86, 90].forEach((m, i) => { tone({ f: hz(m), t: 0.04 + i * 0.06, dur: 1.1, vol: 0.12, a: 0.002 }); tone({ f: hz(m) * 2.76, t: 0.04 + i * 0.06, dur: 0.4, vol: 0.03, a: 0.001 }); }); },
  dive() { noise({ dur: 1.1, f: 240, f2: 3400, q: 0.9, vol: 0.6, a: 0.55 }); tone({ f: 73, f2: 294, dur: 1, type: "triangle", vol: 0.4, a: 0.3, lp: 1200 }); shimmer(0.55, [81, 86, 90, 93, 98], 0.05, 0.1); },
  nope() { [[330, 0], [247, 0.13]].forEach(([f, t]) => tone({ f, t, dur: 0.16, type: "triangle", vol: 0.26, a: 0.004, lp: 1600 })); },
  whistle() { tone({ f: 500, f2: 1900, dur: 0.7, vol: 0.06, a: 0.05 }); },

  /* battle mode: guns */
  pistol() { noise({ dur: 0.13, filter: "lowpass", f: 2600, f2: 380, vol: 0.85, a: 0.001 }); tone({ f: 190, f2: 58, dur: 0.1, vol: 0.75, a: 0.001 }); tone({ f: 2100, f2: 900, dur: 0.03, type: "square", vol: 0.1, a: 0.001 }); noise({ t: 0.03, dur: 0.3, f: 700, f2: 240, q: 0.7, vol: 0.16 }); },
  rifle() { noise({ dur: 0.1, filter: "lowpass", f: 5200, f2: 700, vol: 0.75, a: 0.001 }); tone({ f: 240, f2: 62, dur: 0.09, vol: 0.7, a: 0.001 }); tone({ f: R(3000, 3600), t: 0.02, dur: 0.16, vol: 0.05, a: 0.001 }); tone({ f: R(4200, 4900), t: 0.03, dur: 0.14, vol: 0.04, a: 0.001 }); },
  shotgun() { noise({ dur: 0.4, filter: "lowpass", f: 4200, f2: 200, vol: 1, a: 0.001 }); tone({ f: 150, f2: 34, dur: 0.34, vol: 1, a: 0.001 }); noise({ dur: 0.05, filter: "highpass", f: 2500, vol: 0.5, a: 0.001 }); noise({ t: 0.08, dur: 0.7, f: 420, f2: 160, q: 0.6, vol: 0.3 }); },
  pump() { noise({ dur: 0.05, f: 1500, q: 1.4, vol: 0.6 }); tone({ f: 320, f2: 180, dur: 0.04, type: "square", vol: 0.08, lp: 1800 }); noise({ t: 0.15, dur: 0.06, f: 2300, q: 1.4, vol: 0.7 }); tone({ f: 460, f2: 260, t: 0.15, dur: 0.04, type: "square", vol: 0.1, lp: 2200 }); },
  cock() { noise({ dur: 0.03, f: 2600, q: 2, vol: 0.5 }); noise({ t: 0.08, dur: 0.04, f: 1900, q: 2, vol: 0.5 }); },
  magout() { noise({ dur: 0.09, f: 1200, f2: 2600, q: 1.4, vol: 0.35 }); tone({ f: 620, f2: 300, dur: 0.05, type: "square", vol: 0.06, lp: 2400 }); noise({ t: 0.4, dur: 0.06, filter: "lowpass", f: 700, vol: 0.4 }); },
  magin() { noise({ dur: 0.05, f: 900, q: 1.2, vol: 0.7 }); tone({ f: 260, f2: 160, dur: 0.05, type: "square", vol: 0.1, lp: 1500 }); noise({ t: 0.12, dur: 0.03, f: 2600, q: 2, vol: 0.5 }); noise({ t: 0.2, dur: 0.04, f: 1900, q: 2, vol: 0.5 }); },
  dry() { tone({ f: 1900, f2: 1200, dur: 0.025, type: "square", vol: 0.12, a: 0.001 }); noise({ dur: 0.02, f: 3000, q: 2, vol: 0.3 }); },
  swing() { noise({ dur: 0.2, f: 420, f2: 1500, q: 1.8, vol: 0.4, a: 0.05 }); },
  chop() { noise({ dur: 0.07, filter: "lowpass", f: 1500, vol: 0.8, a: 0.001 }); tone({ f: 170, f2: 55, dur: 0.12, vol: 0.6 }); noise({ t: 0.02, dur: 0.16, f: 1300, f2: 420, q: 3.5, vol: 0.5 }); },
  chip() { noise({ dur: 0.05, f: R(1500, 2600), q: 1.4, vol: 0.4, a: 0.001 }); tone({ f: R(320, 460), f2: 190, dur: 0.05, type: "triangle", vol: 0.16 }); },
  ping() { tone({ f: R(2400, 3200), f2: R(700, 1000), t: 0.02, dur: 0.34, vol: 0.09, a: 0.004 }); },
  snowhit() { noise({ dur: 0.09, filter: "lowpass", f: 1100, vol: 0.4 }); },
  /* battle mode: hits and mess */
  thud() { noise({ dur: 0.07, filter: "lowpass", f: 1100, vol: 0.6, a: 0.001 }); tone({ f: 150, f2: 70, dur: 0.08, vol: 0.4 }); noise({ t: 0.01, dur: 0.1, f: 1500, f2: 600, q: 4, vol: 0.28 }); },
  crack() { tone({ f: 1568, dur: 0.22, vol: 0.13, a: 0.001 }); tone({ f: 2349, dur: 0.16, vol: 0.09, a: 0.001 }); noise({ dur: 0.05, filter: "highpass", f: 2200, vol: 0.4, a: 0.001 }); noise({ t: 0.01, dur: 0.14, f: 1100, f2: 380, q: 3, vol: 0.5 }); },
  squish() { noise({ dur: 0.16, filter: "lowpass", f: 1300, f2: 260, vol: 0.6, a: 0.004 }); noise({ t: 0.03, dur: 0.17, f: 1700, f2: 480, q: 5, vol: 0.5, a: 0.01 }); },
  gib() { tone({ f: 130, f2: 42, dur: 0.24, vol: 0.8 }); noise({ dur: 0.24, filter: "lowpass", f: 2200, f2: 240, vol: 0.85, a: 0.002 }); for (let i = 0; i < 6; i++) noise({ t: 0.07 + i * 0.07 + R(0, 0.03), dur: 0.09, f: R(700, 1900), f2: R(300, 600), q: 5, vol: 0.45 - i * 0.05, a: 0.008 }); },
  shatter() { noise({ dur: 0.22, filter: "highpass", f: 3200, vol: 0.45, a: 0.001 }); for (let i = 0; i < 6; i++) tone({ f: R(2200, 5200), t: R(0, 0.14), dur: R(0.08, 0.3), vol: 0.08, a: 0.001 }); },
  blast() { tone({ f: 125, f2: 27, dur: 1, vol: 1, a: 0.002 }); noise({ dur: 0.95, filter: "lowpass", f: 3200, f2: 110, vol: 1, a: 0.002 }); noise({ dur: 0.06, filter: "highpass", f: 2000, vol: 0.5, a: 0.001 }); for (let i = 0; i < 8; i++) noise({ t: 0.3 + R(0, 0.8), dur: 0.05, f: R(500, 2400), q: 1.6, vol: 0.22 }); },
  clank() { [[410, 0.5, 0.2], [1090, 0.36, 0.14], [1730, 0.25, 0.1], [2660, 0.16, 0.06]].forEach(([f, dur, vol]) => tone({ f, dur, vol, a: 0.001 })); noise({ dur: 0.05, f: 2200, q: 1, vol: 0.55, a: 0.001 }); },
  /* battle mode: them */
  rise() { noise({ dur: 0.6, f: 260, f2: 1300, q: 1, vol: 0.4, a: 0.12 }); tone({ f: 58, f2: 150, dur: 0.6, type: "triangle", vol: 0.3, a: 0.08 }); },
  whirr() { tone({ f: 85, f2: 420, dur: 0.75, type: "sawtooth", vol: 0.2, a: 0.08, lp: 1300 }); noise({ dur: 0.7, f: 500, f2: 2200, q: 2, vol: 0.15, a: 0.15 }); },
  growl() { tone({ f: 82, f2: 104, dur: 0.6, type: "sawtooth", vol: 0.4, a: 0.05, lp: 620, vib: 24, vibDepth: 0.16 }); noise({ dur: 0.55, f: 380, q: 1.6, vol: 0.22, a: 0.08 }); },
  spit() { for (let i = 0; i < 5; i++) noise({ t: i * 0.014, dur: 0.06, f: R(2200, 4200), q: 2, vol: 0.4, a: 0.001 }); tone({ f: 420, f2: 170, dur: 0.12, type: "triangle", vol: 0.24 }); },
  flame2() { noise({ dur: 0.42, filter: "lowpass", f: 460, f2: 2300, vol: 0.6, a: 0.04 }); tone({ f: 170, f2: 90, dur: 0.24, type: "triangle", vol: 0.25 }); },
  roar() { tone({ f: 104, f2: 52, dur: 1.15, type: "sawtooth", vol: 0.6, a: 0.07, lp: 780, vib: 27, vibDepth: 0.13 }); tone({ f: 156, f2: 80, dur: 1, type: "sawtooth", vol: 0.3, a: 0.09, lp: 900, vib: 31, vibDepth: 0.1 }); noise({ dur: 1, f: 640, f2: 260, q: 0.9, vol: 0.5, a: 0.08 }); },
  roar2() { tone({ f: 236, f2: 120, dur: 0.7, type: "sawtooth", vol: 0.4, a: 0.05, lp: 1500, vib: 30, vibDepth: 0.12 }); noise({ dur: 0.62, f: 1200, f2: 420, q: 1, vol: 0.35, a: 0.05 }); },
  popcorn() { [0, 0.045].forEach((t) => { tone({ f: R(560, 760), f2: R(1100, 1500), t, dur: 0.04, type: "square", vol: 0.13, a: 0.001, lp: 3400 }); noise({ t, dur: 0.03, f: 2400, q: 1.2, vol: 0.3, a: 0.001 }); }); },
  fuse2() { noise({ dur: 1.6, filter: "highpass", f: 4200, vol: 0.2, a: 0.04 }); },
  tick2() { tone({ f: 1250, dur: 0.035, type: "square", vol: 0.12, a: 0.001, lp: 3600 }); },
  /* battle mode: you */
  hurt() { tone({ f: 270, f2: 128, dur: 0.24, type: "triangle", vol: 0.55, a: 0.004, lp: 1000 }); noise({ dur: 0.12, filter: "lowpass", f: 850, vol: 0.7, a: 0.001 }); },
  ouch() { noise({ dur: 0.07, filter: "lowpass", f: 900, vol: 0.5, a: 0.001 }); tone({ f: 230, f2: 160, dur: 0.09, type: "triangle", vol: 0.25 }); },
  heart() { [0, 0.17].forEach((t, i) => tone({ f: 66, f2: 40, t, dur: 0.14, vol: 0.75 - i * 0.2, a: 0.01 })); },
  slurp() { for (let i = 0; i < 5; i++) noise({ t: i * 0.07, dur: 0.06, f: 500 + i * 260, f2: 800 + i * 280, q: 6, vol: 0.7, a: 0.01 }); shimmer(0.42, [79, 84, 88], 0.06, 0.12); },
  found2() { shimmer(0, [76, 83], 0.06, 0.12); },
  wave() { [[98, 0], [147, 0], [196, 0.02]].forEach(([f, t]) => tone({ f, t, dur: 1.5, type: "sawtooth", vol: 0.2, a: 0.06, lp: 900 })); bell(196, 0, 0.3); tone({ f: 70, f2: 38, dur: 0.6, vol: 0.7 }); },
  dead() { tone({ f: 72, f2: 36, dur: 1.6, vol: 0.9, a: 0.01 }); [67, 63, 60, 55].forEach((m, i) => mbox(m, 0.35 + i * 0.42, 0.26, out)); bell(131, 1.95, 0.3); },
  win() { [[67, 0], [72, 0.14], [76, 0.28], [79, 0.42], [84, 0.62]].forEach(([m, t], i) => { tone({ f: hz(m), t, dur: i === 4 ? 1.4 : 0.22, type: "sawtooth", vol: 0.2, a: 0.012, lp: 2600 }); tone({ f: hz(m - 12), t, dur: i === 4 ? 1.4 : 0.22, type: "triangle", vol: 0.26, a: 0.01 }); }); bell(1047, 0.62, 0.2); jingle(0.62, 0.08); jingle(0.95, 0.06); },
};
// Guns and your own body sound the same wherever you turn, so they skip the 3D
// placing: it is cheaper, and there can be a lot of them.
const CLOSE = new Set(["pistol", "rifle", "shotgun", "pump", "cock", "magout", "magin", "dry", "hurt", "ouch", "heart", "found2", "wave", "dead", "win", "slurp"]);
const MINOR = new Set(["chip", "ping", "snowhit", "land", "tick2", "popcorn", "thud", "throw", "splat"]); // first to go when it gets loud
let voices = 0;
// a short burble of syllables in each character's own pitch
function talk(pitch, n) {
  for (let i = 0; i < n; i++) { const f = pitch * R(0.86, 1.2); tone({ f, f2: f * R(0.85, 1.15), t: i * 0.085, dur: 0.075, type: "triangle", vol: 0.17, lp: 2400 }); }
}

function panner(p, ref = 2.2, roll = 1.1) {
  const n = ctx.createPanner();
  n.panningModel = "HRTF"; n.distanceModel = "inverse"; n.refDistance = ref; n.rolloffFactor = roll;
  place(n, p);
  n.connect(master);
  return n;
}
function place(n, p) {
  if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z);
}
// loudness balance, measured: small sounds up, so everything carries outdoors
const GAIN = { step: 2.2, squeak: 1.8, crumble: 2.4, build: 2, flame: 1.7, peel: 2.4, slosh: 2, squirt: 2, clink: 2, beepboop: 1.9, fuse: 1.7, giggle: 2, hush: 1.8, throw: 2.6, splat: 1.7, land: 2.6, crackle: 2, whistle: 1.6, burst: 1.7, bell3: 0.75, ding: 0.55, boom: 0.85, pistol: 0.8, rifle: 0.62, shotgun: 0.8, pump: 0.7, cock: 0.6, magout: 0.7, magin: 0.7, chip: 1.6, snowhit: 1.6, crack: 1.5, squish: 2, gib: 1.1, shatter: 1.7, blast: 1.2, growl: 1.3, spit: 1.6, flame2: 1.7, roar: 1.25, roar2: 1.5, popcorn: 1.4, rise: 1.7, whirr: 1.8, tick2: 1.4, fuse2: 1.5, clank: 1.3, kettle: 2.1, hiss: 1.9, lid: 1.8, glass: 2.6, shake: 1.6, hurt: 0.8, heart: 0.9, wave: 0.7, thud: 1.1, ping: 2.4, swing: 2.2 };
function at(p, fn, secs = 4, gain = 1) {
  if (!ctx || !on || ctx.state !== "running") return;
  const n = p ? panner(p) : master, v = ctx.createGain();
  v.gain.value = gain; v.connect(n);
  out = v; voices++;
  try { fn(); } finally { out = master; }
  setTimeout(() => { v.disconnect(); if (p) n.disconnect(); voices--; }, secs * 1000);
}

// "We Wish You a Merry Christmas" and the "Jingle Bells" chorus (traditional tunes)
const WISH = [[74, 1], [79, 1], [79, 0.5], [81, 0.5], [79, 0.5], [78, 0.5], [76, 1], [76, 1], [76, 1], [81, 1], [81, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [78, 1], [74, 1], [74, 1], [83, 1], [83, 0.5], [84, 0.5], [83, 0.5], [81, 0.5], [79, 1], [76, 1], [74, 0.5], [74, 0.5], [76, 1], [81, 1], [78, 1], [79, 3]];
const WISH_BASS = [55, 60, 57, 62, 59, 60, 62, 55];
const JB = [[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2], [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1], [77, 1], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4]];
const JB_BASS = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48];
// Battle music: a new arrangement of the old Ukrainian New Year chant
// "Shchedryk" (Leontovych, 1916). Two bars at a time, so it can never stutter.
const CAROL = (() => {
  const a = [70, 69, 70, 67], b = [74, 72, 74, 70], bar = (m) => [[m[0], 0, 1], [m[1], 1, 0.5], [m[2], 1.5, 0.5], [m[3], 2, 1]], run = (...m) => m.map((n, i) => [n, i * 0.5, 0.5]);
  const low = [55, 53, 51, 50], drone = [43, 43, 43, 43], bars = [];
  const put = (lead, bass, busy) => lead.forEach((l, i) => bars.push({ lead: l, bass: bass[i % 4], busy }));
  put([bar(a), bar(a), bar(a), bar(a)], drone, 0);
  put([bar(a), bar(a), bar(a), bar(a)], low.map((n) => n - 12), 1);
  put([bar(b), bar(b), bar(b), bar(b)], low.map((n) => n - 12), 2);
  put([[[79, 0, 1], [79, 1, 0.5], [79, 1.5, 0.5], [77, 2, 0.5], [75, 2.5, 0.5]], [[74, 0, 1], [74, 1, 0.5], [74, 1.5, 0.5], [72, 2, 0.5], [70, 2.5, 0.5]], [[72, 0, 1], [72, 1, 0.5], [72, 1.5, 0.5], [74, 2, 0.5], [72, 2.5, 0.5]], bar([67, 67, 67, 67])], [36, 38, 41, 43], 2);
  put([run(62, 64, 66, 67, 69, 71), run(72, 74, 72, 70, 69, 67), run(62, 64, 66, 67, 69, 71), run(72, 74, 72, 70, 69, 67)], [38, 38, 38, 38], 1);
  put([bar(a), bar(a), bar(a), bar(a)], low.map((n) => n - 12), 2);
  return bars;
})();
let bars = 0;
function fight(t0, q, hard) {
  for (let i = 0; i < 2; i++) {
    const { lead, bass, busy } = CAROL[bars++ % CAROL.length], t = t0 + i * 3 * q;
    for (const [m, at0, len] of lead) { tone({ f: hz(m), t: t + at0 * q, dur: len * q * 0.95, type: "square", vol: 0.085, a: 0.004, lp: 2600, dest: music }); tone({ f: hz(m + 12), t: t + at0 * q, dur: 0.5, vol: 0.09, a: 0.002, dest: music }); }
    for (let k = 0; k < 6; k++) if (busy || k % 2 === 0) tone({ f: hz(bass), t: t + k * 0.5 * q, dur: q * 0.42, type: "sawtooth", vol: k % 3 === 0 ? 0.24 : 0.15, a: 0.004, lp: hard ? 760 : 520, dest: music });
    for (const k of busy === 2 || hard ? [0, 1.5, 2.5] : [0, 1.5]) tone({ f: 120, f2: 42, t: t + k * q, dur: 0.16, vol: 0.5, a: 0.002, dest: music });
    if (busy) { noise({ t: t + 1 * q, dur: 0.12, f: 1800, q: 0.7, vol: 0.18, dest: music }); if (hard) noise({ t: t + 2 * q, dur: 0.12, f: 1800, q: 0.7, vol: 0.18, dest: music }); }
    for (let k = 0; k < 6; k++) noise({ t: t + k * 0.5 * q, dur: 0.035, filter: "highpass", f: 7000, vol: k % 2 ? 0.035 : 0.06, dest: music });
  }
}
// Beyond the gate: slow open chords with a few music-box notes wandering over
// them, never quite the same twice. Our own.
const HALL = [[38, 57, 62, 66, 69], [35, 54, 62, 66, 73], [31, 55, 59, 66, 74], [33, 57, 59, 64, 73]], ROAM = [74, 76, 78, 81, 83, 86, 88, 90];
function drift(t0) {
  const c = HALL[bars++ % HALL.length]; let n = (Math.random() * ROAM.length) | 0;
  c.forEach((m, i) => { tone({ f: hz(m), t: t0 + i * 0.12, dur: 7.4, type: "triangle", vol: i ? 0.075 : 0.2, a: 2.2, lp: i ? 1100 : 400, dest: music }); if (i) tone({ f: hz(m) * 1.004, t: t0 + i * 0.12, dur: 7, vol: 0.05, a: 2.6, dest: music }); });
  for (const at of [0.6, 1.5, 2.1, 3.3, 3.9, 4.5]) if (Math.random() < 0.62) { n = Math.max(0, Math.min(ROAM.length - 1, n + ((Math.random() * 5) | 0) - 2)); mbox(ROAM[n], t0 + at, 0.085, music); }
}
let tune = "wish", nextAt = 0, music = null, started = false, tree = null;
function verse() {
  if (!started || !ctx) return;
  if (tune === "none") { setTimeout(verse, 200); return; }
  if (tune === "hall") {
    if (ctx.state === "running" && nextAt - ctx.currentTime < 0.8) { const t0 = Math.max(nextAt - ctx.currentTime, 0.05); drift(t0); nextAt = ctx.currentTime + t0 + 5.1; }
    setTimeout(verse, 200); return;
  }
  if (tune.startsWith("carol")) {
    if (ctx.state === "running" && nextAt - ctx.currentTime < 0.9) { const q = tune === "carol2" ? 0.275 : 0.33, t0 = Math.max(nextAt - ctx.currentTime, 0.05); fight(t0, q, tune === "carol2"); nextAt = ctx.currentTime + t0 + 6 * q; }
    setTimeout(verse, 200); return;
  }
  if (ctx.state === "running" && nextAt - ctx.currentTime < 1.5) {
    const t0 = Math.max(nextAt - ctx.currentTime, 0.1);
    let t = t0;
    if (tune === "wish") {
      const b = 0.4;
      WISH.forEach(([m, l]) => { mbox(m, t, 0.2, music); t += l * b; });
      WISH_BASS.forEach((m, i) => mbox(m, t0 + b + i * 3 * b, 0.1, music));
      for (let k = 0; k < 27; k++) jingle(t0 + k * b, k % 3 === 1 ? 0.03 : 0.016, music);
      nextAt = ctx.currentTime + t0 + 40 * b; // a breath between verses
    } else {
      const b = 0.21;
      JB.forEach(([m, l]) => { tone({ f: hz(m), t, dur: l * b * 0.85, type: "square", vol: 0.1, a: 0.01, lp: 3200, dest: music }); mbox(m + 12, t, 0.06, music); t += l * b; });
      JB_BASS.forEach((m, i) => { tone({ f: hz(m), t: t0 + i * 4 * b, dur: b * 1.6, type: "triangle", vol: 0.26, dest: music }); tone({ f: hz(m + 7), t: t0 + (i * 4 + 2) * b, dur: b * 1.6, type: "triangle", vol: 0.2, dest: music }); });
      for (let k = 0; k < 64; k++) jingle(t0 + k * b, k % 2 ? 0.02 : 0.04, music);
      nextAt = ctx.currentTime + t0 + 64 * b;
    }
  }
  setTimeout(verse, 400);
}

let fireAt = null, gateHum = null;
export const Sound = {
  // Call from a tap or a trigger pull: browsers only allow sound after one.
  unlock() { init(); if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); },
  start(treePos, firePos, gatePos) {
    init();
    if (!ctx || started) return;
    started = true;
    tree = treePos;
    this.tune(tune);
    verse();
    // wind, everywhere, breathing slowly
    [[260, 0.5, 0.07, 0.05], [620, 0.9, 0.018, 0.083]].forEach(([f, q, v, l]) => {
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), d = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; g.gain.value = v; o.frequency.value = l; d.gain.value = v * 0.6;
      o.connect(d).connect(g.gain); s.connect(b).connect(g).connect(master); s.start(); o.start();
    });
    // the cabin fire: a low roar you only hear close up, plus crackles
    fireAt = firePos;
    const p = panner(firePos, 0.9, 2.2), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; b.type = "lowpass"; b.frequency.value = 210; g.gain.value = 0.7;
    s.connect(b).connect(g).connect(p); s.start();
    // the gate hums an open chord to itself, louder as you come near
    const far = panner(gatePos, 1.3, 1.6), swell = ctx.createGain(); gateHum = ctx.createGain(); gateHum.gain.value = 0.2; swell.gain.value = 0.8; gateHum.connect(swell).connect(far);
    [[73.4, 0.5, 0.11], [110.2, 0.34, 0.07], [146.6, 0.22, 0.13], [220.4, 0.1, 0.19], [370, 0.05, 0.29]].forEach(([f, v, r]) => { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain(); o.type = "triangle"; o.frequency.value = f; a.gain.value = v; l.frequency.value = r; d.gain.value = v * 0.55; l.connect(d).connect(a.gain); o.connect(a).connect(gateHum); o.start(); l.start(); });
  },
  hum(k) { if (gateHum) gateHum.gain.setTargetAtTime(k, ctx.currentTime, 0.3); },
  crackle(dist) { if (fireAt && dist < 6 && Math.random() < 0.3) at(fireAt, LIB.crackle, 1, GAIN.crackle); },
  play(name, p) { if (!LIB[name] || (voices > 26 && MINOR.has(name))) return; at(CLOSE.has(name) ? null : p, LIB[name], name === "bell3" ? 7 : MINOR.has(name) || CLOSE.has(name) ? 2.6 : 4, GAIN[name] || 1); },
  talk(pitch, n, p) { at(p, () => talk(pitch, n), 3); },
  // The village's music comes from the tree. Battle music is all around you.
  tune(name) {
    tune = name; bars = 0;
    if (!ctx || !tree) return;
    if (music) music.disconnect();
    if (name.startsWith("carol") || name === "hall") { music = ctx.createGain(); music.gain.value = name === "hall" ? 0.8 : 0.5; music.connect(master); } else music = panner(tree, name === "jingle" ? 9 : 4.5, name === "jingle" ? 0.6 : 0.75);
    nextAt = ctx.currentTime + (name === "wish" ? 0.6 : 0.3);
  },
  listen(pos, fwd, up) {
    if (!ctx) return;
    const l = ctx.listener;
    if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z; l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; }
    else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
  },
  // A game can bring sounds of its own, made with the same tools: extend((kit)
  // => ({ name() {} })). close: heard inside your head. minor: dropped first when it gets loud.
  extend(make, { gain = {}, close = [], minor = [] } = {}) {
    Object.assign(LIB, make({ tone, noise, bell, shimmer, hz, R })); Object.assign(GAIN, gain);
    for (const n of close) CLOSE.add(n);
    for (const n of minor) MINOR.add(n);
  },
  kit: () => (ctx ? { ctx, master, noiseBuf } : null), // for a sound that keeps going, like a crowd
  toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? VOL : 0, ctx.currentTime, 0.05); return on; },
  get on() { return on; },
  get state() { return ctx ? ctx.state : "none"; },
  names: () => Object.keys(LIB),
};
document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden && !Sound.inXR) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
