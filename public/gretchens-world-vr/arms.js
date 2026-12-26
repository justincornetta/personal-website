// What you fight with: three guns, an ice pick, block bombs and a barrel-lid
// shield. All original designs, built from small cubes.
import * as THREE from "three";
import { Vox, jit, LAMP, voxMat } from "./voxel.js";
import { canvasPlane } from "./fx.js";
import { Sound } from "./sound.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const STEEL = jit(0x363b46, 0.08), SLIDE = jit(0x474d5a, 0.06), BLACK = jit(0x181a1f, 0.1), WOOD = jit(0x7c4724, 0.12), ICE = jit(0x9fdcff, 0.09), GOLD = 0xf5c542, RED = 0xc22a32, GREEN = 0x2f8f3c, WHITE = 0xf4f8ff, HOLE = 0x08090b;

/* ---------------------------------------------------------------- models (muzzle towards +z) */
function pistol() {
  const v = new Vox(5, 17, 36);
  for (let y = 0; y < 9; y++) { const z = 3 + (y >> 1); v.box(1, y, z, 3, y, z + 5, BLACK); if (y > 0) v.box(0, y, z + 1, 0, y, z + 4, WOOD).box(4, y, z + 1, 4, y, z + 4, WOOD); }
  v.set(0, 5, 7, GOLD); v.set(4, 5, 7, GOLD); v.box(1, 0, 3, 3, 0, 9, STEEL);
  v.box(1, 9, 5, 3, 10, 21, STEEL).box(1, 11, 4, 3, 14, 22, SLIDE).box(1, 15, 5, 1, 15, 5, LAMP + 0x7dff8a).box(3, 15, 5, 3, 15, 5, LAMP + 0x7dff8a).set(2, 15, 20, LAMP + 0xff5a3a);
  for (const z of [5, 7, 9]) v.box(1, 11, z, 1, 14, z, BLACK).box(3, 11, z, 3, 14, z, BLACK);
  v.box(3, 13, 13, 3, 14, 16, HOLE).box(2, 6, 11, 2, 6, 16, STEEL).box(2, 7, 16, 2, 8, 16, STEEL).box(2, 7, 13, 2, 8, 13, 0x9aa0ab);
  v.box(1, 11, 23, 3, 13, 35, BLACK).box(1, 11, 25, 3, 13, 25, 0x3a3f49).box(1, 11, 30, 3, 13, 30, RED).set(2, 12, 35, HOLE);
  return { v, s: 0.0082, hand: [2.5, 4.5, 7], muzzle: [12.5, 36], port: [4, 14, 14] };
}
function rifle() {
  const v = new Vox(7, 24, 64);
  v.box(2, 12, 16, 4, 16, 37, STEEL).box(2, 17, 15, 4, 17, 34, SLIDE).box(3, 18, 16, 3, 18, 32, BLACK).box(4, 14, 25, 4, 15, 29, HOLE);
  v.box(2, 12, 38, 4, 15, 48, WOOD).box(3, 14, 49, 3, 15, 60, BLACK).box(3, 16, 38, 3, 16, 50, STEEL).box(2, 13, 58, 4, 16, 63, BLACK).set(3, 14, 63, HOLE).set(3, 15, 63, HOLE);
  v.box(3, 17, 55, 3, 19, 55, STEEL).set(3, 20, 55, LAMP + 0xff5a3a); v.set(2, 19, 17, LAMP + 0x7dff8a); v.set(4, 19, 17, LAMP + 0x7dff8a);
  for (let k = 0; k < 11; k++) { const z = 27 + Math.floor((k * k) / 20); v.box(2, 11 - k, z, 4, 11 - k, z + 5, k % 4 === 2 ? GOLD : SLIDE); }
  for (let y = 2; y < 12; y++) { const z = 14 + ((y - 2) >> 1); v.box(2, y, z, 4, y, z + 4, WOOD); }
  v.box(3, 9, 22, 3, 9, 26, STEEL).box(3, 10, 22, 3, 11, 22, 0x9aa0ab);
  for (let z = 1; z < 16; z++) v.box(2, 7 + (z >> 2), z, 4, 14, z, WOOD); v.box(2, 6, 0, 4, 14, 0, BLACK);
  for (const [z, c] of [[40, RED], [43, GREEN], [46, RED]]) v.box(1, 13, z, 1, 14, z, c).box(5, 13, z, 5, 14, z, c);
  return { v, s: 0.0092, hand: [3.5, 7, 17.5], muzzle: [14.5, 64], port: [5, 15, 27] };
}
function shotgun() {
  const v = new Vox(7, 20, 72);
  v.box(2, 9, 14, 4, 15, 29, STEEL).box(2, 13, 30, 4, 15, 71, SLIDE).box(3, 14, 60, 3, 14, 71, HOLE).box(2, 10, 30, 4, 12, 62, BLACK).box(3, 16, 69, 3, 16, 70, LAMP + 0xffd23f).box(4, 11, 19, 4, 13, 25, HOLE);
  for (let z = 40; z < 53; z++) v.box(1, 9, z, 5, 12, z, z % 3 ? WOOD : 0x4a2c17);
  for (let z = 1; z < 15; z++) v.box(2, 4 + (z >> 2), z, 4, 10 + (z >> 2), z, WOOD); v.box(2, 3, 0, 4, 10, 0, BLACK);
  for (let y = 2; y < 10; y++) { const z = 9 + ((y - 2) >> 1); v.box(2, y, z, 4, y, z + 4, WOOD); }
  v.box(3, 7, 17, 3, 7, 22, STEEL).box(3, 8, 18, 3, 8, 18, 0x9aa0ab);
  for (const x of [1, 5]) { v.box(x, 11, 16, x, 12, 17, GREEN).box(x, 11, 20, x, 12, 21, GREEN).set(x, 12, 18, RED); v.set(x, 11, 19, RED); }
  return { v, s: 0.0092, hand: [3.5, 6, 12.5], muzzle: [14.5, 72], port: [5, 12, 22] };
}
function pick() { // handle runs up +y, the business end points along +x
  const v = new Vox(41, 62, 5);
  v.box(19, 0, 1, 21, 57, 3, WOOD).box(19, 6, 1, 21, 16, 3, (x, y) => ((y >> 1) % 2 ? RED : WHITE)).box(18, 50, 0, 22, 57, 4, STEEL);
  for (let k = 0; k < 19; k++) { const drop = Math.floor((k * k) / 26), t = k > 13 ? 0 : k > 7 ? 1 : 2; v.box(22 + k, 54 - drop - t, 2 - (t > 0), 22 + k, 54 - drop + t, 2 + (t > 0), ICE); if (k < 15) v.box(18 - k, 54 - drop - t, 2 - (t > 0), 18 - k, 54 - drop + t, 2 + (t > 0), ICE); }
  return { v, s: 0.0098, hand: [20.5, 11, 2.5] };
}
export function bombBlock() {
  const v = new Vox(12, 16, 12), P = jit(0x2b2e36, 0.12), S = [0b01111110, 0b11111111, 0b10011001, 0b10011001, 0b11111111, 0b01100110, 0b01111110, 0b00101010];
  v.box(1, 0, 1, 10, 9, 10, P);
  for (const a of [1, 10]) for (const b of [1, 10]) v.box(a, 0, b, a, 9, b, GOLD);
  for (const y of [0, 9]) v.box(1, y, 1, 10, y, 1, GOLD).box(1, y, 10, 10, y, 10, GOLD).box(1, y, 1, 1, y, 10, GOLD).box(10, y, 1, 10, y, 10, GOLD);
  S.forEach((row, j) => { for (let i = 0; i < 8; i++) if (row & (1 << i)) { const y = 8 - j; if (y < 1) continue; v.set(2 + i, y, 11, WHITE); v.set(2 + i, y, 0, WHITE); v.set(0, y, 2 + i, WHITE); v.set(11, y, 2 + i, WHITE); } });
  v.box(5, 10, 5, 6, 10, 6, GOLD).box(5, 11, 5, 5, 13, 5, (x, y) => (y % 2 ? RED : WHITE)).set(5, 14, 5, LAMP + 0xffa42e); v.set(6, 14, 5, LAMP + 0xffe07a);
  return { v, s: 0.0145 };
}
function shield() {
  const v = new Vox(27, 27, 5), W = (x, y) => (x % 5 === 0 ? 0x4a2c17 : WOOD(x >> 1, y >> 3, 1));
  for (let y = 0; y < 27; y++) for (let x = 0; x < 27; x++) {
    const r = Math.hypot(x - 13, y - 13);
    if (r < 13.4) v.box(x, y, 1, x, y, r > 11 ? 3 : 2, r > 11 ? STEEL : W);
    if (r < 3.6) v.box(x, y, 3, x, y, r < 2.2 ? 4 : 3, GOLD);
  }
  for (let i = 0; i < 10; i++) { const a = i * 0.6283; v.set(Math.round(13 + Math.cos(a) * 12), Math.round(13 + Math.sin(a) * 12), 4, GOLD); }
  return { v, s: 0.0158 };
}

