// Sound: the narrator in your ears, everyone else speaking from where they stand, music, effects and a little room echo.
import * as THREE from "three";

const V3 = THREE.Vector3, tmp = new V3();
export const Sound = {
  ctx: null, buf: {}, sfx: null, beds: {}, loops: {}, live: [], music: null, air: null,
  start() { // must be called from a tap or a trigger pull
    if (this.ctx) { this.ctx.resume(); return; }
    if (navigator.audioSession) navigator.audioSession.type = "playback"; // on an iPhone: a film, so it plays even when the ringer is off
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()); this.out = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.2; const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09; const trim = c.createGain(); trim.gain.value = 0.86; this.out.connect(comp).connect(trim).connect(lim).connect(c.destination);
    this.voice = c.createGain(); this.fx = c.createGain(); this.mus = c.createGain(); this.place = c.createGain(); this.voice.gain.value = 1.25; this.fx.gain.value = 1.4; this.mus.gain.value = 1.1; this.duck = c.createGain(); this.back = c.createGain(); this.voice.connect(this.out); this.mus.connect(this.duck).connect(this.out); for (const g of [this.fx, this.place]) g.connect(this.back); this.back.connect(this.out);
    this.room = c.createConvolver(); this.wet = c.createGain(); this.wet.gain.value = 0.16; this.room.connect(this.wet).connect(this.out); this.setRoom(0.5);
    c.resume();
  },
  setRoom(sec, wet = 0.16) { if (!this.ctx) return; const n = Math.max(1, (this.ctx.sampleRate * sec) | 0), b = this.ctx.createBuffer(2, n, this.ctx.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const x = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); l += (x - l) * (0.55 - 0.35 * (i / n)); d[i] = l; } } this.room.buffer = b; this.wet.gain.value = wet; },
  async load(name, url) { if (this.buf[name]) return this.buf[name]; const a = await (await fetch(url)).arrayBuffer(); const c = this.ctx || (this.off ||= new OfflineAudioContext(2, 44100, 44100)); return (this.buf[name] = await c.decodeAudioData(a)); },
  listener(cam) { if (!this.ctx) return; const L = this.ctx.listener, p = cam.getWorldPosition(new V3()), f = cam.getWorldDirection(new V3()), u = new V3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); if (L.positionX) { const s = (a, v) => (a.value = v); s(L.positionX, p.x); s(L.positionY, p.y); s(L.positionZ, p.z); s(L.forwardX, f.x); s(L.forwardY, f.y); s(L.forwardZ, f.z); s(L.upX, u.x); s(L.upY, u.y); s(L.upZ, u.z); } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); } },
  /** play part of a buffer. at: audio-clock time, from: a place, an object with .head, or a function of nothing */
  shot(b, { at = 0, off = 0, dur, from, vol = 1, rate = 1, bus = this.fx, wet = 0.5, loop = false, near = 1.6, tag } = {}) {
    const c = this.ctx; if (!c || !b) return null; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = c.createGain(); g.gain.value = vol; s.connect(g); let node = g; const it = { s, g, from, tag };
    if (from) { const p = (it.p = c.createPanner()); p.panningModel = "HRTF"; p.distanceModel = "inverse"; p.refDistance = near; p.rolloffFactor = 0.75; g.connect(p); node = p; this.where(it); const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.room); }
    node.connect(bus); const t = Math.max(at, c.currentTime), late = Math.max(0, c.currentTime - at) * (at ? 1 : 0); if (loop) { s.loop = true; if (dur) { s.loopStart = off; s.loopEnd = off + dur; } s.start(t, off); } else { const D = dur ?? b.duration - off; if (late * rate >= D) return null; s.start(t, off + late * rate, D - late * rate); }
    s.onended = () => { const i = this.live.indexOf(it); if (i >= 0) this.live.splice(i, 1); }; this.live.push(it); return it;
  },
  where(it) { let f = it.from; if (typeof f === "function") f = f(); if (!f) return; if (f.head) tmp.copy(f.head); else if (f.isVector3) tmp.copy(f); else if (f.isObject3D) f.getWorldPosition(tmp); else tmp.set(f[0], f[1], f[2]); const p = it.p; if (p.positionX) { p.positionX.value = tmp.x; p.positionY.value = tmp.y; p.positionZ.value = tmp.z; } else p.setPosition(tmp.x, tmp.y, tmp.z); },
  tick(cam) { if (!this.ctx) return; this.listener(cam); for (const i of this.live) if (i.p) this.where(i); },
  /** one effect by name, now or at a moment on the audio clock */
  play(name, from, vol = 1, o = {}) { const e = this.sfx?.[name]; if (!e || !this.buf.sfx) return null; return this.shot(this.buf.sfx, { off: e[0], dur: e[1], from, vol: vol * (e[2] ?? 1), ...o }); },
  tune(name, { vol = 1, fade = 1.2, at = 0 } = {}) { const c = this.ctx; if (!c) return; const t = Math.max(at, c.currentTime); if (this.music) { const m = this.music; m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(m.g.gain.value, t); m.g.gain.linearRampToValueAtTime(0, t + fade); try { m.s.stop(t + fade + 0.05); } catch {} this.music = null; } const b = name && this.buf[name]; if (!b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; const lp = this.loops[name]; if (lp) { s.loop = true; s.loopStart = lp[0]; s.loopEnd = lp[1]; } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.5, fade)); s.connect(g).connect(this.mus); s.start(t, lp ? lp[0] : 0); this.music = { s, g, name }; },
  /** the air of a place: fire, wind, computers, a crowd far off */
  bed(name) { const c = this.ctx, e = this.beds[name], b = this.buf.amb; if (this.air?.name === name) return; if (this.air) { const a = this.air; a.g.gain.setTargetAtTime(0, c.currentTime, 0.25); try { a.s.stop(c.currentTime + 1.5); } catch {} this.air = null; } if (!c || !e || !b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = e[0]; s.loopEnd = e[0] + e[1]; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(e[2] ?? 0.3, c.currentTime + 1.2); s.connect(g).connect(this.place); s.start(c.currentTime, e[0]); this.air = { s, g, name }; },
  /** music and effects step back for a line, and come forward again */
  duckTo(mus, fx, sec = 0.25) { if (!this.ctx) return; const t = this.ctx.currentTime; this.duck.gain.setTargetAtTime(mus, t, sec); this.back.gain.setTargetAtTime(fx, t, sec); },
  hush() { for (const i of [...this.live]) { try { i.s.stop(); } catch {} } this.live.length = 0; },
  pause(on) { this.ctx?.[on ? "suspend" : "resume"](); },
};
