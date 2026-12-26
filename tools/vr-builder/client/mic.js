// The microphone. It has to be turned on before you go into VR, because the
// headset can't show its question in there. Nothing leaves this page unless
// you hold the button: until then the last third of a second is kept, so your
// first word isn't cut off, and thrown away again.
const RATE = 16000, LEAD = 0.35, TAIL = 0.18, MOST = 45;
export const mic = {
  on: false, level: 0, ctx: null, parts: [], held: 0, open: false, last: null,
  async allowed() { try { return (await navigator.permissions.query({ name: "microphone" })).state === "granted"; } catch { return false; } },
  // (Echo cancelling would turn the game's sound into a phone call. The game is
  // silent while you talk anyway.)
  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    this.ctx = new AudioContext({ sampleRate: RATE });
    await this.ctx.audioWorklet.addModule("/builder/tap.js");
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
    const max = RATE * (this.open ? MOST : LEAD);
    while (!this.open && this.held > max) this.held -= this.parts.shift().length;
    if (this.open && this.held > max) this.held -= this.parts.pop().length;
    if (this.last && (this.last.left -= f.length) <= 0) this.last.done();
  },
  begin() { this.wake(); this.open = true; },
  cancel() { this.open = false; },
  // The recording as a 16 kHz WAV file in base64, or null if there's nothing in
  // it. It listens on for a moment, because people let go of the button early.
  async end() {
    await new Promise((done) => { this.last = { left: RATE * TAIL, done }; setTimeout(done, 500); });
    this.last = null; this.open = false;
    const n = this.held, wav = new DataView(new ArrayBuffer(44 + n * 2));
    [0x52494646, 0, 0x57415645, 0x666d7420].forEach((v, i) => wav.setUint32(i * 4, v)); wav.setUint32(4, 36 + n * 2, true); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, RATE, true); wav.setUint32(28, RATE * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); wav.setUint32(36, 0x64617461); wav.setUint32(40, n * 2, true);
    let at = 44, loud = 0;
    for (const p of this.parts) for (const q of p) { const v = Math.max(-1, Math.min(1, q)); loud = Math.max(loud, Math.abs(v)); wav.setInt16(at, v * 32767, true); at += 2; }
    this.parts = []; this.held = 0;
    return loud < 0.004 ? null : base64(new Blob([wav.buffer]));
  },
};
export const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); });
