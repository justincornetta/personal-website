// Loose things: particles, speech bubbles, signs, soft shadows, and characters
// that fall to pieces and pull themselves back together.
import * as THREE from "three";
import { cubeGeo, voxMat } from "./voxel.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const setTint = (arr, i, c, glow) => { arr[i * 4] = (c >> 16) & 255; arr[i * 4 + 1] = (c >> 8) & 255; arr[i * 4 + 2] = c & 255; arr[i * 4 + 3] = glow ? 170 : 0; };
// How much of a loose bit to show: it shrinks away as it comes up to your eyes.
// In a headset, a cube on the end of your nose hurts to look at.
export const shy = (eye, p, near, full) => Math.min(1, Math.max(0, (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - near) / (full - near)));
function tinted(n) {
  const geo = cubeGeo(1);
  geo.setAttribute("itint", new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true));
  const m = new THREE.InstancedMesh(geo, voxMat(true), n);
  m.frustumCulled = false;
  m.count = 0;
  return m;
}

export class Particles {
  constructor(scene, eye, n = 800) {
    this.m = tinted(n); this.n = n; this.live = []; this.eye = eye;
    scene.add(this.m);
  }
  add(p) { if (this.live.length < this.n) this.live.push({ vx: 0, vy: 0, vz: 0, s: 0.04, life: 1, t: 0, g: -6, drag: 0.6, c: 0xffffff, glow: false, floor: true, ...p }); }
  burst(x, y, z, n, o = {}) {
    const { speed = 2, up = 1, colors = [0xffffff], size = 0.045, ...rest } = o;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), e = rnd(-1, 1), q = Math.sqrt(1 - e * e), v = speed * rnd(0.35, 1);
      this.add({ x, y, z, vx: Math.cos(a) * q * v, vy: e * v + up, vz: Math.sin(a) * q * v, s: size * rnd(0.6, 1.3), life: rnd(0.7, 1.3) * (o.life || 1), c: colors[(Math.random() * colors.length) | 0], ...rest, ...(o.life ? { life: o.life * rnd(0.7, 1.25) } : {}) });
    }
  }
  update(dt) {
    const L = this.live, M = this.m.instanceMatrix.array, C = this.m.geometry.attributes.itint;
    let k = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor && p.y < p.s / 2) { p.y = p.s / 2; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const s = p.s * Math.min(1, (1 - p.t / p.life) * 3) * shy(this.eye, p, 0.25, 0.55), o = k * 16;
      M.fill(0, o, o + 16);
      M[o] = M[o + 5] = M[o + 10] = s; M[o + 12] = p.x; M[o + 13] = p.y; M[o + 14] = p.z; M[o + 15] = 1;
      setTint(C.array, k, p.c, p.glow);
      L[k++] = p;
    }
    L.length = k;
    this.m.count = k;
    this.m.visible = k > 0;
    this.m.instanceMatrix.needsUpdate = true;
    C.needsUpdate = true;
  }
}

// A model in pieces. blow() scatters them, then mend() flies them home.
export class Pieces {
  constructor(parent, model, k = 2) {
    this.c = model.v.chunks(k, model.s);
    this.size = model.s * k * 1.02;
    this.m = tinted(this.c.length);
    this.m.visible = false;
    this.c.forEach((q, i) => { setTint(this.m.geometry.attributes.itint.array, i, q.c & 0xffffff, q.c > 0xffffff); });
    parent.add(this.m);
  }
  blow(force = 2.2) {
    for (const q of this.c) { q.px = q.x; q.py = q.y; q.pz = q.z; const r = Math.hypot(q.x, q.z) + 0.05; q.vx = (q.x / r) * rnd(0.2, 1) * force + rnd(-0.4, 0.4); q.vz = (q.z / r) * rnd(0.2, 1) * force + rnd(-0.4, 0.4); q.vy = rnd(0.6, 2.4) * (force / 2); }
    this.m.count = this.c.length; this.m.visible = true; this.mode = "fall"; this.draw();
  }
  mend(secs = 1.3) { for (const q of this.c) { q.ax = q.px; q.ay = q.py; q.az = q.pz; q.d = (q.y / 1.4) * 0.45 + rnd(0, 0.12); } this.mode = "mend"; this.k = 0; this.secs = secs; }
  hide() { this.m.visible = false; this.mode = null; }
  draw() {
    const M = this.m.instanceMatrix.array, s = this.size;
    this.c.forEach((q, i) => { const o = i * 16; M.fill(0, o, o + 16); M[o] = M[o + 5] = M[o + 10] = s; M[o + 12] = q.px; M[o + 13] = q.py; M[o + 14] = q.pz; M[o + 15] = 1; });
    this.m.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    if (!this.mode) return;
    if (this.mode === "fall") for (const q of this.c) {
      q.vy -= 9 * dt; q.px += q.vx * dt; q.py += q.vy * dt; q.pz += q.vz * dt;
      if (q.py < this.size / 2) { q.py = this.size / 2; q.vy *= -0.35; q.vx *= 0.55; q.vz *= 0.55; }
    } else {
      this.k = Math.min(1, this.k + dt / this.secs);
      for (const q of this.c) { let t = Math.max(0, Math.min(1, (this.k - q.d) / (1 - q.d - 0.02))); t = t * t * (3 - 2 * t); q.px = q.ax + (q.x - q.ax) * t; q.pz = q.az + (q.z - q.az) * t; q.py = q.ay + (q.y - q.ay) * t + Math.sin(t * Math.PI) * 0.35; }
    }
    this.draw();
  }
}

