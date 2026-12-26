// The town, but it wants you gone. Every character gets glowing red eyes,
// health, a way of moving and a way of hurting you.
import * as THREE from "three";
import { Vox, jit, hash, LAMP, voxMat } from "./voxel.js";
import * as M from "./models.js";
import { bite, march } from "./gore.js";
import { PLACES } from "./world.js";
import { Sound } from "./sound.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const INK = 0x1b1b22, EVIL = LAMP + 0xff2f1a, WOOD = jit(0x7a4a24, 0.09), STEEL = jit(0x9aa0ab, 0.08);

// Repaint whatever is already there, so only the eyes catch fire.
const glow = (v, ...boxes) => { for (const [a, b, c, d, e, f] of boxes) for (let y = b; y <= e; y++) for (let z = c; z <= f; z++) for (let x = a; x <= d; x++) if (v.at(x, y, z)) v.set(x, y, z, EVIL); return v; };
// Two eyes with brows pulled down in the middle.
function angry(v, xl, xr, y, z, h = 2) {
  glow(v, [xl, y, z, xl + 1, y + h - 1, z], [xr, y, z, xr + 1, y + h - 1, z]);
  for (const [x, dy] of [[xl - 1, h], [xl, h], [xl + 1, h - 1], [xr, h - 1], [xr + 1, h], [xr + 2, h]]) v.set(x, y + dy, z, INK);
  return v;
}
const evil = (m, f) => () => { const o = m(); f(o.v, o); return o; };

/* ---------------------------------------------------------------- things they throw */
export function shapes() {
  const axe = new Vox(9, 20, 3); axe.box(3, 0, 1, 4, 19, 1, WOOD).box(5, 13, 1, 6, 18, 1, STEEL).box(7, 12, 1, 8, 19, 1, 0xe6ebf2).box(2, 14, 1, 2, 17, 1, STEEL);
  const star = new Vox(11, 11, 1); for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const a = Math.abs(x - 5), c = Math.abs(y - 5); if (a * c < 3 && a + c < 6) star.set(x, y, 0, a + c > 4 || a * c > 1 ? 0xf7f9ff : 0x25c7b4); }
  const bottle = new Vox(3, 11, 3); bottle.box(0, 0, 0, 2, 5, 2, 0x2f8a4a).box(0, 2, 0, 2, 3, 2, 0xf5c542).box(1, 6, 1, 1, 9, 1, 0x2f8a4a).set(1, 10, 1, 0xe0313a);
  const rock = new Vox(11, 11, 11); rock.ball(5.5, 5.5, 5.5, 5.4, 5, 5.3, (x, y, z) => (hash(x >> 1, y >> 1, z >> 1) > 0.72 ? 0x9fc6ea : 0xf4f8ff));
  const corn = new Vox(8, 8, 8); corn.ball(4, 4, 4, 3.6, 3.4, 3.6, (x, y, z) => (hash(x, y, z) > 0.6 ? 0xffd43a : 0xfff3c4)).box(3, 7, 3, 4, 7, 4, LAMP + 0xff5a3a);
  const fire = new Vox(7, 7, 7); fire.ball(3.5, 3.5, 3.5, 3.4, 3.4, 3.4, (x, y, z) => LAMP + (Math.hypot(x - 3, y - 3, z - 3) > 2.6 ? 0xff5a2e : hash(x, y, z) > 0.5 ? 0xffa42e : 0xffe07a));
  const parcel = M.present(0).v; parcel.box(3, 8, 3, 5, 8, 5, EVIL);
  const ball = new Vox(8, 8, 8); ball.ball(4, 4, 4, 3.9, 3.9, 3.9, 0xf8fbff);
  const cork = new Vox(6, 6, 6); cork.cyl(3, 3, 0, 5, 2.9, 2.9, jit(0xb98a5a, 0.1)).set(1, 2, 1, 0x7d5836).set(4, 4, 2, 0x7d5836);
  const bubble = new Vox(10, 10, 10); bubble.ball(5, 5, 5, 4.9, 4.9, 4.9, (x, y, z) => LAMP + (x < 4 && y > 5 && z > 4 ? 0xffffff : hash(x, y, z) > 0.6 ? 0xbfe9ff : 0x5ab8f0));
  const mid = (v, s) => v.mesh({ s, oy: v.h / 2 });
  return { cork: mid(cork, 0.046), bubble: mid(bubble, 0.03), axe: mid(axe, 0.028), star: mid(star, 0.026), bottle: mid(bottle, 0.032), rock: mid(rock, 0.042), corn: mid(corn, 0.034), fire: mid(fire, 0.03), parcel: mid(parcel, 0.036), ball: mid(ball, 0.02), held: axe.mesh({ s: 0.028, oy: 5 }) };
}

