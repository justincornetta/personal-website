// The microphone. It has to be turned on before you go into VR, because the
// headset can't show its question in there. Nothing leaves this page unless
// you hold the button: until then the last third of a second is kept, so your
// first word isn't cut off, and thrown away again.
import { RealAudio } from "./stage.js";

const RATE = 16000, LEAD = 0.35, MOST = 45;
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor { process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } });`;
export const mic = {
  on: false, level: 0, ctx: null, parts: [], held: 0, open: false,
  async allowed() { try { return (await navigator.permissions.query({ name: "microphone" })).state === "granted"; } catch { return false; } },
  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    this.ctx = new RealAudio({ sampleRate: RATE });
    const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const tap = new AudioWorkletNode(this.ctx, "tap", { numberOfOutputs: 0 });
    tap.port.onmessage = (e) => this.take(e.data);
    this.ctx.createMediaStreamSource(stream).connect(tap);
    stream.getAudioTracks()[0].addEventListener("ended", () => (this.on = false));
    this.wake(); this.on = true;
  },
  wake() { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); },
  take(f) {
    let s = 0;
    for (const v of f) s += v * v;
    this.level = Math.max(Math.sqrt(s / f.length), this.level * 0.9);
    this.parts.push(f); this.held += f.length;
    const max = this.ctx.sampleRate * (this.open ? MOST : LEAD);
    while (!this.open && this.held > max) this.held -= this.parts.shift().length;
    if (this.open && this.held > max) this.held -= this.parts.pop().length;
  },
  begin() { this.open = true; },
  cancel() { this.open = false; },
  // The recording so far as a 16 kHz WAV file in base64, or null if it's silent
  end() {
    this.open = false;
    const from = this.ctx.sampleRate, n = Math.floor((this.held * RATE) / from), all = new Float32Array(this.held), wav = new DataView(new ArrayBuffer(44 + n * 2));
    let at = 0, loud = 0;
    for (const p of this.parts) { all.set(p, at); at += p.length; }
    this.parts = []; this.held = 0;
    [0x52494646, 0, 0x57415645, 0x666d7420].forEach((v, i) => wav.setUint32(i * 4, v)); wav.setUint32(4, 36 + n * 2, true); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, RATE, true); wav.setUint32(28, RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); wav.setUint32(36, 0x64617461); wav.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, all[Math.floor((i * from) / RATE)])); loud = Math.max(loud, Math.abs(v)); wav.setInt16(44 + i * 2, v * 32767, true); }
    if (loud < 0.004) return null;
    const b = new Uint8Array(wav.buffer); let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s);
  },
};
