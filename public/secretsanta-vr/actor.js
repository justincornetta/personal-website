// Acting: every performance is a set of keyed tracks that can be read at any moment in time, so the film
// can pause, skip and be checked frame by frame. Bones are posed from hand, foot and gaze targets.
import * as THREE from "three";
import { Puppet } from "./clay.js";

const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const EASE = {
  io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), sm: (x) => x * x * (3 - 2 * x), lin: (x) => x, out: (x) => 1 - Math.pow(1 - x, 3), in: (x) => x * x * x, step: (x) => (x >= 1 ? 1 : 0),
  back: (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2), pop: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -9 * x) * Math.cos(x * 12)), bounce: (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; },
};
const mix = (a, b, k) => {
  if (Array.isArray(b)) return b.map((v, i) => lerp(a[i] ?? 0, v, k));
  if (typeof b === "object") { const o = {}; for (const n in a) o[n] = a[n] * (1 - k); for (const n in b) o[n] = (o[n] || 0) + b[n] * k; return o; }
  return lerp(a, b, k);
};
export class Track {
  constructor(v) { this.v = v; this.k = []; }
  key(t, d, v, e = "sm") { this.k.push({ t, d, v, e: typeof e === "function" ? e : EASE[e] }); if (this.k.length > 1 && t < this.k[this.k.length - 2].t) this.k.sort((a, b) => a.t - b.t); return this; }
  /** map: turns a key's value into the space it should be blended in (used for hands that hold on to things) */
  at(t, map) { let v = map ? map(this.v, t) : this.v; for (const k of this.k) { if (t < k.t) break; const w = map ? map(k.v, t) : k.v; v = k.d <= 0 || t >= k.t + k.d ? w : mix(v, w, k.e((t - k.t) / k.d)); } return v; }
}
export class Tracks {
  constructor(def) { this.tr = {}; this.now = {}; for (const k in def) this.tr[k] = new Track(def[k]); }
  k(t, d, o, e) { for (const n in o) { if (!this.tr[n]) throw new Error("no track " + n); this.tr[n].key(t, d, o[n], e); } return this; }
  set(o) { for (const n in o) this.tr[n].v = o[n]; return this; }
  read(t, map = {}) { for (const n in this.tr) if (n !== "aL" && n !== "aR") this.now[n] = this.tr[n].at(t, map[n]); return this.now; }
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const wob = (t, s) => Math.sin(t * 1.3 + s * 5) * 0.5 + Math.sin(t * 2.17 + s * 9) * 0.3 + Math.sin(t * 0.61 + s * 3) * 0.4;

/* ---- two-bone reach */
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new Q(), _r = new Q(), _s = new Q();
function basis(m, x, h) { _c.crossVectors(x, h); return m.makeBasis(x, h, _c); }
/** qa, qb: where to put the two rotations. S: joint, T: target (both in the parent's space). */
function reach(qa, qb, S, T, pole, la, lb, bd, bh) {
  const D = _a.subVectors(T, S); let L = clamp(D.length(), Math.abs(la - lb) + 0.01, (la + lb) * 0.998); D.normalize();
  const ca = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const P = _b.copy(pole).addScaledVector(D, -pole.dot(D)); if (P.lengthSq() < 1e-6) P.set(0, 0, -1).addScaledVector(D, D.z); P.normalize();
  const d1 = _d.copy(D).multiplyScalar(ca).addScaledVector(P, sa), d2 = _e.copy(D).multiplyScalar(L).addScaledVector(d1, -la).normalize();
  const ax = new V3().crossVectors(d1, d2); if (ax.lengthSq() < 1e-8) ax.crossVectors(d1, P).negate(); ax.normalize();
  basis(_n, bd, bh).transpose();
  qa.setFromRotationMatrix(basis(_m, d1, ax).multiply(_n)); _q.setFromRotationMatrix(basis(_m, d2, ax).multiply(_n)); qb.copy(_r.copy(qa).invert()).multiply(_q); return _q;
}

export const FACES = { // mouth, brow raise, brow tilt (+ angry, - sad), eyelids (1 = relaxed open)
  calm: [{ smile: 0.25 }, 0, 0, 1], happy: [{ smile: 1 }, 0.35, -0.1, 1.05], grin: [{ grin: 1 }, 0.6, -0.1, 1.15], joy: [{ grin: 1.25 }, 1, -0.2, 0.85], smug: [{ smile: 0.8 }, 0.2, 0.25, 0.48], serious: [{ frown: 0.28 }, -0.35, 0.55, 0.66],
  sad: [{ frown: 0.9 }, 0.25, -1, 0.66], cry: [{ frown: 1.2, ah: 0.22 }, 0.4, -1.2, 0.42], angry: [{ grit: 0.55, frown: 0.4 }, -0.7, 1.2, 0.95], furious: [{ frown: 0.4 }, -0.9, 1.5, 1.35], shock: [{ oh: 1.1 }, 1.5, -0.2, 1.6], scream: [{ scream: 1.05 }, 1.3, -0.5, 1.6],
  worry: [{ frown: 0.6, grit: 0.25 }, 0.6, -1, 1.15], cringe: [{ grit: 1 }, 0.5, -1.1, 1.05], think: [{ frown: 0.25 }, -0.1, 0.35, 0.6], asleep: [{ smile: 0.3 }, 0.15, -0.2, 0], awe: [{ oh: 0.5, smile: 0.4 }, 1.1, -0.35, 1.45], proud: [{ smile: 1.1 }, 0.4, 0.1, 0.42], blank: [{}, 0, 0, 1],
};
class Actor {
  constructor(tpl, parts, def) { this.pup = new Puppet(tpl, parts); this.root = this.pup.root; this.b = this.pup.bone; this.bind = this.pup.bind; this.T = new Tracks({ pos: [0, 0, 0], yaw: 0, tip: [0, 0, 0], size: 1, squash: 0, mouth: {}, brow: 0, tilt: 0, lid: 1, talk: 1, vis: 1, shake: 0, ...def }); this.looks = []; this.lines = []; this.seed = Math.abs([...tpl.name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 97); this.moods = [{ t: -1, d: 0, f: "calm" }]; this.head = new V3(); }
  k(t, d, o, e) { this.T.k(t, d, o, e); return this; }
  set(o) { this.T.set(o); return this; }
  face(t, f, d = 0.22) { this.moods.push({ t, d, f }); this.moods.sort((a, b) => a.t - b.t); return this; }
  look(t, at, d = 0.32) { this.looks.push({ t, at, d }); this.looks.sort((a, b) => a.t - b.t); return this; }
  /** walk along points [x,z]; returns when they arrive. Faces the way they go, then turns to `yaw`. */
  walk(t, pts, speed = 1, o = {}) {
    let p = this.T.tr.pos.at(t), t0 = t, y0 = this.T.tr.yaw.at(t); const run = o.run || 0; let dist = this.T.tr.dist.at(t); this.k(t, 0.2, { gait: 1, run });
    pts.forEach(([x, z, y], i) => {
      const L = Math.hypot(x - p[0], z - p[2]); if (L < 1e-3) return; const d = L / speed; let yaw = Math.atan2(x - p[0], z - p[2]) + (o.back ? Math.PI : 0); while (yaw - y0 > Math.PI) yaw -= 2 * Math.PI; while (yaw - y0 < -Math.PI) yaw += 2 * Math.PI;
      if (!o.strafe) this.k(t, Math.min(0.32, d * 0.6), { yaw }); y0 = o.strafe ? y0 : yaw; dist += L; this.k(t, d, { pos: [x, y ?? p[1], z] }, pts.length === 1 && !o.hard ? "sm" : i === pts.length - 1 && !o.hard ? "lin" : "lin"); this.k(t, d, { dist }, pts.length === 1 && !o.hard ? "sm" : "lin"); t += d; p = [x, y ?? p[1], z];
    });
    this.k(t - 0.08, 0.22, { gait: 0 }); if (o.yaw !== undefined) { let y = o.yaw; while (y - y0 > Math.PI) y -= 2 * Math.PI; while (y - y0 < -Math.PI) y += 2 * Math.PI; this.k(t - 0.05, 0.4, { yaw: y }); } return t;
  }
  mood(t) { // blend of the last faces
    const out = { m: {}, b: 0, a: 0, l: 1 }; let first = true;
    for (const k of this.moods) {
      if (t < k.t) break; const f = typeof k.f === "string" ? FACES[k.f] : k.f, x = first || k.d <= 0 ? 1 : EASE.sm(clamp((t - k.t) / k.d)); first = false;
      for (const n in out.m) out.m[n] *= 1 - x; for (const n in f[0]) out.m[n] = (out.m[n] || 0) + f[0][n] * x; out.b = lerp(out.b, f[1], x); out.a = lerp(out.a, f[2], x); out.l = lerp(out.l, f[3], x);
    }
    const w = this.oops(); if (w) { const f = FACES[w.u < 0.8 ? "shock" : "grin"]; for (const n in out.m) out.m[n] *= 1 - w.k; for (const n in f[0]) out.m[n] = (out.m[n] || 0) + f[0][n] * w.k; out.b = lerp(out.b, f[1], w.k); out.a = lerp(out.a, f[2], w.k); out.l = lerp(out.l, f[3], w.k); }
    return out;
  }
  speech(t) { // mouth shapes from the loudness of the line being said
    for (const L of this.lines) { const u = t - L.at; if (u < 0 || u > L.dur) continue; const i = u * 25, a = +(L.env[i | 0] || 0) / 9, b = +(L.env[(i | 0) + 1] || 0) / 9, v = lerp(a, b, i % 1), s = Math.floor(u * 6.5); return { v, kind: hash(s + this.seed) < 0.3 ? "oh" : hash(s * 3 + this.seed) < 0.45 ? "ee" : "ah", loud: L.loud || 0, L }; }
    return null;
  }
  mouthNow(t, m) {
    const s = this.speech(t); if (!s) return m; const w = {}; const k = clamp(s.v * 1.5); for (const n in m) w[n] = m[n] * (1 - 0.72 * k); const amp = clamp(s.v * 1.25, 0, 1.1); if (s.loud) { w.scream = (w.scream || 0) + amp * s.loud; w.ah = (w.ah || 0) + amp * (1 - s.loud); } else w[s.kind] = (w[s.kind] || 0) + amp; if (w.scream > 1) w.scream = 1; return w;
  }
  blink(t) { const c = Math.floor((t + this.seed) / 3.1), at = (hash(c + this.seed) * 2.2 + 0.4), u = ((t + this.seed) % 3.1) - at; return u > 0 && u < 0.17 ? Math.sin((u / 0.17) * Math.PI) : 0; }
  gaze(t, from, cam) { // unit direction, in world space, blending between looks
    const get = (a) => { if (!a) return null; if (a === "you") return _c.copy(cam); if (a.head) return _c.copy(a.head); if (a.isObject3D) return a.getWorldPosition(_c); if (typeof a === "function") { const q = a(t); return q.isVector3 ? _c.copy(q) : _c.set(q[0], q[1], q[2]); } return _c.set(a[0], a[1], a[2]); };
    let have = false; const out = this._g || (this._g = new V3());
    for (const k of this.looks) { if (t < k.t) break; const p = get(k.at); let d; if (p) d = p.clone().sub(from).normalize(); else d = this.fwd.clone(); const x = have ? EASE.sm(clamp((t - k.t) / k.d)) : 1; if (!have) out.copy(d); else out.lerp(d, x).normalize(); have = true; }
    if (!have) out.copy(this.fwd); const w = this.oops(); if (w) out.lerp(_c.copy(cam).sub(from).normalize(), w.k).normalize(); return out;
  }
  place(p, t) {
    const r = this.root, sh = p.shake; r.visible = p.vis > 0.5; r.position.set(p.pos[0] + (sh ? Math.sin(t * 61) * sh : 0), p.pos[1], p.pos[2] + (sh ? Math.cos(t * 53) * sh : 0)); r.rotation.set(p.tip[0], p.yaw, p.tip[2], "YXZ"); const pk = this.pk ? (performance.now() - this.pk) / 1000 : 9, q = (1 - p.squash) * (pk < 0.9 ? 1 + Math.sin(pk * 26) * 0.09 * (1 - pk / 0.9) : 1); r.scale.set(p.size / Math.sqrt(q), p.size * q, p.size / Math.sqrt(q)); this.fwd = (this.fwd || new V3()).set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
  }
  /** hand targets: [x,y,z] in the actor's own space, [x,y,z,1] in the room, an object, or a function of time */
  hm(v, t) { if (typeof v === "function") v = v(t); if (v.isObject3D) { v.getWorldPosition(_a); v = [_a.x, _a.y, _a.z, 1]; } if (!v[3]) return v; _a.set(v[0], v[1], v[2]).applyMatrix4(_n.copy(this.root.matrix).invert()); return [_a.x, _a.y, _a.z]; }
  arms(t, p) { this.root.updateMatrix(); const m = (v, q) => this.hm(v, q); p.aL = this.T.tr.aL.at(t, m); p.aR = this.T.tr.aR.at(t, m); }
  poke() { this.pk = performance.now(); }
  /** hit by a snowball: for a moment they stare at whoever threw it, then see the funny side */
  oops() { if (!this.ow) return null; const u = (performance.now() - this.ow) / 1000; if (u > 2.1) { this.ow = 0; return null; } return { u, k: clamp(u / 0.1) * (1 - clamp((u - 1.6) / 0.5)) }; }
  say(at, line, loud) { this.lines.push({ at, dur: line.dur, env: line.env || "", loud }); return this; }
}

/* ---- people */
const U45 = Math.SQRT1_2;
export const HANDS = { // hand places in the actor's own space (for the left hand; the right is mirrored)
  rest: [0.235, 0.735, 0.055], hips: [0.205, 0.86, 0.09], chest: [0.07, 1.02, 0.2], chin: [0.035, 1.17, 0.2], up: [0.30, 1.72, 0.10], wide: [0.55, 1.25, 0.16], shrug: [0.38, 1.02, 0.22], out: [0.16, 1.05, 0.40], cheeks: [0.115, 1.27, 0.155], head: [0.13, 1.52, 0.09], knees: [0.10, 0.62, 0.30], lap: [0.10, 0.80, 0.24], hold: [0.13, 0.98, 0.29], fists: [0.16, 1.12, 0.26], cover: [0.05, 1.36, 0.23], behind: [0.10, 0.86, -0.17], cheer: [0.24, 1.60, 0.16],
};
export class Human extends Actor {
  constructor(tpl, parts = ["main"], o = {}) {
    const m = (h) => [-h[0], h[1], h[2]];
    super(tpl, parts, { hip: [0, 0, 0], turn: 0, lean: 0, side: 0, twist: 0, hp: 0, hy: 0, hr: 0, aL: HANDS.rest, aR: m(HANDS.rest), wL: [0, 0, 0], wR: [0, 0, 0], gL: 0.28, gR: 0.28, pL: 0, pR: 0, eL: [0.45, -0.7, -0.55], eR: [-0.45, -0.7, -0.55], fL: [0, 0, 0], fR: [0, 0, 0], toe: [0, 0], dist: 0, gait: 0, run: 0, life: 1, hug: 0 });
    const B = this.bind; this.len = { a: B.foreL.length(), f: B.handL.length(), l: B.shinL.length(), s: B.footL.length() }; this.big = o.head || 1.17; this.b.head.scale.setScalar(this.big); this.b.handL.scale.setScalar(o.hand || 1.18); this.b.handR.scale.setScalar(o.hand || 1.18);
    this.hold = { L: new THREE.Group(), R: new THREE.Group() }; for (const s of "LR") { const g = s === "L" ? 1 : -1; this.hold[s].position.set(g * U45 * 0.085, -U45 * 0.085, 0.005); this.b["hand" + s].add(this.hold[s]); }
  }
  hands(t, d, L, R, e) { const o = {}; if (L) o.aL = Array.isArray(L) ? L : HANDS[L]; if (R) { const h = Array.isArray(R) ? R : HANDS[R]; o.aR = Array.isArray(R) ? h : [-h[0], h[1], h[2]]; } return this.k(t, d, o, e); }
  sit(t, d = 0.5, h = 0.46, o = {}) { const y = h + 0.09 - 0.74; return this.k(t, d, { hip: [0, y, o.z ?? -0.06], fL: [0.02, 0, o.f ?? 0.33], fR: [-0.02, 0, o.f ?? 0.33] }); }
  stand(t, d = 0.5) { return this.k(t, d, { hip: [0, 0, 0], fL: [0, 0, 0], fR: [0, 0, 0] }); }
  update(t, cam, idl = t) {
    const p = this.T.read(t), b = this.b, B = this.bind, s = this.seed; this.place(p, t); if (!this.root.visible) return; this.arms(t, p);
    const life = p.life, ph = (p.dist / (0.62 + 0.5 * p.run)) * Math.PI, g = p.gait, sw = Math.sin(ph), cw = Math.cos(ph), breath = Math.sin(idl * 1.75 + s) * life, sp = this.speech(t), emph = sp ? sp.v : 0;
    // hips, spine, chest
    b.hips.position.set(B.hips.x + p.hip[0] + wob(idl * 0.5, s) * 0.006 * life, B.hips.y + p.hip[1] - 0.006 + breath * 0.002 + g * (Math.abs(cw) * 0.035 - 0.018) * (1 + p.run), B.hips.z + p.hip[2]);
    b.hips.rotation.set(p.lean * 0.45 + g * p.run * 0.12, p.turn * 0.4 + g * sw * 0.10, p.side * 0.35 + g * cw * 0.03); b.spine.rotation.set(p.lean * 0.3 + g * p.run * 0.06, p.twist * 0.4 - g * sw * 0.08, p.side * 0.3 + wob(idl * 0.6, s + 1) * 0.012 * life); b.chest.rotation.set(p.lean * 0.25 - breath * 0.012 - emph * 0.02, p.twist * 0.6 - g * sw * 0.12, p.side * 0.35);
    b.spine.scale.set(1 + breath * 0.006, 1, 1 + breath * 0.01);
    // legs: hips space is close enough to root space for the joints; feet stay planted
    const hipM = this._h || (this._h = new THREE.Matrix4()); hipM.compose(b.hips.position, b.hips.quaternion, b.hips.scale); const hq = _s.copy(b.hips.quaternion).invert();
    for (const [side, sg, foff, tp] of [["L", 1, p.fL, p.toe[0]], ["R", -1, p.fR, p.toe[1]]]) {
      const S = B["leg" + side], fw = g * (0.21 + 0.16 * p.run), a = ph + (sg > 0 ? 0 : Math.PI), T = new V3(0.085 * sg + foff[0], 0.075 + foff[1] + g * Math.max(0, Math.cos(a)) * (0.09 + 0.13 * p.run), foff[2] + Math.sin(a) * fw - g * p.run * 0.08);
      T.applyMatrix4(_m.copy(hipM).invert()); const pole = new V3(sg * 0.10, 0.05, 1).applyQuaternion(hq); reach(b["leg" + side].quaternion, b["shin" + side].quaternion, S, T, pole, this.len.l, this.len.s, new V3(0, -1, 0), new V3(1, 0, 0));
      const w = new Q().copy(b.hips.quaternion).multiply(b["leg" + side].quaternion).multiply(b["shin" + side].quaternion).invert(); b["foot" + side].quaternion.copy(w).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), tp + g * Math.max(0, -Math.sin(a - 0.6)) * 0.5));
    }
    // arms, solved in the chest's space so they ride with the body
    const cm = this._c || (this._c = new THREE.Matrix4()); cm.copy(hipM).multiply(_m.compose(b.spine.position, b.spine.quaternion, _a.set(1, 1, 1))).multiply(_n.compose(b.chest.position, b.chest.quaternion, _a.set(1, 1, 1))); const ci = _m.copy(cm).invert().clone();
    for (const [side, sg, tg, wr, gr, pt, el] of [["L", 1, p.aL, p.wL, p.gL, p.pL, p.eL], ["R", -1, p.aR, p.wR, p.gR, p.pR, p.eR]]) {
      const T = new V3(tg[0], tg[1], tg[2]);
      T.x += wob(idl * 0.8, s + sg) * 0.006 * life; T.y += breath * 0.004 + emph * 0.012; T.z += g * -sg * sw * (0.15 + 0.16 * p.run) + wob(idl * 0.7, s + 4 + sg) * 0.006 * life; T.y += g * p.run * 0.03;
      T.applyMatrix4(ci); const pole = new V3(el[0], el[1], el[2]), bd = new V3(sg * U45, -U45, 0), bh = new V3(-U45, -sg * U45, 0);
      reach(b["arm" + side].quaternion, b["fore" + side].quaternion, B["arm" + side], T, pole, this.len.a, this.len.f, bd, bh);
      const h = b["hand" + side].quaternion; h.setFromAxisAngle(bd, wr[0] * sg); h.multiply(_q.setFromAxisAngle(bh, wr[1])).multiply(_r.setFromAxisAngle(_a.set(0, 0, 1), wr[2] * sg));
      const cl = gr * 1.5, ax = -sg; b["fin" + side].rotation.set(0, 0, ax * cl); b["fiy" + side].rotation.set(0, 0, ax * cl * 1.05); const ci2 = cl * (1 - pt); b["idx" + side].rotation.set(0, 0, ax * ci2 * 0.95); b["idy" + side].rotation.set(0, 0, ax * ci2); b["thu" + side].rotation.set(-gr * 0.5, 0, ax * gr * 0.35);
    }
    // where the head is, then where it looks
    const rootM = _n.compose(this.root.position, this.root.quaternion, this.root.scale), hw = this.head.copy(B.neck).applyMatrix4(cm).add(_a.set(0, 0.26, 0.03).applyQuaternion(_q.setFromRotationMatrix(cm))).applyMatrix4(rootM);
    const d = this.gaze(t, hw, cam).clone().applyQuaternion(_q.setFromRotationMatrix(_m.copy(rootM).multiply(cm)).invert()); let yaw = Math.atan2(d.x, d.z), pit = -Math.asin(clamp(d.y, -1, 1)); const behind = Math.abs(yaw) > 2.2 ? 0.3 : 1; yaw = clamp(yaw, -1.25, 1.25) * behind; const low = clamp(pit, -0.75, 0.95); pit = clamp(pit, -0.75, 0.55); // the eyes do the rest, so hats and hair don't hide the face
    const jit = life * (sp ? 1.6 : 1), hy = yaw * 0.72 + p.hy + wob(idl * 0.55, s + 2) * 0.03 * jit, hx = pit * 0.66 + p.hp + wob(idl * 0.7, s + 6) * 0.02 * jit - emph * 0.05, hz = p.hr + wob(idl * 0.45, s + 8) * 0.025 * jit;
    b.neck.rotation.set(hx * 0.35, hy * 0.35, hz * 0.3); b.head.rotation.set(hx * 0.65, hy * 0.65, hz * 0.7, "YXZ");
    const ex = clamp(low - pit * 0.66, -0.4, 0.45) + (hash(Math.floor(idl * 1.1 + s)) - 0.5) * 0.05 * life, ey = clamp(yaw - yaw * 0.72, -0.55, 0.55) + (hash(Math.floor(idl * 0.9 + s * 2)) - 0.5) * 0.08 * life; b.eyeL.rotation.set(ex, ey, 0); b.eyeR.rotation.set(ex, ey, 0);
    if (b.hairB) { const v = (this.T.tr.hy.at(t) - this.T.tr.hy.at(t - 0.14)) * 0.5 + (this.T.tr.yaw.at(t) - this.T.tr.yaw.at(t - 0.14)) * 0.5; b.hairB.rotation.set(-hx * 0.55 + g * Math.abs(cw) * 0.06, -hy * 0.35 - clamp(v, -0.5, 0.5), -hz * 0.5 + g * sw * 0.05 + wob(idl, s) * 0.01); }
    // face
    const m = this.mood(t), bl = this.blink(idl) * (m.l > 0.2 ? 1 : 0), open = clamp(m.l * (p.lid), 0, 1.75) * (1 - bl); const lid = lerp(0.36, -0.62, clamp(open * 0.92, 0, 1.4)) + ex * 0.5; b.lidL.rotation.x = b.lidR.rotation.x = lid;
    const br = m.b + p.brow + emph * 0.28, ti = m.a + p.tilt; for (const [n, sg] of [["browL", 1], ["browR", -1]]) { b[n].position.set(B[n].x - sg * Math.max(0, ti) * 0.004, B[n].y + br * 0.0135 - Math.max(0, ti) * 0.006, B[n].z + 0.003); b[n].rotation.set(0, 0, sg * ti * 0.30); }
    const mw = this.mouthNow(t, { ...m.m, ...p.mouth }); this.pup.setMouth(mw); b.jaw.position.y = B.jaw.y - (mw.ah || 0) * 0.012 - (mw.scream || 0) * 0.024 - (mw.grin || 0) * 0.005;
  }
}