/* ---------------------------------------------------------------- one enemy */
const _inv = new THREE.Matrix4(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
export class Foe {
  constructor(b, o, n) {
    Object.assign(this, { sp: 1, fly: false, weight: 1, gait: 1, pitch: 420, tough: false, gore: [0xb3121f, 0xd01c2a, 0x8a0d18], pool: 0xa3101c, lines: [] }, o);
    this.b = b; this.n = n; this.out = true; this.dead = false; this.max = this.hp0 = o.hp;
    const m = (this.m = o.model()); this.s = m.s; this.vox = m.v; this.fresh = m.v.g.slice();
    this.mat = voxMat(); this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.root.visible = false;
    this.geo = this.vox.mesh({ s: m.s }); this.mesh = new THREE.Mesh(this.geo, this.mat); this.body.add(this.mesh);
    this.h = o.h || m.v.h * m.s; this.rad = o.rad || (Math.max(m.v.w, m.v.d) * m.s) / 2; this.r = Math.max(this.rad, this.h * 0.5) * 1.05;
    this.room = o.room || this.rad + 0.25; // they never get closer to you than this
    this._mid = new THREE.Vector3(); this._top = new THREE.Vector3(); this.parts = [];
    if (o.rig) o.rig(this, m);
    b.scene.add(this.root);
  }
  part(vox, s, x, y, z, opt = {}) { const q = new THREE.Mesh(vox.isBufferGeometry ? vox : vox.mesh({ s, ...opt }), this.mat); q.position.set(x, y, z); this.body.add(q); this.parts.push(q); return q; }
  get live() { return !this.out && !this.dead && this.up > 0.3; }
  mid() { return this._mid.set(this.x, this.y + this.h * 0.5, this.z); }
  top() { return this._top.set(this.x, this.y + this.h + 0.12, this.z); }
  sfx(n) { Sound.play(n, this.mid().clone()); }
  say(t, secs) { this.b.speak(this, t, secs); }
  intro(t, secs) { if (!this.met) { this.met = true; this.say(t, secs); } }
  spawn(x, z) {
    Object.assign(this, { x, z, y: 0, a: Math.atan2(this.b.head.x - x, this.b.head.z - z), hp: this.max, out: false, dead: false, up: 0, kx: 0, kz: 0, stun: 0, phase: rnd(0, 6), flash: 0, squash: 0, spin: 0, roll: 0, lean: 0, arm: 0, fn: null, wait: 0, moving: false, dirty: false, meshAt: 0, sawAt: 0, saw: false, chew: 0, fell: 0, gone: false, met: false, hot: false, held: false, blink: 0, vy: 0, thumped: false, how: "", lost: 0 });
    this.ta = this.a; this.vox.g.set(this.fresh);
    if (this.mesh.geometry !== this.geo) { this.mesh.geometry.dispose(); this.mesh.geometry = this.geo; }
    this.mesh.visible = true; for (const p of this.parts) p.visible = true;
    this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); this.mat.uniforms.uGlow.value = 1;
    if (this.born) this.born(this);
    this.root.visible = true; this.brain = this.mind(this, this.b); this.place();
    this.b.g.fx.burst(x, 0.05, z, 16, { speed: 1.7, up: 1.6, size: 0.06, life: 0.8 }); Sound.play("rise", { x, y: 0.1, z });
  }
  calm() { this.y = this.fly ? this.y : 0; this.spin = this.squash = this.roll = this.lean = this.arm = 0; this.fn = null; this.wait = 0; this.brain = this.mind(this, this.b); }

  /* ------------------------------------------------------------ getting about */
  dist() { return Math.hypot(this.b.head.x - this.x, this.b.head.z - this.z); }
  aimAt(x = this.b.head.x, z = this.b.head.z) { this.ta = Math.atan2(x - this.x, z - this.z); }
  sees() { const b = this.b; if (b.time > this.sawAt) { this.sawAt = b.time + 0.22; const o = this.mid().clone(); o.y = this.y + this.h * 0.75; const d = b.head.clone().sub(o), L = d.length(); this.saw = b.world.ray(o, d.divideScalar(L || 1), L) >= L - 0.1; } return this.saw; }
  slide(dx, dz) {
    const w = this.b.world, r = Math.min(0.25, this.rad * 0.8), R = this.room;
    let x = this.x + dx, z = this.z + dz;
    if (!this.dead) for (const h of this.b.team.heads) { // nobody runs through you: they come round the side
      const ox = this.x - h.x, oz = this.z - h.z;
      if (Math.hypot(x - h.x, z - h.z) >= R || ox * dx + oz * dz >= 0) continue;
      const L = Math.hypot(dx, dz), a = Math.atan2(oz, ox) + (ox * dz - oz * dx < 0 ? -L : L) / R, q = Math.min(R, Math.hypot(ox, oz) + L);
      x = h.x + Math.cos(a) * q; z = h.z + Math.sin(a) * q;
    }
    if (this.fly || !w.blocked(x, z, r) || w.blocked(this.x, this.z, r)) { this.x = x; this.z = z; return true; }
    if (!w.blocked(x, this.z, r)) { this.x = x; return Math.abs(dx) > Math.abs(dz); }
    if (!w.blocked(this.x, z, r)) { this.z = z; return Math.abs(dz) > Math.abs(dx); }
    return false;
  }
  seek(dt, sp = this.sp, wob = 0) { // the short way round the houses
    const b = this.b, d = this.dist();
    this.moving = true;
    let dx = (b.head.x - this.x) / (d || 1), dz = (b.head.z - this.z) / (d || 1);
    if (!this.fly && (d > 2 || !this.sees())) [dx, dz] = b.nav.dir(this.x, this.z, dx, dz);
    const vx = dx - dz * wob, vz = dz + dx * wob, q = Math.hypot(vx, vz) || 1;
    this.ta = Math.atan2(vx, vz);
    if (d > this.rad + 0.42) this.slide((vx / q) * sp * dt, (vz / q) * sp * dt);
  }
  orbit(dt, dir, keep, sp = this.sp) { // round and round, at arm's length
    const b = this.b, d = this.dist() || 1, dx = (b.head.x - this.x) / d, dz = (b.head.z - this.z) / d, k = Math.max(-1, Math.min(1, (d - keep) * 0.8));
    this.moving = true; this.aimAt();
    const vx = dx * k - dz * dir * (1 - Math.abs(k) * 0.6), vz = dz * k + dx * dir * (1 - Math.abs(k) * 0.6);
    return this.slide(vx * sp * dt, vz * sp * dt);
  }
  *sidle(secs, keep, sp) { let dir = Math.random() < 0.5 ? 1 : -1, t = secs; yield (dt) => { if (!this.orbit(dt, dir, keep || Math.max(2.2, this.dist()), sp)) dir = -dir; return (t -= dt) < 0; }; }
  *wind(secs, f) { let t = 0; yield (dt) => { t += dt; this.aimAt(); const k = Math.min(1, t / secs); this.arm = k; this.squash = -0.1 * k; if (f) f(k, dt); return k >= 1; }; this.squash = 0; }
  *lunge({ secs = 0.6, up = 0, over = 0.5, reach = 0.6, dmg = 10, spin = 0, roll = 0, max = 9, stop = false }) {
    if (over >= 0 && over < 0.35) over = -this.room; // meant to stop at you, so in front of you and not inside you
    const b = this.b, d = this.dist() || 1, sx = (b.head.x - this.x) / d, sz = (b.head.z - this.z) / d, L = Math.max(0, Math.min(max, d + over)), y0 = this.y;
    let t = 0, bit = false, wall = false; this.a = this.ta = Math.atan2(sx, sz);
    yield (dt) => {
      t += dt; const k = Math.min(1, t / secs);
      if (!this.slide((sx * L * dt) / secs, (sz * L * dt) / secs)) wall = true;
      this.y = y0 * (1 - Math.sin(k * 3.1416) * (this.fly ? 0.62 : 0)) + Math.sin(k * 3.1416) * up; this.spin = k * spin; this.roll = k * roll; this.moving = !up;
      if (!bit && this.dist() < reach + 0.2) { bit = true; if (b.hurt(dmg, this, true, true)) { this.stun = 1.1; this.push(-sx * 4, -sz * 4); } }
      return k >= 1 || (wall && stop);
    };
    this.y = y0; this.spin = this.roll = 0;
    return wall;
  }
  push(x, z) { this.kx += x / this.weight; this.kz += z / this.weight; }
  // Where a shot leaves from, and one aimed at you
  mouth(up = 0.7, out = 0.4) { return { x: this.x + Math.sin(this.a) * out, y: this.y + this.h * up, z: this.z + Math.cos(this.a) * out }; }
  shoot({ kind, up, out, speed = 8, yaw = 0, wild = 0, drop = 0, ...rest }) {
    const m = this.mouth(up, out), h = this.b.head, dx = h.x - m.x, dy = h.y - 0.22 + drop - m.y, dz = h.z - m.z, d = Math.hypot(dx, dy, dz) || 1, T = d / speed;
    const a = yaw + rnd(-wild, wild), c = Math.cos(a), s = Math.sin(a), g = rest.g || 0;
    this.b.shots.fire({ kind, ...m, vx: ((dx * c + dz * s) / d) * speed, vy: (dy / d) * speed + 0.5 * g * T + rnd(-wild, wild) * speed * 0.6, vz: ((dz * c - dx * s) / d) * speed, by: this, ...rest });
  }
  lob({ kind, T = 1.1, wild = 0.5, up = 0.8, ring = 1, ...rest }) {
    const m = this.mouth(up, 0.2), x = this.b.head.x + rnd(-wild, wild), z = this.b.head.z + rnd(-wild, wild);
    if (ring) this.b.warn(x, z, rest.R || ring, T + 0.05);
    this.b.shots.fire({ kind, ...m, vx: (x - m.x) / T, vz: (z - m.z) / T, vy: (4.9 * T * T - m.y + 0.1) / T, g: 9.8, by: this, land: true, ...rest });
  }

  /* ------------------------------------------------------------ getting hurt */
  holds(p, grow = 0) { const m = this.mid(), rx = this.rad * 1.02 + grow, ry = this.h * 0.52 + grow, x = (p.x - m.x) / rx, y = (p.y - m.y) / ry, z = (p.z - m.z) / rx; return x * x + y * y + z * z < 1; }
  strike(o, d, max) {
    if (this.out || this.gone) return null;
    const m = this.mid(), k = (m.x - o.x) * d.x + (m.y - o.y) * d.y + (m.z - o.z) * d.z, R = this.r + 0.25;
    if (k < -R || k > max + R || (m.x - o.x) ** 2 + (m.y - o.y) ** 2 + (m.z - o.z) ** 2 - k * k > R * R) return null;
    _inv.copy(this.mesh.matrixWorld).invert(); _o.copy(o).applyMatrix4(_inv); _d.copy(o).add(d).applyMatrix4(_inv).sub(_o);
    const v = this.vox, s = this.s, c = { x: _o.x / s + v.w / 2, y: _o.y / s, z: _o.z / s + v.d / 2 }, e = { x: _d.x / s, y: _d.y / s, z: _d.z / s };
    let t0 = Math.max(0, k - R), t1 = Math.min(max, k + R);
    for (const [q, n] of [["x", v.w], ["y", v.h], ["z", v.d]]) {
      if (Math.abs(e[q]) < 1e-6) { if (c[q] < -1.5 || c[q] > n + 1.5) return null; continue; }
      const a = (-1.5 - c[q]) / e[q], b2 = (n + 1.5 - c[q]) / e[q]; t0 = Math.max(t0, Math.min(a, b2)); t1 = Math.min(t1, Math.max(a, b2));
    }
    if (t0 > t1) return null;
    const hit = march(v, c, e, t0, t1, s * 0.7);
    if (hit) hit.head = !!this.crown && this.crown(hit.x, hit.y, hit.z);
    return hit;
  }
  cubeAt(p) { _inv.copy(this.mesh.matrixWorld).invert(); _o.copy(p).applyMatrix4(_inv); const v = this.vox, s = this.s, q = (n, m) => Math.max(0, Math.min(m - 1, Math.floor(n))); return { x: q(_o.x / s + v.w / 2, v.w), y: q(_o.y / s, v.h), z: q(_o.z / s + v.d / 2, v.d) }; }
  hit(n, p, d, o = {}) {
    if (this.out || this.gone) return;
    const b = this.b, c = o.cube || this.cubeAt(p), alive = !this.dead;
    if (alive) b.team.hit(this, n, p, d, c, o);
    const off = this.mark(p, d, o, c);
    if (!alive || b.team.follows) return; // (somebody else keeps count)
    this.hitBy = o.by || "";
    if (off) { this.hp -= n * 0.12; if (this.hp <= 0) this.die("blast", d); return; }
    this.hp -= n;
    this.push(d.x * (o.push || 1), d.z * (o.push || 1));
    if (!this.tough && this.stun <= 0 && (o.melee || Math.random() < n / 55)) { this.stun = o.melee ? 0.45 : 0.22; if (!this.fly) this.calm(); }
    if (this.hp <= 0) this.die(o.blast ? "blast" : o.head ? "head" : o.close ? "blast" : "shot", d);
  }
  // What a hit looks like. Returns true if it bounced off
  mark(p, d, o, c) {
    const b = this.b, r = (o.bite || 1.6) * Math.min(1.25, 0.045 / this.s);
    if (!this.dead && this.guard && this.guard(this, o)) { // or very nearly
      this.flash = 0.4; this.sfx("clank");
      for (let i = 0; i < 7; i++) b.fx.add({ x: p.x, y: p.y, z: p.z, vx: -d.x * rnd(0.5, 3) + rnd(-1.6, 1.6), vy: rnd(0.2, 2.6), vz: -d.z * rnd(0.5, 3) + rnd(-1.6, 1.6), s: 0.022, g: -7, life: rnd(0.2, 0.45), c: pick([0xffe07a, 0xffa42e, 0xffffff]), glow: true });
      return true;
    }
    if (this.dead) this.fell += 0.4; else this.flash = 1;
    let off = [];
    if (this.mesh.visible) { off = bite(this.vox, c.x, c.y, c.z, r, this.gore); if (off.length) this.dirty = true; }
    const m = this.mesh.matrixWorld, N = Math.min(off.length, o.few ? 4 : 11);
    for (let i = 0; i < N; i++) {
      const q = off[(Math.random() * off.length) | 0]; _o.set((q.x + 0.5 - this.vox.w / 2) * this.s, (q.y + 0.5) * this.s, (q.z + 0.5 - this.vox.d / 2) * this.s).applyMatrix4(m);
      b.gibs.add({ x: _o.x, y: _o.y, z: _o.z, vx: d.x * rnd(0.4, 3) + rnd(-1.3, 1.3), vy: rnd(0.5, 3), vz: d.z * rnd(0.4, 3) + rnd(-1.3, 1.3), s: this.s * rnd(0.9, 1.5), c: Math.random() < 0.45 ? pick(this.gore) : q.c, wet: this.wet === false ? 0 : 0.35, life: rnd(5, 11) });
    }
    if (!o.few || Math.random() < 0.5) for (let i = 0; i < (o.few ? 5 : 12); i++) b.fx.add({ x: p.x, y: p.y, z: p.z, vx: d.x * rnd(0.5, 4) + rnd(-0.9, 0.9), vy: rnd(-0.2, 2.2), vz: d.z * rnd(0.5, 4) + rnd(-0.9, 0.9), s: rnd(0.02, 0.05), g: -8, life: rnd(0.35, 0.8), c: pick(this.gore) });
    if (Math.random() < 0.4) b.splats.put(p.x + d.x * rnd(0.3, 1.4), p.z + d.z * rnd(0.3, 1.4), rnd(0.1, 0.24), this.pool);
    return false;
  }
  die(how, d) {
    const b = this.b;
    b.acting = false; b.team.died(this, how, d); // everybody's own game takes it from here
    this.dead = true; this.fell = 0; this.moving = false; this.stun = 0; this.squash = this.arm = 0; this.fx0 = d.x; this.fz0 = d.z;
    b.killed(this, how);
    if (this.onDie && this.onDie(this, b, how) === false) return;
    if (how === "blast" || !this.neck) this.pop(d); else if (how === "head") this.behead(d); else { this.how = "topple"; this.sfx("squish"); }
  }
  // everything at once
  pop(d = { x: 0, z: 0 }, scale = 1) {
    const b = this.b, m = this.mid().clone(), q = this.vox.chunks(this.s * this.vox.h > 1.6 ? 4 : this.vox.h < 18 ? 2 : 3, this.s), max = 80, step = Math.max(1, q.length / max);
    this.mesh.matrixWorld.decompose(_o, _qq, _sc); const e = new THREE.Euler().setFromQuaternion(_qq, "YXZ"), ca = Math.cos(e.y), sa = Math.sin(e.y), size = this.s * (this.s * this.vox.h > 1.6 ? 4 : this.vox.h < 18 ? 2 : 3) * 0.86;
    for (let i = 0; i < q.length; i += step) { const g = q[i | 0], x = g.x * ca + g.z * sa, z = g.z * ca - g.x * sa, k = 1 / (Math.hypot(x, z) + 0.12); b.gibs.add({ x: this.x + x, y: this.y + g.y, z: this.z + z, vx: x * k * rnd(0.6, 2.6) * scale + (d.x || 0) * rnd(0.5, 3.4), vy: rnd(1.2, 5) * scale, vz: z * k * rnd(0.6, 2.6) * scale + (d.z || 0) * rnd(0.5, 3.4), s: size * rnd(0.55, 1), c: Math.random() < 0.38 ? pick(this.gore) : g.c, wet: this.wet === false ? 0 : 0.5, life: rnd(7, 14) }); }
    b.fx.burst(m.x, m.y, m.z, this.h > 0.6 ? 46 : 18, { speed: 3.4 * scale, up: 1.4, colors: this.gore, size: 0.055, life: 0.8, g: -8 });
    if (this.wet !== false) { b.splats.put(this.x, this.z, Math.min(1.5, this.rad * 1.9 + 0.12), this.pool, 0.5); for (let i = 0; i < (this.h > 0.6 ? 5 : 2); i++) b.splats.put(this.x + rnd(-1, 1) * (this.rad + 0.7), this.z + rnd(-1, 1) * (this.rad + 0.7), rnd(0.12, 0.34), this.pool); }
    this.sfx(this.h > 0.6 ? "gib" : "squish"); this.leave();
  }
  leave() { this.out = true; this.root.visible = false; this.b.g.bubbles.clear(this); }
  // the head goes one way, the rest thinks about it for a second
  behead(d) {
    const b = this.b, hv = this.vox.clone(), v = this.vox, n = this.neck, layer = v.w * v.d;
    hv.g.fill(0, 0, layer * n); v.g.fill(0, layer * n);
    for (let i = layer * (n - 1); i < layer * n; i++) if (v.g[i]) { const y = n - 1, r = i - y * layer; v.set(r % v.w, y, (r / v.w) | 0, pick(this.gore)); }
    for (let i = layer * n; i < layer * (n + 1); i++) if (hv.g[i]) { const r = i - n * layer; hv.set(r % v.w, n, (r / v.w) | 0, pick(this.gore)); }
    this.remesh();
    b.loose(hv.mesh({ s: this.s, oy: n + (v.h - n) / 2 }), this.x, this.y + (n + (v.h - n) / 2) * this.s, this.z, this.a, d, (v.h - n) * this.s * 0.42, this);
    this.how = "headless"; this.sfx("gib"); for (const p of this.parts) if (p.position.y > n * this.s) p.visible = false;
  }
  remesh() { const g = this.vox.mesh({ s: this.s }); if (this.mesh.geometry !== this.geo) this.mesh.geometry.dispose(); this.mesh.geometry = g; this.dirty = false; this.meshAt = this.b.time + 0.09; }
  corpse(dt) {
    const b = this.b; this.fell += dt;
    const t = this.fell, start = this.how === "headless" ? 0.95 : 0;
    if (this.how === "headless" && t < 1.7) { // a fountain, because of course
      if (Math.random() < dt * 60 * (1.8 - t)) b.fx.add({ x: this.x + rnd(-0.03, 0.03), y: this.y + this.neck * this.s * (t < 0.95 ? 1 : 0.4), z: this.z + rnd(-0.03, 0.03), vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(1.6, 3.4) * (1.5 - t * 0.6), g: -8, s: rnd(0.03, 0.06), life: rnd(0.5, 0.9), c: pick(this.gore) });
      this.roll = Math.sin(t * 26) * 0.05;
    }
    if (this.fly || this.y > 0) { this.vy = (this.vy || 0) - 9 * dt; this.y = Math.max(0, this.y + this.vy * dt); this.spin += dt * 7; if (this.y > 0) { this.place(); return; } if (this.fly) { this.pop({ x: 0, z: 0 }, 1.2); return; } }
    const k = Math.min(1, Math.max(0, (t - start) / 0.42)), q = k * k;
    if (k > 0 && !this.thumped && k >= 1) { this.thumped = true; this.sfx("land"); if (this.wet !== false) b.splats.put(this.x + this.fx0 * this.h * 0.4, this.z + this.fz0 * this.h * 0.4, Math.min(1.3, this.h * 0.5 + 0.2), this.pool, 2.2); }
    // fall the way the shot was going
    const a = this.a + this.spin, ax = this.fz0 * Math.cos(a) + this.fx0 * Math.sin(a), az = this.fz0 * Math.sin(a) - this.fx0 * Math.cos(a);
    this.body.quaternion.setFromAxisAngle(_o.set(ax, 0, az + 1e-6).normalize(), 1.5 * q);
    this.body.position.y = q * this.rad * 0.35; this.place(true);
    if (t > start + 5.5) { this.thumped = false; this.pop({ x: 0, z: 0 }, 0.35); }
  }

  /* ------------------------------------------------------------ every frame */
  think(dt) {
    this.b.acting = true; // others need to see and hear this part from us
    try { this.act(dt); } finally { this.b.acting = false; }
  }
  act(dt) {
    for (let n = 0, left = dt; n < 6; n++) {
      if (this.fn) { if (!this.fn(left)) return; this.fn = null; left = 0; } else if (this.wait > 0) { this.wait -= left; left = 0; if (this.wait > 0) return; }
      if (this.dead || this.out) return;
      const r = this.brain.next();
      if (r.done) this.brain = this.mind(this, this.b); else if (typeof r.value === "function") this.fn = r.value; else this.wait = r.value || 0;
    }
  }
  update(dt) {
    if (this.out) return;
    this.phase += dt * (this.moving ? 6 + this.sp * 3.4 : 4);
    this.flash = Math.max(0, this.flash - dt * 5); this.mat.uniforms.uHi.value = this.flash * 0.75 + (this.blink || 0);
    if (Math.abs(this.kx) + Math.abs(this.kz) > 0.02) { this.slide(this.kx * dt, this.kz * dt); const q = Math.exp(-dt * 7); this.kx *= q; this.kz *= q; }
    if (this.dirty && this.b.time > this.meshAt && this.b.meshed < 2) { this.b.meshed++; this.remesh(); }
    if (this.dead) { this.corpse(dt); return; }
    if (this.up < 1) { this.up = Math.min(1, this.up + dt / 0.75); this.spin = (1 - this.up) * 5; if (Math.random() < dt * 30) this.b.fx.add({ x: this.x + rnd(-0.3, 0.3), y: 0.05, z: this.z + rnd(-0.3, 0.3), vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(0.8, 2), s: 0.05, life: 0.6 }); this.place(); return; }
    this.moving = false; this.giveWay(dt);
    if (this.b.over) this.gloat(dt);
    else if (this.stun > 0) { this.stun -= dt; this.lean = Math.sin(this.stun * 30) * 0.16; if (this.stun <= 0) this.lean = 0; } else this.think(dt);
    if (this.out) return;
    this.a += wrapA(this.ta - this.a) * Math.min(1, dt * 9);
    if (this.tick) this.tick(this, this.b, dt);
    this.place();
  }
  giveWay(dt) { // walk into somebody and they back off
    for (const h of this.b.team.heads) {
      const d = Math.hypot(h.x - this.x, h.z - this.z), R = this.room; if (d >= R) continue;
      const k = Math.min(R - d, dt * 2.6), x = d > 0.01 ? (this.x - h.x) / d : -Math.sin(this.a), z = d > 0.01 ? (this.z - h.z) / d : -Math.cos(this.a);
      this.slide(x * k, z * k);
    }
  }
  gloat(dt) { // you lost, they dance
    this.spin = 0; if (this.dist() > 3 + (this.n % 5) * 0.5) this.seek(dt, 1.6); else { this.aimAt(); const k = (this.phase * 0.9 + this.n) % 3.1416; if (!this.fly) this.y = Math.sin(k) * 0.3; this.squash = 0.1 * Math.sin(k); this.roll = Math.sin(this.phase) * 0.12; }
  }
  place(flat) {
    const bob = this.moving && this.gait ? Math.abs(Math.sin(this.phase)) * 0.05 * this.gait : 0;
    this.root.position.set(this.x, this.y + bob - (1 - this.up) * this.h * 1.05, this.z); this.root.rotation.y = this.a + this.spin;
    if (!flat) { this.body.rotation.set(this.lean, 0, (this.moving && this.gait ? Math.sin(this.phase) * 0.1 * this.gait : 0) + this.roll); const q = this.squash; this.body.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); }
    this.root.updateMatrixWorld(true);
  }
}
const _qq = new THREE.Quaternion(), _sc = new THREE.Vector3();

