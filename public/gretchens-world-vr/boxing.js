// Boxing mode: step into the cage against anyone in town, or watch two of them
// go at it. Runs the fight card, your gloves, the rounds, Cornbot and the end.
import * as THREE from "three";
import { U, voxMat } from "./voxel.js";
import * as M from "./models.js";
import { canvasPlane, Shadows } from "./fx.js";
import { Sound } from "./sound.js";
import { Cage, CX, CZ, FLOOR, WALL, fence, glove } from "./cage.js";
import { Boxer, CARD, TUNE } from "./boxers.js";
import { ringSounds, ringTune, murmur } from "./ringsound.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FLATQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.15); // lying back on the cuff, tipped to your eyes
const CONFETTI = [0xe0313a, 0xf5c542, 0x3cb043, 0x5ad1ff, 0xff8bd0, 0xffffff];
export const RULES = { rounds: 3, secs: 120, rest: 14, mend: 10, knock: 2 }; // knock: how many times you may be floored and get back up

/* ---------------------------------------------------------------- you */
class You {
  constructor(ring) {
    Object.assign(this, { ring, name: "You", ai: false, max: 100, r: 0.095, body: 0.5 });
    this.hands = [0, 1].map((i) => { const g = glove(0xe0313a, i === 1), mesh = new THREE.Mesh(g.v.mesh({ s: g.s, oy: 6.5, oz: 9 }), voxMat()); mesh.visible = false; ring.scene.add(mesh); return { i, side: i ? -1 : 1, mesh, p: V(), was: V(), v: V(), hist: [], ready: true, thrown: false, wait: 0, k: 1, punch: null, seen: false }; });
    this.reset();
  }
  reset() { Object.assign(this, { hp: this.max, puff: 1, down: false, ups: 0, daze: 0, grace: 0, pumps: 0, stats: { thrown: 0, landed: 0, blocked: 0, best: 0 } }); }
  show(on) { for (const h of this.hands) h.mesh.visible = on && (h.seen || !this.ring.vr); }
  get x() { return this.ring.g.head.x; } get z() { return this.ring.g.head.z; }
  get open() { return false; }
  zone(z) { const h = this.ring.g.head; return z === "body" ? V(h.x, h.y - this.body, h.z) : V(h.x, h.y - 0.03, h.z); }
  sightline() { const z = this.ring.g.gaze; return { a: Math.atan2(z.x, z.z) }; }
  covers(zone) { const c = this.zone(zone); return this.hands.some((h) => h.mesh.visible && h.p.distanceTo(c) < 0.42 && (zone !== "head" || h.p.y > c.y - 0.24)); }
  touch(p, r, kind, breaks) {
    if (this.down) return null;
    const hd = this.zone("head"), bd = this.zone("body"), dh = p.distanceTo(hd), inHead = dh < 0.15 + r, inBody = Math.hypot(p.x - bd.x, p.z - bd.z) < 0.19 + r && Math.abs(p.y - bd.y) < 0.3 + r * 0.5;
    if (!breaks) for (const h of this.hands) if (h.mesh.visible && h.p.distanceTo(p) < r + 0.125) return "block:" + (p.y > hd.y - 0.26 ? "head" : "body");
    return inHead ? "head" : inBody ? "body" : null;
  }
  take(res, n, o) {
    const R = this.ring; if (this.grace > 0 || this.down || R.phase !== "fight") return "miss";
    const block = res.startsWith("block");
    if (block && !o.breaks) { this.stats.blocked++; this.puff = Math.max(0, this.puff - 0.05); this.hp = Math.max(1, this.hp - n * 0.08); Sound.play("guard"); for (const h of this.hands) R.shake(h, 0.6, 50); R.excite(0.05); return "block"; }
    if (o.breaks && this.covers("head")) n *= 0.7;
    this.grace = 0.28; this.hp = Math.max(0, this.hp - n); this.puff = Math.max(0, this.puff - 0.06);
    Sound.play(res === "body" ? "gut" : "smack"); Sound.play("hurt"); for (const h of this.hands) R.shake(h, 1, 120 + n * 8);
    R.ouch(n, o); R.excite(0.12 + n * 0.02); if (n > 12) R.call("ooh"); if (this.hp <= 0) R.knock(this); return "hit";
  }
  /* where your gloves are, and whether they just hit somebody */
  vr(dt) {
    const { rig } = this.ring, q = new THREE.Quaternion();
    for (const s of this.hands) s.seen = false;
    for (const h of this.ring.input) {
      if (!h.src) continue; const s = this.hands[h.src.handedness === "right" ? 1 : 0], gr = h.grip.visible ? h.grip : h.ray; s.seen = true; s.h = h; s.mesh.scale.setScalar(0.84); if (h.mitt) h.mitt.visible = false;
      s.was.copy(s.p); gr.getWorldPosition(s.p); gr.getWorldQuaternion(q); s.mesh.quaternion.copy(q); s.p.addScaledVector(V(0, 0, -1).applyQuaternion(q), 0.05); s.mesh.position.copy(s.p);
      const at = s.p.clone().sub(rig.position); if (this.turned) s.hist.length = 0; s.hist.push({ t: this.ring.time, p: at }); if (s.hist.length > 5) s.hist.shift();
      const a = s.hist[0], b = s.hist[s.hist.length - 1]; if (b.t > a.t) s.v.copy(b.p).sub(a.p).divideScalar(b.t - a.t); else s.v.set(0, 0, 0); s.mesh.visible = true;
    }
    if (this.turned) for (const s of this.hands) s.was.copy(s.p); this.turned = false;
    for (const s of this.hands) if (!s.seen) s.mesh.visible = false;
  }
  flat(dt) { // a mouse has no fists, so the punches are drawn for it
    const cam = this.ring.camera, f = this.ring.ctl, q = cam.getWorldQuaternion(new THREE.Quaternion()), eye = cam.getWorldPosition(V()), bob = Math.sin(this.ring.time * 5) * 0.006;
    for (const s of this.hands) {
      const x = -s.side, up = f.guard && !s.punch, rest = up ? V(0.1 * x, -0.09, -0.3) : V(0.27 * x, -0.29 + bob * x, -0.5), P = s.punch; s.was.copy(s.p); s.wait -= dt;
      if (P) {
        P.t += dt; const k = P.t / P.out, e = k < 1 ? k * k * (3 - 2 * k) : Math.max(0, 1 - (P.t - P.out) / P.back), arc = Math.sin(Math.min(1, k) * Math.PI) * (k < 1 ? 1 : 0), L = P.L;
        rest.lerp(P.kind === "upper" ? V(0.03 * x, 0.02, -L * 0.86) : V(0.02 * x, -0.02, -L), e); if (P.kind === "hook") rest.x += x * 0.32 * arc; if (P.kind === "upper") rest.y -= 0.3 * arc; P.live = k <= 1.15; if (P.t > P.out + P.back) s.punch = null;
      }
      s.p.lerp(rest.applyQuaternion(q).add(eye), P ? 1 : Math.min(1, dt * 18)); s.v.copy(s.p).sub(s.was).divideScalar(Math.max(dt, 0.001)); s.mesh.position.copy(s.p); s.mesh.quaternion.copy(q); if (!P && up) s.mesh.rotateX(0.7); s.mesh.visible = !this.down; s.seen = true; s.mesh.scale.setScalar(1);
    }
  }
  swing(i, kind) { const s = this.hands[i]; if (s.punch || s.wait > 0 || this.down) return; const big = i === 1 || kind !== "straight"; s.punch = { t: 0, kind, out: big ? 0.15 : 0.105, back: big ? 0.26 : 0.17, L: 1, power: (kind === "straight" ? (i ? 0.72 : 0.34) : 0.8), live: true }; s.wait = big ? 0.5 : 0.3; s.ready = true; s.thrown = false; Sound.play("whoosh", s.p.clone()); }
  update(dt, vr) {
    this.grace -= dt; this.puff = Math.min(1, this.puff + dt * (this.hands.some((h) => h.v.length() > 1.5) ? 0.07 : 0.24)); if (vr) this.vr(dt); else this.flat(dt);
    const R = this.ring, foe = this.foe; if (!foe || R.phase !== "fight" || this.down) return;
    const to = V(foe.x - this.x, 0, foe.z - this.z).normalize();
    for (const s of this.hands) {
      if (!s.seen) continue; const sp = s.v.length(), fwd = s.v.dot(to);
      s.wait = vr ? s.wait - dt : s.wait;
      if (!s.thrown && sp > 1.9 && (fwd > 0.9 || (s.v.y > 1.6 && fwd > -0.2))) { s.thrown = true; this.stats.thrown++; this.puff = Math.max(0, this.puff - 0.035); if (vr) Sound.play("whoosh", s.p.clone()); if (Math.hypot(foe.x - this.x, foe.z - this.z) < foe.rad + 1.15) foe.sense({ zone: s.p.y + s.v.y * 0.1 < FLOOR + (foe.headY + foe.bodyY) / 2 ? "body" : "head" }, 0.14); }
      if (sp < 0.9 || fwd < -0.3) s.thrown = false;
      const live = vr ? sp > 1.15 && s.wait <= 0 : s.punch && s.punch.live && s.ready;
      if (!s.ready && vr && (fwd < -0.25 || sp < 0.5) && s.wait <= 0) s.ready = true;
      if (!live || !s.ready) continue;
      const up = s.v.y > sp * 0.62, side = Math.abs(s.v.x * to.z - s.v.z * to.x), kind = vr ? (up ? "upper" : side > Math.max(fwd, 0.4) * 1.05 ? "hook" : "straight") : s.punch.kind, n = Math.max(1, Math.ceil(s.p.distanceTo(s.was) / 0.06)), at = V(); let res = null;
      for (let i = 1; i <= n && !res; i++) res = foe.touch(at.lerpVectors(s.was, s.p, i / n), this.r, kind);
      if (!res) continue;
      const pw = vr ? clamp((sp - 1.1) / 3.6, 0.06, 1) : s.punch.power, dmg = (1.7 + 6.6 * pw) * (0.45 + 0.55 * this.puff) * (kind === "straight" ? 1 : 1.12) * TUNE.yours;
      s.ready = false; s.wait = vr ? 0.15 : s.wait; this.puff = Math.max(0, this.puff - 0.02 - 0.05 * pw);
      const got = foe.take(res, dmg, { by: this, kind, side: s.side, p: at.clone() }); R.shake(s, got === "hit" ? 0.45 + 0.55 * pw : 0.3, got === "hit" ? 50 + 70 * pw : 30);
      if (got === "hit") { this.stats.landed++; this.stats.best = Math.max(this.stats.best, dmg); } else if (got === "miss") R.whiff(this);
    }
  }
}