/* ---- Cornbot */
export class Corn extends Actor {
  constructor(tpl, parts = ["main"], size = 1) {
    super(tpl, parts, { lean: 0, side: 0, twist: 0, hp: 0, hy: 0, hr: 0, aL: [0.215, 0.165, 0.05], aR: [-0.215, 0.165, 0.05], wL: [0, 0, 0], wR: [0, 0, 0], eL: [0.6, -0.4, -0.5], eR: [-0.6, -0.4, -0.5], dist: 0, gait: 0, run: 0, tip2: 0, legs: 0, eye: 1, life: 1, lift: 0, shut: 0 }); this.set({ size }); const B = this.bind; this.la = B.foreL.length(); this.lb = B.handL.length();
    this.hold = { L: new THREE.Group(), R: new THREE.Group() }; for (const s of "LR") { this.hold[s].position.set((s === "L" ? 1 : -1) * 0.03, -0.04, 0.02); this.b["hand" + s].add(this.hold[s]); } this.bd = {}; for (const s of "LR") this.bd[s] = [B["fore" + s].clone().normalize(), B["hand" + s].clone().normalize()];
  }
  hands(t, d, L, R, e) { const o = {}; if (L) o.aL = L; if (R) o.aR = R; return this.k(t, d, o, e); }
  update(t, cam, idl = t) {
    const p = this.T.read(t), b = this.b, B = this.bind, s = this.seed; this.place(p, t); if (!this.root.visible) return; this.arms(t, p);
    const g = p.gait, ph = (p.dist / (0.17 * p.size * (1 + p.run))) * Math.PI, sw = Math.sin(ph), cw = Math.cos(ph), breath = Math.sin(idl * 2.3 + s) * p.life, sp = this.speech(t), emph = sp ? sp.v : 0, tap = Math.sin(idl * 5.2 + s) * 0.012 * p.life;
    b.body.position.set(B.body.x, B.body.y + g * Math.abs(cw) * 0.022 + breath * 0.002, 0); b.body.rotation.set(p.lean * 0.6 + g * p.run * 0.18, p.twist * 0.5 + g * sw * 0.12, p.side * 0.6 + g * cw * (0.09 + 0.05 * p.run) + tap); b.body.scale.set(1 - emph * 0.02, 1 + breath * 0.012 + emph * 0.045, 1 - emph * 0.02);
    const rm = _n.compose(this.root.position, this.root.quaternion, this.root.scale), hw = this.head.set(0, 0.37, 0.1).applyQuaternion(b.body.quaternion).applyMatrix4(rm);
    const d = this.gaze(t, hw, cam).clone().applyQuaternion(_q.copy(this.root.quaternion).multiply(b.body.quaternion).invert()); let yaw = clamp(Math.atan2(d.x, d.z), -1.5, 1.5), pit = clamp(-Math.asin(clamp(d.y, -1, 1)), -0.6, 0.6);
    b.body.rotation.y += yaw * 0.35; b.top.rotation.set(pit * 0.30 + p.hp + p.lean * 0.25, yaw * 0.42 + p.hy + wob(idl * 0.6, s) * 0.03 * p.life, p.hr + p.side * 0.3 + wob(idl * 0.5, s + 3) * 0.03 * p.life);
    const lag = (n, k) => (this.T.tr[n].at(t) - this.T.tr[n].at(t - 0.11)) * k, vy = (this.T.tr.pos.at(t)[1] - this.T.tr.pos.at(t - 0.09)[1]) * 3; b.leaf.rotation.set(-p.lean * 0.3 + Math.sin(idl * 3.1 + s) * 0.05 + g * cw * 0.12 - vy * 0.3, -lag("yaw", 0.4), -p.side * 0.4 - lag("side", 0.8) + Math.sin(idl * 2.3) * 0.04); b.leafL.rotation.z = -vy * 0.5 + Math.sin(idl * 2.9) * 0.05 - emph * 0.12; b.leafR.rotation.z = vy * 0.5 - Math.sin(idl * 2.7) * 0.05 + emph * 0.12;
    for (const [n, sg] of [["legL", 1], ["legR", -1]]) { const a = ph + (sg > 0 ? 0 : Math.PI); b[n].position.set(B[n].x, B[n].y + g * Math.max(0, Math.cos(a)) * 0.03 + p.lift, B[n].z); b[n].rotation.set(-Math.sin(a) * g * (0.55 + 0.3 * p.run) - p.legs, 0, 0); } // legs hang off the body bone
    for (const [side, sg, tg, el, wr] of [["L", 1, p.aL, p.eL, p.wL], ["R", -1, p.aR, p.eR, p.wR]]) {
      const T = new V3(tg[0] + wob(idl, s + sg) * 0.004, tg[1] - 0.1 + emph * 0.014 * (1 + sg * Math.sin(t * 7)), tg[2] + g * -sg * sw * 0.07), S = B["arm" + side], [d1, d2] = this.bd[side]; const D = _a.subVectors(T, S), L = clamp(D.length(), 0.03, (this.la + this.lb) * 1.5), st = Math.max(1, L / ((this.la + this.lb) * 0.985)); D.normalize();
      const la = this.la * st, lb = this.lb * st, LL = Math.min(L, (la + lb) * 0.995), ca = clamp((la * la + LL * LL - lb * lb) / (2 * la * LL), -1, 1), sa = Math.sqrt(1 - ca * ca), P = _b.set(el[0], el[1], el[2]); P.addScaledVector(D, -P.dot(D)).normalize();
      const u = new V3().copy(D).multiplyScalar(ca).addScaledVector(P, sa), v = new V3().copy(D).multiplyScalar(LL).addScaledVector(u, -la).normalize(); b["arm" + side].quaternion.setFromUnitVectors(d1, u); b["arm" + side].scale.setScalar(1); b["fore" + side].position.copy(B["fore" + side]).multiplyScalar(st); _q.setFromUnitVectors(d2, v); b["fore" + side].quaternion.copy(_r.copy(b["arm" + side].quaternion).invert()).multiply(_q); b["hand" + side].position.copy(B["hand" + side]).multiplyScalar(st); b["hand" + side].rotation.set(wr[0], wr[1] * sg, wr[2] * sg);
    }
    const m = this.mood(t), bl = Math.max(this.blink(idl) * (m.l > 0.2 ? 1 : 0), p.shut), open = clamp(m.l * p.lid, 0, 1.5) * (1 - bl); for (const n of ["eyeL", "eyeR"]) { b[n].scale.set(lerp(1.05, 1, clamp(open)) * p.eye, Math.max(0.09, open) * p.eye, 1); }
    const br = m.b + p.brow + emph * 0.3, ti = m.a + p.tilt; for (const [n, sg] of [["browL", 1], ["browR", -1]]) { b[n].position.set(B[n].x, B[n].y + br * 0.012 - Math.max(0, ti) * 0.005, B[n].z - br * 0.003); b[n].rotation.set(0, 0, sg * ti * 0.35); } this.pup.setMouth(this.mouthNow(t, { ...m.m, ...p.mouth }));
  }
}

