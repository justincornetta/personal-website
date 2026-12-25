// Sounds for the boxing: gloves, bell, crowd, and each boxer's own noises.
// Made with the same tones and noise as the rest of the village.
import { Sound } from "./sound.js";

let done = false, bed = null;
export function ringSounds() {
  if (done) return; done = true;
  Sound.extend(({ tone, noise, bell, hz, R }) => {
    tones = { tone, noise, hz };
    // many throats at once: noise pushed through the shape of an open mouth
    const voices = (t, dur, f1, f2, vol, a = 0.12, bend = 1) => { for (const [f, k, q] of [[f1, 1, 5], [f2, 0.55, 6], [2700, 0.16, 3]]) noise({ t, dur, f, f2: f * bend, q, vol: vol * k, a }); for (let i = 0; i < 5; i++) { const p = R(170, 420); tone({ f: p, f2: p * bend * R(0.94, 1.08), t: t + R(0, 0.12), dur: dur * R(0.6, 0.95), type: "sawtooth", vol: vol * 0.05, a, lp: f2, vib: R(4, 7), vibDepth: 0.02 }); } };
    const claps = (t, n, span, vol) => { for (let i = 0; i < n; i++) noise({ t: t + R(0, span), dur: 0.025, f: R(900, 2100), q: 1.2, vol: vol * R(0.4, 1), a: 0.001 }); };
    return {
      // yours
      jab() { noise({ dur: 0.07, filter: "lowpass", f: 1700, vol: 0.75, a: 0.001 }); tone({ f: 190, f2: 80, dur: 0.09, vol: 0.5, a: 0.001 }); noise({ dur: 0.03, filter: "highpass", f: 2600, vol: 0.2, a: 0.001 }); },
      smack() { noise({ dur: 0.11, filter: "lowpass", f: 2200, f2: 500, vol: 1, a: 0.001 }); tone({ f: 150, f2: 46, dur: 0.18, vol: 0.95, a: 0.001 }); noise({ dur: 0.04, filter: "highpass", f: 2200, vol: 0.4, a: 0.001 }); noise({ t: 0.02, dur: 0.2, f: 480, f2: 200, q: 1, vol: 0.3 }); },
      gut() { tone({ f: 120, f2: 48, dur: 0.2, vol: 0.95, a: 0.001 }); noise({ dur: 0.1, filter: "lowpass", f: 700, vol: 0.8, a: 0.001 }); noise({ t: 0.05, dur: 0.18, f: 900, f2: 420, q: 2, vol: 0.16, a: 0.02 }); },
      guard() { noise({ dur: 0.06, filter: "lowpass", f: 850, vol: 0.7, a: 0.001 }); tone({ f: 115, f2: 78, dur: 0.07, vol: 0.4 }); },
      whoosh() { noise({ dur: 0.2, f: 380, f2: 1500, q: 1.6, vol: 0.34, a: 0.04 }); },
      load() { noise({ dur: 0.16, f: 900, f2: 500, q: 2, vol: 0.12, a: 0.04 }); tone({ f: 220, f2: 330, dur: 0.12, type: "triangle", vol: 0.07, a: 0.03 }); },
      shove() { noise({ dur: 0.16, filter: "lowpass", f: 700, vol: 0.5, a: 0.02 }); },
      dizzy() { for (let i = 0; i < 6; i++) tone({ f: 1250 + (i % 2) * 320, f2: 1450 - (i % 2) * 200, t: i * 0.11, dur: 0.12, vol: 0.09, a: 0.01 }); },
      fall() { tone({ f: 92, f2: 34, dur: 0.5, vol: 1, a: 0.002 }); noise({ dur: 0.3, filter: "lowpass", f: 900, f2: 160, vol: 0.9, a: 0.002 }); noise({ t: 0.12, dur: 0.2, filter: "lowpass", f: 500, vol: 0.4 }); },
      // the room
      gong() { [0, 0.34, 0.68].forEach((t) => bell(784, t, 0.34)); },
      gong1() { bell(784, 0, 0.4); },
      clapper() { [0, 0.16].forEach((t) => { noise({ t, dur: 0.03, f: 1700, q: 2.5, vol: 0.8, a: 0.001 }); tone({ f: 980, f2: 760, t, dur: 0.05, type: "triangle", vol: 0.25, a: 0.001 }); }); },
      cheer() { voices(0, 1.9, 760, 1250, 0.9, 0.16, 1.1); claps(0.1, 26, 1.7, 0.16); [0.3, 0.75].forEach((t) => tone({ f: R(1500, 1900), f2: R(2300, 2700), t: t + R(0, 0.2), dur: 0.3, vol: 0.035, a: 0.04 })); },
      ooh() { voices(0, 1.05, 430, 820, 0.95, 0.14, 0.84); },
      gasp() { noise({ dur: 0.4, f: 1100, f2: 2300, q: 1.4, vol: 0.4, a: 0.16 }); voices(0.05, 0.5, 620, 1150, 0.3, 0.1, 1.16); },
      ovation() { voices(0, 4.4, 780, 1300, 1, 0.3, 1.06); voices(1.2, 3, 700, 1200, 0.7, 0.4, 1.1); claps(0.1, 90, 4, 0.17); for (let i = 0; i < 5; i++) tone({ f: R(1500, 1900), f2: R(2300, 2800), t: 0.4 + R(0, 3), dur: 0.32, vol: 0.035, a: 0.04 }); },
      stomp() { [0, 0.42].forEach((t) => { tone({ f: 74, f2: 42, t, dur: 0.16, vol: 0.7, a: 0.004 }); noise({ t, dur: 0.12, filter: "lowpass", f: 420, vol: 0.6 }); }); claps(0.84, 24, 0.05, 0.3); },
      fanfare() { [[392, 0, 0.16], [523, 0.18, 0.16], [659, 0.36, 0.16], [784, 0.54, 0.5], [659, 1.06, 0.14], [784, 1.22, 0.9]].forEach(([f, t, d]) => { for (const k of [1, 1.004, 0.5]) tone({ f: f * k, t, dur: d, type: "sawtooth", vol: 0.12, a: 0.015, lp: 2600 }); }); tone({ f: 65, dur: 2, type: "triangle", vol: 0.3, a: 0.02 }); noise({ t: 0.54, dur: 0.7, filter: "highpass", f: 5000, vol: 0.12 }); noise({ t: 1.22, dur: 1, filter: "highpass", f: 5000, vol: 0.14 }); },
      sad() { [[392, 0], [370, 0.36], [349, 0.72], [330, 1.08]].forEach(([f, t], i) => tone({ f, f2: i === 3 ? 300 : f, t, dur: i === 3 ? 1.3 : 0.34, type: "sawtooth", vol: 0.16, a: 0.03, lp: 1100, vib: i === 3 ? 6 : 0, vibDepth: 0.025 })); },
      select() { tone({ f: 660, f2: 880, dur: 0.09, vol: 0.16, a: 0.004 }); },
      // theirs
      spike() { for (let i = 0; i < 4; i++) tone({ f: R(2200, 3400), f2: 1400, t: i * 0.02, dur: 0.07, type: "triangle", vol: 0.16, a: 0.001 }); noise({ dur: 0.08, filter: "highpass", f: 2800, vol: 0.35, a: 0.001 }); },
      bristle() { for (let i = 0; i < 9; i++) tone({ f: 700 + i * 170, t: i * 0.022, dur: 0.05, type: "square", vol: 0.05, a: 0.002, lp: 4000 }); },
      inhale() { noise({ dur: 0.95, f: 500, f2: 2400, q: 1.4, vol: 0.4, a: 0.5 }); },
      splashdown() { noise({ dur: 0.45, filter: "lowpass", f: 1800, f2: 260, vol: 0.7, a: 0.02 }); tone({ f: 260, f2: 60, dur: 0.35, vol: 0.4 }); },
      swim() { for (let i = 0; i < 4; i++) noise({ t: i * 0.42, dur: 0.4, f: 320, f2: 760, q: 1.6, vol: 0.34, a: 0.18 }); tone({ f: 62, f2: 88, dur: 1.7, type: "triangle", vol: 0.3, a: 0.3 }); },
      rumble() { tone({ f: 48, f2: 96, dur: 0.55, type: "triangle", vol: 0.8, a: 0.05 }); noise({ dur: 0.55, filter: "lowpass", f: 220, f2: 700, vol: 0.6, a: 0.1 }); },
      quake() { tone({ f: 90, f2: 26, dur: 0.8, vol: 1, a: 0.002 }); noise({ dur: 0.55, filter: "lowpass", f: 900, f2: 90, vol: 0.9, a: 0.002 }); },
      ...Object.fromEntries([392, 440, 523, 587, 784].map((f, i) => ["stop" + (i + 1), () => tone({ f, dur: 0.12, type: "square", vol: 0.11, a: 0.003, lp: 2600 })])),
    };
  }, { gain: { cheer: 1, ooh: 1.15, gasp: 1.1, ovation: 0.9, gong: 0.8, gong1: 0.8, whoosh: 1.5, load: 1.4, guard: 1.2, jab: 1, smack: 0.95, gut: 1, fanfare: 0.7, sad: 0.8, clapper: 0.8, inhale: 1.6, swim: 1.6, bristle: 1.8 }, close: ["jab", "smack", "gut", "cheer", "ooh", "gasp", "ovation", "gong", "gong1", "fanfare", "sad", "clapper", "select", "stomp"], minor: ["whoosh", "load", "shove"] });
}
// The murmur of a full house, louder as things heat up. level 0 to 1, or null for off.
export function murmur(level) {
  const k = Sound.kit && Sound.kit(); if (!k) return;
  if (level === null) { if (bed) { const b = bed; bed = null; b.g.gain.setTargetAtTime(0, k.ctx.currentTime, 0.2); setTimeout(() => { for (const s of b.s) s.stop(); b.g.disconnect(); }, 1200); } return; }
  if (!bed) {
    const g = k.ctx.createGain(); g.gain.value = 0; g.connect(k.master); const s = [];
    for (const [f, q, v, l] of [[420, 1.4, 0.5, 0.31], [900, 1.8, 0.28, 0.47], [1700, 1.6, 0.09, 0.73]]) {
      const n = k.ctx.createBufferSource(), b = k.ctx.createBiquadFilter(), e = k.ctx.createGain(), o = k.ctx.createOscillator(), d = k.ctx.createGain();
      n.buffer = k.noiseBuf; n.loop = true; n.playbackRate.value = 0.7 + l * 0.4; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; e.gain.value = v; o.frequency.value = l * 3; d.gain.value = v * 0.35;
      o.connect(d).connect(e.gain); n.connect(b).connect(e).connect(g); n.start(0, l); o.start(); s.push(n, o);
    }
    bed = { g, s };
  }
  bed.g.gain.setTargetAtTime(0.07 + level * 0.5, k.ctx.currentTime, 0.25);
}

