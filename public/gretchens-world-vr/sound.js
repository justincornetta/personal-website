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
  whistle() { tone({ f: 500, f2: 1900, dur: 0.7, vol: 0.06, a: 0.05 }); },
};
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
const GAIN = { step: 2.2, squeak: 1.8, crumble: 2.4, build: 2, flame: 1.7, peel: 2.4, slosh: 2, squirt: 2, clink: 2, beepboop: 1.9, fuse: 1.7, giggle: 2, hush: 1.8, throw: 2.6, splat: 1.7, land: 2.6, crackle: 2, whistle: 1.6, burst: 1.7, bell3: 0.75, ding: 0.55, boom: 0.85 };
function at(p, fn, secs = 4, gain = 1) {
  if (!ctx || !on || ctx.state !== "running") return;
  const n = p ? panner(p) : master, v = ctx.createGain();
  v.gain.value = gain; v.connect(n);
  out = v;
  try { fn(); } finally { out = master; }
  setTimeout(() => { v.disconnect(); if (p) n.disconnect(); }, secs * 1000);
}

// "We Wish You a Merry Christmas" and the "Jingle Bells" chorus (traditional tunes)
const WISH = [[74, 1], [79, 1], [79, 0.5], [81, 0.5], [79, 0.5], [78, 0.5], [76, 1], [76, 1], [76, 1], [81, 1], [81, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [78, 1], [74, 1], [74, 1], [83, 1], [83, 0.5], [84, 0.5], [83, 0.5], [81, 0.5], [79, 1], [76, 1], [74, 0.5], [74, 0.5], [76, 1], [81, 1], [78, 1], [79, 3]];
const WISH_BASS = [55, 60, 57, 62, 59, 60, 62, 55];
const JB = [[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2], [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1], [77, 1], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4]];
const JB_BASS = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48];
let tune = "wish", nextAt = 0, music = null, started = false;
function verse() {
  if (!started || !ctx) return;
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

let fireAt = null;
export const Sound = {
  // Call from a tap or a trigger pull: browsers only allow sound after one.
  unlock() { init(); if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); },
  start(treePos, firePos) {
    init();
    if (!ctx || started) return;
    started = true;
    music = panner(treePos, 4.5, 0.75);
    nextAt = ctx.currentTime + 0.6;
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
  },
  crackle(dist) { if (fireAt && dist < 6 && Math.random() < 0.3) at(fireAt, LIB.crackle, 1, GAIN.crackle); },
  play(name, p) { if (LIB[name]) at(p, LIB[name], name === "bell3" ? 7 : 4, GAIN[name] || 1); },
  talk(pitch, n, p) { at(p, () => talk(pitch, n), 3); },
  tune(name) { tune = name; if (ctx) { if (music) { const m = music; m.disconnect(); music = panner({ x: m.positionX ? m.positionX.value : 0, y: 2.5, z: m.positionZ ? m.positionZ.value : 0 }, name === "jingle" ? 9 : 4.5, 0.6); } nextAt = ctx.currentTime + 0.3; } },
  listen(pos, fwd, up) {
    if (!ctx) return;
    const l = ctx.listener;
    if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z; l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; }
    else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
  },
  toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? VOL : 0, ctx.currentTime, 0.05); return on; },
  get on() { return on; },
  get state() { return ctx ? ctx.state : "none"; },
  names: () => Object.keys(LIB),
};
document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden && !Sound.inXR) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