/* ---------------------------------------------------------------- the guns */
const GUNS = [
  { id: "pistol", name: "Silent Night", build: pistol, dmg: 27, mag: 12, rate: 6, spread: 0.006, recoil: 0.55, climb: 0.16, settle: 10, reload: 1.05, buzz: 0.6, sound: "pistol", push: 1.1, bite: 1.9 },
  { id: "rifle", name: "Slay Bells", build: rifle, dmg: 14, mag: 32, rate: 9.5, auto: true, spread: 0.018, recoil: 0.24, climb: 0.1, settle: 8, reload: 1.6, buzz: 0.5, sound: "rifle", push: 0.7, bite: 1.5 },
  { id: "shotgun", name: "Carol of the Shells", build: shotgun, dmg: 13, pellets: 8, mag: 5, rate: 1.25, spread: 0.062, recoil: 1.2, climb: 0.26, settle: 6, reload: 2, buzz: 1, sound: "shotgun", push: 1.6, bite: 1.7, pump: true },
  { id: "pick", name: "The Ice Breaker", build: pick, melee: true, dmg: 48, rate: 2.2, bite: 2.8 },
];
const PICK_IN_GRIP = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0)));

export class Arsenal {
  constructor(b) {
    this.b = b; this.i = 0; this.cool = 0; this.load = 0; this.kick = 0; this.down = false; this.swing = 0; this.swap = 0; this.shown = false; this.shots = 0; this.hits = 0;
    this.guns = GUNS.map((o) => {
      const m = o.build(), w = { ...o, ammo: o.mag || 0, root: new THREE.Group(), tilt: new THREE.Group(), mat: voxMat() };
      const mesh = new THREE.Mesh(m.v.mesh({ s: m.s, ox: m.hand[0], oy: m.hand[1], oz: m.hand[2] }), w.mat);
      if (o.melee) { mesh.quaternion.copy(PICK_IN_GRIP); w.reach = (54 - m.hand[1]) * m.s; } else {
        mesh.rotation.y = Math.PI;
        w.muz = new THREE.Vector3(0, (m.muzzle[0] - m.hand[1]) * m.s, -(m.muzzle[1] - m.hand[2]) * m.s);
        w.port = new THREE.Vector3(0.02, (m.port[1] - m.hand[1]) * m.s, -(m.port[2] - m.hand[2]) * m.s);
        const c = (w.count = canvasPlane(128, 64, 0.00042)); c.m.position.set(-0.035, w.muz.y + 0.012, 0.03); c.m.rotation.set(-0.35, 0.25, 0); w.tilt.add(c.m);
      }
      w.mesh = mesh; w.tilt.add(mesh); w.root.add(w.tilt); w.root.visible = false; b.scene.add(w.root);
      return w;
    });
    // muzzle flash, and a red dot where the barrel points
    const f = new Vox(9, 9, 7); f.ball(4.5, 4.5, 2, 2, 2, 2.4, LAMP + 0xfff3c4);
    for (const [x, y] of [[0, 4], [8, 4], [4, 0], [4, 8], [1, 1], [7, 7]]) f.box(Math.min(x, 4), Math.min(y, 4), 1, Math.max(x, 4), Math.max(y, 4), 1, LAMP + 0xffa42e); f.box(4, 4, 4, 4, 4, 6, LAMP + 0xffe07a);
    this.flash = new THREE.Mesh(f.mesh({ s: 0.022, oy: 4.5, oz: 1 }), voxMat()); this.flash.material.uniforms.uGlow.value = 2.4; this.flash.visible = false; b.scene.add(this.flash); this.flashT = 0;
    const d = new Vox(1, 1, 1); d.set(0, 0, 0, LAMP + 0xff2a2a); this.dot = new THREE.Mesh(d.mesh({ s: 0.012, oy: 0.5 }), voxMat()); this.dot.material.uniforms.uGlow.value = 2; this.dot.visible = false; b.scene.add(this.dot);
    const sh = shield(), sm = new THREE.Mesh(sh.v.mesh({ s: sh.s, oy: 13.5, oz: 1 }), voxMat());
    this.shield = new THREE.Group(); this.shield.add(sm); this.shield.visible = false; b.scene.add(this.shield); this.shieldMat = sm.material;
    this.n = new THREE.Vector3(0, 0, 1); this.sp = new THREE.Vector3(0, -9, 0);
    this.tip = new THREE.Vector3(); this.was = new THREE.Vector3(); this.speed = 0; this.struck = new Map();
    this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._o = new THREE.Vector3(); this._d = new THREE.Vector3();
  }
  get cur() { return this.guns[this.i]; }
  reset() { for (const w of this.guns) { w.ammo = w.mag || 0; } this.i = 0; this.cool = this.load = this.kick = this.swing = this.swap = 0; this.down = false; this.shots = this.hits = 0; this.paint(); }
  show(on) { this.shown = on; for (const w of this.guns) w.root.visible = on && w === this.cur; this.shield.visible = on; if (!on) this.dot.visible = this.flash.visible = false; }
  pickGun(i) { i = (i + this.guns.length) % this.guns.length; if (i === this.i || (this.b.ko && i)) return; this.i = i; this.load = 0; this.kick = 0; this.swap = 1; this.cool = 0.22; this.down = false; Sound.play("cock", this._o.clone()); this.show(this.shown); this.paint(); this.b.hud(); }
  paint() { // the little ammo counter on the back of each gun
    for (const w of this.guns) {
      if (!w.count) continue;
      const { g, c, tex } = w.count, low = w.ammo <= w.mag * 0.25, wait = w === this.cur && this.load > 0, text = wait ? "..." : String(w.ammo);
      if (w.painted === text) continue;
      w.painted = text;
      g.fillStyle = "#101319"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = wait ? "#f5c542" : low ? "#ff5a4f" : "#9dff7a"; g.font = "44px Monocraft, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 64, 34); tex.needsUpdate = true;
    }
  }
  reload() { const w = this.cur; if (w.melee || this.load > 0 || w.ammo === w.mag) return; this.load = w.reload; Sound.play("magout", this._o.clone()); this.b.gibs.add({ x: this._o.x, y: this._o.y - 0.05, z: this._o.z, vy: -0.3, vx: rnd(-0.2, 0.2), s: 0.032, c: 0x3b3f48, life: 5 }); this.paint(); this.b.hud(); }
  // hold: { p, q, gq, eye, look, vr }: the hand, which way it aims, and (on a flat screen) where you look from
  step(dt, hold) {
    const w = this.cur, b = this.b;
    this.cool -= dt; this.swap = Math.max(0, this.swap - dt * 5); this.kick *= Math.exp(-dt * (w.settle || 8));
    if (this.load > 0 && (this.load -= dt) <= 0) { this.load = 0; w.ammo = w.mag; Sound.play("magin", this._o.clone()); this.paint(); b.hud(); }
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash.visible = false;
    w.root.position.copy(hold.p); w.root.quaternion.copy(w.melee && hold.vr ? hold.gq : hold.q);
    const r = this.load > 0 ? Math.sin(Math.min(1, (w.reload - this.load) / 0.25, this.load / 0.2) * 1.5708) : 0;
    w.tilt.rotation.set((w.climb || 0) * this.kick + r * 0.55 - this.swap * 0.9, 0, r * 0.5); w.tilt.position.set(0, -this.swap * 0.08, this.kick * 0.028);
    if (w.melee) this.melee(dt, w, hold);
    w.root.updateMatrixWorld(true);
    this._o.copy(hold.p);
    if (w.melee) { this.dot.visible = false; return; }
    this._o.copy(w.muz).applyMatrix4(w.tilt.matrixWorld);
    if (this.flash.visible) this.flash.position.copy(this._o);
    this._d.set(0, 0, -1).transformDirection(w.tilt.matrixWorld);
    if (!hold.vr) { this._v.copy(hold.look); this._v.y += this.kick * 0.02; this._d.copy(this._v.normalize()); }
    const from = hold.vr ? this._o : hold.eye;
    // red dot
    const seen = hold.vr ? b.look(from, this._d) : null;
    this.dot.visible = !!seen; if (seen) { this.dot.position.copy(seen.p); this.dot.scale.setScalar(Math.max(1, seen.t * 0.75)); this.dot.lookAt(from); }
    if (this.down && this.cool <= 0 && this.load <= 0 && this.swap < 0.4) {
      if (!w.auto) this.down = false;
      if (w.ammo > 0) this.fire(w, from, hold); else { Sound.play("dry", this._o.clone()); this.reload(); }
    }
  }
  fire(w, from, hold) {
    const b = this.b; w.ammo--; this.cool = 1 / w.rate; this.shots++;
    let hit = false;
    for (let i = 0; i < (w.pellets || 1); i++) {
      const s = w.spread * (1 + this.kick * 0.5), d = this._d.clone(); d.x += rnd(-1, 1) * s; d.y += rnd(-1, 1) * s; d.z += rnd(-1, 1) * s;
      if (b.trace(from, d.normalize(), w, this._o)) hit = true;
    }
    if (hit) this.hits++;
    if (b.struck) b.team.tell("f", this.i, b.struck.x, b.struck.y, b.struck.z);
    this.kick = Math.min(1.7, this.kick + w.recoil);
    this.flash.position.copy(this._o); this.flash.quaternion.copy(hold.q); this.flash.rotateY(Math.PI); this.flash.rotateZ(rnd(0, 6)); this.flash.scale.setScalar(w.id === "pistol" ? 0.55 : w.id === "shotgun" ? 1.35 : 0.9); this.flash.visible = true; this.flashT = 0.045;
    b.light(this._o, w.id === "pistol" ? 0.5 : 1.1, w.id === "shotgun" ? 7 : 5);
    Sound.play(w.sound, this._o.clone()); if (w.pump) b.later(0.33, () => Sound.play("pump"));
    b.shake(w.buzz, w.id === "shotgun" ? 130 : 45);
    const e = this._v.copy(w.port).applyMatrix4(w.tilt.matrixWorld), side = new THREE.Vector3(1, 0.6, 0.1).applyQuaternion(hold.q);
    b.gibs.add({ x: e.x, y: e.y, z: e.z, vx: side.x * rnd(1, 1.8), vy: 1.4 + side.y, vz: side.z * rnd(1, 1.8), s: w.pump ? 0.02 : 0.013, c: w.pump ? RED : 0xe8b23a, life: 6, bounce: 0.5 });
    for (let k = 0; k < 3; k++) b.fx.add({ x: this._o.x, y: this._o.y, z: this._o.z, vx: this._d.x * rnd(0.4, 1.6), vy: rnd(0.2, 0.6), vz: this._d.z * rnd(0.4, 1.6), g: 0.3, drag: 2.5, s: rnd(0.02, 0.05), life: rnd(0.3, 0.7), c: 0xc9ced8, floor: false });
    if (w.ammo === 0) b.later(w.pump ? 0.52 : 0.26, () => { if (this.cur === w && w.ammo === 0) this.reload(); });
    this.paint(); b.hud();
  }
  melee(dt, w, hold) {
    const b = this.b;
    if (!hold.vr) { // on a flat screen a click swings
      if (this.down && this.cool <= 0) { this.down = false; this.cool = 1 / w.rate; this.swing = 1; this.cut = false; Sound.play("swing", hold.p.clone()); }
      if (this.swing > 0) {
        this.swing = Math.max(0, this.swing - dt * 3.2);
        if (!this.cut && this.swing < 0.62) { this.cut = true; const f = b.near(hold.eye, hold.look, 2.1, 0.72); if (f) this.gash(f, w, f.mid().clone().lerp(hold.eye, 0.12), hold.look, w.dmg); else b.dig(hold.eye, hold.look, 1.9); }
      }
      const k = this.swing > 0 ? Math.sin((1 - this.swing) * 3.1416) : 0;
      w.tilt.rotation.set(Math.PI / 2 + 0.3 - k * 1.9, 0, 0.12); w.tilt.position.set(0.05, -0.2 - this.swap * 0.1, -0.05 - k * 0.12); // stand the handle up in view
      return;
    }
    // in the headset, how hard you swing is how hard it hits
    this.tip.set(0, -0.05, -w.reach).applyQuaternion(hold.gq).add(hold.p);
    const own = this._v.copy(this.tip).sub(b.rig.position), v = own.clone().sub(this.was).divideScalar(Math.max(dt, 0.004)); this.was.copy(own);
    const sp = v.length(); if (sp > 3 && this.speed <= 3) Sound.play("swing", this.tip.clone()); this.speed = sp;
    if (sp < 1.7 || sp > 40) return;
    const dir = v.normalize();
    for (const f of b.foes) {
      if (!f.live || (this.struck.get(f) || 0) > b.time) continue;
      if (f.holds(this.tip, 0.1) || f.holds(this._o.copy(this.tip).lerp(hold.p, 0.3), 0.05)) { this.struck.set(f, b.time + 0.32); this.gash(f, w, this.tip.clone(), dir, Math.min(75, 16 + sp * 8)); }
    }
    if ((this.dug || 0) < b.time && b.world.solid(this.tip.x, this.tip.y, this.tip.z)) { this.dug = b.time + 0.25; b.chip(this.tip.clone(), dir, true); b.shake(0.8, 60); }
  }
  gash(f, w, p, dir, dmg) { f.hit(dmg, p, dir, { bite: w.bite, push: 2.2, melee: true, head: p.y > f.y + f.h * 0.68 }); Sound.play("chop", p); this.b.shake(1, 90); this.shots++; this.hits++; }
  // shield: { p, q (grip), left } in the headset; raised or not on a flat screen
  guard(hold, dt) {
    const s = this.shield;
    if (hold.vr) {
      // strapped to the back of the hand, turned a little towards where the fist points
      const k = hold.left ? -1 : 1, c = 0.82, d = 0.57;
      this._q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-d, -k * c, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(k * c, -d, 0)));
      s.quaternion.copy(hold.gq).multiply(this._q); s.position.set(k * c * 0.065, -d * 0.065, 0.01).applyQuaternion(hold.gq).add(hold.p);
    } else {
      this.up = (this.up || 0) + ((hold.raise ? 1 : 0) - (this.up || 0)) * Math.min(1, dt * 14);
      s.quaternion.copy(hold.q).multiply(this._q.setFromEuler(new THREE.Euler(0.2 * (1 - this.up), Math.PI + 0.9 * (1 - this.up), 0))); s.position.copy(hold.p);
    }
    this.n.set(0, 0, 1).applyQuaternion(s.quaternion); this.sp.copy(s.position);
    this.raised = hold.vr ? this.sp.y > this.b.head.y - 0.72 : this.up > 0.6;
    this.shieldMat.uniforms.uHi.value *= Math.exp(-dt * 9);
  }
  // Does the shield stop something moving from a to c?
  stops(a, c, grow = 0) {
    if (!this.shown) return false;
    const n = this.n, p = this.sp, u = (a.x - p.x) * n.x + (a.y - p.y) * n.y + (a.z - p.z) * n.z, w = (c.x - p.x) * n.x + (c.y - p.y) * n.y + (c.z - p.z) * n.z;
    if (u < 0 || w > 0.03) return false;
    const k = u / (u - w || 1e-6), x = a.x + (c.x - a.x) * k - p.x, y = a.y + (c.y - a.y) * k - p.y, z = a.z + (c.z - a.z) * k - p.z;
    return Math.hypot(x, y, z) < 0.25 + grow;
  }
  // Is it held up towards someone close by?
  faces(f) { if (!this.shown || !this.raised) return false; const x = f.x - this.b.head.x, z = f.z - this.b.head.z, d = Math.hypot(x, z) || 1; return (this.n.x * x + this.n.z * z) / d > 0.5; }
  clank(p) { this.shieldMat.uniforms.uHi.value = 0.9; Sound.play("clank", p.clone()); this.b.shake(0.9, 70, true); this.b.fx.burst(p.x, p.y, p.z, 8, { speed: 2, up: 0.6, colors: [0xffe07a, 0xfff3c4], size: 0.02, life: 0.35, glow: true, floor: false }); }
}
