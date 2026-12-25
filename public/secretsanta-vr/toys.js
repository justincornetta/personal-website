// What your own hands can do while the story plays: throw snowballs, trip the lasers, and find the golden bell hidden in every scene.
import * as THREE from "three";
import { clayMat } from "./clay.js";
import { EASE, clamp, lerp } from "./actor.js";
import { Dots, glowDisc, rnd } from "./fx.js";
import { Clump, P, make, paint, plate } from "./props.js";
import { Sound } from "./sound.js";

const V3 = THREE.Vector3, G = 6.4, N = 14;
/** where the bell hides in each scene; all of them can be reached with a pointing hand */
export const BELLS = {
  s1: [1.42, 1.62, -1.30], s2: [2.42, 1.70, -0.55], s3: [-1.72, 1.55, -0.75], s4: [2.25, 1.02, 0.12], s5: [-1.30, 1.72, 2.05], s6: [-2.12, 1.98, -0.55], s7: [-1.92, 1.05, 1.02],
  s8: [2.35, 1.95, 0.95], s9: [0.35, 1.62, 2.12], s10a: [3.30, 2.05, 0.75], s10b: [1.32, 1.52, 0.35], s11: [3.55, 1.60, 0.95], s12: [-2.62, 1.12, 0.85], s13: [2.55, 1.15, 0.80],
};
/** what a snowball can land on: the room, then its big furniture, each as [low corner, high corner] */
const SOLID = {
  hill: [[[-40, 0, -40], [40, 60, 40]], [[-0.80, 0, -2.34], [0.80, 2.30, -2.22]], [[-1.15, 0, 5.3], [2.6, 3.4, 8.3]]],
  office: [[[-2.52, 0, -2.52], [2.52, 2.62, 2.32]], [[-2.05, 0, -2.52], [0.12, 0.77, -1.68]], [[-2.58, 0, -1.12], [-2.32, 1.76, 0.02]], [[-2.35, 0, 0.75], [-1.55, 0.72, 1.55]], [[1.66, 0.2, -2.4], [2.40, 1.35, -1.6]], [[-0.52, 0, 1.92], [1.18, 0.72, 2.32]], [[2.07, 0, 1.69], [2.52, 1.18, 2.15]]],
  kitchen: [[[-2.62, 0, -2.50], [2.62, 2.58, 2.32]], [[-2.56, 0, -2.52], [1.18, 0.92, -1.90]], [[-2.58, 0, -1.60], [-1.92, 1.77, -0.90]], [[1.20, 0.68, -1.02], [2.24, 0.75, -0.22]], [[-0.16, 0, 1.89], [1.40, 0.90, 2.32]], [[-0.16, 0.90, 2.12], [1.40, 2.15, 2.32]], [[-2.55, 0, -0.53], [-2.07, 0.86, 0.97]]],
  living: [[[-3.30, 0, -3.30], [3.30, 2.76, 2.32]], [[-3.36, 0, -2.05], [-2.92, 2.0, -0.55]], [[-3.15, 0, 0.35], [-2.35, 0.72, 1.15]], [[-0.12, 0, 1.77], [1.36, 0.76, 2.32]], [[-0.12, 0.76, 2.03], [1.36, 1.26, 2.32]], [[0.26, 0.40, 1.20], [0.98, 0.52, 1.53]], [[-2.13, 0, 1.90], [-0.51, 0.75, 2.32]], [[3.00, 0, 0.85], [3.30, 2.05, 1.35]]],
  vault: [[[-1.62, 0, -9.0], [1.62, 3.06, 2.12]], [[-0.45, 0, -3.72], [0.45, 0.66, -2.88]]],
  terminal: [[[-7.4, 0, -6.6], [7.4, 4.15, 2.92]], [[5.10, 0, 1.74], [7.10, 1.08, 2.22]], [[-1.86, 0, 2.23], [-0.98, 2.0, 2.92]], [[-2.86, 0, 2.23], [-1.98, 2.0, 2.92]], [[-5.62, 0, -0.37], [-1.48, 0.42, 1.47]]], cyber: [[[-9, 0, -9], [9, 30, 9]]],
  theater: [[[-4.65, -0.35, -3.45], [4.65, 3.95, 4.35]], [[-4.7, -0.4, -4.5], [4.7, 0, -1.0]]],
};
const a = new V3(), b = new V3(), c = new V3(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), UP = new V3(0, 1, 0);
/** distance from a point to the line between two others; leaves the nearest place in `out` */
function toLine(p, A, B, out) { out.copy(B).sub(A); const k = clamp(((p.x - A.x) * out.x + (p.y - A.y) * out.y + (p.z - A.z) * out.z) / (out.lengthSq() || 1)); return out.multiplyScalar(k).add(A).distanceTo(p); }