/* ---------------------------------------------------------------- Cornbot, in stripes */
class Ref {
  constructor(ring) {
    this.ring = ring; const m = M.cornbot(), s = m.s, v = m.v; this.pitch = 480; this.h = 1.45;
    for (let y = 8; y < 17; y++) for (let z = 0; z < v.d; z++) for (let x = 0; x < v.w; x++) if (v.at(x, y, z)) v.set(x, y, z, (Math.floor(x / 2)) % 2 ? 0x1b1b22 : 0xf7f9ff); // the stripes
    v.box(8, 18, 12, 9, 19, 13, 0x1b1b22).box(12, 18, 12, 13, 19, 13, 0x1b1b22).box(10, 18, 13, 11, 18, 13, 0xe0313a);
    this.root = new THREE.Group(); this.mat = voxMat(); this.root.add(new THREE.Mesh(v.mesh({ s }), this.mat)); const arm = (x) => { const a = new THREE.Mesh(m.arm.mesh({ s, oy: 11.5 }), this.mat); a.position.set(x, 0.72, 0); this.root.add(a); return a; };
    this.arms = [arm(0.24), arm(-0.24)]; this.lift = [0, 0]; this.want = [0, 0]; this.x = CX - 1.8; this.z = CZ; this.a = 0; this.t = 0; this.side = 1; this.root.visible = false; ring.scene.add(this.root);
  }
  top() { return V(this.x, FLOOR + this.h + 0.12, this.z); } mid() { return V(this.x, FLOOR + 0.8, this.z); }
  say(t, s) { this.ring.speak(this, t, s, true); }
  update(dt, A, B, stay) {
    this.t += dt; const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2; let gx, gz;
    if (stay) { gx = stay[0]; gz = stay[1]; } else { const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1, r = 1.75, a = { x: mx - (dz / d) * r, z: mz + (dx / d) * r }, b = { x: mx + (dz / d) * r, z: mz - (dx / d) * r }; fence(a, 0.42); fence(b, 0.42); const da = Math.hypot(a.x - this.x, a.z - this.z), db = Math.hypot(b.x - this.x, b.z - this.z); const g = da < db ? a : b; gx = g.x; gz = g.z; }
    const dx = gx - this.x, dz = gz - this.z, d = Math.hypot(dx, dz), go = d > 0.12; if (go) { const v = Math.min(d * 3, 1.7) * dt; this.x += (dx / d) * v; this.z += (dz / d) * v; }
    for (const f of [A, B]) { const ex = this.x - f.x, ez = this.z - f.z, e = Math.hypot(ex, ez) || 1, m = (f.rad || 0.3) + 0.55; if (e < m) { this.x += (ex / e) * (m - e) * Math.min(1, dt * 6); this.z += (ez / e) * (m - e) * Math.min(1, dt * 6); } }
    const ta = Math.atan2((this.at ? this.at.x : mx) - this.x, (this.at ? this.at.z : mz) - this.z); this.a += wrapA(ta - this.a) * Math.min(1, dt * 7);
    this.root.position.set(this.x, FLOOR + (go ? Math.abs(Math.sin(this.t * 9)) * 0.04 : 0), this.z); this.root.rotation.set(0, this.a, go ? Math.sin(this.t * 9) * 0.05 : 0);
    this.lift.forEach((v, i) => { this.lift[i] += (this.want[i] - v) * Math.min(1, dt * 9); this.arms[i].rotation.z = (i ? -1 : 1) * (0.16 + this.lift[i] * 2.7); });
  }
}

/* ---------------------------------------------------------------- the big painted panel */
class Panel {
  constructor(scene) { this.p = canvasPlane(1240, 980, 0.00128); this.p.m.renderOrder = 40; this.p.m.material.depthTest = false; this.p.m.visible = false; scene.add(this.p.m); this.btn = []; this.hot = -1; }
  open(draw) { this.draw = draw; this.hot = -1; this.p.m.visible = true; this.paint(); }
  close() { this.p.m.visible = false; this.btn = []; }
  get on() { return this.p.m.visible; }
  paint() {
    const { g, c, tex } = this.p; this.btn = []; g.clearRect(0, 0, c.width, c.height); g.fillStyle = "rgba(14,20,38,.96)"; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = "#f5c542"; g.lineWidth = 12; g.strokeRect(6, 6, c.width - 12, c.height - 12); g.strokeStyle = "#d8343e"; g.lineWidth = 6; g.strokeRect(20, 20, c.width - 40, c.height - 40);
    g.textBaseline = "middle"; this.draw(this, g); tex.needsUpdate = true;
  }
  title(t, col = "#fff") { const g = this.p.g; g.textAlign = "center"; g.fillStyle = col; let px = 92; g.font = `700 ${px}px 'Mountains of Christmas', serif`; const w = g.measureText(t).width; if (w > 1120) g.font = `700 ${(px * 1120) / w | 0}px 'Mountains of Christmas', serif`; g.fillText(t, 620, 88); }
  text(t, x, y, px = 34, col = "#cfe0ff", align = "center", max = 1120) { // wraps; gives back where it ended
    const g = this.p.g; g.font = `${px}px Monocraft, monospace`; g.fillStyle = col; g.textAlign = align; let line = ""; for (const w of String(t).split(" ")) { const n = line ? line + " " + w : w; if (g.measureText(n).width > max && line) { g.fillText(line, x, y); y += px * 1.34; line = w; } else line = n; } g.fillText(line, x, y); return y + px * 1.34;
  }
  button(x, y, w, h, label, fn, o = {}) {
    const g = this.p.g, i = this.btn.length, hot = i === this.hot; this.btn.push({ x, y, w, h, fn, off: o.off });
    g.fillStyle = o.off ? "#2a3146" : o.col || "#2c3b63"; g.fillRect(x, y, w, h); if (hot && !o.off) { g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(x, y, w, h); } g.lineWidth = o.on || hot ? 7 : 4; g.strokeStyle = o.on ? o.on : hot ? "#fff" : "#0b1020"; g.strokeRect(x, y, w, h);
    if (label) { g.textAlign = "center"; g.fillStyle = o.off ? "#7f8aa6" : "#fff"; let px = o.px || 38; g.font = `${px}px Monocraft, monospace`; const m = g.measureText(label).width; if (m > w - 36) g.font = `${(px * (w - 36)) / m | 0}px Monocraft, monospace`; g.fillText(label, x + w / 2, y + h / 2 + 2); }
  }
  place(eye, dir, side = -0.72, dist = 1.75) { const f = Math.hypot(dir.x, dir.z) || 1, x = dir.x / f, z = dir.z / f; this.p.m.position.set(eye.x + x * dist - z * side, eye.y - 0.06, eye.z + z * dist + x * side); this.p.m.lookAt(eye.x, eye.y, eye.z); }
  ray(o, d) { // where a pointer meets the panel
    const m = this.p.m; m.updateMatrixWorld(); const inv = m.matrixWorld.clone().invert(), a = o.clone().applyMatrix4(inv), b = o.clone().add(d).applyMatrix4(inv).sub(a), t = -a.z / b.z; if (!(t > 0)) return null;
    const x = (a.x + b.x * t) / 0.00128 + 620, y = 490 - (a.y + b.y * t) / 0.00128; if (x < 0 || y < 0 || x > 1240 || y > 980) return null; return { x, y, t, i: this.btn.findIndex((q) => !q.off && x >= q.x && y >= q.y && x <= q.x + q.w && y <= q.y + q.h) };
  }
  hover(i) { if (i === this.hot) return false; this.hot = i; this.paint(); return i >= 0; }
  press(i) { const b = this.btn[i]; if (b && b.fn) { Sound.play("select"); b.fn(); if (this.on) this.paint(); } }
}

