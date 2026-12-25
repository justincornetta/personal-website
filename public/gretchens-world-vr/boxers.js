// The boxers: how a townsperson stands, punches, blocks, dodges, gets hurt and
// falls over, and the trick that makes each of them different to fight.
import * as THREE from "three";
import { Vox, jit, voxMat, cubeGeo } from "./voxel.js";
import * as M from "./models.js";
import { CX, CZ, FLOOR, fence, glove } from "./cage.js";
import { Sound } from "./sound.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// The four ways to throw a punch. wind: the tell, strike: the punch itself,
// rest: how long it leaves them open. Seconds, for a middling boxer.
export const PUNCH = {
  jab: { wind: 0.44, strike: 0.17, rest: 0.34, dmg: 6 },
  cross: { wind: 0.62, strike: 0.18, rest: 0.6, dmg: 10 },
  hook: { wind: 0.68, strike: 0.24, rest: 0.66, dmg: 11 },
  upper: { wind: 0.74, strike: 0.2, rest: 0.8, dmg: 13 },
  slam: { wind: 1.05, strike: 0.2, rest: 1.25, dmg: 19, breaks: true },
};
// One place for the difficulty: how much your punches do, theirs do to you,
// how quick they are, and how long a stagger or a tired spell lasts.
export const TUNE = { yours: 0.33, theirs: 0.45, tempo: 1, daze: 1 };

const ROOM = 0.37, SHORT = 0.15; // how near your eyes a body may come, and how far short of them a glove stops
const SHOW = 0.13; // boxers go easier on each other, so a match you watch has time to be a match