export class Toys {
  /** poke(actor, place): what a character does when something touches it */
  constructor({ scene, film, buzz, sparkle, poke }) {
    Object.assign(this, { film, buzz, sparkle, poke }); this.clock = 0; this.g = new THREE.Group(); scene.add(this.g); this.found = new Set(); film.bells = { n: 0, of: Object.keys(BELLS).length };
    const geo = new Clump().ball(0.044, { c: "#dfe6f0", seg: 14, sss: 0.4 }).ball(0.020, { c: "#dfe6f0", at: [0.028, 0.018, 0.014], seg: 8, sss: 0.4 }).ball(0.017, { c: "#d6dfec", at: [-0.026, -0.012, 0.024], seg: 8, sss: 0.4 }).done(); geo.setAttribute("icol", new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3));
    this.m = new THREE.InstancedMesh(geo, clayMat({ inst: true }), N); this.m.frustumCulled = false; this.m.layers.enable(1); this.m.visible = false; this.g.add(this.m); this.balls = Array.from({ length: N }, () => ({ st: 0, t: 0, p: new V3(), v: new V3(), n: new V3(0, 1, 0), off: new V3() }));
    this.bits = []; this.bk = 0; this.dots = new Dots(150, (i, t, o) => { const s = this.bits[i], u = s ? (t - s.t) / s.l : 2; if (u < 0 || u > 1) { o.a = 0; return; } const w = u * s.l; o.x = s.p.x + s.v.x * w; o.y = Math.max(0.01, s.p.y + s.v.y * w - 2.6 * w * w); o.z = s.p.z + s.v.z * w; o.s = s.s * (1 - 0.4 * u); [o.r, o.g, o.b] = s.c; o.a = 1 - u * u; }, { hard: 0.45 }); this.g.add(this.dots.m);
    // the bell
    const B = (this.bell = new THREE.Group()); B.visible = false; this.g.add(B); this.ring = new THREE.Group(); B.add(this.ring); this.ring.add(make((k) => { k.ball(0.052, { c: "#dda531", gloss: 0.9, glow: 0.05, seg: 22 }).ring(0.0525, 0.0052, { c: "#f6d272", gloss: 0.9, r: [Math.PI / 2, 0, 0], seg: 30, glow: 0.05 }).ring(0.0512, 0.0042, { c: "#3a2508", arc: Math.PI, r: [Math.PI, 0, 0], seg: 20 }).ring(0.013, 0.004, { c: "#c98f22", at: [0, 0.062, 0], gloss: 0.8, seg: 14 }); for (const g of [1, -1]) k.ball(0.009, { c: "#3a2508", at: [g * 0.0505, 0, 0], seg: 8 }); }));
    const bow = P.bow("#b3332f", 0.085); bow.position.y = 0.062; this.ring.add(bow); this.halo = glowDisc(0.44, "#ffca5c", 0.5); B.add(this.halo); this.at = new V3(); this.got = -1;
  }
  /* ---- snowballs */
  get allowed() { const f = this.film; return f.mode === "play" && !!f.shot && f.dark < 0.6; }
  burst(p, n, v, col = [0.93, 0.96, 1], s = 1) { for (let i = 0; i < n; i++) { const k = this.bk++ % 150, r = (z) => rnd(this.bk * 1.7 + z) - 0.5; this.bits[k] = { t: this.clock, l: 0.35 + 0.5 * rnd(this.bk), p: p.clone(), v: new V3(r(1) * 2.2 * s + (v?.x || 0), r(2) * 1.8 * s + 0.9 * s + (v?.y || 0), r(3) * 2.2 * s + (v?.z || 0)), s: (0.016 + 0.030 * rnd(this.bk + 4)) * (0.6 + 0.4 * s), c: col }; } }
  take() { return this.balls.find((q) => !q.st) || this.balls.filter((q) => q.st > 2).sort((x, y) => x.t - y.t)[0] || null; }
  grab(h) { if (h.ball || !this.allowed) return false; const q = this.take(); if (!q) return false; Object.assign(q, { st: 1, t: this.clock, h, who: null }); q.p.copy(h.p); h.ball = q; h.trail = []; this.buzz(h, 0.25, 30); this.burst(h.p, 8, null, undefined, 0.5); Sound.play("squish", h.p, 0.5, { rate: 1.5 }); return true; }
  /** remembers where a hand has just been, to know how hard it throws */
  track(h) { const L = (h.trail ||= []); L.push([this.clock, h.p.x, h.p.y, h.p.z]); while (L.length > 2 && this.clock - L[0][0] > 0.11) L.shift(); }
  letgo(h) {
    const q = h.ball; if (!q) return; h.ball = null; const L = h.trail || [], z = L[L.length - 1], y = L[0]; q.v.set(0, 0, 0); if (z && y && z[0] > y[0]) q.v.set(z[1] - y[1], z[2] - y[2], z[3] - y[3]).multiplyScalar(1 / (z[0] - y[0])); const sp = q.v.length(); if (sp > 0.8) q.v.multiplyScalar(Math.min(1.45, 11 / sp)); this.fly(q);
  }
  /** a click on a flat screen throws one from where you stand */
  toss(o, d) { if (!this.allowed) return; const q = this.take(); if (!q) return; Object.assign(q, { st: 1, who: null }); q.p.copy(o).addScaledVector(d, 0.35); q.p.y -= 0.22; q.v.copy(d).multiplyScalar(7.5); q.v.y += 1.0; this.fly(q); }
  fly(q) { q.st = 2; q.t = this.clock; const hard = Math.hypot(q.v.x, q.v.z); if (hard > 1.2) { this.aim(q, hard); Sound.play("whoosh", q.p, 0.35, { rate: 1.7 }); } }
  /** a little help from above: a throw that nearly points at somebody lands on them */
  aim(q, hs) {
    let best = null, near = Math.cos(0.32); for (const w of this.marks()) { const x = w.p.x - q.p.x, z = w.p.z - q.p.z, d = Math.hypot(x, z); if (d < 0.35 || d > 10) continue; const k = (x * q.v.x + z * q.v.z) / (d * hs); if (k > near) { near = k; best = { w, x, z, d }; } }
    if (!best) return; const sp = clamp(hs, 2.4 + best.d * 0.8, 10), T = best.d / sp; q.v.set(lerp(q.v.x, (best.x / best.d) * sp, 0.88), lerp(q.v.y, (best.w.p.y - q.p.y) / T + 0.5 * G * T, 0.85), lerp(q.v.z, (best.z / best.d) * sp, 0.88));
  }
  /** everyone and everything that minds being hit */
  marks() { const S = this.film.shot, L = []; if (!S) return L; for (const w of S.actors) if (w.root.visible && w.head && w.root.scale.y > 0.2) L.push({ p: w.head, r: 0.17 * w.root.scale.x, a: w }); for (const w of [...(S.targets || []), ...(this.film.set[this.film.lk]?.userData.marks || [])]) if (!w.on || w.on()) L.push({ p: w.o.getWorldPosition(w.p ||= new V3()).add(a.set(0, w.up ?? 0.14, 0)), r: w.r ?? 0.2, w }); return L; }
  splat(q, n, who) { q.st = 3; q.t = this.clock; q.n.copy(n); q.who = null; this.burst(q.p, 14, c.copy(q.v).multiplyScalar(-0.10)); Sound.play("splat", q.p, who ? 0.9 : 0.55, { rate: who ? 1.1 : 1.35 }); if (who) { const o = who.a ? who.a.b.head || who.a.b.top || who.a.root : who.w.o; q.who = o; o.updateWorldMatrix(true, false); q.off.copy(q.p); o.worldToLocal(q.off); if (who.a) { who.a.ow = performance.now(); this.poke(who.a, q.p); } else who.w.hit?.(q.p); } }
  step(q, dt) {
    const S = this.film.shot, room = SOLID[this.film.def?.set] || SOLID.cyber, set = S?.walls ? room.concat(S.walls(this.film.t)) : room, n = Math.max(1, Math.ceil((q.v.length() * dt) / 0.06)), d = dt / n;
    for (let i = 0; i < n; i++) {
      b.copy(q.p); q.v.y -= G * d; q.p.addScaledVector(q.v, d);
      for (const w of this.marks()) if (q.p.distanceTo(w.p) < w.r + 0.04) { c.copy(q.p).sub(w.p).normalize(); q.p.copy(w.p).addScaledVector(c, w.r * 0.92); return this.splat(q, c.clone(), w); }
      for (const w of S?.actors || []) if (w.root.visible && w.head) { const z = w.root.scale.x; a.copy(w.root.position); a.y += 0.12 * z; if (toLine(q.p, a, w.head, c) < 0.17 * z + 0.03) { a.copy(q.p).sub(c).normalize(); q.p.copy(c).addScaledVector(a, 0.17 * z); return this.splat(q, a.clone(), { a: w }); } }
      for (const z of S?.zaps || []) if (z.m.visible && toLine(q.p, z.a, z.b, c) < 0.05) { this.burst(q.p, 16, null, [1, 0.75, 0.4]); Sound.play("sizzle", q.p, 0.9, { rate: 1.6 }); q.st = 0; return; }
      for (let k = 0; k < set.length; k++) { const [L, H] = set[k], inside = q.p.x > L[0] && q.p.x < H[0] && q.p.y > L[1] && q.p.y < H[1] && q.p.z > L[2] && q.p.z < H[2]; if (k ? !inside : inside) continue; c.set(0, 0, 0); let e = 9; for (const [ax, i0] of [["x", 0], ["y", 1], ["z", 2]]) for (const [v, g] of [[L[i0], k ? -1 : 1], [H[i0], k ? 1 : -1]]) { const w = Math.abs(q.p[ax] - v); if ((k || (g > 0 ? q.p[ax] < v : q.p[ax] > v)) && w < e) { e = w; c.set(0, 0, 0); c[ax] = g; this.wall = [ax, v]; } } if (this.wall) q.p[this.wall[0]] = this.wall[1]; return this.splat(q, c.clone()); }
    }
    if (this.clock - q.t > 6) q.st = 0;
  }
  /* ---- the golden bell */
  hide(S, id) { this.S = S; this.got = -1; this.next = 5; this.label?.removeFromParent(); this.label = null; const p = BELLS[id]; this.here = !!p && !this.found.has(id); if (p) { this.at.set(...p); this.bell.position.copy(this.at); } this.id = id; }
  get target() { return this.here && this.got < 0 && this.bell.visible && this.film.mode === "play" ? this.at : null; }
  ringIt(h) {
    this.got = this.clock; this.found.add(this.id); const n = (this.film.bells.n = this.found.size), all = this.film.bells.of; this.sparkle(this.at, 34); this.buzz(h, 0.9, 120); Sound.play("sleighbell", this.at, 1.1); Sound.play("ding", this.at, 0.8, { rate: [1, 1.122, 1.26, 1.498, 1.682][(n - 1) % 5] * (n > 5 ? (n > 10 ? 1.5 : 1.25) : 1) }); if (n === all) { Sound.play("tada", null, 0.8); Sound.play("choir", null, 0.6); }
    const t = paint(900, 260, (x, w) => { x.clearRect(0, 0, w, 260); x.shadowColor = "#1a1206"; x.shadowBlur = 22; x.fillStyle = "#ffdf8f"; x.font = "700 118px Fraunces, serif"; x.fillText(`Golden bell ${n} of ${all}`, w / 2, 90, w - 40); x.fillStyle = "#fbf6ec"; x.font = "600 56px Fredoka, sans-serif"; x.fillText(n === all ? "You found them all!" : n === 1 ? "One is hidden in every scene" : "Ring-a-ling!", w / 2, 200); }); this.label = plate(t, 0.62, 0.179, { clear: true, glow: 0.8 }); this.label.renderOrder = 8; this.g.add(this.label);
  }
  bellTick(dt, t) {
    const B = this.bell, far = this.film.head.distanceTo(this.at), T = this.clock; if (!this.here) { B.visible = false; } else if (this.got < 0) {
      const k = EASE.pop(clamp((t - 2.6) / 0.7)); B.visible = k > 0.001 && this.film.mode === "play"; B.scale.setScalar(k || 1e-4); B.position.set(this.at.x, this.at.y + 0.018 * Math.sin(T * 1.7), this.at.z); this.ring.rotation.set(0.18 * Math.sin(T * 2.3), T * 0.9, 0.22 * Math.sin(T * 2.9)); this.halo.material.uniforms.k.value = 0.34 + 0.16 * Math.sin(T * 2.6);
      if (B.visible && (this.next -= dt) < 0) { this.next = 6.5; Sound.play("sleighbell", this.at, 0.16, { near: 1.2, rate: 1.3 }); }
    } else {
      const u = T - this.got; B.visible = u < 1.5; B.position.y = this.at.y + 0.30 * EASE.out(clamp(u / 0.9)); this.ring.rotation.set(0, T * 14 * (1 - 0.5 * clamp(u)), 0.5 * Math.sin(u * 26) * (1 - clamp(u / 1.2))); B.scale.setScalar(Math.max(1e-4, (1 + 0.5 * Math.sin(clamp(u / 0.5) * Math.PI)) * (1 - EASE.in(clamp((u - 0.9) / 0.6))))); this.halo.material.uniforms.k.value = 1.1 * (1 - clamp(u / 1.4));
      if (this.label) { const s = clamp(far / 1.5, 0.75, 2.4) * EASE.pop(clamp((u - 0.15) / 0.5)) * (1 - EASE.in(clamp((u - 3.0) / 0.4))); this.label.visible = s > 0.001; this.label.scale.setScalar(s || 1e-4); this.label.position.copy(this.at).lerp(this.film.head, Math.min(0.45, 0.3 / far)); this.label.position.y = this.at.y - 0.05 + 0.05 * EASE.out(clamp(u / 1.2)); this.label.lookAt(this.film.head); if (u > 3.5) { this.label.material.uniforms.uMap.value.dispose(); this.label.removeFromParent(); this.label = null; } }
    }
    if (B.visible) this.halo.lookAt(this.film.head);
  }
  /* ---- every frame */
  update(dt, clock, hands, busy) {
    this.clock = clock; const S = this.film.shot; if (S !== this.S) { for (const q of this.balls) { if (q.h) q.h.ball = null; q.st = 0; q.h = null; } this.hide(S, S ? this.film.def.id : null); }
    if (!busy) this.bellTick(dt, this.film.t);
    if (S?.zaps && !busy) for (const h of hands) { if (!h.src || !h.mitt.visible) continue; for (const z of S.zaps) if (z.m.visible && toLine(h.p, z.a, z.b, c) < 0.075) { if ((h.zap || 0) < clock) { h.zap = clock + 0.16; this.burst(c, 7, null, [1, 0.72, 0.35], 0.8); this.buzz(h, 0.7, 60); if ((this.zz || 0) < clock) { this.zz = clock + 0.5; Sound.play("zap", c.clone(), 0.8, { rate: 1.2 }); } } break; } }
    let any = false; this.balls.forEach((q, i) => {
      let s = 0, f = 1; q0.identity();
      if (q.st === 1) { if (!q.h?.src || busy || !this.allowed) { if (q.h) q.h.ball = null; q.st = 0; } else { q.p.copy(q.h.p).add(a.set(0, 0, 1).applyQuaternion(q.h.mitt.quaternion).multiplyScalar(q.h.palm ?? 0.05)); s = EASE.pop(clamp((clock - q.t) / 0.25)); q0.copy(q.h.mitt.quaternion); } }
      if (q.st === 2) { if (!busy) this.step(q, dt); s = 1; q0.setFromAxisAngle(UP, clock * 9 + i); }
      if (q.st === 3) { const u = clock - q.t; if (u > 5) q.st = 0; else { if (q.who) { q.p.copy(q.off); q.who.localToWorld(q.p); } s = 1.25 * (1 - EASE.in(clamp((u - 4.3) / 0.7))); f = 0.34; q0.setFromUnitVectors(UP, q.n); } }
      if (q.st && s > 1e-3) { any = true; this.m.setMatrixAt(i, m4.compose(q.p, q0, c.set(s, s * f, s))); } else this.m.setMatrixAt(i, m4.makeScale(1e-5, 1e-5, 1e-5));
    });
    this.m.visible = any; if (any) this.m.instanceMatrix.needsUpdate = true; this.dots.update(clock);
  }
}