// One soft round shadow under everything that moves
export class Shadows {
  constructor(scene, n = 90) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    r.addColorStop(0, "rgba(22,34,74,.62)"); r.addColorStop(0.6, "rgba(22,34,74,.36)"); r.addColorStop(1, "rgba(22,34,74,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
    this.m.frustumCulled = false; this.m.renderOrder = 7; this.i = 0; this.n = n;
    scene.add(this.m);
  }
  begin() { this.i = 0; }
  put(x, z, r, y = 0) {
    if (this.i >= this.n) return;
    const M = this.m.instanceMatrix.array, o = this.i++ * 16, s = r * 2.5 * Math.max(0.25, 1 - y * 0.35);
    M.fill(0, o, o + 16); M[o] = M[o + 10] = s; M[o + 5] = 1; M[o + 12] = x; M[o + 13] = 0.012 + this.i * 0.00008; M[o + 14] = z; M[o + 15] = 1;
  }
  end() { this.m.count = this.i; this.m.instanceMatrix.needsUpdate = true; }
}

function wrap(g, text, max) {
  const lines = [""];
  for (const w of text.split(" ")) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + " " + w : w; if (g.measureText(t).width > max && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
  return lines;
}
function canvasPlane(w, h, mPerPx) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * mPerPx, h * mPerPx), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  return { c, g: c.getContext("2d"), tex, m };
}

export class Bubbles {
  constructor(scene, n = 7) {
    this.list = [];
    for (let i = 0; i < n; i++) { const b = canvasPlane(640, 320, 0.0021); b.m.geometry.translate(0, 0.336, 0); b.m.renderOrder = 20; b.m.visible = false; b.t = 0; b.owner = null; scene.add(b.m); this.list.push(b); }
  }
  say(owner, text, secs = 2.6, sub = "") {
    let b = this.list.find((q) => q.owner === owner) || this.list.find((q) => !q.owner);
    if (!b) b = this.list.reduce((a, q) => (q.t < a.t ? q : a));
    b.owner = owner; b.t = secs; b.age = 0;
    const { g, c } = b;
    g.clearRect(0, 0, c.width, c.height);
    g.font = "38px Monocraft, monospace"; g.textBaseline = "middle"; g.textAlign = "center";
    const lines = wrap(g, text, 560), sw = sub ? 40 : 0;
    let w = Math.max(...lines.map((l) => g.measureText(l).width)) + 56;
    if (sub) { g.font = "26px Monocraft, monospace"; w = Math.max(w, g.measureText(sub).width + 56); g.font = "38px Monocraft, monospace"; }
    const h = lines.length * 48 + 34 + sw, x = (c.width - w) / 2, y = c.height - 30 - h;
    g.fillStyle = "#1a1a1a"; g.fillRect(x - 6, y - 6, w + 12, h + 12);
    g.beginPath(); g.moveTo(292, y + h + 2); g.lineTo(320, c.height - 2); g.lineTo(348, y + h + 2); g.fill();
    g.fillStyle = "#fff"; g.fillRect(x, y, w, h);
    g.beginPath(); g.moveTo(301, y + h - 1); g.lineTo(320, c.height - 12); g.lineTo(339, y + h - 1); g.fill();
    g.fillStyle = "#1a1a1a"; lines.forEach((l, i) => g.fillText(l, 320, y + 17 + 25 + i * 48));
    if (sub) { g.font = "26px Monocraft, monospace"; g.fillStyle = "#c02631"; g.fillText(sub, 320, y + h - 30); }
    b.tex.needsUpdate = true;
  }
  clear(owner) { for (const b of this.list) if (b.owner === owner) b.t = 0; }
  update(dt, head) {
    for (const b of this.list) {
      if (!b.owner) continue;
      b.t -= dt; b.age += dt;
      if (b.t <= 0) { b.owner = null; b.m.visible = false; continue; }
      const p = b.owner.top(); b.m.visible = true; b.m.position.copy(p);
      const d = Math.hypot(p.x - head.x, p.y - head.y, p.z - head.z), pop = Math.min(1, b.age / 0.16);
      b.m.scale.setScalar(Math.max(0.55, Math.min(3, d / 2.7)) * (0.6 + 0.4 * pop));
      b.m.lookAt(head.x, p.y + (head.y - p.y) * 0.5, head.z);
      b.m.material.opacity = Math.min(1, b.t * 4);
    }
  }
}