/* ---------------------------------------------------------------- one boxer */
export class Boxer {
  constructor(ring, def) {
    Object.assign(this, { pitch: 420, hp: 100, power: 1, tempo: 1, block: 0.35, slip: 0.2, speed: 1.1, weight: 1, gloves: 0xf5c542, arms: 0x8d96a3, big: 1, head: 0.76, body: 0.4, wide: 0.9, grip: 1.35, wit: 0.4, lines: {} }, Object.fromEntries(Object.entries(def).filter(([, v]) => typeof v !== "function"))); // (their tricks stay in def)
    this.ring = ring; this.def = def; this.max = this.hp; this.ai = true;
    const m = (this.m = def.model()), s = (this.s = m.s * this.big);
    this.root = new THREE.Group(); this.bodyG = new THREE.Group(); this.root.add(this.bodyG); this.root.visible = false;
    this.mat = voxMat(); this.mesh = new THREE.Mesh(m.v.mesh({ s }), this.mat); this.top3 = new THREE.Group(); this.top3.add(this.mesh); this.bodyG.add(this.top3);
    const h0 = (def.tall || m.v.h * m.s) * this.big, up = (this.up = (def.legs || 0) - (def.sink || 0) * s); this.top3.position.y = up; this.h = h0 + up; this.rad = (def.rad || (Math.max(m.v.w, m.v.d) * m.s) / 2 * 0.85) * this.big;
    this.headY = up + h0 * this.head; this.bodyY = Math.max(0.72, up + h0 * this.body); this.shY = up + h0 * (def.shoulder || 0.52); this.rh = def.rh || Math.max(0.17, this.rad * 0.72); this.rb = def.rb || Math.max(0.2, this.rad * 0.85);
    this.gmat = [voxMat(), voxMat()];
    this.hands = [0, 1].map((i) => { const g = glove(this.gloves, i === 1), mesh = new THREE.Mesh(g.v.mesh({ s: g.s * this.grip, oy: 7 }), this.gmat[i]); mesh.visible = false; ring.scene.add(mesh); return { i, side: i ? -1 : 1, mesh, w: V(), want: V(), own: null, hot: 0, r: 0.085 * this.grip }; });
    const cg = cubeGeo(1), tint = new Uint8Array(12 * 4); for (let i = 0; i < 12; i++) { tint[i * 4] = this.arms >> 16; tint[i * 4 + 1] = (this.arms >> 8) & 255; tint[i * 4 + 2] = this.arms & 255; }
    cg.setAttribute("itint", new THREE.InstancedBufferAttribute(tint, 4, true)); this.armM = new THREE.InstancedMesh(cg, voxMat(true), 12); this.armM.frustumCulled = false; this.armM.visible = false; ring.scene.add(this.armM);
    this.legs = def.legs ? this.makeLegs(def.legs) : [];
    this._top = V(); if (def.rig) def.rig(this, m);
    this.outline(); ring.scene.add(this.root); this.x = CX; this.z = CZ; this.a = 0; this.reset();
  }
  part(vox, x, y, z, opt = {}) { const q = new THREE.Mesh(vox.mesh({ s: this.s, ...opt }), this.mat); q.position.set(x * this.big, y * this.big, z * this.big); this.top3.add(q); return q; }
  // A few points all over them, horns and snouts included, and the size of a fist
  outline() {
    this.shell = []; const p = V();
    this.top3.traverse((o) => {
      if (!o.isMesh) return; const a = o.geometry.attributes.position, seen = new Map();
      for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); const k = `${Math.round(p.x / 0.07)},${Math.round(p.y / 0.07)},${Math.round(p.z / 0.07)}`; if (!seen.has(k)) seen.set(k, p.clone()); }
      this.shell.push([o, [...seen.values()]]);
    });
    const a = this.hands[0].mesh.geometry.attributes.position; this.fist = 0; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); if (p.z <= 0) this.fist = Math.max(this.fist, p.length()); }
  }
  // Nobody wants to look at the inside of a snowman: whatever they are up to, they back off from your eyes
  giveRoom() {
    const e = this.ring.g.head, r = this.root, p = V(); if (!r.visible || Math.hypot(this.x - e.x, this.z - e.z) > 2.6) return;
    let ux = this.x - e.x, uz = this.z - e.z; const d = Math.hypot(ux, uz); if (d > 0.01) { ux /= d; uz /= d; } else { ux = -Math.sin(this.a); uz = -Math.cos(this.a); }
    let back = 0; r.updateMatrixWorld(true);
    for (const [o, pts] of this.shell) {
      if (!o.visible) continue;
      for (const q of pts) { p.copy(q).applyMatrix4(o.matrixWorld); const y = p.y - e.y, h2 = ROOM * ROOM - y * y; if (h2 <= 0) continue; const x = p.x - e.x, z = p.z - e.z, side = x * uz - z * ux, k = h2 - side * side; if (k > 0) back = Math.max(back, Math.sqrt(k) - x * ux - z * uz); }
    }
    if (back > 0) { this.x += ux * back; this.z += uz * back; r.position.x = this.x; r.position.z = this.z; }
  }
  // In the ring everyone gets silk shorts, proper boots and enough leg to look you in the eye
  makeLegs(L) {
    const s = 0.045, H = Math.ceil(L / s) + 2, w = Math.max(3, Math.min(6, Math.round((this.rad * 0.62) / s))), d = Math.max(4, w), silk = this.gloves, cut = Math.round(H * 0.45), skin = this.arms;
    return [1, -1].map((side) => {
      const v = new Vox(w + 2, H, d + 4), C = jit(silk, 0.05), K = jit(skin, 0.05), top = Math.min(5, Math.round(H * 0.4));
      v.box(1, 0, 2, w, 1, d + 3, 0x22252e).box(1, 2, 2, w, top, d + 1, 0x22252e).box(1, top, 2, w, top, d + 1, 0xf7f9ff).box(2, top + 1, 3, w - 1, cut, d, K).box(0, cut, 1, w + 1, H - 1, d + 2, C).box(side > 0 ? w + 1 : 0, cut, 3, side > 0 ? w + 1 : 0, H - 1, d, 0xf7f9ff).box(0, H - 2, 1, w + 1, H - 1, d + 2, 0xf7f9ff);
      const m = new THREE.Mesh(v.mesh({ s, oy: H, oz: (d + 4) / 2 }), this.mat); m.position.set(side * (w + 2) * s * 0.5, H * s, 0); this.bodyG.add(m); return m;
    });
  }
  reset() {
    Object.assign(this, { hp: this.max, y: 0, ta: this.a, phase: 0, moving: false, guard: 1, lean: 0, leanT: 0, tip: 0, tipT: 0, spin: 0, roll: 0, squash: 0, flash: 0, daze: 0, wob: 0, chain: 0, state: "idle", busy: false, script: null, fn: null, wait: 0, down: false, out: false, ups: 0, under: false, armoured: false, kx: 0, kz: 0, foe: null, shut: 0, lastHit: 0, stats: { thrown: 0, landed: 0, blocked: 0 } });
    this.mood = {}; for (const h of this.hands) { h.own = null; h.hot = 0; } if (this.def.reset) this.def.reset(this); this.mat.uniforms.uGlow.value = 1;
    this.settle();
  }
  show(on) { this.root.visible = on; this.armM.visible = on; for (const h of this.hands) h.mesh.visible = on; if (!on) this.ring.g.bubbles.clear(this); }
  place(x, z, a) { this.x = x; this.z = z; this.a = this.ta = a; this.settle(); }
  settle() { this.rest(1); for (const h of this.hands) h.w.copy(h.want); this.draw(0); }

  /* ------------------------------------------------------------ where things are */
  // f forward, u up from the mat, r to the boxer's left
  at(f, u, r, out = V()) { const s = Math.sin(this.a), c = Math.cos(this.a), l = r + this.lean * (u / this.h); return out.set(this.x + s * (f + this.tip * (u / this.h)) + c * l, FLOOR + this.y + u, this.z + c * (f + this.tip * (u / this.h)) - s * l); }
  zone(z) { return z === "body" ? this.at(0, this.bodyY, 0) : this.at(0, this.headY * (1 - Math.abs(this.tip) * 0.25), 0); }
  top() { return this._top.copy(this.at(0, this.h + 0.14, 0)); }
  mid() { return this.at(0, this.h * 0.5, 0); }
  dist() { return this.foe ? Math.hypot(this.foe.x - this.x, this.foe.z - this.z) : 9; }
  face() { if (this.foe) this.ta = Math.atan2(this.foe.x - this.x, this.foe.z - this.z); }
  sfx(n) { Sound.play(n, this.mid()); }
  say(t, secs) { this.ring.speak(this, t, secs); }
  line(k, odds = 1) { const l = this.lines[k]; if (l && Math.random() < odds) this.say(typeof l === "string" ? l : pick(l)); }
  get open() { return this.state === "rest" || this.daze > 0; }

  // Did a fist at p land on me? kind: straight, hook or upper
  touch(p, r, kind, breaks) {
    if (this.down || this.under) return null;
    const near = (c, R) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2 < (R + r) ** 2;
    const inHead = near(this.zone("head"), this.rh), lo = this.zone("body"), hi = this.zone("head"), k = clamp((p.y - lo.y) / Math.max(0.01, hi.y - lo.y), 0, 0.8), inBody = !inHead && p.y < hi.y - this.rh * 0.55 && near(lo.lerp(hi, k), this.rb); // the body is everything from the belt to the chin
    if (!inHead && !inBody) return null;
    const z = inHead ? "head" : "body";
    if (!breaks && this.guard && this.daze <= 0 && this.state !== "rest" && this.state !== "strike" && (this.guard === 3 || this.guard === (inHead ? 1 : 2)) && kind !== "hook") return "block:" + z;
    return z;
  }
  // Take a punch. Returns what it came to: "hit", "block" or "miss"
  take(res, n, o) {
    const by = o.by, d = V(this.x - by.x, 0, this.z - by.z).normalize(), z = res.replace("block:", "");
    let blocked = res.startsWith("block");
    if (this.def.meet) { const r = this.def.meet(this, { z, n, o, blocked }); if (r === "miss") return "miss"; if (r === "block") blocked = true; else if (typeof r === "number") n = r; }
    if (blocked) { this.sfx("guard"); this.flash = 0.25; this.push(d, 0.7); this.stats.blocked++; this.wob = Math.max(0, this.wob - 4); this.hurt(n * 0.08, z, o, true); return "block"; }
    const free = this.daze > 0 || this.state === "rest";
    if (free) n *= 1.45; else if (this.state === "wind") n *= 1.2; else if (this.guard) n *= 0.85;
    this.flash = 1; this.push(d, 0.5 + n * 0.1); this.squash = -0.1; this.lean += (o.kind === "hook" ? -(o.side || 1) : (o.side || 0) * 0.4) * 0.16; this.tip = z === "head" ? -0.2 : 0.18;
    this.wob += n * (z === "head" ? 2.2 : 1.6); this.chain = this.ring.time - this.lastHit < 1.6 ? this.chain + 1 : 1; this.lastHit = this.ring.time;
    const heavy = n > 7;
    // a good one stops whatever they were doing
    if (this.state === "wind" && (heavy || this.wob > 40) && !this.armoured) { this.calm(); this.shut = 0.35; }
    if (this.daze > 0) { if (this.chain >= 6) { this.daze = 0; this.chain = 0; this.wob = 0; this.breakAway(); } } else if (this.wob > 58 && !this.armoured) this.stagger(1.7 * TUNE.daze);
    else if (this.chain === 2 && !this.armoured && Math.random() < 0.35 + this.wit * 0.5 && !this.busy) { this.guard = z === "head" ? 1 : 2; this.guardT = rnd(1, 1.8); }
    if (this.def.after) this.def.after(this, { z, n, o, free });
    this.hurt(n, z, o); return "hit";
  }
  hurt(n, z, o, soft) { this.hp = Math.max(soft ? Math.min(1, this.hp) : 0, this.hp - n); this.ring.landed(this, n, z, o, soft); if (this.hp <= 0 && !this.down) this.ring.knock(this); }
  push(d, v) { this.kx += (d.x * v) / this.weight; this.kz += (d.z * v) / this.weight; }
  stagger(secs, why) { if (this.down) return; this.daze = secs; this.wob = 0; this.chain = 0; this.calm(); this.state = "idle"; this.guard = 0; this.sfx("dizzy"); if (why) this.say(why); else this.line("dazed", 0.6); this.ring.excite(0.35); }
  breakAway() { this.run((function* (b) { b.guard = 3; b.sfx("shove"); yield* b.retreat(0.45, 2.6); })(this)); }
  calm() { this.fn = null; this.wait = 0; this.script = null; this.busy = false; this.state = "idle"; this.y = 0; this.spin = this.roll = this.tipT = this.leanT = 0; this.under = false; this.armoured = false; for (const h of this.hands) { h.own = null; h.hot = 0; } if (this.def.calm) this.def.calm(this); }
  run(gen) { this.script = gen; this.fn = null; this.wait = 0; this.busy = true; }

  // The other one has started a punch (secs until it lands): block, slip or eat it
  sense(p, secs) {
    if (this.busy && this.state !== "idle") return false;
    if (this.down || this.daze > 0 || this.under || this.state === "rest" || this.state === "strike" || this.shut > 0) return false;
    const k = Math.random(), tired = 1 - this.wob / 130, b = p.breaks ? 0 : this.block * tired, s = this.slip * tired * (p.breaks ? 2.2 : 1);
    if (k < b) { this.guard = p.zone === "body" ? 2 : 1; this.guardT = secs + 0.35; return true; }
    if (k < b + s) { this.shut = secs + 0.2; const dir = Math.random() < 0.5 ? 1 : -1; if (p.zone === "body" || p.breaks) this.run((function* (q) { yield* q.retreat(Math.max(0.22, secs), 2.4); })(this)); else { this.leanT = dir * 0.42; this.leanFor = secs + 0.16; } return true; }
    return false;
  }

  /* ------------------------------------------------------------ moves (scripts, one step a frame) */
  move(dx, dz) { this.x += dx; this.z += dz; this.moving = true; }
  *pause(secs, f) { let t = 0; yield (dt) => { t += dt; if (f) f(Math.min(1, t / secs), dt); return t >= secs; }; }
  *approach(range, sp = this.speed) { let t = 0; yield (dt) => { t += dt; this.face(); const d = this.dist(); if (Math.abs(d - range) < 0.07 || t > 2.2) return true; const s = Math.sign(d - range) * sp * 1.25 * dt; this.move(Math.sin(this.ta) * s, Math.cos(this.ta) * s); return false; }; }
  *retreat(secs, sp = this.speed * 1.4) { let t = 0; yield (dt) => { t += dt; this.face(); this.move(-Math.sin(this.ta) * sp * dt, -Math.cos(this.ta) * sp * dt); return t >= secs; }; }
  *circle(secs, range, sp = this.speed) {
    let t = 0, dir = Math.random() < 0.5 ? 1 : -1;
    const g = this.foe.sightline && this.foe.sightline(); // stay where you can see them, unless sneaking is their trick
    if (g && !this.sneaky) { const off = wrapA(Math.atan2(this.x - this.foe.x, this.z - this.foe.z) - g.a); if (Math.abs(off) > 0.3) dir = off > 0 ? 1 : -1; }
    yield (dt) => { t += dt; this.face(); const d = this.dist(), k = clamp((d - range) * 2.2, -1, 1), s = Math.sin(this.ta), c = Math.cos(this.ta); this.move((s * k - c * dir * 0.55) * sp * dt, (c * k + s * dir * 0.55) * sp * dt); return t >= secs; };
  }
  // Which half of the other one looks easier to hit?
  pickZone(bias = 0.35) { if (this.foe.covers && Math.random() < this.wit) return this.foe.covers("head") ? "body" : "head"; return Math.random() < bias ? "body" : "head"; }
  // Throw one. Everything about it can be overridden.
  *punch(type, o = {}) {
    const base = PUNCH[type], q = { ...base, zone: "head", hand: Math.random() < 0.5 ? 0 : 1, ...o }, foe = this.foe, T = this.tempo * TUNE.tempo * (this.mood.fast || 1), wind = q.wind * T, strike = q.strike * Math.min(1.15, 0.5 + T * 0.5), rest = q.rest * (0.45 + 0.55 * T);
    const both = type === "slam", hs = both ? this.hands : [this.hands[q.hand]], side = hs[0].side, u = q.zone === "body" ? this.headY * 0.62 : this.headY, R = this.rad;
    this.state = "wind"; this.guard = both ? 0 : this.guard === 0 ? 0 : 1; this.stats.thrown++;
    // the tell: each kind of punch loads up in its own place
    const back = { jab: [R * 0.35, u * 0.98, R + 0.26], cross: [-R * 0.7, u * 1.04, R + 0.3], hook: [R * 0.2, u * 0.98, R + 0.62], upper: [-R * 0.1, this.h * 0.2, R + 0.2], slam: [0.05, this.h + 0.42, 0.2] }[type];
    const goal = V(), from = V(), aim = V(); let told = false, set = false;
    if (q.hot) for (const h of hs) h.hot = 1;
    Sound.play("load", this.mid());
    let t = 0;
    yield (dt) => {
      t += dt; const k = Math.min(1, t / wind), e = 1 - (1 - k) ** 3; if (k < 0.75) this.face();
      for (const h of hs) { this.at(back[0], back[1], h.side * back[2], goal); h.own = h.w.lerp(goal, Math.min(1, dt * 13)); h.glint = Math.sin(k * Math.PI); }
      this.tipT = type === "upper" ? 0.2 : both ? -0.16 : type === "jab" ? -0.04 : -0.13; this.leanT = type === "hook" ? side * 0.14 * e : type === "upper" ? side * 0.12 : 0; this.squash = both ? 0.06 * e : type === "upper" ? -0.12 * e : 0;
      const reach = this.dist(), gap = this.rad + 0.62; if (reach > gap + 0.25 && k > 0.25) { const s = Math.min(2.6, (reach - gap) / Math.max(0.12, wind - t)) * dt; this.move(Math.sin(this.ta) * s, Math.cos(this.ta) * s); }
      if (!set && t > wind - 0.17) { set = true; aim.copy(foe.zone(q.zone)); } // from here on it is going where you were
      if (!told && t > wind - 0.3) { told = true; if (foe.sense) foe.sense(q, wind - t + strike); }
      return k >= 1;
    };
    if (!set) aim.copy(foe.zone(q.zone)); this.state = "strike"; from.copy(hs[0].w); const from2 = both ? hs[1].w.clone() : null; this.sfx("whoosh"); t = 0; let out = null;
    const reach = V(aim.x - this.x, 0, aim.z - this.z).length(), over = 0.12;
    const end = aim.clone().add(V(Math.sin(this.a) * over, type === "upper" ? 0.16 : 0, Math.cos(this.a) * over)), step = clamp(reach - this.rad - 0.55, 0, 0.55);
    yield (dt) => {
      t += dt; const k = Math.min(1, t / strike), e = k * k * (3 - 2 * k), arc = Math.sin(e * Math.PI);
      this.move((Math.sin(this.a) * step * dt) / strike, (Math.cos(this.a) * step * dt) / strike);
      hs.forEach((h, i) => {
        h.w.lerpVectors(i ? from2 : from, end, e); const c = Math.cos(this.a), s = Math.sin(this.a), j = both ? h.side * 0.13 : 0;
        if (type === "hook") { h.w.x += c * side * arc * 0.34; h.w.z -= s * side * arc * 0.34; } if (type === "upper") h.w.y -= arc * 0.2; h.w.x += c * j * e; h.w.z -= s * j * e; h.own = h.w;
      });
      this.tipT = 0.26; this.leanT = type === "hook" ? -side * 0.16 : 0; this.squash = 0.06;
      if (!out && k > 0.42) for (const h of hs) { const r = foe.touch(h.w, h.r, type === "hook" ? "hook" : type === "upper" ? "upper" : "straight", q.breaks || q.hot); if (r) { out = r; break; } }
      return k >= 1 || !!out;
    };
    let got = "miss";
    if (out) got = foe.take(out, q.dmg * this.power * (foe.ai ? SHOW : TUNE.theirs), { by: this, kind: type, side, zone: q.zone, p: hs[0].w.clone(), hot: q.hot, breaks: q.breaks });
    if (got === "hit") this.stats.landed++; else if (got === "miss") { this.ring.whiff(this); if (this.lines.miss) this.line("miss", 0.12); }
    if (q.then) q.then(got);
    if (this.down || this.daze > 0) return got;
    // open for a moment afterwards: longer if it missed
    this.state = "rest"; this.guard = 0; this.squash = 0; for (const h of hs) { h.hot = 0; h.glint = 0; }
    const w = rest * (got === "miss" ? 1.35 : got === "block" ? 1.1 : 0.7) * (q.link ? 0.3 : 1); t = 0;
    yield (dt) => { t += dt; const k = t / w; for (const h of hs) if (k > 0.4) h.own = null; if (k > 0.35) this.tipT = this.leanT = 0; return k >= 1; };
    for (const h of hs) h.own = null; this.state = "idle"; this.guard = q.link ? 0 : this.keep || 1; return got;
  }
  // Swallowed one? Then they are tired, and you can go to town.
  *tired(secs, text) { this.state = "rest"; this.guard = 0; this.daze = secs * TUNE.daze; if (text) this.say(text); this.sfx("dizzy"); yield () => this.daze <= 0; this.state = "idle"; this.guard = 1; }
  // Something that fills a space rather than a fist. test(foe) says if they're in it.
  area(dmg, test, o = {}) {
    const f = this.foe; if (f.down) return "miss";
    if (f.ai ? Math.random() < 0.3 + f.slip : !test(f)) return "miss";
    return f.take(f.covers && f.covers("head") && !o.sure ? "block:head" : "body", dmg * this.power * (f.ai ? SHOW : TUNE.theirs), { by: this, kind: "area", side: 0, p: f.zone("body"), breaks: true });
  }

  /* ------------------------------------------------------------ every frame */
  *mind() { // move about, then do one of the things in their book
    const d = this.def, R = this.rad + 0.68;
    while (true) {
      this.guard = this.keep || 1; this.busy = false;
      yield* this.circle(rnd(d.gap ? d.gap[0] : 0.7, d.gap ? d.gap[1] : 1.6) * TUNE.tempo, R + (d.far || 0.55));
      // the other one is wide open: take it
      if (this.foe.open && Math.random() < 0.25 + this.wit * 0.6) { yield* this.approach(R); yield* this.punch(pick(["cross", "jab", "hook"]), { zone: this.pickZone() }); continue; }
      yield* this.approach(R); this.busy = true; yield* d.plan(this, this.foe); this.busy = false;
    }
  }
  update(dt, live) {
    this.phase += dt * (this.moving ? 9 : 4.4); this.flash = Math.max(0, this.flash - dt * 4.5); this.shut -= dt; this.wob = Math.max(0, this.wob - dt * 9);
    if (this.guardT > 0 && (this.guardT -= dt) <= 0 && this.state === "idle") this.guard = this.keep || 1;
    if (this.leanFor > 0 && (this.leanFor -= dt) <= 0) this.leanT = 0;
    this.moving = false;
    if (this.daze > 0 && !this.down) { this.daze -= dt; this.lean += Math.sin(this.phase * 1.6) * dt * 0.9; this.ring.stars(this, dt); if (this.daze <= 0 && !this.script) this.guard = 1; }
    if ((live || this.acting) && !this.down && !this.out) {
      if (!this.script && this.daze <= 0 && this.foe && live) this.script = this.mind();
      let n = 0;
      while (this.script && n++ < 5) { if (this.fn) { const f = this.fn; if (!f(dt)) break; if (this.fn === f) this.fn = null; if (!this.script) break; } const s = this.script, r = s.next(); if (this.script !== s) break; if (r.done) { this.script = null; this.busy = false; break; } this.fn = r.value; dt = Math.min(dt, 0.001); }
    }
    if (this.def.tick) this.def.tick(this, dt);
  }
  // hands go home, bodies ease about; runs even when the fight is stopped
  pose(dt) {
    const k = Math.exp(-dt * 6); this.x += this.kx * dt; this.z += this.kz * dt; this.kx *= k; this.kz *= k;
    const p = { x: this.x, z: this.z }; if (!this.roams) { fence(p, this.rad * 0.75 + 0.1); this.x = p.x; this.z = p.z; }
    this.a += wrapA(this.ta - this.a) * Math.min(1, dt * (this.down ? 3 : 9)); const e = Math.min(1, dt * 11); this.lean += (this.leanT - this.lean) * e; this.tip += (this.tipT - this.tip) * e; if (this.state === "idle") this.squash += (0 - this.squash) * Math.min(1, dt * 8);
    this.rest(dt); for (const h of this.hands) if (!h.own) h.w.lerp(h.want, Math.min(1, dt * 15));
    this.draw(dt);
  }
  rest() {
    const R = this.rad, bob = Math.sin(this.phase) * 0.02, g = this.daze > 0 || this.down ? 0 : this.guard;
    for (const h of this.hands) {
      if (this.cheer) this.at(0.05, this.h + 0.2 + Math.sin(this.phase * 2 + h.i) * 0.08, h.side * (R + 0.12), h.want);
      else if (this.down) this.at(0.1, 0.12, h.side * (R + 0.2), h.want);
      else if (g === 1) this.at(R + 0.2, this.headY - 0.07 + bob * (h.i ? 1 : -1), h.side * 0.13 * this.grip, h.want);
      else if (g === 2) this.at(R + 0.2, this.bodyY + 0.04 + bob, h.side * 0.13 * this.grip, h.want);
      else if (g === 3) this.at(R + 0.2, h.i ? this.headY - 0.08 : this.bodyY + 0.1, h.side * 0.07, h.want);
      else this.at(R * 0.5, this.bodyY * 0.9 + bob, h.side * (R + 0.2), h.want);
    }
  }
  draw() {
    const r = this.root, b = this.bodyG, bob = this.moving ? Math.abs(Math.sin(this.phase)) * 0.05 : 0;
    r.position.set(this.x, FLOOR + this.y + bob, this.z); r.rotation.y = this.a + this.spin;
    const fall = this.fall || 0; b.rotation.set(this.tip * 0.9 - fall * 1.45, 0, -this.lean * 0.85 + (this.moving ? Math.sin(this.phase) * 0.06 : 0) + this.roll, "YXZ"); b.position.y = fall * this.rad * 0.6;
    const q = this.squash + Math.sin(this.phase * 0.6) * 0.012; b.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5); this.legs.forEach((l, i) => { l.rotation.x = this.moving ? Math.sin(this.phase + i * 3.14) * 0.5 : (i ? 0.16 : -0.16) * (1 - fall); }); this.mat.uniforms.uHi.value = this.flash * 0.8 + (this.tint || 0);
    this.giveRoom();
    const eye = this.ring.g.head, near = this.fist * 1.12 + SHORT, W = V();
    const A = this.armM.instanceMatrix.array, s = 0.06 * this.big, S = V(), E = V(), fw = V(Math.sin(this.a), 0, Math.cos(this.a)); let n = 0;
    for (const h of this.hands) {
      const g = h.mesh; W.copy(h.w).sub(eye); if (W.length() < near) W.setLength(near); W.add(eye); g.position.copy(W); // (it still lands where it was going)
      g.rotation.set(h.own && this.state === "wind" ? 0.35 : this.guard && !h.own ? 0.75 : 0, this.a + Math.PI, 0, "YXZ"); g.visible = r.visible && !this.under;
      const m = this.gmat[h.i].uniforms; m.uHi.value = h.hot ? 0.9 + Math.sin(this.phase * 6) * 0.3 : (h.glint || 0) * 0.45; if (h.own && this.state === "strike") g.scale.setScalar(1.12); else g.scale.setScalar(1);
      // an arm made of cubes, sagging at the elbow
      this.at(0, this.shY, h.side * this.rad * this.wide, S); E.copy(S).add(W).multiplyScalar(0.5); E.y -= 0.14; E.addScaledVector(fw, -0.04);
      for (let i = 0; i < 6; i++) { const u = i / 6.2, v = 1 - u, o = n++ * 16; A.fill(0, o, o + 16); A[o] = A[o + 5] = A[o + 10] = this.under ? 0 : s * (1 - u * 0.15); A[o + 12] = S.x * v * v + 2 * E.x * v * u + W.x * u * u; A[o + 13] = S.y * v * v + 2 * E.y * v * u + W.y * u * u; A[o + 14] = S.z * v * v + 2 * E.z * v * u + W.z * u * u; A[o + 15] = 1; }
      if (h.hot && this.ring.g.fx && Math.random() < 0.5) this.ring.g.fx.add({ x: h.w.x + rnd(-0.06, 0.06), y: h.w.y + 0.05, z: h.w.z + rnd(-0.06, 0.06), vy: 0.7, g: 0.6, s: rnd(0.03, 0.06), life: 0.35, c: pick([0xffe07a, 0xffa42e, 0xff5a2e]), glow: true, floor: false });
    }
    this.armM.instanceMatrix.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- the card
   stars: how hard. hint: what the corner tells you, kinder after a loss.
   plan: one turn of what they do. The rest is their trick. */