/* ---------------------------------------------------------------- how each one fights */
const minds = {
  *duck(f, b) {
    const side = f.n % 2 ? 1 : -1;
    for (;;) {
      yield (dt) => { f.seek(dt, f.sp, Math.sin(b.time * 5 + f.n) * 0.75); return f.dist() < 1.3; };
      if (!b.may("peck")) { yield* f.sidle(rnd(0.4, 0.9), 1.8); continue; }
      f.sfx("squeak"); yield* f.wind(0.3); yield* f.lunge({ secs: 0.42, up: 0.75, over: 0.5, reach: 0.42, dmg: 4 });
      let t = rnd(0.7, 1.2); yield (dt) => { f.orbit(dt, side, 3, f.sp); return (t -= dt) < 0; };
    }
  },
  *gnome(f, b) {
    for (;;) {
      const want = rnd(3.6, 6.4);
      yield (dt) => { f.seek(dt); const d = f.dist(); return d < 1.5 || (d < want && f.sees()); };
      if (f.dist() < 1.8) {
        if (!b.may("melee")) { yield* f.sidle(0.6, 2.4); continue; }
        yield* f.wind(0.5); f.arm = -0.4; f.sfx("swing"); if (f.dist() < 1.65) b.hurt(11, f, true); yield 0.35; f.arm = 0; yield 0.6;
      } else if (b.may("shot")) {
        yield* f.wind(0.55); f.arm = -0.3; f.axe.visible = false; f.sfx("throw"); f.shoot({ kind: "axe", speed: 7.6, g: 3, dmg: 9, up: 0.75, spin: [0, 0, 13], wild: 0.03 }); yield 0.4; f.arm = 0; yield 0.5; f.axe.visible = !f.dead; yield* f.sidle(rnd(0.7, 1.6), want);
      } else yield* f.sidle(rnd(0.5, 1.2), want);
    }
  },
  *sticker(f, b) {
    let dir = 1;
    for (;;) {
      if (!f.sees() || f.dist() > 8) { let t = 1; yield (dt) => { f.seek(dt); return (t -= dt) < 0; }; continue; }
      let t = rnd(0.7, 1.7); dir = -dir; yield (dt) => { if (!f.orbit(dt, dir, 4.6)) dir = -dir; return (t -= dt) < 0; };
      if (!b.may("shot")) continue;
      if (Math.random() < 0.5 && f.dist() < 7) { f.sfx("whirr"); yield* f.wind(0.6, (k) => { f.roll = k * k * 9; }); yield* f.lunge({ secs: 0.72, up: 0.25, over: 1.6, reach: 0.5, dmg: 13, roll: 22 }); f.arm = 0; yield 0.9; }
      else { yield* f.wind(0.4); f.sfx("throw"); for (const i of [-1, 0, 1]) f.shoot({ kind: "star", yaw: i * 0.13, speed: 8, dmg: 5, up: 0.6, spin: [0, 0, 18] }); f.arm = 0; yield 0.5; }
    }
  },
  *cactus(f, b) {
    for (;;) {
      yield (dt) => { f.seek(dt); return f.dist() < 6 && f.sees(); };
      if (!b.may("shot")) { yield* f.sidle(rnd(0.6, 1.2), 5); continue; }
      f.sfx("growl"); yield* f.wind(0.75, (k) => { f.squash = 0.24 * k; f.roll = Math.sin(k * 50) * 0.04 * k; }); f.squash = f.roll = 0; f.sfx("spit");
      for (let i = 0; i < 7; i++) f.shoot({ speed: 10, wild: 0.075, dmg: 3.5, s: 0.024, len: 6, c: 0xe9ffd2, up: 0.62 }); f.arm = 0;
      yield rnd(0.8, 1.4);
    }
  },
  *choccy(f, b) {
    for (;;) {
      if (f.dist() > 4.6 || !f.sees()) { let t = 0; yield (dt) => { t += dt; f.seek(dt, f.sp * 1.3); f.y = Math.sin(Math.min(1, t / 0.4) * 3.1416) * 0.3; return t > 0.42; }; f.y = 0; yield 0.08; continue; }
      if (!b.may("shot")) { yield* f.sidle(rnd(0.5, 1), 3.8); continue; }
      f.say("SHAKE WELL!"); f.sfx("slosh"); yield* f.wind(0.7, (k) => { f.roll = Math.sin(k * 44) * 0.22; }); f.roll = 0; f.sfx("squirt");
      let t = 0, n = 0; yield (dt) => { t += dt; f.aimAt(); f.squash = -0.12; while (n < t / 0.06) { n++; f.shoot({ speed: 7.6, g: 4, wild: 0.05, dmg: 1.8, s: 0.07, c: n % 3 ? 0x5a3018 : 0x7a4a28, up: 0.9, out: 0.2, milk: true }); } return t > 0.85; }; f.squash = 0; f.arm = 0;
      yield* f.sidle(rnd(0.8, 1.5), 4.4);
    }
  },
  *popper(f, b) {
    f.intro("I'm calm. I'm FINE!");
    for (;;) {
      yield (dt) => { f.seek(dt, f.sp); return f.dist() < 2 && f.sees(); };
      f.sfx("fuse"); let t = 0; yield (dt) => { t += dt; f.seek(dt, 1.3); f.blink = (t * (5 + t * 9)) % 1 > 0.5 ? 0.9 : 0; f.squash = 0.14 * t; if (Math.random() < dt * 40) b.fx.add({ x: f.x, y: f.h, z: f.z, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(1, 2), s: 0.03, life: 0.5, c: 0xffe07a, glow: true }); return t > 1.15; };
      f.blink = 0; f.hp = 0; f.die("blast", { x: 0, z: 0 }); return;
    }
  },
  *bucket(f, b) {
    for (;;) {
      if (!f.sees() || f.dist() > 9) { let t = 0.8; yield (dt) => { f.seek(dt); return (t -= dt) < 0; }; continue; }
      if (!b.may("shot")) { yield* f.sidle(rnd(0.6, 1.2), 6.4); continue; }
      f.sfx("clink"); yield* f.wind(0.6); f.arm = 0; if (Math.random() < 0.4) f.say(pick(["Cheers!", "On the house!", "Last call!"]));
      const n = Math.random() < 0.35 ? 3 : 1; for (let i = 0; i < n; i++) { f.sfx("throw"); f.lob({ kind: "bottle", T: rnd(1, 1.25), wild: n > 1 ? 1.3 : 0.35, R: 1.15, dmg: 12, spin: [9, 0, 3], shard: true }); yield 0.16; }
      yield* f.sidle(rnd(1, 2), 6.4);
    }
  },
  *robot(f, b) {
    f.intro("You did not rate 5 stars.");
    let dir = 1;
    for (;;) {
      let t = rnd(1.2, 2.2); dir = Math.random() < 0.5 ? dir : -dir;
      yield (dt) => { if (f.dist() > 8.5 || !f.sees()) f.seek(dt); else if (!f.orbit(dt, dir, 5.6)) dir = -dir; return (t -= dt) < 0; };
      if (!f.sees() || !b.may("shot")) continue;
      f.sfx("beepboop"); yield* f.wind(0.55, (k) => { f.lid.rotation.x = -1.15 * k; });
      for (let i = 0; i < 2; i++) { f.sfx("launch"); f.lob({ kind: "parcel", T: 0.95, wild: 0.9, R: 1.7, dmg: 21, fuse: 1.1, spin: [4, 2, 0], ring: 0 }); f.squash = -0.1; yield 0.28; f.squash = 0; }
      f.arm = 0; f.lid.rotation.x = 0;
    }
  },
  // They only come closer when you look away.
  *glim(f, b) {
    for (;;) {
      yield (dt) => {
        const dx = f.x - b.head.x, dy = 0.3 - b.head.y, dz = f.z - b.head.z, d = Math.hypot(dx, dy, dz) || 1, seen = (dx * b.gaze.x + dy * b.gaze.y + dz * b.gaze.z) / d > 0.78 && f.sees();
        if (seen !== f.held) { f.held = seen; if (seen) f.sfx("hush"); }
        if (!seen) f.seek(dt, f.sp); else f.aimAt();
        return f.dist() < 1.05 && b.may("melee");
      };
      f.sfx("giggle"); yield 0.18; yield* f.lunge({ secs: 0.28, up: 0.5, over: 0.1, reach: 0.55, dmg: 9 });
      b.fx.burst(f.x, 0.4, f.z, 18, { speed: 1.6, up: 1, colors: [0x9fd8ff, 0xc7a8ff], size: 0.04, life: 0.7, glow: true });
      const [x, z] = b.spot(6, 10); f.x = x; f.z = z; f.sfx("blink"); yield rnd(0.6, 1.4);
    }
  },
  *snowman(f, b) {
    for (;;) {
      yield () => { f.aimAt(); return f.sees() && f.dist() < 13 && b.may("shot"); };
      yield* f.wind(0.5, (k) => { f.lean = -0.16 * k; }); f.lean = 0.1;
      const n = 1 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) { f.sfx("throw"); f.shoot({ kind: "ball", speed: 9, g: 5, dmg: 7, up: 0.62, wild: 0.03, spin: [6, 0, 0], snow: true }); yield 0.24; }
      f.lean = 0; f.arm = 0; yield rnd(0.7, 1.6);
    }
  },
  *shark(f, b) {
    f.intro("QUACK."); let dir = 1;
    for (;;) {
      let t = rnd(1.4, 2.6); dir = Math.random() < 0.6 ? dir : -dir;
      yield (dt) => { if (f.dist() > 7 || !f.sees()) f.seek(dt); else if (!f.orbit(dt, dir, 4.4, f.sp * 1.1)) dir = -dir; return (t -= dt) < 0; };
      if (!f.sees() || !b.may("melee")) continue;
      f.sfx("growl"); yield* f.wind(0.65, (k) => { f.lean = 0.22 * k; f.roll = Math.sin(k * 36) * 0.05; }); f.lean = -0.1; f.roll = 0; f.sfx("quack");
      const wall = yield* f.lunge({ secs: 0.85, up: 0.12, over: 1.8, reach: 0.72, dmg: 18, stop: true, max: 7.5 });
      f.lean = f.arm = 0; if (wall) { f.sfx("clank"); f.stun = 1.5; f.say("...quack."); } yield 0.9;
    }
  },
  *ember(f, b) {
    f.intro("Candle. Lighting. TIME."); let dir = 1;
    for (;;) {
      let t = rnd(1.2, 2.4); dir = Math.random() < 0.7 ? dir : -dir;
      yield (dt) => { f.orbit(dt, dir, 5.2, f.sp); return (t -= dt) < 0; };
      if (!b.may("shot")) continue;
      if (Math.random() < 0.66) { yield* f.wind(0.5, (k) => { f.lean = -0.3 * k; }); f.lean = 0; for (let i = 0; i < 3; i++) { f.sfx("flame2"); f.shoot({ kind: "fire", speed: 6.6, dmg: 8, up: 0.6, wild: 0.02, R: 0, glow: true, trail: 0xff8a2e, spin: [5, 4, 0] }); yield 0.24; } }
      else { f.sfx("roar2"); yield* f.wind(0.6, (k) => { f.lean = 0.4 * k; }); yield* f.lunge({ secs: 1.15, over: 3.5, reach: 1, dmg: 14 }); f.lean = 0; } // (those wings are wide)
      f.arm = 0; yield 0.4;
    }
  },
  // Hits first and apologises after. Mind the wind-up: the fist goes back, then he's there.
  *wallop(f, b) {
    f.intro("HI! I'm SO sorry about this!"); let dir = 1;
    for (;;) {
      let t = rnd(0.7, 1.4); dir = Math.random() < 0.6 ? dir : -dir;
      yield (dt) => { if (f.dist() > 5.4 || !f.sees()) f.seek(dt); else if (!f.orbit(dt, dir, 3.4)) dir = -dir; return (t -= dt) < 0; };
      if (!f.sees()) continue;
      const near = f.dist() < 2.8 || (f.dist() < 4.6 && Math.random() < 0.6);
      if (!b.may(near ? "melee" : "shot")) continue;
      f.sfx("whirr"); yield* f.wind(near ? 0.55 : 0.45); f.arm = -1; f.sfx("wham");
      if (near) {
        const had = b.took, met = b.blocks; yield* f.lunge({ secs: 0.24, up: 0.08, over: 0.1, reach: 0.72, dmg: 16, max: 4.8, stop: true });
        b.fx.burst(f.x + Math.sin(f.a) * 0.7, 0.6, f.z + Math.cos(f.a) * 0.7, 26, { speed: 2.4, up: 0.8, g: 0.7, drag: 2.4, colors: [0xbfe9ff, 0xffffff, 0x7fd0ff], size: 0.045, life: 0.9, glow: true, floor: false });
        f.push(-Math.sin(f.a) * 3, -Math.cos(f.a) * 3); // it blows him backwards as well
        if (b.blocks > met) f.say("Ooh! NICE shield!"); else if (b.took > had) f.say(pick(["SORRY!", "Sorry! Sorry!", "That was the GENTLE one!"]));
      } else f.shoot({ kind: "bubble", speed: 8.6, dmg: 9, R: 0.95, up: 0.46, out: 0.75, wild: 0.02, spin: [3, 2, 0], trail: 0xbfe9ff }); // so fast that the air boils
      yield 0.3; f.arm = 0; yield rnd(0.4, 0.8);
    }
  },
  // Fires his cork, and then the rest of himself.
  *otis(f, b) {
    f.intro("It is PAST. My. BEDTIME."); f.sfx("yawn"); yield 0.9;
    for (;;) {
      yield (dt) => { f.seek(dt); return f.dist() < 7.5 && f.sees(); };
      if (!b.may("shot")) { yield* f.sidle(rnd(0.6, 1.2), 5.4); continue; }
      f.sfx("yawn"); yield* f.wind(0.85); // the tusk comes down until it points at you
      f.sfx("corkpop"); f.cork.visible = false; f.shoot({ kind: "cork", speed: 11, dmg: 11, up: 0.6, out: Math.min(1.35, Math.max(0.2, f.dist() - 0.5)), wild: 0.02, spin: [11, 0, 0] });
      b.fx.burst(f.x + Math.sin(f.a) * 1.4, 1.15, f.z + Math.cos(f.a) * 1.4, 12, { speed: 1.4, up: 0.6, colors: [0xffffff, 0xbfe9ff], size: 0.035, life: 0.6 }); yield 0.45;
      if (f.dist() < 8 && f.sees()) { // down on his belly, tusk first
        f.sfx("bighum"); yield* f.wind(0.6, (k) => { f.arm = 1; f.lean = -0.2 * k; }); f.lean = 0.86; f.sfx("throw");
        const wall = yield* f.lunge({ secs: 0.4 + f.dist() * 0.1, over: 2.3, reach: 0.8, dmg: 19, stop: true, max: 8.5 });
        if (wall) { f.sfx("tok"); f.lean = 0; f.stun = 2.4; f.say(pick(["...I'm stuck.", "That was a wall.", "Oh, a pillow."])); yield 0.1; } else { yield 0.6; let t = 0; yield (dt) => { t += dt; f.lean = 0.86 * Math.max(0, 1 - t / 0.55); return t > 0.55; }; }
      }
      f.lean = f.arm = 0; yield 0.4; f.cork.visible = !f.dead; f.sfx("tok"); yield* f.sidle(rnd(0.5, 1.1), 5);
    }
  },
  // Bullets bounce off his kettle. Wait until he looks out, or bring a bomb.
  *earl(f, b) {
    f.intro("I SAID nobody home.");
    for (;;) {
      if (f.bare) { // no lid, no dignity, only claws
        yield (dt) => { f.seek(dt, f.sp * 1.7, Math.sin(b.time * 7) * 0.5); return f.dist() < 1.25; };
        if (!b.may("melee")) { yield* f.sidle(0.5, 2); continue; }
        yield* f.wind(0.32); f.sfx("clink"); yield* f.lunge({ secs: 0.3, up: 0.35, over: 0.2, reach: 0.5, dmg: 8 }); f.arm = 0; yield rnd(0.5, 0.9); continue;
      }
      let t = rnd(0.9, 1.7); yield (dt) => { f.seek(dt); return (t -= dt) < 0 || f.dist() < 1.7; };
      if (f.dist() > 6.5 || !f.sees() || !b.may("melee")) continue;
      f.shut = true; f.sfx("lid"); yield 0.3; f.sfx("whirr"); // in he goes, across the snow like a curling stone,
      yield* f.lunge({ secs: 0.3 + f.dist() * 0.12, over: -1.15, reach: 0.35, dmg: 6, spin: 12.566, stop: true });
      let k = 0; b.warn(f.x, f.z, 2.3, 1.5); f.sfx("kettle"); // and on to the boil
      yield (dt) => { k += dt / 1.5; f.roll = Math.sin(k * 90) * 0.06 * k; if (Math.random() < dt * (15 + 70 * k)) f.puff(0.9, 0.09); return k >= 1; };
      f.roll = 0; f.sfx("hiss"); for (let i = 0; i < 70; i++) f.puff(3.6, 0.17);
      b.scald(f, 2.3, 16);
      yield 0.6; f.shut = false; f.sfx("lid"); if (Math.random() < 0.6) f.say(pick(["Still here?", "I am NOT tea.", "Is it safe?"])); yield rnd(1.7, 2.3); // now's your chance
    }
  },
  *yeti(f, b) {
    f.intro("GO HOME, SMALL ONE."); f.sfx("roar");
    for (;;) {
      let t = rnd(1, 2.2); yield (dt) => { f.seek(dt); return f.dist() < 2 || (t -= dt) < 0; };
      if (f.dist() < 2.5) {
        if (!b.may("melee")) { yield 0.3; continue; }
        f.sfx("bighum"); b.warn(f.x, f.z, 2.7, 0.95); yield* f.wind(0.95, (k) => { f.lean = -0.25 * k; f.squash = 0.1 * k; }); f.lean = 0.3; f.arm = 0; f.squash = -0.12; b.slam(f.x, f.z, 2.7, 22, f); yield 0.35; f.lean = f.squash = 0; yield 0.8;
      } else if (f.sees() && b.may("shot")) {
        f.sfx("scoop"); yield* f.wind(0.85, (k) => { f.lean = -0.2 * k; }); f.lean = 0.2; f.sfx("throw"); f.lob({ kind: "rock", T: 0.5 + f.dist() * 0.075, wild: 0.3, up: 0.95, R: 1, dmg: 17, spin: [5, 0, 0], snow: true }); yield 0.3; f.lean = f.arm = 0; yield 0.6;
      }
    }
  },
  *cornbot(f, b) {
    f.intro("Welcome to Gretchen's World. Now get OUT.", 3.6); f.sfx("roar2"); yield 1.2;
    for (;;) {
      const rage = f.hp < f.max * 0.5; if (rage && !f.hot) { f.hot = true; f.say("NOW YOU'VE MADE ME POP!", 3); f.sfx("roar"); b.fx.burst(f.x, f.h, f.z, 50, { speed: 3, up: 3, colors: [0xfff3c4, 0xffd43a], size: 0.07, life: 1.2 }); yield 0.8; }
      let t = rage ? rnd(0.5, 1) : rnd(0.9, 1.7), dir = Math.random() < 0.5 ? 1 : -1;
      yield (dt) => { if (f.dist() > 8 || !f.sees()) f.seek(dt); else if (!f.orbit(dt, dir, 5)) dir = -dir; return (t -= dt) < 0; };
      const k = Math.random();
      if (k < 0.45 && f.sees()) { // popcorn minigun
        f.sfx("whirr"); yield* f.wind(0.75); let s = 0, n = 0, a = Math.atan2(b.head.x - f.x, b.head.z - f.z); const L = rage ? 2.6 : 2;
        yield (dt) => { s += dt; const want = Math.atan2(b.head.x - f.x, b.head.z - f.z), e = wrapA(want - a), turn = (rage ? 0.95 : 0.75) * dt; a += Math.max(-turn, Math.min(turn, e)); f.a = f.ta = a; while (n < s / 0.085) { n++; if (n % 2) f.sfx("popcorn"); f.shoot({ speed: 9.5, yaw: wrapA(a - want), wild: 0.04, dmg: 3, s: 0.05, c: n % 3 ? 0xfff3c4 : 0xffd43a, up: 0.55, out: 0.45 }); } return s > L; };
        f.arm = 0; yield 0.7;
      } else if (k < 0.72) { // popcorn bombs
        yield* f.wind(0.5); for (let i = 0; i < (rage ? 4 : 3); i++) { f.sfx("launch"); f.lob({ kind: "corn", T: 1.05, wild: 1.5, R: 1.3, dmg: 13, spin: [6, 3, 0], popcorn: true }); yield 0.2; } f.arm = 0; yield 0.6;
      } else { // the big jump
        const x0 = f.x, z0 = f.z, d = f.dist() || 1, q0 = Math.max(0, d - 0.85) / d, x = x0 + (b.head.x - x0) * q0, z = z0 + (b.head.z - z0) * q0; let s = 0; f.sfx("boing"); b.warn(x, z, 2.1, 1.05); f.fly = true;
        yield (dt) => { s += dt; const q = Math.min(1, s / 1); f.x = x0 + (x - x0) * q; f.z = z0 + (z - z0) * q; f.y = Math.sin(q * 3.1416) * 2.6; f.spin = q * 6.283; return q >= 1; };
        f.fly = false; f.y = f.spin = 0; b.slam(f.x, f.z, 2.1, 20, f); yield 0.9;
      }
    }
  },
};