/* ---- Commander */
export const DOG = { stand: {}, sit: { hy: -0.30, hz: -0.05, bp: -0.62, cp: -0.10, np: 0.52, back: [0, 0, 0.17] }, leg: { bp: 0.05, side: -0.16, np: -0.12 }, crouch: { hy: -0.36, bp: 0.02, np: 0.62, back: [0, 0, 0.15], front: [0, 0, 0.18] }, up: { hy: 0.02, hz: -0.02, bp: -1.08, cp: -0.12, np: 0.75, back: [0, 0, 0.18] } };
export class Dog extends Actor {
  constructor(tpl, parts = ["main", "tongue"]) {
    super(tpl, parts, { hy: 0, hz: 0, bp: 0, cp: 0, np: 0, ny: 0, hp: 0, hyaw: 0, hr: 0, side: 0, jaw: 0, ear: 0, wag: 0.4, back: [0, 0, 0], front: [0, 0, 0], FL: [0, 0, 0], FR: [0, 0, 0], BL: [0, 0, 0], BR: [0, 0, 0], paws: 0, dist: 0, gait: 0, run: 0, life: 1, pant: 0 }); const B = this.bind; this.len = { f: B.fshinL.length(), g: B.fpawL.length(), b: B.bshinL.length(), s: B.bhockL.length() }; this.hockOff = B.bpawL.clone().negate();
  }
  pose(t, d, n, extra = {}) { const z = { hy: 0, hz: 0, bp: 0, cp: 0, np: 0, side: 0, back: [0, 0, 0], front: [0, 0, 0], BL: [0, 0, 0], BR: [0, 0, 0], FL: [0, 0, 0], FR: [0, 0, 0], paws: n === "up" ? 1 : 0 }; return this.k(t, d, { ...z, ...DOG[n], ...extra }); }
  update(t, cam, idl = t) {
    const p = this.T.read(t), b = this.b, B = this.bind, s = this.seed; this.place(p, t); if (!this.root.visible) return; const g = p.gait, ph = (p.dist / (0.42 + 0.35 * p.run)) * Math.PI, breath = Math.sin(idl * (2.2 + p.pant * 12)) * p.life;
    b.hips.position.set(B.hips.x, B.hips.y + p.hy + g * Math.abs(Math.sin(ph)) * 0.02 * (1 + p.run * 2), B.hips.z + p.hz); b.hips.rotation.set(p.bp + g * p.run * Math.sin(ph) * 0.10, 0, p.side); b.chest.rotation.set(p.cp - g * p.run * Math.sin(ph) * 0.12, 0, -p.side * 0.5); b.chest.scale.set(1 + breath * 0.012, 1 + breath * 0.012, 1);
    const hm = new THREE.Matrix4().compose(b.hips.position, b.hips.quaternion, b.hips.scale), cm = hm.clone().multiply(_n.compose(b.chest.position, b.chest.quaternion, _a.set(1, 1, 1)));
    const leg = (up, lo, S, T, M, la, lb, pole, hinge) => { T.applyMatrix4(_m.copy(M).invert()); const q = new Q().setFromRotationMatrix(M).invert(); reach(b[up].quaternion, b[lo].quaternion, S, T, pole.applyQuaternion(q), la, lb, new V3(0, -1, 0), hinge); return new Q().setFromRotationMatrix(M).multiply(b[up].quaternion).multiply(b[lo].quaternion); };
    for (const [side, sg] of [["L", 1], ["R", -1]]) {
      const st = (o) => { const a = ph + o; return [g * Math.sin(a) * (0.13 + 0.12 * p.run), g * Math.max(0, Math.cos(a)) * (0.07 + 0.06 * p.run)]; };
      let [z, y] = st(sg > 0 ? 0 : p.run > 0.5 ? 0.5 : Math.PI); const f = p["F" + side]; let T = new V3(0.088 * sg + f[0], 0.055 + f[1] + y, 0.155 + f[2] + p.front[2] + z); if (p.paws > 0) { const U = new V3(sg * 0.09, -0.24 + 0.05 * Math.sin(t * 9 + sg), 0.21).applyMatrix4(cm); T.lerp(U, p.paws); }
      let w = leg("fleg" + side, "fshin" + side, B["fleg" + side], T, cm, this.len.f, this.len.g, new V3(0, 0, -1), new V3(-1, 0, 0)); b["fpaw" + side].quaternion.copy(w.invert()).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), p.paws * 1.0));
      [z, y] = st(sg > 0 ? (p.run > 0.5 ? 2.6 : Math.PI) : p.run > 0.5 ? 3.0 : 0); const k = p["B" + side], hk = new V3(0.092 * sg + k[0], 0.045 + k[1] + y, -0.345 + k[2] + p.back[2] + z).add(new V3(0, 0.155, -0.025)); w = leg("bleg" + side, "bshin" + side, B["bleg" + side], hk, hm, this.len.b, this.len.s, new V3(sg * 0.1, 0.1, 1), new V3(1, 0, 0)); b["bhock" + side].quaternion.copy(w.invert()); b["bpaw" + side].rotation.set(0, 0, 0);
    }
    const rm = _n.compose(this.root.position, this.root.quaternion, this.root.scale).clone(), nm = rm.clone().multiply(cm); this.head.copy(B.neck).add(_a.set(0, 0.24, 0.16)).applyMatrix4(nm);
    const d = this.gaze(t, this.head, cam).clone().applyQuaternion(_q.setFromRotationMatrix(nm).multiply(_r.setFromAxisAngle(_a.set(1, 0, 0), p.np)).invert()), yaw = clamp(Math.atan2(d.x, d.z), -1.1, 1.1) * (d.z < -0.5 ? 0.4 : 1), pit = clamp(-Math.asin(clamp(d.y, -1, 1)), -0.7, 0.7);
    b.neck.rotation.set(p.np + pit * 0.35, yaw * 0.45 + p.ny, 0); b.head.rotation.set(pit * 0.5 + p.hp + wob(idl * 0.7, s) * 0.03, yaw * 0.4 + p.hyaw + wob(idl * 0.5, s + 2) * 0.04, p.hr); const ey = clamp(yaw * 0.25, -0.4, 0.4); b.eyeL.rotation.set(pit * 0.15, ey, 0); b.eyeR.rotation.set(pit * 0.15, ey, 0);
    const m = this.mood(t), sp = this.speech(t), open = clamp(m.l * p.lid, 0, 1.6) * (1 - this.blink(idl)); b.lidL.rotation.x = b.lidR.rotation.x = lerp(0.42, -0.55, clamp(open * 0.8, 0, 1.3)); for (const [n, sg] of [["browL", 1], ["browR", -1]]) { b[n].position.set(B[n].x, B[n].y + (m.b + p.brow) * 0.008, B[n].z); b[n].rotation.z = sg * m.a * 0.4; }
    b.jaw.rotation.x = p.jaw * 0.5 + p.pant * (0.22 + 0.06 * Math.sin(idl * 14)) + (sp ? sp.v * 0.6 : 0); const e = p.ear; b.earL.rotation.set(-e * 0.9, 0, -e * 0.55 + Math.sin(idl * 1.7) * 0.04); b.earR.rotation.set(-e * 0.9, 0, e * 0.55 - Math.sin(idl * 1.9) * 0.04); b.tail.rotation.set(-p.wag * 0.2, Math.sin(idl * 15) * p.wag * 0.65, 0);
  }
}