const bare = (m, ...boxes) => () => { const o = m(); for (const b of boxes) o.v.box(...b, null); return o; }; // some lose their little arms to make room for gloves
const puff = (b, c, n = 14, up = 1) => { const p = b.mid(); b.ring.g.fx.burst(p.x, p.y, p.z, n, { speed: 1.8, up, colors: c, size: 0.05, life: 0.6, floor: false }); };

export const CARD = [
  {
    id: "gnome0", name: "Neighbor", nick: "The Polite One", stars: 1, model: () => M.gnome(0xd8343e, 0x3b5f8f), big: 1.28, legs: 0.45, head: 0.46, body: 0.22, rh: 0.23, rb: 0.25, rad: 0.27, shoulder: 0.34,
    hp: 85, power: 0.95, tempo: 1.35, block: 0.12, slip: 0.03, speed: 0.7, wit: 0.1, gap: [1, 2], gloves: 0x2f8a4a, arms: 0x3b5f8f, pitch: 150,
    about: "Lives next door. Bakes. Never hit anyone before today.",
    hint: ["Listen to him. He's far too polite for this.", "He always says \"Pardon me\" before he swings. Block it or lean away, then hit back."],
    lines: { start: "Good luck to us both!", win: "Oh dear. Shall I fetch ice?", lose: "Lovely punch, that.", dazed: "Oh my.", down: "I'll just... sit." },
    *plan(b) {
      b.say(pick(["Pardon me.", "So sorry.", "Do excuse me.", "If I may?"]), 1.3); yield* b.pause(0.35);
      const r = yield* b.punch(pick(["jab", "cross", "cross"]), { zone: b.pickZone(0.3) });
      if (r === "hit") { b.say("Oh! Are you all right?", 1.6); yield* b.tired(1.1); }
    },
  },
  {
    id: "choccy", name: "Choccy", nick: "Shake Well", stars: 1, model: bare(M.choccy, [0, 5, 4, 2, 15, 8], [14, 5, 4, 16, 15, 8]), big: 1.28, legs: 0.58, sink: 3, head: 0.48, body: 0.22, rad: 0.27, rh: 0.25, rb: 0.25, tall: 1.1, shoulder: 0.4,
    hp: 90, power: 1.0, tempo: 1.15, block: 0.18, slip: 0.08, speed: 1.3, wit: 0.15, gap: [0.6, 1.3], gloves: 0xe0313a, arms: 0x6b3f22, pitch: 700,
    about: "14 grams of protein and no brakes.",
    hint: ["All that shaking can't be good for him.", "When he yells SHAKE WELL, keep both gloves up until he stops. Then he's dizzy, and he's yours."],
    lines: { start: "SHAKE! SHAKE! SHAKE!", win: "Protein wins again!", lose: "I'm all... settled.", down: "Spilled." },
    *plan(b) {
      b.mood.n = (b.mood.n || 0) + 1;
      if (b.mood.n % 3) { yield* b.punch("jab", { zone: b.pickZone(), hand: 0, link: true }); if (Math.random() < 0.6) yield* b.punch("cross", { hand: 1, zone: "head" }); return; }
      b.say("SHAKE WELL!", 1.4); b.sfx("slosh"); b.armoured = true; yield* b.pause(0.85, (k) => { b.roll = Math.sin(k * 50) * 0.2; b.y = Math.abs(Math.sin(k * 18)) * 0.08; }); b.roll = b.y = 0;
      for (let i = 0; i < 6; i++) yield* b.punch("jab", { wind: 0.14, strike: 0.15, dmg: 4, hand: i % 2, zone: i % 3 === 2 ? "body" : "head", link: true });
      b.armoured = false; yield* b.tired(2.5, "Whoa. Foamy.");
    },
  },
  {
    id: "bucket", name: "The Bucket", nick: "Ice Cold", stars: 2, model: bare(M.bucket, [0, 11, 9, 1, 14, 11], [19, 11, 9, 20, 14, 11]), big: 1.32, legs: 0.46, head: 0.74, body: 0.33, tall: 1.0, rad: 0.38, rh: 0.29, rb: 0.36, shoulder: 0.55,
    hp: 110, power: 0.95, tempo: 1.3, block: 0.16, slip: 0, speed: 0.6, weight: 2.2, wit: 0.15, gap: [0.9, 1.8], gloves: 0x5aa7e8, arms: 0x59606b, pitch: 190,
    about: "Solid steel up to the ice. Not in a hurry.",
    hint: ["Hear that clang? Nobody's home down there.", "Body shots bounce off steel. Hit the ice up top, and curl a hook around when it covers up."],
    lines: { start: "Cheers.", win: "Still ice cold.", lose: "I'm... melting.", dazed: "Brrr.", down: "Bottoms up." },
    meet(b, { z, n, blocked }) { if (z === "body") { b.sfx("clank"); b.mood.clang = (b.mood.clang || 0) + 1; if (b.mood.clang === 2) b.say("Solid steel, friend."); return n * 0.12; } return blocked ? undefined : n * 1.25; },
    after(b, { z, free }) { if (z === "head" && !free) { b.mood.cold = (b.mood.cold || 0) + 1; if (b.mood.cold >= 3) { b.mood.cold = 0; b.guard = 1; b.guardT = 2.4; } const p = b.zone("head"); b.ring.g.fx.burst(p.x, p.y + 0.15, p.z, 10, { speed: 1.4, up: 1.6, colors: [0xd6f0ff, 0x9fd6f7], size: 0.04, life: 0.8 }); } },
    *plan(b) {
      const r = Math.random();
      if (r < 0.45) yield* b.punch("cross", { zone: "head", rest: 1.0 });
      else if (r < 0.75) { yield* b.punch("hook", { zone: "head", hand: 0, link: true }); yield* b.punch("hook", { zone: "head", hand: 1, rest: 1.1 }); }
      else { b.say("Last call.", 1.4); if ((yield* b.punch("slam", {})) === "miss") yield* b.tired(1.4); }
    },
  },
  {
    id: "cactus", name: "Cactus", nick: "Please Don't", stars: 2, model: bare(M.cactus, [0, 10, 3, 6, 22, 9], [17, 10, 3, 22, 20, 9]), big: 1.14, legs: 0.38, head: 0.7, body: 0.36, rad: 0.25, rh: 0.22, rb: 0.23, shoulder: 0.52,
    hp: 100, power: 0.86, tempo: 1.18, block: 0.25, slip: 0.08, speed: 0.8, wit: 0.3, gap: [0.6, 1.4], gloves: 0xff7fb0, arms: 0x3fae4a, pitch: 520,
    about: "Asked everyone very nicely not to touch.",
    hint: ["Some things you shouldn't hug. Or punch. Sometimes.", "When the spines are out, hands off: they hurt you more than you hurt it. Wait until they go in, then swing."],
    lines: { start: "Please don't.", win: "I did say.", lose: "Fixed in three days.", down: "...oops." },
    rig(b) { const n = new Vox(27, 30, 21); for (let y = 9; y < 25; y += 3) for (const [x, z] of [[4, 10], [22, 10], [13, 18], [7, 16], [19, 16], [7, 4], [19, 4]]) n.box(x + (x < 13 ? -1 : 0), y + ((x * 7) % 3), z, x + (x > 13 ? 1 : 0), y + ((x * 7) % 3), z + (z > 12 ? 2 : 0), 0xfff6d8); b.spines = b.part(n, 0, 0, 0); b.spines.visible = false; },
    reset(b) { b.mood.sharp = false; }, calm(b) { b.mood.sharp = false; },
    meet(b, { n, o, blocked }) { if (b.mood.sharp && !blocked) { b.sfx("spike"); b.ring.sting(o.by, 3.5, b); return "miss"; } return n; },
    tick(b, dt) { const s = b.spines; b.mood.out = (b.mood.out || 0) + ((b.mood.sharp ? 1 : 0) - (b.mood.out || 0)) * Math.min(1, dt * 14); s.visible = b.mood.out > 0.05; const k = 0.72 + b.mood.out * 0.36; s.scale.set(k, 1, k); b.tint = b.mood.sharp ? 0.1 + 0.08 * Math.sin(b.phase * 3) : 0; },
    *plan(b) {
      if (Math.random() < 0.5) {
        b.say(pick(["Please don't.", "Personal space!"]), 1.4); b.sfx("bristle"); b.mood.sharp = true; b.guard = 0; yield* b.circle(rnd(1.5, 2.4), b.rad + 0.75, 0.7);
        if (Math.random() < 0.55) { b.say("Fine. HUG.", 1.2); yield* b.punch("slam", { wind: 0.95, dmg: 16 }); }
        b.mood.sharp = false; b.sfx("peel"); yield* b.tired(1.7); return;
      }
      yield* b.punch("jab", { zone: b.pickZone(), link: true }); yield* b.punch(pick(["cross", "hook", "upper"]), { zone: b.pickZone() });
    },
  },
  {
    id: "sticker", name: "Sticker Guy", nick: "The Peel", stars: 3, model: bare(M.sticker, [8, 0, 1, 19, 7, 4]), big: 1.14, legs: 0.6, sink: 7, head: 0.62, body: 0.36, rad: 0.24, rh: 0.25, rb: 0.24, wide: 1.6, shoulder: 0.5,
    hp: 110, power: 1.3, tempo: 0.98, block: 0.08, slip: 0.15, speed: 1.2, wit: 0.4, gap: [0.5, 1.2], gloves: 0xf5c542, arms: 0x4a4d55, pitch: 240,
    about: "Two dimensional. Hard to pin down.",
    hint: ["He folds right out of the way. Folding takes legs, though.", "He peels back from every head shot. Go to the body first: he bends over, and then the head's right there."],
    lines: { start: "...what is happening.", win: "So many questions.", lose: "I live here now.", down: "Stuck." },
    meet(b, { z, n, o, blocked }) {
      if (z === "head" && !blocked && !b.open && b.state !== "strike" && !(b.mood.fold > 0) && o.kind !== "area") { b.sfx("peel"); b.mood.peel = 0.45; b.tip = -1.2; if (Math.random() < 0.25) b.say(pick(["Nope.", "...huh?", "Flat."]), 1); return "miss"; }
      if (z === "body") { b.mood.gut = (b.mood.gut || 0) + 1; if (b.mood.gut >= 2 && !b.open) { b.mood.gut = 0; b.mood.fold = 1.9; b.stagger(1.9, "Oof. Creased."); } return n * 1.1; }
      return b.mood.fold > 0 ? n * 1.3 : n;
    },
    tick(b, dt) { b.mood.peel = (b.mood.peel || 0) - dt; b.mood.fold = (b.mood.fold || 0) - dt; if (b.mood.peel > 0) b.tipT = -1.2; else if (b.tipT === -1.2) b.tipT = 0; if (b.mood.fold > 0) b.tipT = 0.4; else if (b.tipT === 0.4) b.tipT = 0; },
    *plan(b) {
      const r = Math.random();
      if (r < 0.4) { yield* b.punch("jab", { link: true, zone: "head" }); yield* b.punch("jab", { hand: 1, link: true, zone: "body" }); yield* b.punch("cross", { zone: "head" }); }
      else if (r < 0.7) { b.sfx("peel"); yield* b.pause(0.5, (k) => { b.tipT = -0.9 * k; }); b.sfx("slap"); yield* b.punch("slam", { wind: 0.32, dmg: 14, rest: 1.1 }); }
      else yield* b.punch("hook", { zone: b.pickZone() });
    },
  },
  {
    id: "robot", name: "Delivery Robot", nick: "Express", stars: 3, model: M.robot, big: 1.24, legs: 0.62, head: 0.6, body: 0.2, tall: 0.6, rad: 0.38, rh: 0.29, rb: 0.34, shoulder: 0.6,
    hp: 110, power: 1.2, tempo: 0.92, block: 0.12, slip: 0.05, speed: 1.35, weight: 1.6, wit: 0.2, gap: [0.5, 1.1], gloves: 0xff9a2e, arms: 0x2a2c33, pitch: 880,
    about: "Learns your route. Always on time.",
    hint: ["It's taking notes on you. Don't repeat yourself.", "Never throw the same punch twice in a row: it blocks repeats. Its own punches always come in the same order, too."],
    lines: { start: "Delivering: bruises.", win: "Please rate 5 stars.", lose: "Returned to sender.", down: "Recalculating." },
    rig(b, m) { b.lid = b.part(m.lid, 0, 14 * m.s, -11.5 * m.s, { oz: 0 }); b.part(m.flag, 0.3, 12 * m.s, -0.4); },
    reset(b) { b.mood.stop = 0; b.mood.last = ""; },
    meet(b, { z, n, o, blocked }) { const key = z + (o.kind === "hook" ? "h" : "") + (o.side || 0), again = key === b.mood.last && !b.open; b.mood.last = key; if (again && !blocked) { b.sfx("beepboop"); if (Math.random() < 0.4) b.say(pick(["Seen it.", "Duplicate order.", "Predicted."]), 1.1); b.guard = z === "head" ? 1 : 2; b.guardT = 0.6; return "block"; } return n; },
    *plan(b) { // the same route, every time
      const ROUTE = [["jab", 0, "head"], ["jab", 0, "head"], ["cross", 1, "body"], ["hook", 0, "head"], ["upper", 1, "head"]], [t, hand, zone] = ROUTE[b.mood.stop];
      Sound.play(["stop1", "stop2", "stop3", "stop4", "stop5"][b.mood.stop], b.mid()); yield* b.punch(t, { hand, zone, link: b.mood.stop === 0 });
      b.mood.stop = (b.mood.stop + 1) % 5; if (b.mood.stop === 0) { b.sfx("ding"); yield* b.tired(1.8, "Delivered. Next route..."); }
    },
  },
  {
    id: "ember", name: "Ember", nick: "Hot Hands", stars: 3, model: bare(M.ember, [0, 6, 10, 2, 9, 16], [14, 6, 10, 16, 9, 16]), big: 1.24, legs: 0.46, sink: 2, head: 0.7, body: 0.28, rad: 0.3, rh: 0.27, rb: 0.28, shoulder: 0.42, tall: 1.05,
    hp: 112, power: 1.1, tempo: 0.88, block: 0.28, slip: 0.16, speed: 1.2, wit: 0.45, gap: [0.5, 1.2], gloves: 0x35c4b5, arms: 0x7a4fd0, pitch: 640,
    about: "In charge of candles. Now also in charge of you.",
    hint: ["Mind the glow. Gloves aren't fireproof.", "Burning gloves go through your guard, so lean away. When Ember breathes in, duck! Afterwards there's no puff left."],
    lines: { start: "Is it candle time?", win: "Ta-da!", lose: "Out like a light.", down: "Fssss." },
    rig(b, m) { b.wl = b.part(m.wing, 0.14, 0.32, -0.12, { ox: 0 }); b.wr = b.part(m.wing, -0.14, 0.32, -0.12, { ox: 0 }); },
    tick(b) { const f = Math.sin(b.phase * (b.busy ? 2.4 : 1.2)) * 0.5; b.wl.rotation.y = 0.35 + f * 0.6; b.wr.rotation.y = Math.PI - 0.35 - f * 0.6; },
    *plan(b) {
      const r = Math.random();
      if (r < 0.3) {
        b.say("Hhhhhh...", 1.1); b.sfx("inhale"); b.state = "wind"; b.guard = 0; yield* b.pause(1.05 * (0.5 + b.tempo * 0.5), (k) => { b.face(); b.squash = k * 0.16; b.tipT = -0.22 * k; b.tint = k * 0.35; }); b.tint = 0; b.squash = 0;
        const a = b.ta, line = FLOOR + b.headY - 0.14; let hit = false; b.sfx("flame2"); b.state = "strike"; b.tipT = 0.2;
        yield* b.pause(0.75, (k, dt) => {
          for (let i = 0; i < Math.min(5, Math.ceil(dt * 190)); i++) { const p = b.at(b.rad + 0.08, b.headY - 0.06, 0), w = a + rnd(-0.26, 0.26); b.ring.g.fx.add({ x: p.x, y: p.y, z: p.z, vx: Math.sin(w) * rnd(3, 4.6), vz: Math.cos(w) * rnd(3, 4.6), vy: rnd(-0.1, 0.35), g: 0.5, drag: 1.4, s: rnd(0.06, 0.13), life: rnd(0.3, 0.5), c: pick([0xffe07a, 0xffa42e, 0xff5a2e]), glow: true, floor: false }); }
          if (!hit && k > 0.15) hit = b.area(15, (f) => { const h = f.zone("head"), dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz); return d < 1.75 && Math.abs(wrapA(Math.atan2(dx, dz) - a)) < 0.34 && h.y > line - 0.12; }, { sure: true }) !== "miss" || (b.foe.ai && k > 0.15);
        });
        b.tipT = 0; yield* b.tired(2, "Out of puff."); return;
      }
      if (r < 0.65) { yield* b.punch("jab", { zone: b.pickZone(), link: true }); yield* b.punch("cross", { hot: true, hand: 1, zone: "head", wind: 0.78 }); }
      else if (r < 0.85) yield* b.punch("hook", { hot: true, wind: 0.85, zone: "head", rest: 0.9 });
      else { yield* b.punch("jab", { zone: "head", hand: 0, link: true }); yield* b.punch("upper", { zone: "head", hand: 1 }); }
    },
  },
  {
    id: "popper", name: "Popper", nick: "Short Fuse", stars: 4, model: bare(M.popper, [4, 0, 5, 13, 3, 11]), big: 1.24, legs: 0.66, sink: 4, head: 0.56, body: 0.36, rad: 0.3, rh: 0.27, rb: 0.24, tall: 1.0, shoulder: 0.42,
    hp: 105, power: 1.15, tempo: 0.86, block: 0.22, slip: 0.14, speed: 1.4, wit: 0.45, gap: [0.4, 1], gloves: 0xff8bd0, arms: 0x59606b, pitch: 760,
    about: "Calm. FINE. Completely fine.",
    hint: ["Every punch lights that fuse a little more.", "Hit Popper enough and the fuse catches. Get right back until the bang, then come in while Popper's still seeing stars."],
    lines: { start: "I'm calm. I'm FINE.", win: "PRESENTS!", lose: "...what did I miss?", down: "Dud." },
    reset(b) { b.mood.fuse = 0; }, calm(b) { b.mesh.visible = true; },
    after(b, { n }) { if (!b.mood.lit) { b.mood.fuse = (b.mood.fuse || 0) + n; if (b.mood.fuse > 24 && !b.down) { b.mood.fuse = 0; b.daze = 0; b.calm(); b.run(b.def.bang(b)); } } },
    tick(b, dt) { if ((b.mood.fuse || 0) > 10 && Math.random() < dt * b.mood.fuse) { const p = b.top(); b.ring.g.fx.add({ x: p.x, y: p.y - 0.1, z: p.z, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(0.8, 1.6), s: 0.03, life: 0.45, c: 0xffe07a, glow: true }); } },
    *bang(b) {
      b.mood.lit = true; b.armoured = true; b.guard = 3; b.state = "wind"; b.say("fsssssss!", 1.6); b.sfx("fuse");
      yield* b.pause(1.7, (k, dt) => { b.face(); b.flash = (k * (6 + k * 10)) % 1 > 0.5 ? 1 : 0.1; b.squash = Math.sin(k * 46) * 0.06 + k * 0.14; const s = 0.9 * dt; if (b.dist() > 1.1) b.move(Math.sin(b.ta) * s, Math.cos(b.ta) * s); });
      const p = b.mid(), fx = b.ring.g.fx; b.sfx("boom"); fx.burst(p.x, p.y, p.z, 90, { speed: 4.6, up: 2.6, colors: [0xe0313a, 0xf5c542, 0x3cb043, 0x5ad1ff, 0xff8bd0, 0xffffff], size: 0.05, life: 1.8, drag: 1.9, g: -3, floor: false }); fx.burst(p.x, p.y, p.z, 22, { speed: 2.4, up: 0.6, colors: [0xfff3c4, 0xffd23f, 0xffa42e], size: 0.16, life: 0.4, g: 0, drag: 3, glow: true, floor: false });
      b.area(23, (f) => Math.hypot(f.x - b.x, f.z - b.z) < 1.65, {}); b.ring.excite(0.8); b.squash = 0; b.mood.lit = false; b.armoured = false; if (!b.down) yield* b.tired(3, "...what did I miss?");
    },
    *plan(b) {
      if (Math.random() < 0.14) { yield* b.def.bang(b); return; }
      const n = 2 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) yield* b.punch(i === n - 1 ? pick(["cross", "upper", "hook"]) : "jab", { zone: b.pickZone(), hand: i % 2, link: i < n - 1 });
    },
  },
  {
    id: "shark", name: "Shark", nick: "Quack", stars: 4, model: M.shark, big: 1.3, legs: 0.62, sink: 1, head: 0.62, body: 0.28, tall: 0.86, rad: 0.36, rh: 0.29, rb: 0.33, shoulder: 0.4,
    hp: 100, power: 1.1, tempo: 0.8, block: 0.22, slip: 0.24, speed: 1.9, sneaky: true, wit: 0.5, gap: [0.4, 1], gloves: 0xffc93c, arms: 0x87868f, pitch: 300,
    about: "Father of fifteen. They are all watching.",
    hint: ["Watch the fin, not the duck.", "Shark dives and comes up right where you stood. Keep moving, let the belly flop miss, then punish it."],
    lines: { start: "Quack.", win: "QUACK!", lose: "...quack.", dazed: "quack?", down: "qua..." },
    rig(b) { const f = new Vox(3, 7, 9); for (let k = 0; k < 7; k++) f.box(1, k, 1 + (k >> 1), 1, k, 8 - k, 0x66656f); b.fin = new THREE.Mesh(f.mesh({ s: 0.05 }), voxMat()); b.fin.visible = false; b.ring.scene.add(b.fin); },
    reset(b) { b.fin.visible = false; }, calm(b) { b.fin.visible = false; b.root.visible = true; },
    *plan(b) {
      if (Math.random() < 0.42) {
        b.say("Quack.", 0.9); b.guard = 0; b.sfx("splashdown"); yield* b.pause(0.4, (k) => { b.y = Math.sin(k * 3.1) * 0.3 - k * k * b.h * 1.1; b.tipT = 0.5 * k; });
        b.under = true; b.root.visible = false; b.fin.visible = true; Sound.play("swim", b.mid()); let t = 0, a0 = Math.atan2(b.x - b.foe.x, b.z - b.foe.z), dir = Math.random() < 0.5 ? 1 : -1; const T = rnd(1.5, 2.3);
        yield (dt) => { t += dt; const k = t / T, r = 1.35 * (1 - Math.max(0, k - 0.6) * 1.9); a0 += dir * dt * 2.5 * (k < 0.75 ? 1 : 0.2); const tx = b.foe.x + Math.sin(a0) * r, tz = b.foe.z + Math.cos(a0) * r, ox = b.x, oz = b.z, q = Math.min(1, dt * 5); b.x += (tx - b.x) * q; b.z += (tz - b.z) * q; b.fin.position.set(b.x, FLOOR - 0.03, b.z); if (Math.hypot(b.x - ox, b.z - oz) > 1e-4) b.fin.rotation.y = Math.atan2(b.x - ox, b.z - oz); return t >= T; };
        const gx = b.foe.x, gz = b.foe.z; b.fin.visible = false; b.ring.ringAt(gx, gz, 0.62, 0.5); b.sfx("rumble"); yield* b.pause(0.52); // comes up where you were
        b.x = gx; b.z = gz; b.face(); b.a = b.ta; b.root.visible = true; b.under = false; b.state = "strike"; b.sfx("quack"); b.ring.g.fx.burst(gx, FLOOR + 0.1, gz, 26, { speed: 2.4, up: 2.4, colors: [0xb9c9e4, 0xffffff], size: 0.06, life: 0.7, floor: false });
        const got = b.area(17, (f) => Math.hypot(f.x - gx, f.z - gz) < 0.62, { sure: true }); let sx = Math.sin(b.a) * 0.9, sz = Math.cos(b.a) * 0.9;
        yield* b.pause(0.55, (k, dt) => { b.y = Math.sin(k * 3.1416) * 0.75; b.tipT = 0.6 - k * 1.2; b.move(-sx * dt * 1.6, -sz * dt * 1.6); }); b.y = 0; b.sfx("slap"); b.tipT = 0; b.state = "idle";
        if (got === "miss") yield* b.tired(1.9, "...quack?"); return;
      }
      yield* b.punch("jab", { zone: b.pickZone(), link: true }); if (Math.random() < 0.6) yield* b.punch("jab", { hand: 1, zone: b.pickZone(), link: true }); yield* b.punch(pick(["hook", "upper"]), { zone: "head" });
    },
  },
  {
    id: "yeti", name: "Yeti", nick: "The Big One", stars: 5, model: bare(M.yeti, [0, 6, 6, 5, 33, 18]), big: 1.0, tall: 2.28, head: 0.79, body: 0.42, rad: 0.5, rh: 0.33, rb: 0.44, wide: 0.95, shoulder: 0.6,
    hp: 130, power: 0.97, tempo: 0.95, block: 0.22, slip: 0, speed: 0.75, weight: 4, wit: 0.5, gap: [0.6, 1.4], grip: 2, gloves: 0x8fb4d9, arms: 0xdfe8f5, pitch: 92,
    about: "Undefeated. Gentle. Mostly undefeated.",
    hint: ["The bigger they are, the more there is to hit in the middle.", "The head's out of reach, so work the body until the big one bows, then hit the head. Step right back from the slam."],
    lines: { start: "...hello, small one.", win: "Sorry. You are small.", lose: "Good... punch... small one.", dazed: "Ooh.", down: "Nap." },
    calm(b) { b.mood.offer = false; },
    meet(b, { z, n, o, blocked }) {
      if (b.mood.offer) { b.mood.offer = false; b.mood.fast = 0.82; b.say("...that was a FLOWER.", 2); b.sfx("roar"); b.ring.excite(0.6); }
      if (z === "head") return b.daze > 0 ? n * 1.35 : n * 0.5; if (!blocked && !b.open) { b.mood.gut = (b.mood.gut || 0) + n; if (b.mood.gut > 30) { b.mood.gut = 0; b.stagger(2.6, "Oof. My lunch."); b.mood.bow = 2.6; } } return n;
    },
    rig(b, m) { b.flower = new THREE.Mesh(m.flower.mesh({ s: 0.03 }), b.mat); b.flower.visible = false; b.ring.scene.add(b.flower); },
    reset(b) { b.flower.visible = false; },
    tick(b, dt) { b.mood.bow = (b.mood.bow || 0) - dt; if (b.mood.bow > 0) b.tipT = 0.75; else if (b.tipT === 0.75) b.tipT = 0; b.flower.visible = !!b.mood.offer && b.root.visible; if (b.mood.offer) { b.flower.position.copy(b.hands[1].w); b.flower.position.y += 0.1; } },
    *plan(b) {
      const r = Math.random();
      if (r < 0.12 && !b.mood.gave) { b.mood.gave = true; b.mood.offer = true; b.guard = 0; b.say("For you.", 2.4); const h = b.hands[1], p = V(); yield* b.pause(2.6, (k, dt) => { b.face(); b.at(b.rad + 0.45, b.bodyY + 0.1, -0.1, p); h.own = h.w.lerp(p, Math.min(1, dt * 6)); }); h.own = null; if (b.mood.offer) { b.mood.offer = false; b.say("Good manners.", 1.8); b.ring.heal(b.foe, 12); } return; }
      if (r < 0.4) {
        b.say("Hrrrm!", 1.1); const res = yield* b.punch("slam", { wind: 1.15, dmg: 20, rest: 0.2 }); b.sfx("quake"); b.ring.shock(b.x, b.z, 1.9);
        if (res !== "hit") b.area(9, (f) => Math.hypot(f.x - b.x, f.z - b.z) < 1.5, {}); if (res === "miss") yield* b.tired(1.7); return;
      }
      if (r < 0.7) { yield* b.punch("hook", { zone: "head", hand: 0, wind: 0.85, link: Math.random() < 0.5 }); yield* b.punch("hook", { zone: "head", hand: 1, wind: 0.6, rest: 1 }); }
      else { yield* b.punch("cross", { zone: b.pickZone(0.5), wind: 0.75 }); if (Math.random() < 0.4) yield* b.punch("upper", { zone: "body", hand: 0 }); }
    },
  },
  {
    id: "otis", needs: "otis", name: "Otis", nick: "Past His Bedtime", stars: 2, model: M.otis, big: 1.06, legs: 0.42, head: 0.5, body: 0.24, rad: 0.46, rh: 0.35, rb: 0.42, shoulder: 0.38, wide: 0.95,
    hp: 125, power: 1.5, tempo: 1.3, block: 0.12, slip: 0, speed: 0.55, weight: 2.4, wit: 0.2, gap: [0.9, 1.7], gloves: 0x2d4fa3, arms: 0x55728e, pitch: 120,
    about: "Very kind, very large, and up past his bedtime.",
    hint: ["That tusk goes straight ahead. You needn't be there.", "When he levels the tusk, slide to the side: miss often enough and the cork flies off. And when he nods off, wake him up properly."],
    lines: { start: "Is it... morning?", win: "Good. Bedtime.", lose: "Oh, lovely. A lie-down.", dazed: "Hm? What?", down: "Zzzz." },
    rig(b, m) { b.tusk = b.part(...m.parts.tusk); b.cork = new THREE.Mesh(m.parts.cork[0].mesh({ s: b.s, ...m.parts.cork[4] }), b.mat); b.cork.rotation.x = Math.PI / 2; b.cork.position.z = 24.2 * b.s; b.tusk.add(b.cork); b.tusk.scale.z = 0.58; b.cork.scale.y = 1 / 0.58; b.level = 1.25; },
    reset(b) { b.mood.nap = false; b.mood.woke = 0; b.cork.visible = true; }, calm(b) { b.mood.nap = false; b.mood.aim = 1.25; },
    after(b) { if (b.mood.nap) b.mood.woke++; },
    tick(b, dt) {
      const to = b.mood.aim === undefined ? 1.25 : b.mood.aim; b.level += (to - b.level) * Math.min(1, dt * 7); b.tusk.rotation.x = -b.level;
      if (b.mood.nap && Math.random() < dt * 2.2) { const p = b.top(); b.ring.g.fx.add({ x: p.x + rnd(-0.1, 0.2), y: p.y, z: p.z, vx: 0.12, vy: 0.35, g: 0, drag: 0.2, s: rnd(0.05, 0.09), life: 1.4, c: 0xcfe0ff, glow: true, floor: false }); }
    },
    *plan(b) {
      const r = Math.random();
      if (r < 0.3) { // nods off on his feet
        b.sfx("yawn"); b.say("Yaaawn...", 1.2); b.guard = 0; yield* b.pause(0.9, (k, dt) => { if (b.dist() < b.rad + 0.75) b.move(-Math.sin(b.ta) * 0.6 * dt, -Math.cos(b.ta) * 0.6 * dt); b.tipT = -0.16 * Math.sin(k * 3.1); });
        b.mood.nap = true; b.mood.woke = 0; b.state = "rest"; b.say("Zzz...", 2); let t = 0; yield (dt) => { t += dt; b.tipT = -0.06 + Math.sin(t * 2) * 0.05; return t > 2.8 || b.mood.woke >= 4; };
        const rude = b.mood.woke > 0; b.mood.nap = false; b.state = "idle"; b.tipT = 0; b.guard = 1; if (rude) { b.say("I was SLEEPING.", 1.4); yield* b.punch("slam", { wind: 0.9, dmg: 16 }); } else b.say("Where were we?", 1.4); return;
      }
      if (r < 0.65) { // the tusk: a long way, in a very straight line
        b.say(pick(["Mind the tusk.", "Coming through."]), 1.3); b.state = "wind"; b.guard = 0; b.mood.aim = 0.12; b.sfx("load"); let a = 0; yield* b.pause(1.15, (k, dt) => { if (k < 0.82) { b.face(); a = b.ta; const d = b.dist(), g = clamp((d - 1.72) * 3.4, -1.6, 1.6); b.move(Math.sin(a) * g * dt, Math.cos(a) * g * dt); } b.tipT = -0.16 * k; });
        b.state = "strike"; b.tipT = 0.16; b.sfx("whoosh"); let got = "miss", tried = false; yield* b.pause(0.24, (k, dt) => { if (b.dist() > 1.34) b.move(Math.sin(a) * 2.6 * dt, Math.cos(a) * 2.6 * dt); if (got === "miss" && k > 0.35 && !(b.foe.ai && tried)) { tried = true; got = b.area(14, (f) => { const h = f.zone("head"), dx = h.x - b.x, dz = h.z - b.z, along = dx * Math.sin(a) + dz * Math.cos(a), off = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)); return along > 0 && along < 1.75 && off < 0.2 && h.y > FLOOR + 1.15; }, { sure: true }); } });
        b.tipT = 0; b.mood.aim = 1.25; if (got !== "miss") { b.stats.landed++; b.sfx("tok"); b.say("Oh, pardon.", 1.2); yield* b.retreat(0.8, 0.7); b.state = "idle"; return; }
        b.mood.wide = (b.mood.wide || 0) + 1; if (b.mood.wide % 2 || !b.cork.visible) { yield* b.tired(1.3, "Hm. Missed."); return; }
        b.sfx("corkpop"); b.cork.visible = false; const p = b.at(1.2, b.h * 0.9, 0); b.ring.g.fx.burst(p.x, p.y, p.z, 16, { speed: 2.6, up: 2, colors: [0xb98a5a, 0xfff6dc], size: 0.05, life: 0.9 }); b.ring.excite(0.35); yield* b.tired(3, "My cork! Has anyone seen my cork?"); b.cork.visible = true; return;
      }
      if (r < 0.85) yield* b.punch("cross", { zone: b.pickZone(), rest: 0.9 }); else yield* b.punch("hook", { zone: "body", rest: 1 });
    },
  },
  {
    id: "earl", needs: "earl", name: "Earl", nick: "Full Boil", stars: 3, model: M.earl, big: 1.62, legs: 0.74, tall: 0.62, head: 0.82, body: 0.34, rad: 0.28, rh: 0.25, rb: 0.36, shoulder: 0.3, wide: 1.2, grip: 1.5,
    hp: 112, power: 1.95, tempo: 0.88, block: 0.24, slip: 0.08, speed: 1.0, weight: 1.3, wit: 0.45, gap: [0.5, 1.3], gloves: 0xe2563f, arms: 0xb23a28, pitch: 200,
    about: "Lives in a kettle. Would like to be left alone in it.",
    hint: ["Nobody likes a stranger knocking.", "When the lid goes down, stop. Every knock heats the kettle until it blows. Wait for the eyes to peek out, then let him have it."],
    lines: { start: "Must we.", win: "Good. Tea.", lose: "I'll move out.", dazed: "Hm.", down: "I live here now." },
    rig(b, m) { b.lid = b.part(...m.parts.lid); b.eye = b.part(...m.parts.eye); b.lid0 = b.lid.position.y; b.eye0 = b.eye.position.y; b.shutK = 0; },
    reset(b) { b.mood.hid = false; b.mood.knocks = 0; }, calm(b) { b.mood.hid = false; },
    meet(b, { n }) { if (!b.mood.hid) return n; b.mood.steam = (b.mood.steam || 0) + 1; b.sfx("tok"); if (b.mood.steam === 1) b.say("Nobody's in.", 1.1); return "block"; },
    after(b, { free }) { if (free || b.mood.hid || b.down) return; b.mood.knocks = (b.mood.knocks || 0) + 1; if (b.mood.knocks >= 3) { b.mood.knocks = 0; b.calm(); b.run(b.def.hide(b)); } },
    tick(b, dt) {
      b.shutK += ((b.mood.hid || b.down ? 1 : 0) - b.shutK) * Math.min(1, dt * 14); const jig = b.mood.boil ? Math.abs(Math.sin(b.phase * 9)) * 0.09 : 0; b.lid.position.y = b.lid0 - b.shutK * 0.13 * b.big + jig; b.eye.position.y = b.eye0 - b.shutK * 0.26 * b.big; b.eye.visible = b.shutK < 0.9;
      const hot = b.mood.hid ? (b.mood.steam || 0) : 0; b.tint = hot * 0.1; if (hot && Math.random() < dt * hot * 9) { const p = b.top(); b.ring.g.fx.add({ x: p.x + rnd(-0.12, 0.12), y: p.y - 0.12, z: p.z + rnd(-0.12, 0.12), vy: rnd(0.6, 1.2), g: 0, drag: 0.8, s: rnd(0.06, 0.12), life: 0.7, c: 0xf2f6ff, floor: false }); }
    },
    *hide(b) {
      b.mood.hid = true; b.mood.steam = 0; b.armoured = true; b.guard = 0; b.state = "idle"; b.busy = true; b.sfx("lid"); const T = rnd(1.8, 2.6); let t = 0; yield (dt) => { t += dt; return t > T || b.mood.steam >= 3; };
      if (b.mood.steam >= 3) {
        b.mood.boil = true; b.state = "wind"; b.say("You were told.", 1.2); b.sfx("kettle"); yield* b.pause(1.05, (k) => { b.face(); b.roll = Math.sin(k * 60) * 0.05; b.squash = k * 0.12; }); b.roll = 0; b.squash = 0; b.mood.boil = false;
        const p = b.top(); b.ring.g.fx.burst(p.x, p.y - 0.3, p.z, 70, { speed: 4, up: 1, colors: [0xffffff, 0xe4ecfa, 0xcfdcf2], size: 0.12, life: 0.9, g: 0.4, drag: 2.4, floor: false }); b.sfx("flame2"); b.area(18, (f) => Math.hypot(f.x - b.x, f.z - b.z) < 1.5, {}); b.mood.hid = false; b.armoured = false; if (!b.down) yield* b.tired(1.4, "Lukewarm now."); return;
      }
      b.mood.hid = false; b.armoured = false; b.sfx("lid"); yield* b.tired(2.3, pick(["Are they gone? ...Ah.", "Finally, some... oh."]));
    },
    *plan(b) {
      const r = Math.random();
      if (r < 0.24) { yield* b.def.hide(b); return; }
      if (r < 0.6) { yield* b.punch("jab", { zone: "body", link: true }); yield* b.punch(pick(["upper", "cross"]), { zone: "head", hand: 0 }); }
      else if (r < 0.85) { b.say("Pinch.", 0.9); yield* b.punch("hook", { zone: b.pickZone(0.5), hand: 0, link: true }); yield* b.punch("hook", { zone: b.pickZone(0.5), hand: 1 }); }
      else { yield* b.punch("jab", { link: true }); yield* b.punch("jab", { link: true, zone: "body", hand: 1 }); yield* b.punch("cross", { zone: "head", hand: 0 }); }
    },
  },
  {
    id: "wallop", needs: "wallop", name: "Wallop", nick: "So Sorry", stars: 4, model: M.wallop, big: 1.12, legs: 0.6, head: 0.62, body: 0.3, tall: 1.18, rad: 0.27, rh: 0.27, rb: 0.27, shoulder: 0.36, wide: 1.1, grip: 1.75,
    hp: 100, power: 1.65, tempo: 0.78, block: 0.28, slip: 0.2, speed: 1.6, wit: 0.35, gap: [0.4, 1], gloves: 0xe8392e, arms: 0xff7a2e, pitch: 820,
    about: "Your biggest fan. Also the hardest punch in the sea.",
    hint: ["He always asks if you're ready. Be ready.", "Gloves won't stop the big one. He asks \"Ready?\" a few times, then swings on \"GO!\", so lean on the GO. He's so sorry afterwards that he forgets to guard."],
    lines: { start: "BEST! DAY! EVER!", win: "You were SO good!!", lose: "That was AMAZING!", dazed: "Wheee...", down: "Ten out of ten!" },
    *plan(b) {
      if (Math.random() < 0.5) {
        const n = 1 + (Math.random() * 3 | 0); b.guard = 0;
        for (let i = 0; i < n; i++) { b.say(["Ready?", "Ready??", "REALLY ready?"][i], 0.7); b.sfx("load"); yield* b.pause(0.55, (k, dt) => { b.face(); b.y = Math.abs(Math.sin(k * 6.3)) * 0.07; b.tint = 0.12 * k; const d = b.dist(), g = (d - b.rad - 0.75) * 2; b.move(Math.sin(b.ta) * g * dt, Math.cos(b.ta) * g * dt); }); b.y = 0; }
        b.tint = 0; b.say("GO!", 0.7); const r = yield* b.punch("cross", { hot: false, breaks: true, wind: 0.62, strike: 0.1, dmg: 21, zone: "head", rest: 0.3, then: (got) => { if (got !== "miss") { b.sfx("wham"); b.ring.excite(0.5); const p = b.foe.zone("head"); b.ring.g.fx.burst(p.x, p.y, p.z, 20, { speed: 3, up: 1, colors: [0xffffff, 0x9ff0ff], size: 0.05, life: 0.4, glow: true, floor: false }); } } });
        if (b.down || b.daze > 0) return; yield* b.tired(r === "miss" ? 1.9 : 1.5, r === "miss" ? "Phew! You're okay!" : "SORRY! Sorry sorry sorry!"); return;
      }
      const r = Math.random();
      if (r < 0.5) { for (let i = 0; i < 3; i++) yield* b.punch("jab", { hand: i % 2, link: i < 2, zone: b.pickZone() }); }
      else if (r < 0.8) { yield* b.punch("jab", { link: true }); yield* b.punch("hook", { zone: b.pickZone(0.5) }); }
      else { b.say("HUG!", 1); yield* b.punch("slam", { wind: 0.9, dmg: 14, zone: "head" }); }
    },
  },
];