/* ---------------------------------------------------------------- the whole town */
const RED = { gore: [0xb3121f, 0xd01c2a, 0x8a0d18], pool: 0xa3101c };
export function roster(geo) {
  const list = [], add = (o) => list.push(o);
  const above = (n) => (x, y) => y >= n;
  M.DUCKLINGS.forEach((d, i) => add({ id: "duck" + i, name: "Duckling", kind: "duck", model: evil(() => M.duckling(d), (v) => glow(v, [1, 8, 7, 1, 9, 7], [7, 8, 7, 7, 9, 7], [2, 9, 8, 2, 9, 8], [6, 9, 8, 6, 9, 8])), hp: 13, sp: 2.05, neck: 6, crown: above(6), rad: 0.2, pitch: 900, weight: 0.5, mind: minds.duck, ...RED, onDie(f, b) { for (let k = 0; k < 9; k++) b.fx.add({ x: f.x, y: 0.3, z: f.z, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(0.6, 2), g: -1.2, drag: 2.4, s: 0.04, life: rnd(1, 2), c: d[1] }); f.sfx("quack"); } }));
  [[0xd8343e, 0x3b5f8f], [0x2f8a4a, 0x8a3b2f], [0x3f6fd0, 0x5a7a3a]].forEach(([hat, coat], i) => add({
    id: "gnome" + i, name: "Gnome", kind: "gnome", model: evil(() => M.gnome(hat, coat), (v) => { v.box(5, 18, 11, 11, 19, 11, 0x2a1712); v.box(6, 18, 12, 7, 18, 12, EVIL).box(9, 18, 12, 10, 18, 12, EVIL); }), hp: 66, sp: 1.45, neck: 14, crown: above(14), rad: 0.3, pitch: 130 + i * 25, mind: minds.gnome, ...RED,
    lines: ["No solicitors!", "Off the lawn!", "Get the snow shovel!"], rig(f) { f.axe = f.part(geo.held, 0, 0.27, 0.36, 0.08); }, tick(f) { if (f.stun > 0) f.axe.visible = true; f.axe.rotation.set(0.3 - f.arm * 2.3, 0.75, -0.12); },
  }));
  add({ id: "sticker", name: "Sticker Guy", kind: "sticker", model: evil(M.sticker, (v) => glow(v, [17, 18, 4, 19, 20, 4], [9, 18, 4, 11, 19, 4])), hp: 85, sp: 2.2, neck: 17, crown: above(17), rad: 0.42, pitch: 200, mind: minds.sticker, gore: [0x0d7f70, 0x25c7b4, 0xf7f9ff], pool: 0x129a88, lines: ["No more questions."] });
  add({ id: "cactus", name: "Cactus", kind: "cactus", model: evil(M.cactus, (v) => angry(v, 9, 13, 18, 10, 2)), hp: 105, sp: 0.95, neck: 17, crown: above(17), rad: 0.42, pitch: 420, weight: 1.6, mind: minds.cactus, gore: [0x6fe04a, 0x3f9f2e, 0xa6f07a], pool: 0x4fae34, lines: ["Now you get a hug."], tick(f, b, dt) { f.chew -= dt; if (f.chew < 0 && Math.hypot(b.own.x - f.x, b.own.z - f.z) < 0.85) { f.chew = 0.9; b.wound(6, f, true); } } });
  add({ id: "choccy", name: "Choccy", kind: "choccy", model: evil(M.choccy, (v) => angry(v, 5, 10, 13, 11, 3)), hp: 72, sp: 1.9, neck: 19, crown: above(18), h: 1.1, rad: 0.3, pitch: 640, mind: minds.choccy, gore: [0x5a3018, 0x7a4a28, 0x3d1f10], pool: 0x4a2614 });
  add({ id: "popper", name: "Popper", kind: "popper", model: evil(M.popper, (v) => glow(v, [6, 13, 13, 6, 14, 13], [11, 13, 13, 11, 14, 13])), hp: 48, sp: 2.75, neck: 0, crown: above(16), rad: 0.32, pitch: 760, mind: minds.popper, wet: false, gore: [0xe0313a, 0xf5c542, 0x3cb043, 0x5ad1ff, 0xff8bd0], pool: 0x444444, onDie(f, b) { f.pop({ x: 0, z: 0 }, 1.6); b.boom(f.x, 0.7, f.z, 2.5, 44, f, true); return false; } });
  add({ id: "bucket", name: "The Bucket", kind: "bucket", model: evil(M.bucket, (v) => angry(v, 7, 12, 7, 18, 3)), hp: 120, sp: 0.8, neck: 12, crown: above(14), h: 0.98, rad: 0.42, pitch: 170, weight: 1.7, mind: minds.bucket, gore: [0xf5c542, 0xffe9a8, 0xd6f0ff], pool: 0xe0b040, lines: ["Bar's closed."] });
  add({ id: "robot", name: "Delivery Robot", kind: "robot", model: evil(M.robot, (v) => { for (let i = 0; i < v.pal.length; i++) if (v.pal[i] > 0xffffff) v.pal[i] = EVIL; }), hp: 140, sp: 2.1, gait: 0, neck: 0, crown: (x, y, z) => z >= 22, h: 0.95, rad: 0.42, pitch: 700, weight: 2, tough: true, mind: minds.robot, gore: [0x15161a, 0x2a2c33, 0x9aa0ab], pool: 0x1c1d22, rig(f, m) { f.lid = f.part(m.lid, m.s, 0, 14 * m.s, -11.5 * m.s, { oz: 0 }); f.part(m.flag, m.s, 0.3, 12 * m.s, -0.4); }, onDie(f, b) { b.boom(f.x, 0.6, f.z, 1.6, 20, f, true); } });
  [0, 0, 2].forEach((pose, i) => add({ id: "glim" + i, name: "Glim", kind: "glim", model: evil(() => M.glim(pose), (v) => glow(v, [5, 8, 9, 5, 9, 9], [9, 8, 9, 9, 9, 9])), hp: 38, sp: 3.1, neck: 6, crown: above(6), h: 0.55, rad: 0.26, pitch: 1100, weight: 0.6, mind: minds.glim, gore: [LAMP + 0x7df3ff, LAMP + 0x9fd8ff, LAMP + 0xc7a8ff], pool: 0x7df3ff, tick(f) { f.mat.uniforms.uGlow.value += ((f.held ? 0.5 : 1.25) - f.mat.uniforms.uGlow.value) * 0.2; } }));
  add({ id: "snowman", name: "Snowman", kind: "snowman", model: evil(M.snowman, (v) => { glow(v, [10, 26, 12, 10, 27, 13], [14, 26, 12, 14, 27, 13]); for (const [x, y] of [[9, 29], [10, 28], [14, 28], [15, 29]]) if (y < 29) v.set(x, y, 13, INK); }), hp: 110, sp: 0, gait: 0, neck: 22, crown: above(21), rad: 0.4, pitch: 300, weight: 9, mind: minds.snowman, gore: [0xf4f8ff, 0xdcecff, 0xd01c2a], pool: 0xc9dcf2, home: PLACES.snowman, lines: ["Do you smell... fear?"] });
  add({ id: "shark", name: "Shark", kind: "shark", model: evil(M.shark, (v) => glow(v, [3, 13, 16, 3, 14, 17], [13, 13, 16, 13, 14, 17])), hp: 190, sp: 2, neck: 11, crown: (x, y, z) => z > 11 && y > 8, h: 0.88, rad: 0.45, pitch: 220, weight: 1.8, tough: true, mind: minds.shark, ...RED });
  add({ id: "ember", name: "Ember", kind: "ember", model: evil(M.ember, (v) => glow(v, [4, 17, 16, 4, 18, 16], [12, 17, 16, 12, 18, 16], [5, 17, 17, 5, 18, 17], [11, 17, 17, 11, 18, 17])), hp: 150, sp: 2.4, fly: true, gait: 0, neck: 12, crown: above(12), rad: 0.42, room: 1.15, pitch: 520, mind: minds.ember, gore: [0x8a2fd0, 0xc05af0, 0xff8a2e], pool: 0x7a2ab8, rig(f, m) { f.wl = f.part(m.wing, 0.06, 0.14, 0.32, -0.12, { ox: 0 }); f.wr = f.part(m.wing, 0.06, -0.14, 0.32, -0.12, { ox: 0 }); }, tick(f, b, dt) { const w = Math.sin(b.time * 11) * 0.7; f.wl.rotation.set(0, 0.25, w * 0.6); f.wr.rotation.set(0, Math.PI - 0.25, w * 0.6); if (!f.fn || f.lean < 0.1) f.y += (1.75 + Math.sin(b.time * 2) * 0.25 - f.y) * Math.min(1, dt * 2); } });
  // the three from the pond
  add({ id: "wallop", name: "Wallop", kind: "wallop", pond: true, model: evil(M.wallop, (v) => angry(v, 6, 15, 24, 21, 4)), hp: 125, sp: 2.4, neck: 15, crown: above(15), h: 1.2, rad: 0.42, pitch: 610, weight: 1.3, mind: minds.wallop, gore: [0x3f9fff, 0x8fd0ff, 0xff7a2e], pool: 0x3b7fc4, rig(f, m) { M.dress(f, m); },
    tick(f) { const w = Math.max(0, f.arm), h = Math.max(0, -f.arm), q = Math.sin(f.phase * 0.9) * 0.12; f.cl.rotation.set(-0.3 + q, 0.3, 0); f.cl.position.z = 0.12 + q * 0.12; f.cr.rotation.set(-0.3 - q - w * 1.1 + h * 0.35, -0.3 + h * 0.3, 0); f.cr.position.z = 0.12 - q * 0.12 - w * 0.1 + h * 0.4; } });
  add({ id: "otis", name: "Otis", kind: "otis", pond: true, model: evil(M.otis, (v) => angry(v, 7, 18, 21, 23, 2)), hp: 215, sp: 0.95, gait: 0.7, neck: 19, crown: above(19), h: 1.86, rad: 0.5, pitch: 118, weight: 3, tough: true, mind: minds.otis, ...RED, rig(f, m) { M.dress(f, m); }, born(f) { f.tip = 0.9; },
    onDie(f) { f.body.position.z = 0; },
    tick(f, b, dt) { // the tusk points where he means it to
      const flat = f.lean > 0.3, L = 24.2 * f.s; f.tip += ((flat ? f.lean + 0.05 : 0.9 - 0.75 * Math.max(0, f.arm)) - f.tip) * Math.min(1, dt * 14);
      f.tusk.rotation.x = -f.tip; f.cork.position.set(0.09, 0.93 + Math.sin(f.tip) * L, 0.33 + Math.cos(f.tip) * L); f.cork.rotation.x = 1.5708 - f.tip;
      const w = flat ? 1.1 : 0.3 + Math.sin(f.phase * 0.5) * 0.12; f.fl.rotation.z = w; f.fr.rotation.z = -w; f.body.position.z = -Math.sin(Math.max(0, f.lean)) * 0.8;
      if (flat && f.moving) for (const s of [-1, 1]) b.fx.add({ x: f.x + Math.cos(f.a) * s * 0.4, y: 0.06, z: f.z - Math.sin(f.a) * s * 0.4, vx: Math.cos(f.a) * s * rnd(0.6, 2), vz: -Math.sin(f.a) * s * rnd(0.6, 2), vy: rnd(0.8, 2.2), s: rnd(0.04, 0.09), life: 0.6 });
    } });
  add({ id: "earl", name: "Earl", kind: "earl", pond: true, model: evil(M.earl, (v, o) => glow(o.parts.eye[0], [1, 3, 2, 3, 4, 2], [7, 3, 2, 9, 4, 2])), hp: 95, sp: 1.35, neck: 0, crown: above(11), h: 0.72, rad: 0.34, pitch: 265, weight: 1.6, tough: true, mind: minds.earl, gore: [0xe2563f, 0xf2a38a, 0xa9612c], pool: 0x8a4a24,
    rig(f, m) { M.dress(f, m); f.puff = (sp, s) => { const a = rnd(0, 6.283), q = rnd(0.4, 1) * sp; f.b.fx.add({ x: f.x, y: rnd(0.35, 0.65), z: f.z, vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: rnd(0.4, 1.6), g: 0.5, drag: 2, s: rnd(0.4, 1.2) * s, life: rnd(0.7, 1.6), c: 0xf4f8ff, floor: false }); }; },
    born(f) { f.shut = f.bare = false; f.hid = f.duck = f.cool = 0; }, guard: (f, o) => f.hid > 0.5 && !o.blast,
    tick(f, b, dt) {
      f.cool -= dt; f.duck -= dt;
      if (!f.bare && !f.shut && f.flash > 0.85 && f.cool < 0) { f.duck = 0.8; f.cool = 3; } // shoot, and he ducks
      if (!f.bare && f.hp < f.max * 0.42) { // off comes the lid
        f.bare = true; f.shut = false; f.calm(); f.lid.visible = false; f.sfx("lid"); f.say("MY ROOF!", 2.4); f.puff(1, 0.1);
        b.loose(f.lid.geometry.clone(), f.x, f.y + 0.65, f.z, f.a, { x: rnd(-1, 1), z: rnd(-1, 1) }, 0.08, { gore: f.gore, pool: f.pool, wet: false });
      }
      f.hid += ((f.shut || (f.duck > 0 && !f.bare) ? 1 : 0) - f.hid) * Math.min(1, dt * 16); const h = f.hid, w = f.arm;
      f.eye.visible = h < 0.85; f.eye.position.y = 0.43 - h * 0.2 + (f.bare ? 0.1 : 0); f.lid.position.y = 0.6 - h * 0.15; f.lid.rotation.x = -0.1 * (1 - h);
      for (const [c, s] of [[f.cl, 1], [f.cr, -1]]) { c.visible = h < 0.6; c.rotation.set(0.5 * w, s * 0.35, -s * (0.12 + Math.sin(f.phase * (f.bare ? 1.6 : 0.6) + s) * (f.bare ? 0.35 : 0.08))); }
    } });
  add({ id: "yeti", name: "Yeti", kind: "yeti", model: evil(M.yeti, (v) => { glow(v, [14, 40, 21, 16, 42, 22], [20, 40, 21, 22, 42, 22]); v.box(13, 43, 21, 15, 43, 21, INK).box(16, 42, 21, 16, 42, 22, INK).box(21, 43, 21, 23, 43, 21, INK).box(20, 42, 21, 20, 42, 22, INK); }), hp: 330, sp: 1.25, neck: 32, crown: above(33), h: 2.28, rad: 0.66, pitch: 80, weight: 5, tough: true, mind: minds.yeti, ...RED, rig(f, m) { f.arm2 = f.part(m.arm, m.s, 0.52, 1.36, 0.02, { oz: 3, oy: 4.5 }); }, tick(f) { f.arm2.rotation.x = 1.2 - f.arm * 3.2; } });
  add({ id: "cornbot", name: "Cornbot", kind: "cornbot", boss: true, model: evil(M.cornbot, (v) => { for (let i = 0; i < v.pal.length; i++) if (v.pal[i] === LAMP + 0x7df3ff) v.pal[i] = EVIL; v.box(7, 26, 13, 8, 26, 13, EVIL).box(12, 26, 13, 13, 26, 13, EVIL); }), hp: 640, sp: 1.9, neck: 19, crown: above(19), h: 1.42, rad: 0.36, pitch: 360, weight: 4, tough: true, mind: minds.cornbot, gore: [0xfff3c4, 0xffd43a, 0xfff8e2], pool: 0xe8c860,
    rig(f, m) { const pv = { oy: 11.5 }; f.al = f.part(m.arm, m.s, -0.24, 0.72, 0, pv); f.ar = f.part(m.arm, m.s, 0.24, 0.72, 0, pv); }, tick(f) { f.ar.rotation.set(-f.arm * 1.5, 0, 0.16); f.al.rotation.set(-f.arm * 1.5, 0, -0.16); },
    onDie(f, b) { for (let i = 0; i < 110; i++) b.gibs.add({ x: f.x, y: rnd(0.4, 1.4), z: f.z, vx: rnd(-3, 3), vy: rnd(3, 8), vz: rnd(-3, 3), s: rnd(0.05, 0.09), c: pick([0xfff3c4, 0xffd43a, 0xfff8e2]), life: rnd(10, 18), bounce: 0.5 }); f.sfx("popcorn"); } });
  return list;
}