/* ---------------------------------------------------------------- the mode */
const SAVE = "gw-boxing";
export default class Boxing {
  constructor(host) {
    const { g, rig, camera, hands, buzz, breathe, warm, exit, leave } = host; Object.assign(this, { g, rig, camera, hands, buzz, breathe, warm, exit, leave }); this.scene = this.g.scene; this.input = host.hands; this.ownsCamera = true; this.crowd = true; this.over = null; this.on = false; this.phase = "off"; this.time = 0; this.hype = 0; this.timers = []; this.ctl = { yaw: 0, pitch: 0, guard: false, lean: 0, duck: 0, keys: new Set() };
    this.canBox = typeof matchMedia === "undefined" || matchMedia("(any-pointer: fine)").matches; this.bt = {};
    try { this.log = JSON.parse(localStorage.getItem(SAVE) || "{}"); } catch { this.log = {}; }
  }
  // On a screen the mouse is yours only while you box, so there's a pointer for the menus
  get grabs() { return this.on && this.playing && !this.panel.on && !this.over && ["intro", "fight", "count", "resume"].includes(this.phase); }

  /* ------------------------------------------------------------ building it, a slice at a time */
  async load(progress = () => {}) {
    if (this.ready) return; if (this.loading) return this.loading;
    return (this.loading = (async () => {
      const breathe = this.breathe || (() => new Promise((r) => setTimeout(r, 0))); ringSounds();
      this.cage = new Cage(this.scene); progress(0.2, "Raising the cage"); await breathe();
      this.you = new You(this); this.ref = new Ref(this); this.panel = new Panel(this.scene); this.overlay(); progress(0.28, "Waking up the referee"); await breathe();
      const card = CARD.filter((d) => d.model && (!d.needs || M[d.needs])); this.boxers = [];
      for (let i = 0; i < card.length; i++) { this.boxers.push(new Boxer(this, card[i])); progress(0.3 + (0.45 * (i + 1)) / card.length, "Lacing up " + card[i].name); await breathe(); }
      this.boxers.sort((a, b) => a.stars - b.stars); this.seating(); progress(0.8, "Filling the stands"); await breathe();
      this.base = new THREE.Group(); this.base.position.y = FLOOR; this.scene.add(this.base); this.shade0 = new Shadows(this.base, 12);
      if (this.warm) { this.cage.root.visible = true; for (const b of this.boxers) b.show(true); await this.warm(this.cage.root); for (const b of this.boxers) { await this.warm(b.root); for (const h of b.hands) await this.warm(h.mesh); b.show(false); await breathe(); } await this.warm(this.ref.root); for (const h of this.you.hands) await this.warm(h.mesh); this.cage.root.visible = false; }
      this.ready = true; progress(1, "Ready");
    })());
  }
  overlay() { // what happens on your eyes: red when hurt, dark when floored
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), gr = x.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,.3)"); gr.addColorStop(1, "rgba(255,255,255,1)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const quad = (o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0, ...o })); m.position.z = -0.5; m.renderOrder = 990; m.frustumCulled = false; m.visible = false; this.camera.add(m); return m; };
    this.redQ = quad({ map: new THREE.CanvasTexture(c), color: 0xb0000c }); this.darkQ = quad({ color: 0x04060d }); this.red = 0; this.dark = 0; this.darkT = 0;
    this.sign = canvasPlane(1200, 340, 0.0031); this.sign.m.renderOrder = 30; this.sign.m.material.depthTest = false; this.sign.m.visible = false; this.scene.add(this.sign.m); this.signT = 0;
    this.bar = canvasPlane(420, 120, 0.0011); this.bar.m.renderOrder = 31; this.bar.m.material.depthTest = false; this.bar.m.visible = false; this.scene.add(this.bar.m); // your own health, low in view
    const q = new THREE.RingGeometry(0.86, 1, 32); q.rotateX(-Math.PI / 2); this.spot = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: 0xff3b2a, transparent: true, opacity: 0.9, depthWrite: false })); this.spot.visible = false; this.spot.renderOrder = 8; this.scene.add(this.spot); this.spotT = 0;
  }
  // Everybody gets a seat. The big ones stand at the corners, the ducklings line the scoreboards.
  seating() {
    const s = this.cage.seats, take = (side, t, i) => { const l = s.filter((q) => q.side === side && q.t === t && !q.by); return l[Math.min(l.length - 1, i)]; };
    this.regular = {}; const book = [[4, 0, 0], [4, 0, 1], [4, 0, 2], [4, 0, 3], [4, 0, 2], [3, 0, 0], [3, 0, 1], [3, 0, 2], [4, 1, 1], [4, 1, 3], [0, 0, 1], [2, 0, 1], [0, 0, 2], [2, 0, 2], [0, 1, 2], [2, 1, 2], [1, 0, 2], [1, 0, 3], [4, 1, 2]]; let n = 0;
    const GROUND = { yeti: [4.9, 0.3], otis: [-4.95, 1.55], commander: [4.75, 1.75] };
    for (const p of [...this.g.pals, ...this.g.glims]) { if (p.id === "cornbot") continue; if (GROUND[p.id]) { const [x, z] = GROUND[p.id]; this.regular[p.id] = { x, y: 0, z }; continue; } const b = book[n++ % book.length], q = take(...b) || s.find((o) => !o.by); if (!q) continue; q.by = p.id; this.regular[p.id] = q; }
    this.cage.crowd(s.filter((q) => !q.by && Math.random() < 0.8));
  }
  seat() {
    this.was = [];
    for (const p of [...this.g.pals, ...this.g.glims]) {
      const q = this.regular[p.id]; this.was.push({ p, x: p.x, y: p.y, z: p.z, a: p.a }); this.g.bubbles.clear(p); p.script = null; p.tw = null; p.wait = 0; p.busy = p.moving = p.hover = false; p.gone = false; p.flat = false; p.spin = p.squash = p.flash = 0; p.mesh.visible = true; if (p.pieces) p.pieces.hide(); p.body.rotation.set(0, 0, 0); p.mat.uniforms.uHi.value = 0;
      p.root.visible = !!q; p.gone = !q; if (q) { p.x = q.x; p.z = q.z; p.y = q.y; p.a = p.ta = Math.atan2(CX - q.x, CZ - q.z); p.sit = q.y; p.ph = rnd(0, 6); p.place(); }
    }
    const rows = [[-90, 5], [-30, 5], [-150, 5]].flatMap(([deg, n]) => Array.from({ length: n }, (_, i) => { const a = (deg * Math.PI) / 180, u = (i - (n - 1) / 2) * 0.46; return [CX + Math.cos(a) * (WALL + 0.03) - Math.sin(a) * u, CZ + Math.sin(a) * (WALL + 0.03) + Math.cos(a) * u, Math.atan2(-Math.cos(a), -Math.sin(a))]; }));
    this.duckWas = this.g.ducks.map((d) => ({ d, x: d.x, z: d.z, a: d.a, v: d.mesh.visible })); this.g.ducks.forEach((d, i) => { const r = rows[i % rows.length]; d.mesh.visible = true; d.perch = r; d.held = null; d.air = false; });
  }
  unseat() {
    for (const { p, x, y, z, a } of this.was || []) { p.x = x; p.y = y; p.z = z; p.a = p.ta = a; p.t = rnd(1, 4); p.squash = 0; p.gone = false; p.root.visible = true; p.place(); } this.was = null;
    for (const { d, x, z, a } of this.duckWas || []) { d.x = x; d.z = z; d.a = a; d.y = 0; d.k = 1; d.mesh.rotation.set(0, a, 0); d.mesh.position.set(x, 0, z); } this.duckWas = null;
  }

  /* ------------------------------------------------------------ in and out */
  start(vr) {
    if (!this.ready) return this.load().then(() => this.start(vr));
    this.vr = vr; this.on = true; document.body.classList.add("boxing"); this.time = 0; this.timers = []; this.hype = 0.15; this.red = this.dark = this.darkT = 0; this.cage.root.visible = true; this.g.dusk(1); this.seat(); Sound.tune("none"); ringTune("lobby"); murmur(0.05);
    this.ref.root.visible = true; this.cage.showing = false; this.home(); this.menu(this.last || "fight");
  }
  stop(to = "town") {
    if (!this.on) return; this.on = false; this.phase = "off"; document.body.classList.remove("boxing"); this.clear(); this.panel.close(); this.cage.root.visible = false; this.ref.root.visible = false; this.g.bubbles.clear(this.ref); this.unseat(); murmur(null); ringTune(null); this.shade0.begin(); this.shade0.end(); this.redQ.visible = this.darkQ.visible = this.sign.m.visible = this.bar.m.visible = this.spot.visible = false;
    for (const h of this.input) { if (h.mitt) h.mitt.visible = true; h.beam.visible = h.dot.visible = false; } this.rig.position.y = 0; if (!this.vr) { this.camera.position.set(0, 1.6, 0); document.getElementById("view").style.cursor = ""; } this.exit(to);
  }
  clear() { for (const b of this.boxers) { b.show(false); b.reset(); b.foe = null; b.cheer = false; b.fall = 0; b.acting = false; } this.you.show(false); this.you.foe = null; this.red0 = this.gold = null; this.timers = []; this.spot.visible = false; this.bar.m.visible = false; this.sign.m.visible = false; }
  later(s, fn) { this.timers.push({ t: s, fn }); }
  // Stand somewhere, facing something
  stand(x, z, tx, tz, y = FLOOR) {
    const g = this.g, r = this.rig, want = Math.atan2(tx - x, tz - z);
    if (this.vr) { const a = wrapA(want - Math.atan2(g.gaze.x, g.gaze.z)); this.spin(a); r.position.x += x - g.head.x; r.position.z += z - g.head.z; } else { r.rotation.y = 0; r.position.x = x; r.position.z = z; this.ctl.yaw = wrapA(want + Math.PI); this.ctl.pitch = -0.1; g.gaze.set(tx - x, 0, tz - z).normalize(); g.head.y = y + 1.6; }
    r.position.y = y; g.head.x = x; g.head.z = z; this.you.turned = true; this.dark = 1;
  }
  spin(a) { const p = this.rig.position, h = this.g.head, x = p.x - h.x, z = p.z - h.z, c = Math.cos(a), s = Math.sin(a); p.x = h.x + x * c + z * s; p.z = h.z - x * s + z * c; this.rig.rotation.y += a; this.you.turned = true; const g = this.g.gaze, gx = g.x * c + g.z * s; g.z = -g.x * s + g.z * c; g.x = gx; }
  home() { this.stand(CX, CZ + 1.35, CX, CZ); }

  /* ------------------------------------------------------------ the fight card */
  menu(page) {
    this.clear(); this.phase = "menu"; this.over = null; this.playing = false; this.held = false; this.last = page; this.watch = page === "watch"; this.cage.showing = false; this.hype = 0.12; murmur(0.05); ringTune("lobby"); if (document.pointerLockElement) document.exitPointerLock();
    this.home(); this.sel = this.sel || this.next() || this.boxers[0]; this.a = this.a || this.sel; this.b = this.b || this.boxers[(this.boxers.indexOf(this.a) + 1) % this.boxers.length];
    if (this.watch === false && !this.canBox && !this.vr) { this.watch = true; this.last = "watch"; }
    this.panel.open((p, g) => this.card(p, g)); this.cage.idle(); this.put(); this.parade();
    if (!this.greeted) { this.greeted = true; this.later(0.9, () => this.ref.say(this.vr ? "Welcome to the cage! Point and pull the trigger to pick." : "Welcome to the cage! Pick somebody.", 4)); }
  }
  put() { this.panel.place(this.g.head, this.g.gaze, this.vr ? -0.8 : innerWidth < innerHeight ? 0 : -0.74, this.vr ? 1.8 : innerWidth < innerHeight ? 2.4 : 1.95); }
  next() { return this.boxers.find((b) => !(this.log[b.id] || {}).w); }
  parade() { // whoever is picked stands there and shows off
    for (const b of this.boxers) { b.show(false); b.cheer = false; } const one = this.watch ? [this.a, this.b] : [this.sel];
    one.forEach((b, i) => { b.reset(); b.place(CX + (this.watch ? 0.75 + i * 1.15 : 1.0), CZ - 0.75 - i * 0.12, 0); b.ta = b.a = Math.atan2(this.g.head.x - b.x, this.g.head.z - b.z); b.show(true); b.acting = true; }); this.seats(one);
  }
  seats(busy) { for (const p of this.g.pals) { p.root.visible = !!this.regular[p.id] && !busy.some((b) => b.id === p.id); p.gone = !p.root.visible; } }
  card(p, g) {
    const w = this.watch; p.title(w ? "Pick two to fight" : "Pick your opponent", w ? "#ffd24a" : "#ff8078");
    const n = this.boxers.length, rows = Math.ceil(n / 2), H = Math.min(92, 470 / rows);
    this.boxers.forEach((b, i) => {
      const x = 52 + (i >= rows ? 576 : 0), y = 150 + (i % rows) * H, L = this.log[b.id] || {}, on = w ? (b === this.a ? "#ff6b66" : b === this.b ? "#ffd24a" : null) : b === this.sel ? "#fff" : null;
      p.button(x, y, 560, H - 12, "", () => { if (w) { if (b === this.a || b === this.b) return; if (this.turnB) this.b = b; else this.a = b; this.turnB = !this.turnB; } else this.sel = b; this.parade(); b.line("start"); }, { on, col: on ? "#3a4c7d" : "#22304f" });
      g.textAlign = "left"; g.fillStyle = "#fff"; g.font = "34px Monocraft, monospace"; g.fillText(b.name, x + 22, y + (H - 12) / 2); g.textAlign = "right"; g.font = "30px Monocraft, monospace"; g.fillStyle = "#f5c542"; g.fillText("★".repeat(b.stars), x + 540, y + (H - 12) / 2); if (L.w && !w) { g.fillStyle = "#7fe07a"; g.fillText("won", x + 540 - 150, y + (H - 12) / 2); }
    });
    const y0 = 150 + rows * H + 22;
    if (w) { p.text(`${this.a.name}, "${this.a.nick}", against ${this.b.name}, "${this.b.nick}". Who do you fancy?`, 620, y0 + 14, 30); p.button(52, 800, 360, 66, this.a.name, () => this.bout(this.a, this.b, this.a), { col: "#a32a33", px: 32 }); p.button(440, 800, 360, 66, this.b.name, () => this.bout(this.a, this.b, this.b), { col: "#96741c", px: 32 }); p.button(828, 800, 360, 66, "Surprise me", () => { const s = [...this.boxers].sort(() => Math.random() - 0.5); this.a = s[0]; this.b = s[1]; this.parade(); }, { px: 32 }); } else { const b = this.sel, L = this.log[b.id] || {}; const y = p.text(`"${b.nick}"  ${b.about}`, 620, y0 + 10, 30); p.text(L.w || L.l ? `You've won ${L.w || 0} and lost ${L.l || 0}` : b.def.hint[0], 620, y + 4, 27, "#ffe07a"); p.button(52, 796, 1136, 74, `Fight ${b.name}`, () => this.bout(this.you, b), { col: "#a32a33", px: 44 }); }
    if (w && (this.vr || this.canBox)) p.button(52, 884, 554, 62, "Step in yourself", () => this.menu("fight"), { px: 32 }); else if (!w) p.button(52, 884, 554, 62, "Just watch a fight", () => this.menu("watch"), { px: 32 }); p.button(634, 884, 554, 62, "Back to town", () => this.leave("town"), { px: 32 });
  }
  // the first time in, a quick look at the rules
  lesson(go) {
    const rows = this.vr ? [["Punch", "Really punch. Faster hits harder."], ["Block", "Hold your gloves in front of your face or belly."], ["Dodge", "Lean, duck or step out of the way."], ["Move", "Left stick walks, right stick turns."], ["Pause", "Press A on the right. X on the left goes to town."]] : [["Punch", "Left click and right click. The right hits harder."], ["Aim", "Look at the head, or down at the body."], ["Hook", "Hold A or D and punch. Hold C for an uppercut."], ["Block", "Hold Shift or Space. Slip with Q and E, duck with C."], ["Pause", "Press P, or Escape to leave."]];
    this.phase = "lesson"; this.panel.open((p) => { p.title("How to box", "#ffd24a"); rows.forEach(([k, t], i) => { p.text(k, 70, 196 + i * 100, 38, "#ff8078", "left"); p.text(t, 300, 196 + i * 100, 32, "#fff", "left", 880); }); p.text("Three rounds of two minutes. If you're both still standing, Cornbot gives it to whoever has more health left. Wear them out, learn their habits, and watch your own puff: tired punches are weak punches.", 620, 712, 28, "#cfe0ff"); p.button(320, 868, 600, 78, "Ring the bell", go, { col: "#2f7d3a", px: 42 }); }); this.panel.place(this.g.head, this.g.gaze, 0, 1.8);
  }

  /* ------------------------------------------------------------ a bout */
  bout(a, b, fav = null) {
    if (a === this.you && !this.taught) { this.taught = true; this.lesson(() => this.bout(a, b)); return; }
    this.clear(); this.panel.close(); ringTune(null); this.red0 = a; this.gold = b; this.fav = fav; this.playing = a === this.you; a.reset(); b.reset(); a.foe = b; b.foe = a; this.round = 0; this.clock = RULES.secs; this.phase = "intro"; this.floorT = 0; this.over = null; this.tension = 0; this.seats([a, b]); this.view = 0;
    b.place(CX, CZ - 1.7, 0); b.show(true); if (this.playing) { this.stand(CX, CZ + 1.5, CX, CZ); this.you.show(true); this.grab(); } else { a.place(CX, CZ + 1.7, Math.PI); a.show(true); this.look(0); }
    this.cage.showing = true; Sound.play("fanfare"); Sound.play("ovation"); this.excite(0.7); const T = this.playing ? "You" : a.name; this.introT = 6.6;
    this.say(b.name, `"${b.nick}"`, 2.8, "#ffd24a"); b.acting = true; b.cheer = true; this.later(0.6, () => b.line("start")); this.later(3, () => { b.cheer = false; this.say(this.playing ? "And in the red gloves... you!" : T, this.playing ? "" : `"${a.nick}"`, 2.4, "#ff8078"); if (!this.playing) { a.cheer = true; a.line("start"); } }); this.later(4.6, () => { if (a.ai) a.cheer = false; this.ref.say("Clean fight. Touch gloves.", 2); });
    this.board();
  }
  say(title, sub = "", secs = 2.4, col = "#fff") {
    const { g, c, tex, m } = this.sign; g.clearRect(0, 0, c.width, c.height); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; let px = 132; g.font = `700 ${px}px 'Mountains of Christmas', serif`; const w = g.measureText(title).width; if (w > 1120) g.font = `700 ${(px * 1120) / w | 0}px 'Mountains of Christmas', serif`;
    g.lineWidth = 16; g.strokeStyle = "#0a0f20"; g.strokeText(title, 600, 120); g.fillStyle = col; g.fillText(title, 600, 120); if (sub) { let s = 44; g.font = `${s}px Monocraft, monospace`; const q = g.measureText(sub).width; if (q > 1140) g.font = `${(s * 1140) / q | 0}px Monocraft, monospace`; g.lineWidth = 11; g.strokeText(sub, 600, 250); g.fillStyle = "#ffe9b0"; g.fillText(sub, 600, 250); } tex.needsUpdate = true; this.signT = secs; m.visible = true; this.signAt(1);
  }
  signAt(k) { const h = this.g.head, z = this.g.gaze, f = Math.hypot(z.x, z.z) || 1, t = V(h.x + (z.x / f) * 4, h.y + 0.92, h.z + (z.z / f) * 4), m = this.sign.m; m.position.lerp(t, k); m.lookAt(h.x, h.y + 0.3, h.z); }
  grab() { if (!this.vr) try { const p = this.g.canvas ? this.g.canvas.requestPointerLock() : document.getElementById("view").requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* the mouse still works without it */ } }
  bell() {
    this.round++; this.clock = RULES.secs; this.phase = "fight"; Sound.play("gong"); this.excite(0.5); this.cage.showing = false; this.ref.at = null; this.ref.want = [0, 0]; this.warned = false; for (const f of [this.red0, this.gold]) if (f.ai) { f.acting = false; f.cheer = false; f.calm(); f.guard = 1; }
    this.say(`Round ${this.round}`, this.round === RULES.rounds ? "Last one. Leave nothing." : "Fight!", 1.7, "#ffd24a"); this.ref.say("Fight!", 1);
  }
  // End of a round: into the corners, a breather, a word of advice
  corner() {
    Sound.play("gong1"); this.phase = "rest"; this.restT = RULES.rest; const A = this.red0, B = this.gold; this.ref.say("Break! Corners!", 1.8); this.excite(0.4);
    for (const [f, z] of [[A, 1.75], [B, -1.75]]) { this.heal(f, RULES.mend, true); if (!f.ai) continue; f.calm(); f.daze = 0; f.guard = 0; f.acting = true; f.run((function* (q) { let t = 0; yield (dt) => { t += dt; const dx = CX - q.x, dz = CZ + z - q.z, d = Math.hypot(dx, dz); if (d < 0.1 || t > 4) return true; q.ta = Math.atan2(dx, dz); q.move((dx / d) * 1.3 * dt, (dz / d) * 1.3 * dt); return false; }; q.face(); q.squash = -0.1; yield* q.pause(30); })(f)); }
    if (this.playing) { this.you.puff = 1; const d = B.def, L = this.log[B.id] || {}, tip = d.hint[this.round > 1 || L.l ? 1 : 0]; this.later(1.1, () => { if (this.phase !== "rest") return; this.stand(CX, CZ + 1.75, CX, CZ - 1); this.panel.open((p) => { p.title(`End of round ${this.round}`, "#ffd24a"); this.tally(p, 170); p.text("From your corner", 620, 572, 32, "#ff8078"); p.text(tip, 620, 634, 38, "#fff", "center", 1040); p.button(320, 850, 600, 84, "Ready", () => { this.restT = 0; }, { col: "#2f7d3a", px: 44 }); }); this.panel.place(this.g.head, this.g.gaze, 0, 1.9); if (document.pointerLockElement) document.exitPointerLock(); }); }
  }
  tally(p, y) {
    const A = this.red0, B = this.gold, row = (k, a, b, i) => { p.text(a, 260, y + 72 + i * 58, 36, "#fff"); p.text(k, 620, y + 72 + i * 58, 30, "#9fb0d0"); p.text(b, 980, y + 72 + i * 58, 36, "#fff"); }; p.text(A.name, 260, y, 38, "#ff8078", "center", 460); p.text(B.name, 980, y, 38, "#ffd24a", "center", 460);
    row("health", this.pct(A) + "%", this.pct(B) + "%", 0); row("landed", A.stats.landed, B.stats.landed, 1); row("thrown", A.stats.thrown, B.stats.thrown, 2); row("blocked", A.stats.blocked, B.stats.blocked, 3); row("floored", A.ups + (A.down ? 1 : 0), B.ups + (B.down ? 1 : 0), 4);
  }
  pct(f) { return Math.max(0, Math.round((100 * f.hp) / f.max)); }

  /* ------------------------------------------------------------ things the boxers tell us */
  speak(f, text, secs, always) { if (!always && this.time < (this.hush || 0)) return; this.hush = this.time + 0.9; this.g.bubbles.say(f, text, secs || 1.5 + text.length * 0.045); Sound.talk(f.pitch, Math.min(9, 2 + ((text.length / 5) | 0)), f.mid()); }
  excite(k) { this.hype = Math.min(1, this.hype + k); }
  call(n) { if (this.time > (this.callAt || 0)) { this.callAt = this.time + rnd(1.2, 2.2); Sound.play(n); } }
  landed(f, n, z, o, soft) {
    if (soft) { this.excite(0.03); return; } const p = o.p || f.zone(z); if (o.by && o.kind !== "sting") Sound.play(z === "body" ? "gut" : n > 5.5 ? "smack" : "jab");
    this.g.fx.burst(p.x, p.y, p.z, 5 + (n | 0), { speed: 1.6 + n * 0.12, up: 0.8, colors: [0xfff3c4, 0xffd23f, 0xffffff], size: 0.03, life: 0.35, glow: true, floor: false }); this.excite(0.05 + n * 0.018); if (n > 7.5) this.call(Math.random() < 0.5 ? "ooh" : "cheer"); else if (f.chain >= 4) this.call("cheer");
  }
  whiff() { if (Math.random() < 0.18) this.call("gasp"); }
  stars(b, dt) { if (Math.random() < dt * 14) { const p = b.top(), a = this.time * 6 + rnd(0, 0.6); this.g.fx.add({ x: p.x + Math.cos(a) * 0.3, y: p.y - 0.08, z: p.z + Math.sin(a) * 0.3, vy: 0.12, g: 0, s: 0.06, life: 0.6, c: 0xffe07a, glow: true, floor: false }); } }
  sting(who, n, from) { if (who.ai) { who.hurt(n * 0.45, "body", { by: from, kind: "sting", p: who.hands[0].w.clone() }); who.flash = 1; } else { who.hp = Math.max(1, who.hp - n); this.ouch(n, { by: from }); for (const h of who.hands) this.shake(h, 1, 160); } this.say2("Ouch! Spines!"); }
  say2(t) { if (this.playing && this.time > (this.tipAt || 0)) { this.tipAt = this.time + 6; this.ref.say(t, 1.6); } }
  heal(f, n, quiet) { f.hp = Math.min(f.max, f.hp + n); if (!quiet) { Sound.play("sparkle", f.zone("body")); this.excite(0.3); } }
  ringAt(x, z, r, secs) { this.spot.position.set(x, FLOOR + 0.03, z); this.spot.scale.set(r, 1, r); this.spotT = secs; this.spot.visible = true; }
  shock(x, z, r) { this.shockT = 0.45; this.ringAt(x, z, 0.2, 0.45); this.spotR = r; this.g.fx.burst(x, FLOOR + 0.08, z, 34, { speed: 3.6, up: 1.2, colors: [0xb9c9e4, 0xffffff], size: 0.06, life: 0.6, floor: false }); if (this.playing) for (const h of this.you.hands) this.shake(h, 0.7, 200); }
  ouch(n) { this.red = Math.min(1, this.red + 0.3 + n / 34); this.jolt = Math.min(1, (this.jolt || 0) + n / 22); }
  shake(s, k, ms) { if (this.vr && s.h && this.buzz) this.buzz(s.h, Math.min(1, k), ms); }

  /* ------------------------------------------------------------ down, and the count */
  knock(f) {
    if (this.phase !== "fight" && this.phase !== "count") return; if (f.down) return; f.down = true; f.hp = 0; if (f.ai) { f.calm(); f.down = true; f.guard = 0; f.daze = 0; } this.phase = "count"; this.fallen = f; this.countT = -0.9; this.count = 0; Sound.play("fall"); this.call("ooh"); this.excite(0.8); this.g.fx.burst(f.x, FLOOR + 0.2, f.z, 26, { speed: 2.4, up: 1, colors: [0xb9c9e4, 0xffffff], size: 0.05, life: 0.6, floor: false });
    const o = f.foe; if (o.ai) { o.calm(); o.acting = true; o.guard = 0; o.run((function* (q) { yield* q.retreat(0.9, 1.4); q.cheer = true; yield* q.pause(1.6); q.cheer = false; yield* q.pause(30); })(o)); }
    const allow = f.ai ? (f.stars >= 3 ? 1 : 0) : RULES.knock; f.rises = f.ups < allow ? (f.ai ? rnd(5, 9) : 99) : f.ai ? 99 : 98; f.pumps = 0; f.need = f.ai ? 0 : 5 + f.ups * 3;
    if (f.ai) f.line("down"); else { this.darkT = 0.78; Sound.play("heart"); this.say("You're down!", f.rises === 98 ? "That was the last one." : this.vr ? "Punch the sky to get up!" : "Hammer Space to get up!", 9, "#ff6b66"); }
  }
  tenCount(dt) {
    const f = this.fallen; this.countT += dt; if (f.ai) f.fall = Math.min(1, (f.fall || 0) + dt * 3.4); this.ref.at = f; const n = Math.floor(this.countT / 0.95); if (n > this.count) { this.count = n; this.ref.want[0] = n % 2; if (n <= 10) { this.ref.say(n === 10 ? "TEN! That's it!" : String(n) + "!", 0.9); Sound.play("clapper", this.ref.mid()); } if (!f.ai) { Sound.play("heart"); this.excite(0.1); } }
    if (!f.ai && this.vr && f.rises === 99) for (const h of f.hands) { const up = h.p.y > this.g.head.y + 0.06; if (up && !h.up) { f.pumps++; this.shake(h, 0.8, 60); Sound.play("tick2"); } h.up = up || (h.up && h.p.y > this.g.head.y - 0.12); }
    if (!f.ai && f.rises === 99) { this.darkT = 0.78 - 0.5 * (f.pumps / f.need); if (f.pumps >= f.need && this.count >= 2) f.rises = -1; }
    if (f.rises === 98 && this.count >= 4) this.countT += dt * 2; // no getting up from this one: get it over with
    if (this.count >= 10) { this.ref.want = [0, 0]; this.finish(f.foe, "knockout"); return; }
    if (this.count >= f.rises) { // back on their feet
      f.ups++; f.down = false; f.hp = f.max * (f.ai ? 0.24 : 0.34 - f.ups * 0.06); f.wob = 0; this.darkT = 0; this.ref.want = [0, 0]; this.signT = 0; this.excite(0.8); Sound.play("cheer"); if (f.ai) { f.acting = true; f.run((function* (q) { yield* q.pause(0.8, (k) => { q.fall = 1 - k; q.y = Math.sin(k * 3.14) * 0.15; }); q.fall = 0; q.y = 0; })(f)); } else f.grace = 1.5;
      this.phase = "resume"; this.resumeT = 1.9; this.ref.say("You all right? ...Box!", 1.8);
    }
  }
  /* ------------------------------------------------------------ how it ends */
  judge() {
    const A = this.red0, B = this.gold, a = this.pct(A), b = this.pct(B); this.phase = "verdict"; this.vT = 0; Sound.play("gong"); this.say("Time!", "Still standing, both of them.", 2.4, "#ffd24a"); for (const f of [A, B]) if (f.ai) { f.calm(); f.daze = 0; f.guard = 0; f.acting = true; f.run((function* (q) { yield* q.retreat(1.1, 1.5); yield* q.pause(30); })(f)); } this.ref.want = [0, 0];
    this.later(2.6, () => { this.ref.say("I count health, and only health.", 2.4); Sound.play("stomp"); }); this.later(5, () => { this.say(`${a}% to ${b}%`, `${A.name} against ${B.name}`, 2.6); Sound.play("gasp"); }); this.later(7.2, () => this.finish(a === b ? null : a > b ? A : B, "decision"));
  }
  finish(w, how) {
    if (this.over) return; this.over = { w, how }; this.phase = "over"; const l = w && w.foe; this.darkT = 0; this.signT = 0; this.cage.showing = true; this.excite(1); this.ref.at = w && w.ai ? w : null; this.ref.want = w ? [1, 0] : [1, 1];
    const mine = this.playing && w === this.you, lost = this.playing && w && w !== this.you; Sound.play("ovation"); Sound.play(lost ? "sad" : "fanfare"); if (how === "knockout") Sound.play("gong");
    this.say(!w ? "It's a draw!" : mine ? "You win!" : `${w.name} wins!`, !w ? "Same health to the last point." : how === "knockout" ? `By knockout, round ${this.round}` : "On health remaining", 4.4, lost ? "#ff8078" : "#9dff7a"); this.later(0.4, () => this.ref.say(!w ? "A draw! Shake hands!" : `The winner: ${w.name}!`, 3));
    if (w && w.ai) { w.calm(); w.acting = true; w.cheer = true; w.run((function* (q) { yield* q.pause(60, () => { q.y = Math.abs(Math.sin(q.phase * 1.3)) * 0.14; }); })(w)); this.later(1, () => w.line("win")); } if (l && l.ai && !l.down) { l.calm(); l.acting = true; l.guard = 0; l.run(l.pause(60)); this.later(1.6, () => l.line("lose")); } else if (l && l.ai) this.later(2.2, () => { l.down = false; l.acting = true; l.fall = 0; l.guard = 0; l.run(l.pause(60)); l.line("lose"); });
    if (this.playing) { const L = (this.log[this.gold.id] = this.log[this.gold.id] || {}); if (mine) L.w = (L.w || 0) + 1; else if (lost) L.l = (L.l || 0) + 1; try { localStorage.setItem(SAVE, JSON.stringify(this.log)); } catch { /* private browsing: it just isn't remembered */ } }
    this.confetti = mine || !this.playing ? 5 : 1.5; this.later(4.6, () => this.results(mine, lost));
  }
  results(mine, lost) {
    if (this.phase !== "over") return; const { w, how } = this.over, nx = this.next(), champ = mine && !nx; if (document.pointerLockElement) document.exitPointerLock();
    this.panel.open((p) => {
      p.title(champ ? "Champion of the whole town!" : !w ? "A draw" : mine ? "You win!" : this.playing ? `${w.name} wins` : `${w.name} wins`, lost ? "#ff8078" : "#9dff7a"); this.tally(p, 176);
      const t = this.playing ? (lost || !w ? this.gold.def.hint[1] : champ ? "Every last one of them. Gretchen would be proud." : how === "knockout" ? "Clean as a whistle. Who's next?" : "Cornbot counted twice. It's yours.") : w ? (this.fav === w ? "You called it!" : `You fancied ${this.fav.name}. Better luck next time.`) : "Nobody saw that coming."; p.text(t, 620, 556, 34, "#fff", "center", 1060);
      p.button(52, 770, 554, 78, this.playing ? "Rematch" : "Run it again", () => this.bout(this.red0, this.gold, this.fav), { col: "#a32a33" }); if (this.playing) { const i = this.boxers.indexOf(this.gold), q = mine && nx ? nx : this.boxers[(i + 1) % this.boxers.length]; p.button(634, 770, 554, 78, `Next: ${q.name}`, () => { this.sel = q; this.bout(this.you, q); }, { col: "#2f7d3a" }); } else p.button(634, 770, 554, 78, this.canBox || this.vr ? "My turn" : "Pick two more", () => this.menu(this.canBox || this.vr ? "fight" : "watch"), { col: "#2f7d3a" });
      p.button(52, 866, 554, 74, "Pick someone else", () => this.menu(this.last)); p.button(634, 866, 554, 74, "Back to town", () => this.leave("town"));
    }); this.panel.place(this.g.head, this.g.gaze, 0, 1.95);
  }
  pause(on) {
    if (on) { if (this.panel.on || !["fight", "count", "intro", "resume"].includes(this.phase)) return; this.held = true; this.panel.open((p) => { p.title("Paused", "#ffd24a"); this.playing ? p.text(this.gold.def.hint[0], 620, 260, 36) : p.text("They're waiting politely.", 620, 260, 36); p.button(320, 420, 600, 96, "Keep going", () => this.pause(false), { col: "#2f7d3a", px: 44 }); p.button(320, 550, 600, 96, "Back to the fight card", () => { this.held = false; this.menu(this.last); }); p.button(320, 680, 600, 96, "Back to town", () => { this.held = false; this.leave("town"); }); }); this.panel.place(this.g.head, this.g.gaze, 0, 1.6); if (document.pointerLockElement) document.exitPointerLock(); } else { this.held = false; this.panel.close(); if (this.playing) this.grab(); }
  }

  // The host has stopped the clock (its own "keep playing?" is up), or started it again
  hold(on) {
    if (on) this.tucked = [this.panel.p.m, this.sign.m, this.bar.m, ...this.you.hands.map((h) => h.mesh)].filter((m) => m.visible);
    for (const m of this.tucked || []) m.visible = !on;
    this.ctl.keys.clear(); this.ctl.drag = null; murmur(on ? 0.02 : this.hype);
  }

  /* ------------------------------------------------------------ watching */
  look(i) { const S = [[CX + 0.9, CZ + 2.35, FLOOR], [CX, CZ + 4.12, FLOOR], [CX - 2.35, CZ - 1.05, FLOOR], [CX + 3.7, CZ - 2.1, 0.2]]; this.view = i % S.length; const [x, z, y] = S[this.view]; this.stand(x, z, CX, CZ, y); }

  /* ------------------------------------------------------------ controls */
  press(h, what, down) {
    if (!down) return; if (this.panel.on) { if (what === "trigger" && h.hit >= 0) { this.panel.press(h.hit); if (this.buzz) this.buzz(h, 0.5, 30); } return; }
    if (this.phase === "intro") { this.introT = Math.min(this.introT, 0.3); return; } if (!this.playing && what === "trigger") this.look(this.view + 1);
  }
  key(code, down) {
    const k = this.ctl.keys; if (down) k.add(code); else k.delete(code); if (!down) return; const f = this.fallen;
    if (code === "KeyP") { this.pause(!this.held); return; } if (this.phase === "intro" && code === "Space") this.introT = Math.min(this.introT, 0.3); if (this.phase === "count" && code === "Space" && f === this.you) { f.pumps++; Sound.play("tick2"); } if (!this.playing && code === "Space" && !this.panel.on) this.look(this.view + 1);
  }
  pointer(kind, e) {
    const c = this.ctl; if (kind === "lock" || kind === "wheel") return;
    if (this.panel.on) { const m = this.ray(e); if (kind === "move") { const hit = this.panel.ray(m.o, m.d); this.panel.hover(hit ? hit.i : -1); document.getElementById("view").style.cursor = hit && hit.i >= 0 ? "pointer" : "default"; } if (kind === "down") { const hit = this.panel.ray(m.o, m.d); if (hit && hit.i >= 0) this.panel.press(hit.i); } c.drag = null; return; }
    if (kind === "move") { const lock = !!document.pointerLockElement, dx = e.movementX || 0, dy = e.movementY || 0; if ((lock || c.drag) && Math.abs(dx) + Math.abs(dy) < 420) { const s = lock ? 0.0022 : 0.004; c.yaw -= dx * s; c.pitch = clamp(c.pitch - dy * s, -1.2, 1.1); } return; }
    if (kind === "down") { c.drag = true; if (this.phase === "intro") { this.introT = Math.min(this.introT, 0.3); return; } if (!this.playing) { return; } if (!document.pointerLockElement) this.grab(); const k = c.keys, type = k.has("KeyC") ? "upper" : k.has("KeyA") || k.has("KeyD") ? "hook" : "straight"; if (this.phase === "fight") this.you.swing(e.button === 2 ? 1 : 0, type); }
    if (kind === "up") c.drag = null;
  }
  ray(e) { const d = V((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(this.camera), o = this.camera.getWorldPosition(V()); return { o, d: d.sub(o).normalize() }; }
  // Your feet: sticks or keys, kept inside the wire and out of the other boxer
  walk(x, z, sp, dt) {
    const g = this.g.gaze, f = Math.hypot(g.x, g.z) || 1, fx = g.x / f, fz = g.z / f, h = this.g.head; let dx = (-z * fx - x * fz) * sp * dt, dz = (-z * fz + x * fx) * sp * dt; const p = { x: h.x + dx, z: h.z + dz }; fence(p, 0.36); const o = this.gold; if (o && !o.under && !o.down) { const ex = p.x - o.x, ez = p.z - o.z, e = Math.hypot(ex, ez) || 1, m = o.rad + 0.4; if (e < m) { p.x = o.x + (ex / e) * m; p.z = o.z + (ez / e) * m; } }
    this.rig.position.x += p.x - h.x; this.rig.position.z += p.z - h.z; h.x = p.x; h.z = p.z;
  }
  steer(dt) {
    const busy = this.held || this.panel.on;
    if (this.vr) {
      const q = new THREE.Quaternion();
      for (const h of this.input) {
        if (!h.src) continue; h.ray.getWorldPosition(h.o); h.ray.getWorldQuaternion(q); h.d.set(0, 0, -1).applyQuaternion(q); (h.grip.visible ? h.grip : h.ray).getWorldPosition(h.p); const hit = this.panel.on ? this.panel.ray(h.o, h.d) : null; h.hit = hit ? hit.i : -1; h.beam.visible = this.panel.on; if (this.panel.on) h.beam.scale.set(0.004, 0.004, hit ? hit.t : 2.4); h.dot.visible = !!hit; if (hit) { h.dot.position.copy(h.o).addScaledVector(h.d, hit.t); h.dot.scale.setScalar(1); } if (h.mitt) h.mitt.visible = !this.you.hands.some((s) => s.mesh.visible && s.h === h);
        const gp = h.src.gamepad, ax = gp && gp.axes.length >= 4 ? gp.axes : null, key = h.src.handedness, bt = !!(gp && key === "right" && gp.buttons[4] && gp.buttons[4].pressed); if (bt && !this.bt[key]) this.pause(!this.held); this.bt[key] = bt; if (!ax) continue;
        const x = Math.abs(ax[2]) > 0.16 ? ax[2] : 0, y = Math.abs(ax[3]) > 0.16 ? ax[3] : 0; if (key === "right") { if (Math.abs(x) > 0.6 && h.snap) { h.snap = false; this.spin(-Math.sign(x) * (Math.PI / 6)); } else if (Math.abs(x) < 0.35) h.snap = true; } else if ((x || y) && this.playing && !busy && ["fight", "resume", "over"].includes(this.phase)) this.walk(x, y, 1.9, dt);
      }
      const on = this.input.map((h) => (h.src && h.hit >= 0 ? h.hit : -1)).find((i) => i >= 0); if (this.panel.on && this.panel.hover(on === undefined ? -1 : on)) Sound.play("tick");
      if (this.playing && this.phase === "fight") { const p = { x: this.g.head.x, z: this.g.head.z }; if (fence(p, 0.2)) { this.rig.position.x += p.x - this.g.head.x; this.rig.position.z += p.z - this.g.head.z; this.g.head.x = p.x; this.g.head.z = p.z; } }
      return;
    }
    const c = this.ctl, k = (...n) => (n.some((q) => c.keys.has(q)) ? 1 : 0), able = !busy && this.playing && !this.you.down; c.guard = !!(able && k("ShiftLeft", "ShiftRight", "Space"));
    if (!busy) c.yaw += (k("ArrowLeft") - k("ArrowRight")) * dt * 1.8;
    if (able && ["fight", "resume"].includes(this.phase)) { const x = k("KeyD") - k("KeyA"), z = k("KeyS", "ArrowDown") - k("KeyW", "ArrowUp"); if (x || z) this.walk(x, z, c.guard ? 1.3 : 1.9, dt); }
    const e = Math.min(1, dt * 13); c.lean += ((able ? k("KeyE") - k("KeyQ") : 0) - c.lean) * e; c.duck += ((able ? k("KeyC", "ControlLeft") : this.you.down ? 1.4 : 0) - c.duck) * e; this.jolt = Math.max(0, (this.jolt || 0) - dt * 3.4);
    const L = c.lean * 0.42; this.camera.position.set(Math.cos(c.yaw) * L, 1.6 - c.duck * 0.46 - Math.abs(c.lean) * 0.05, -Math.sin(c.yaw) * L); this.camera.rotation.set(c.pitch + (this.jolt || 0) * 0.12, c.yaw, -c.lean * 0.14 + (this.jolt || 0) * 0.08, "YXZ"); this.camera.updateMatrixWorld(true); this.camera.getWorldPosition(this.g.head); this.camera.getWorldDirection(this.g.gaze);
  }

  /* ------------------------------------------------------------ every frame */
  tick(dt, { vr } = {}) {
    if (!this.on) return; if (vr !== undefined) this.vr = vr; this.steer(dt); if (!this.on) return; const A = this.red0, B = this.gold, F = [A, B].filter(Boolean);
    if (!this.held) {
      this.time += dt; for (const t of this.timers) t.t -= dt; const due = this.timers.filter((t) => t.t <= 0); this.timers = this.timers.filter((t) => t.t > 0); for (const t of due) t.fn(); if (!this.on) return;
      const fight = this.phase === "fight";
      if (this.phase === "intro" && (this.introT -= dt) <= 0) { this.timers = []; for (const f of F) f.cheer = false; this.bell(); }
      if (fight) { this.clock -= dt; if (this.clock < 10 && !this.warned) { this.warned = true; Sound.play("clapper"); this.excite(0.3); } if (this.clock <= 0) { this.clock = 0; if (this.round >= RULES.rounds) this.judge(); else this.corner(); } }
      if (this.phase === "count") this.tenCount(dt); if (this.phase === "resume" && (this.resumeT -= dt) <= 0) { this.phase = "fight"; this.ref.at = null; for (const f of F) if (f.ai) { f.acting = false; f.calm(); f.cheer = false; f.fall = 0; f.guard = 1; } }
      if (this.phase === "rest" && (this.restT -= dt) <= 0) { if (this.playing) { this.panel.close(); this.stand(CX, CZ + 1.35, CX, CZ); this.grab(); } if (B.ai) B.place(CX, CZ - 1.2, 0); if (A.ai) A.place(CX, CZ + 1.2, Math.PI); this.bell(); }
      if (this.phase === "verdict" || this.phase === "intro") this.ref.at = null;
      const seen = this.phase === "menu" || this.phase === "lesson" ? this.boxers.filter((b) => b.root.visible) : F.filter((f) => f.ai);
      for (const b of seen) b.update(dt, this.phase === "fight"); if (F.length === 2) this.apart(A, B); for (const b of seen) b.pose(dt); if (this.playing || vr) { this.you.update(dt, vr); if (this.phase === "menu" || !this.playing) this.you.show(vr && !this.panel.on); }
      if (!this.playing && vr && this.phase === "fight") for (const s of this.you.hands) if (s.v.length() > 2.6 && this.time > (this.rattle || 0)) { this.rattle = this.time + 0.35; this.excite(0.14); Sound.play("stomp"); this.call("cheer"); } // shake your fists and the crowd joins in
      const idle = [CX + 0.48, CZ - 1.35], mid = [CX - 0.9, CZ - 0.1]; this.ref.update(dt, A || { x: CX, z: CZ + 1 }, B || { x: CX, z: CZ + 1 }, !A ? idle : this.phase === "verdict" || this.phase === "rest" ? mid : null);
      this.hype += (0.1 + (fight ? 0.08 : 0) - this.hype) * Math.min(1, dt * 0.55); if (fight && Math.random() < dt * 0.045) { this.call("stomp"); this.excite(0.2); }
      if (this.confetti > 0) { this.confetti -= dt; if (Math.random() < dt * 60) this.g.fx.add({ x: CX + rnd(-2.6, 2.6), y: FLOOR + 3.6, z: CZ + rnd(-2.4, 2.4), vx: rnd(-0.4, 0.4), vz: rnd(-0.4, 0.4), vy: -0.4, g: -1.1, drag: 0.8, s: 0.045, life: 3, c: pick(CONFETTI), floor: false }); }
      if (this.hype > 0.55 && Math.random() < dt * 9) { const s = pick(this.cage.seats); this.g.fx.add({ x: s.x, y: s.y + 1.1, z: s.z, vy: 0, g: 0, s: 0.16, life: 0.12, c: 0xffffff, glow: true, floor: false }); } // camera flashes
      if ((this.spotT -= dt) <= 0) { this.spot.visible = false; this.spotR = 0; } else if (this.spotR) { const k = 1 - this.spotT / 0.45; this.spot.scale.setScalar(0.2 + k * this.spotR); }
      this.stands(dt); this.mood = (this.mood || 0) - dt; if (this.mood <= 0) { this.mood = 0.2; murmur(this.phase === "menu" ? 0.05 : this.hype); }
      if (this.signT > 0) { this.signT -= dt; this.signAt(Math.min(1, dt * 3)); this.sign.m.material.opacity = Math.min(1, this.signT * 3); if (this.signT <= 0) this.sign.m.visible = false; } else this.sign.m.visible = false; if (F.length) this.board();
    }
    this.cage.update(dt, this.time, this.hype); this.light(); this.eyes(dt); this.gauge();
    const S = this.shade0; S.begin(); for (const b of this.boxers) if (b.root.visible && !b.under) S.put(b.x, b.z, b.rad * 0.95, b.y); if (this.ref.root.visible) S.put(this.ref.x, this.ref.z, 0.36); S.end();
  }
  apart(a, b) { if (a.under || b.under || a.down || b.down) return; const ar = a.ai ? a.rad : 0.34, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, m = ar + b.rad + 0.16; if (d >= m) return; const k = (m - d) / d; if (a.ai) { a.x -= dx * k * 0.5; a.z -= dz * k * 0.5; b.x += dx * k * 0.5; b.z += dz * k * 0.5; } else { b.x += dx * k; b.z += dz * k; } }
  stands(dt) {
    const t = this.time, H = this.hype;
    for (const { p } of this.was || []) { if (!p.root.visible) continue; p.phase += dt * 4; const w = t * (3 + H * 6) + p.ph; p.y = p.sit + Math.max(0, Math.sin(w)) * (0.01 + H * 0.2) * (p.id === "yeti" ? 0.4 : 1); p.squash = Math.sin(w) * 0.04 * H; p.a = p.ta = Math.atan2(CX - p.x, CZ - p.z) + Math.sin(w * 0.5) * 0.08; if (p.tick && !p.id.startsWith("glim") && p.id !== "cactus") p.tick(dt, this.g.head); if (p.id.startsWith("glim")) p.mat.uniforms.uGlow.value = 0.9 + H * 0.5; p.place(); }
    (this.g.ducks || []).forEach((d, i) => { if (!d.perch) return; const w = t * (3 + H * 7) + i; d.mesh.position.set(d.perch[0], FLOOR + 3.08 + Math.max(0, Math.sin(w)) * (0.01 + H * 0.12), d.perch[1]); d.mesh.rotation.set(0, d.perch[2], Math.sin(w) * 0.08); });
    if (this.phase === "fight" && Math.random() < dt * 0.09) { const p = pick(this.was).p; if (p.root.visible) this.speak(p, pick(["Hit the head!", "Gloves UP!", "Ooh, that's gotta sting!", "Work the body!", "My cocoa!", "Down in front!", "This is better than caroling!", "Move your feet!", "Somebody hold my mittens!"]), 1.8); }
  }
  light() { // two warm lamps over the mat
    const P = U.uLP.value, C = U.uLC.value, n = U.uNight.value, k = 0.45 + n * 0.75 + this.hype * 0.12; P[6].set(CX - 0.75, FLOOR + 3.1, CZ, 5.6); P[7].set(CX + 0.75, FLOOR + 3.1, CZ, 5.6); C[6].set(1, 0.86, 0.64).multiplyScalar(k); C[7].set(1, 0.84, 0.6).multiplyScalar(k);
  }
  eyes(dt) {
    this.red = Math.max(0, this.red - dt * 1.7); const low = this.playing && this.you.hp < 28 && this.phase === "fight" ? 0.16 + 0.1 * Math.sin(this.time * 6) : 0, r = Math.max(this.red, low); this.redQ.visible = r > 0.01; this.redQ.material.opacity = r * 0.85;
    this.dark += (this.darkT - this.dark) * Math.min(1, dt * (this.darkT > this.dark ? 5 : 6)); this.darkQ.visible = this.dark > 0.01; this.darkQ.material.opacity = this.dark;
  }
  // Your health and puff, floating low in front of you
  gauge() {
    const m = this.bar.m, on = this.playing && ["fight", "resume", "count"].includes(this.phase) && !this.panel.on; m.visible = on; if (!on) return; const y = this.you, key = Math.ceil(y.hp) + "|" + Math.round(y.puff * 20); if (key !== this.barKey) { this.barKey = key; const { g, tex } = this.bar; g.clearRect(0, 0, 420, 120); g.fillStyle = "rgba(14,20,38,.8)"; g.fillRect(0, 0, 420, 120); const k = y.hp / y.max; g.fillStyle = "#33202a"; g.fillRect(96, 16, 306, 46); g.fillStyle = k > 0.55 ? "#5fd35a" : k > 0.28 ? "#f5c542" : "#ff4a3a"; g.fillRect(96, 16, 306 * k, 46); g.fillStyle = "#26324c"; g.fillRect(96, 78, 306, 24); g.fillStyle = "#6ac8ff"; g.fillRect(96, 78, 306 * y.puff, 24); g.textBaseline = "middle"; g.textAlign = "right"; g.fillStyle = "#fff"; g.font = "38px Monocraft, monospace"; g.fillText(String(Math.ceil(y.hp)), 84, 40); g.font = "22px Monocraft, monospace"; g.fillStyle = "#9fd8ff"; g.fillText("puff", 84, 90); tex.needsUpdate = true; }
    // in the headset it is strapped to your left cuff; on a screen it sits at the bottom
    if (this.vr) { const s = this.you.hands[0], q = s.mesh.quaternion; m.visible = s.mesh.visible; m.scale.setScalar(0.3); m.position.copy(s.p).add(V(0, 0.082, 0.1).applyQuaternion(q)); m.quaternion.copy(q).multiply(FLATQ); } else { const q = this.camera.getWorldQuaternion(new THREE.Quaternion()), k = Math.tan((this.camera.fov * Math.PI) / 360); m.scale.setScalar(0.62); m.position.copy(this.camera.getWorldPosition(V())).add(V(0, -k * 0.88, -1).applyQuaternion(q)); m.quaternion.copy(q); }
  }
  board() { const s = Math.ceil(this.clock - 1e-3), A = this.red0, B = this.gold; if (!A) return; this.cage.score({ a: A, b: B, round: this.round ? `Round ${this.round} of ${RULES.rounds}` : "Up next", clock: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, note: this.phase === "count" ? `Count: ${Math.max(0, this.count)}` : this.phase === "rest" ? `Next round in ${Math.max(0, Math.ceil(this.restT))}` : this.over ? (this.over.w ? `${this.over.w.name} by ${this.over.how}` : "Draw") : `${"★".repeat(B.stars || 0)}` }); }
}