// Locker-room music: a slow swagger of bass, organ and brushes, written for this.
let song = null, tones = null;
export function ringTune(name) {
  const k = Sound.kit && Sound.kit(); if (song && (!name || song.name !== name)) { clearInterval(song.id); const g = song.g; g.gain.setTargetAtTime(0, k ? k.ctx.currentTime : 0, 0.15); setTimeout(() => g.disconnect(), 900); song = null; }
  if (!name || !k || song) return;
  const g = k.ctx.createGain(); g.gain.value = 0.36; g.connect(k.master); song = { name, g, at: k.ctx.currentTime + 0.1, bar: 0 };
  const BASS = [[45, 45, 52, 50], [41, 41, 48, 45], [43, 43, 50, 47], [40, 40, 44, 47]], CH = [[57, 60, 64], [57, 60, 65], [55, 59, 62], [56, 59, 64]], LEAD = [[76, 0], [79, 1.5], [76, 2.5], [74, 3], [72, 4], [69, 5.5], [74, 8], [77, 9.5], [74, 10.5], [71, 11], [68, 12], [71, 13], [76, 14]];
  const q = name === "win" ? 0.36 : 0.46;
  const play = () => {
    if (!song || k.ctx.state !== "running") return; if (song.at < k.ctx.currentTime) song.at = k.ctx.currentTime + 0.05;
    while (song.at - k.ctx.currentTime < 0.8) {
      const b = song.bar % 4, t = song.at - k.ctx.currentTime, sw = q * 0.16;
      BASS[b].forEach((m, i) => { tones.tone({ f: tones.hz(m), t: t + i * q, dur: q * 0.9, type: "triangle", vol: 0.5, a: 0.01, dest: g }); tones.noise({ t: t + i * q, dur: 0.05, filter: "highpass", f: 5200, vol: i % 2 ? 0.14 : 0.06, dest: g }); tones.noise({ t: t + (i + 0.5) * q + sw, dur: 0.03, filter: "highpass", f: 6500, vol: 0.05, dest: g }); });
      for (const at of [1, 2.5]) for (const m of CH[b]) tones.tone({ f: tones.hz(m), t: t + at * q + (at % 1 ? sw : 0), dur: q * 0.4, type: "square", vol: 0.055, a: 0.01, lp: 1500, dest: g });
      tones.tone({ f: 105, f2: 42, t, dur: 0.16, vol: 0.5, a: 0.002, dest: g }); tones.tone({ f: 105, f2: 42, t: t + 2.5 * q + sw, dur: 0.14, vol: 0.36, a: 0.002, dest: g });
      if ((song.bar >> 2) % 2) for (const [m, at] of LEAD) if ((at / 4 | 0) === b) tones.tone({ f: tones.hz(m), t: t + (at % 4) * q + (at % 1 ? sw : 0), dur: q * 1.1, type: "sawtooth", vol: 0.075, a: 0.03, lp: 1700, vib: 5, vibDepth: 0.008, dest: g });
      song.at += 4 * q; song.bar++;
    }
  };
  song.id = setInterval(play, 180); play();
}