// A painted wooden sign. draw(g, w, h) paints it; call again to update.
export class Sign {
  constructor(scene, x, z, a, w, h, mPerPx, lift, draw) {
    this.p = canvasPlane(w, h, mPerPx); this.draw = draw; this.w = w; this.h = h;
    this.p.m.position.set(x, lift, z); this.p.m.rotation.y = a; this.p.m.renderOrder = 4;
    this.p.m.material.transparent = false; this.p.m.material.depthWrite = true;
    scene.add(this.p.m);
    this.paint();
  }
  paint() { this.draw(this.p.g, this.w, this.h); this.p.tex.needsUpdate = true; }
  tone(n) { this.p.m.material.color.setScalar(1 - n * 0.32); }
}
// A board of buttons that hangs in the air: point at one and pull the trigger.
// buttons: [{ id, text, x, y, w, h, col }], in canvas pixels.
export class Board {
  constructor(scene, w, h, mPerPx, buttons, title = "") {
    Object.assign(this, { p: canvasPlane(w, h, mPerPx), w, h, k: mPerPx, buttons, title, hot: null, shown: undefined, dist: 0 });
    this.m = this.p.m; this.m.material.depthTest = false; this.m.renderOrder = 40; this.m.visible = false;
    scene.add(this.m);
    this.paint();
  }
  // In front of you, `far` metres off and `up` from your eyes
  hang(head, gaze, far, up) {
    const f = Math.hypot(gaze.x, gaze.z) || 1, m = this.m;
    m.position.set(head.x + (gaze.x / f) * far, head.y + up, head.z + (gaze.z / f) * far);
    m.lookAt(head.x, m.position.y, head.z); m.visible = true; m.updateMatrixWorld(true);
    this.clear(); this.paint();
  }
  hide() { this.m.visible = false; }
  clear() { this.hot = null; }
  // The button this ray points at, if any; it lights up at the next paint()
  aim(o, d) {
    if (!this.m.visible) return null;
    const a = this.m.worldToLocal(o.clone()), b = this.m.worldToLocal(o.clone().add(d)).sub(a), t = -a.z / (b.z || 1e-6);
    if (t < 0) return null;
    const x = (a.x + b.x * t) / this.k + this.w / 2, y = this.h / 2 - (a.y + b.y * t) / this.k, q = this.buttons.find((e) => x > e.x && x < e.x + e.w && y > e.y && y < e.y + e.h) || null;
    this.dist = t;
    if (q) this.hot = q;
    return q;
  }
  paint() {
    if (this.hot === this.shown) return;
    this.shown = this.hot;
    const { g, tex } = this.p, { w, h } = this;
    g.clearRect(0, 0, w, h); g.fillStyle = "rgba(16,19,25,.95)"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#f5c542"; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.textAlign = "center"; g.textBaseline = "middle";
    if (this.title) { g.fillStyle = "#fff"; g.font = "700 104px 'Mountains of Christmas', serif"; g.fillText(this.title, w / 2, 122); }
    for (const b of this.buttons) {
      g.fillStyle = b === this.hot ? "#f5c542" : "#000"; g.fillRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16);
      g.fillStyle = b.col; g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = "#fff"; g.font = "50px Monocraft, monospace"; g.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2 + 2);
    }
    tex.needsUpdate = true;
  }
}
export { canvasPlane };
