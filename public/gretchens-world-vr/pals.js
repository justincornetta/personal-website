// Who lives here and what they get up to. Each character wanders on its own,
// and has an act: a small script that runs when you point at it, boop it, or
// when the village decides it's their turn.
import * as THREE from "three";
import { voxMat } from "./voxel.js";
import * as M from "./models.js";
import { Pieces } from "./fx.js";
import { PLACES } from "./world.js";
import { Sound } from "./sound.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const CONFETTI = [0xe0313a, 0xf5c542, 0x3cb043, 0x5ad1ff, 0xff8bd0, 0xffffff];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const CAST = [["shark", "Shark"], ["cactus", "Cactus"], ["ember", "Ember"], ["sticker", "Sticker Guy"], ["choccy", "Choccy"], ["bucket", "The Bucket"], ["robot", "Delivery Robot"], ["wallop", "Wallop"], ["otis", "Otis"], ["earl", "Earl"], ["glims", "The Glims"]];

export class Pal {
  constructor(g, o) {
    Object.assign(this, { roam: 1.4, speed: 0.55, pitch: 420, gait: 1, face: true, y: 0, spin: 0 }, o);
    this.g = g; this.home = [o.x, o.z]; this.a = this.ta = o.a || 0;
    this.t = rnd(1, 5); this.phase = rnd(0, 6); this.cool = rnd(4, 12); this.squash = 0; this.flash = 0;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.mat = voxMat();
    const v = o.model.v, s = o.model.s;
    this.mesh = new THREE.Mesh(v.mesh({ s }), this.mat);
    this.body.add(this.mesh);
    this.h = o.h || v.h * s; this.rad = o.rad || (Math.max(v.w, v.d) * s) / 2;
    this._top = new THREE.Vector3(); this._mid = new THREE.Vector3();
    g.scene.add(this.root);
    this.place();
  }
  part(vox, s, x, y, z, opt = {}) { const m = new THREE.Mesh(vox.mesh({ s, ...opt }), this.mat); m.position.set(x, y, z); this.body.add(m); return m; }
  top() { return this._top.set(this.x, this.y + this.h * (this.flat ? 0.4 : 1) + 0.1, this.z); }
  mid() { return this._mid.set(this.x, this.y + this.h * 0.5, this.z); }
  get r() { return Math.max(this.rad, this.h * 0.5) * 1.06; }
  say(text, secs, sub = this.sub) { this.sub = ""; this.g.bubbles.say(this, text, (secs || 1.6 + text.length * 0.05) + (sub ? 0.8 : 0), sub); Sound.talk(this.pitch, Math.min(9, 2 + (text.length / 5) | 0), this.mid()); }
  sfx(n) { Sound.play(n, this.mid()); }
  run(gen) { this.script = gen; this.tw = null; this.wait = 0; }
  // Drop whatever this was in the middle of and just stand there.
  calm() {
    this.script = this.tw = null; this.wait = 0; this.t = rnd(1.5, 5); this.sub = "";
    this.busy = this.moving = this.flat = this.hover = false;
    this.y = this.y0 || 0; this.spin = this.squash = this.flash = 0;
    this.body.rotation.set(0, 0, 0); this.mesh.visible = true;
    if (this.pieces) this.pieces.hide();
    if (this.gone) { this.gone = false; [this.x, this.z] = this.home; }
    if (this.settle) this.settle();
    this.place();
  }
  poke(how) {
    this.flash = 1;
    const news = this.g.meet(this.id);
    if (this.busy) return;
    this.busy = true;
    this.run(this.act(this, this.g, how, news));
  }
  place() {
    const bob = this.moving && this.gait ? Math.abs(Math.sin(this.phase)) * 0.045 * this.gait : 0;
    this.root.position.set(this.x, this.y + bob, this.z);
    this.root.rotation.y = this.a + this.spin;
    this.body.rotation.z = this.moving && this.gait ? Math.sin(this.phase) * 0.09 * this.gait : 0;
    const q = this.squash + (this.moving ? 0 : Math.sin(this.phase * 0.35) * 0.012);
    this.body.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
  }
  update(dt, head) {
    this.phase += dt * (this.moving ? 9 : 5);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.mat.uniforms.uHi.value += ((this.hover ? 0.5 : 0) + this.flash * 0.7 - this.mat.uniforms.uHi.value) * Math.min(1, dt * 14);
    if (this.script) {
      let k = 0;
      while (this.script && k++ < 4) {
        if (this.tw) { this.tw.t += dt; const u = Math.min(1, this.tw.t / this.tw.d); this.tw.f(u, dt); if (u < 1) break; this.tw = null; }
        else if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) break; }
        const n = this.script.next();
        if (n.done) { this.script = null; this.busy = this.moving = false; this.t = rnd(1.5, 5); break; }
        if (Array.isArray(n.value)) this.tw = { d: Math.max(0.001, n.value[0]), f: n.value[1], t: 0 }; else { this.wait = n.value; if (this.wait > 0) break; }
      }
    } else {
      const d = Math.hypot(head.x - this.x, head.z - this.z);
      this.cool -= dt; this.t -= dt;
      if (d < 2.7 && this.face) {
        this.ta = Math.atan2(head.x - this.x, head.z - this.z);
        if (this.cool < 0 && this.hello) { this.cool = rnd(16, 30); this.say(pick(this.hello)); }
      } else if (this.t < 0 && this.roam) this.stroll(head);
      else if (this.t < 0) this.t = rnd(2, 6);
    }
    this.a += wrapA(this.ta - this.a) * Math.min(1, dt * 7);
    if (this.tick) this.tick(dt, head);
    this.place();
  }
  stroll(head) {
    this.t = rnd(2.5, 7);
    for (let i = 0; i < 6; i++) {
      const a = rnd(0, 6.283), r = rnd(0.4, 1) * this.roam, x = this.home[0] + Math.cos(a) * r, z = this.home[1] + Math.sin(a) * r;
      if (this.clear(x, z, head)) { this.run(go(this, x, z)); return; }
    }
  }
  clear(x, z, head) {
    const d = Math.hypot(x - this.x, z - this.z), n = Math.ceil(d / 0.2);
    for (let i = 1; i <= n; i++) {
      const px = this.x + ((x - this.x) * i) / n, pz = this.z + ((z - this.z) * i) / n;
      if (this.g.world.blocked(px, pz, this.rad * 0.8)) return false;
      if (head && Math.hypot(px - head.x, pz - head.z) < this.rad + 0.55) return false;
      if (i > n * 0.6) for (const p of this.g.pals) if (p !== this && Math.hypot(p.x - px, p.z - pz) < (p.rad + this.rad) * 0.85) return false;
    }
    return d > 0.3;
  }
}

/* ------------------------------------------------------------- small moves */
function* go(p, x, z, sp = p.speed) {
  const x0 = p.x, z0 = p.z, d = Math.hypot(x - x0, z - z0);
  if (d < 0.05) return;
  p.ta = Math.atan2(x - x0, z - z0);
  p.moving = true;
  yield [d / sp, (k) => { p.x = x0 + (x - x0) * k; p.z = z0 + (z - z0) * k; }];
  p.moving = false;
}
function* hop(p, h = 0.28, d = 0.38, n = 1) {
  for (let i = 0; i < n; i++) { yield [d, (k) => { p.y = Math.sin(k * Math.PI) * h; p.squash = 0.14 * Math.sin(k * Math.PI); }]; yield [0.1, (k) => { p.y = 0; p.squash = -0.16 * Math.sin(k * Math.PI); }]; }
  p.y = p.squash = 0;
}
function look(p, x, z) { p.ta = Math.atan2(x - p.x, z - p.z); }
const ahead = (p, d, side = 0) => [p.x + Math.sin(p.a) * d + Math.cos(p.a) * side, p.z + Math.cos(p.a) * d - Math.sin(p.a) * side];

/* ------------------------------------------------------------- the acts */
export function makePals(g) {
  const pals = [];
  g.pals = pals;
  const add = (o) => { const p = new Pal(g, o); pals.push(p); return p; };

  // Shark, and fifteen ducklings who go wherever Shark goes
  const shark = add({
    id: "shark", name: "Shark", model: M.shark(), x: 0.4, z: 1.2, a: 0.4, roam: 4.6, speed: 0.75, pitch: 300, h: 0.88,
    hello: ["Quack.", "Quack?", "...quack."],
    *act(p, g, how) {
      if (how === "snowball") { p.sfx("quack"); p.say("...quack?", 2.6); g.dizzy(p); yield [1.8, (k) => { p.spin = Math.sin(k * 14) * 0.4 * (1 - k); }]; p.spin = 0; return; }
      p.sfx("quack"); p.say(pick(["Quack.", "Adopted. All fifteen.", "QUACK!"]));
      yield* hop(p, 0.3, 0.36, 2);
      p.sfx("quack");
      yield [0.7, (k) => { p.spin = k * 6.283; p.y = Math.sin(k * 3.14) * 0.45; }];
      p.spin = p.y = 0;
      g.ducks.forEach((d, i) => g.later(0.06 * i, () => d.hop()));
      yield 1.2;
    },
  });
  g.shark = shark;

  const cactus = add({
    id: "cactus", name: "Cactus", model: M.cactus(), x: -3.7, z: 0.9, a: 0.6, roam: 0.9, speed: 0.4, pitch: 520,
    hello: ["Hi. Please don't hug me.", "Finally. My people."],
    *act(p) {
      p.say("Please don't hug m-", 1.1);
      yield* hop(p, 0.14, 0.24, 1);
      yield 0.5;
      p.sfx("crumble"); p.mesh.visible = false; p.pieces.blow(2.3);
      p.flat = true;
      yield 1.5;
      p.say("...oops.", 1.6);
      yield 1.5;
      p.sfx("build"); p.pieces.mend(1.3);
      yield 1.32;
      p.pieces.hide(); p.mesh.visible = true; p.flat = false; p.flash = 0.8;
      yield* hop(p, 0.16, 0.26, 1);
      p.say("Fixed. How did this take Gretchen 3 days?", 3.4);
      yield 2.6;
    },
    tick(dt) { this.pieces.update(dt); },
  });
  cactus.pieces = new Pieces(cactus.body, M.cactus(), 2);

  // Ember lights the candles
  const em = M.ember();
  const ember = add({
    id: "ember", name: "Ember", model: em, x: 2.7, z: 0.2, a: -0.3, roam: 1.3, speed: 0.6, pitch: 640,
    hello: ["Is it candle time?", "I'm very good at candles."],
    *act(p, g) {
      const [mx, mz] = PLACES.menorah, lit = g.menorahLit;
      if (!lit) {
        p.say("Candle... lighting... time!");
        yield* hop(p, 0.24, 0.34, 1);
        yield* go(p, mx - 0.1, mz + 1.25, 1.5);
        look(p, mx, mz);
        yield 0.35;
      } else { p.say("Toasty!"); yield* hop(p, 0.24, 0.34, 1); }
      p.sfx("flame");
      yield [1.35, (k, dt) => {
        p.squash = 0.06;
        for (let i = 0; i < Math.min(4, Math.ceil(dt * 160)); i++) {
          const [x, z] = ahead(p, 0.42, rnd(-0.04, 0.04)), up = lit ? 2.6 : 1.1;
          g.fx.add({ x, y: 0.66, z, vx: Math.sin(p.a) * 1.9 + rnd(-0.35, 0.35), vz: Math.cos(p.a) * 1.9 + rnd(-0.35, 0.35), vy: up + rnd(-0.3, 0.6), g: 0.6, drag: 1.6, s: rnd(0.05, 0.11), life: rnd(0.35, 0.65), c: pick([0xffe07a, 0xffa42e, 0xff5a2e, 0xfff3c4]), glow: true, floor: false });
        }
      }];
      p.squash = 0;
      if (!lit) { g.lightMenorah(); p.sfx("tada"); p.ta = p.a + Math.PI; p.say("Ta-da! Happy Hanukkah!", 3); yield* hop(p, 0.3, 0.4, 2); yield 1; }
    },
    tick() { const f = Math.sin(this.phase * (this.busy ? 3.4 : 1.4)) * 0.5; this.wl.rotation.y = 0.35 + f * 0.6; this.wr.rotation.y = Math.PI - 0.35 - f * 0.6; },
  });
  ember.wl = ember.part(em.wing, 0.045, 0.14, 0.32, -0.12, { ox: 0 }); ember.wr = ember.part(em.wing, 0.045, -0.14, 0.32, -0.12, { ox: 0 });

  add({
    id: "sticker", name: "Sticker Guy", model: M.sticker(), x: 1.5, z: -2.5, a: 0, roam: 1.2, speed: 0.5, pitch: 240, rad: 0.45,
    hello: ["...what.", "Did that just happen?", "So many questions."],
    *act(p) {
      p.sfx("huh"); p.say(pick(["...huh?", "I have questions."]));
      yield 0.7;
      p.sfx("peel"); p.flat = true;
      yield [0.45, (k) => { p.body.rotation.x = -1.5 * k * k; p.y = 0.06 * k; }];
      p.sfx("slap");
      yield [1.1, () => { p.body.rotation.x = -1.5; }];
      p.say("I live here now.", 1.7);
      yield [1.4, () => { p.body.rotation.x = -1.5; }];
      p.sfx("boing"); p.flat = false;
      yield [0.4, (k) => { p.body.rotation.x = -1.5 * (1 - k); p.y = Math.sin(k * 3.14) * 0.4; }];
      p.body.rotation.x = p.y = 0;
      yield 0.6;
    },
  });

  add({
    id: "choccy", name: "Choccy", model: M.choccy(), x: -1.3, z: -0.7, a: 0.1, roam: 1.5, speed: 0.85, pitch: 700,
    hello: ["Shake well!", "14 grams of protein. Counts as a gym day."],
    *act(p, g) {
      p.say("SHAKE WELL!", 1.8); p.sfx("slosh");
      yield [1.15, (k) => { p.body.rotation.z = Math.sin(k * 60) * 0.22; p.y = Math.abs(Math.sin(k * 22)) * 0.12; p.spin = Math.sin(k * 40) * 0.2; }];
      p.spin = p.y = 0; p.sfx("squirt");
      yield [0.7, (k, dt) => {
        p.squash = -0.12 * (1 - k);
        for (let i = 0; i < Math.min(4, Math.ceil(dt * 130)); i++) { const [x, z] = ahead(p, 0.1, 0.18); g.fx.add({ x, y: 1.22, z, vx: Math.sin(p.a) * 1.4 + rnd(-0.4, 0.4), vz: Math.cos(p.a) * 1.4 + rnd(-0.4, 0.4), vy: rnd(1.8, 3), s: rnd(0.03, 0.065), life: rnd(0.8, 1.3), c: pick([0x6b3f22, 0x8a5530, 0xfff3dc]) }); }
      }];
      p.squash = 0;
      p.say("14 grams of protein!", 2);
      yield* hop(p, 0.32, 0.36, 2);
      yield 0.6;
    },
  });

  add({
    id: "bucket", name: "The Bucket", model: M.bucket(), x: -5.1, z: 1.7, a: 0.7, roam: 0.7, speed: 0.35, pitch: 190, h: 0.98,
    hello: ["Brrr. Perfect.", "Cheers!"],
    *act(p, g) {
      p.say("Cheers!"); p.sfx("clink");
      yield* hop(p, 0.2, 0.3, 1);
      g.fx.burst(p.x, p.h * 0.75, p.z, 46, { speed: 1.5, up: 2.3, colors: [0xd6f0ff, 0x9fd6f7, 0xffffff], size: 0.055, life: 1.3 });
      p.sfx("clink");
      yield* hop(p, 0.34, 0.42, 1);
      p.say("Still ice cold.", 2);
      yield 1.4;
    },
  });

  // The robot really does deliver
  const rm = M.robot();
  const robot = add({
    id: "robot", name: "Delivery Robot", model: rm, x: -4.6, z: 4.6, a: 1.2, roam: 1.9, speed: 0.9, gait: 0, pitch: 880, h: 0.95, rad: 0.42,
    hello: ["Delivering...", "Recalculating route.", "You will be spared when I take over."],
    *act(p, g) {
      p.sfx("beepboop"); p.say("Delivery for Gretchen!");
      yield 0.9;
      const [tx, tz] = [PLACES.tree[0] + 2.7, PLACES.tree[1] + 1.8];
      if (Math.hypot(tx - p.x, tz - p.z) > 0.6 && p.clear(tx, tz)) yield* go(p, tx, tz, 1.7);
      look(p, PLACES.tree[0], PLACES.tree[1]);
      yield 0.5;
      yield [0.3, (k) => { p.lid.rotation.x = -1.15 * k; }];
      for (let i = 0; i < 4; i++) { p.sfx("launch"); g.throwPresent(p.x, 0.75, p.z, PLACES.tree[0] + rnd(0.5, 2.1), PLACES.tree[1] + rnd(0.9, 2.3)); p.squash = -0.08; yield 0.3; p.squash = 0; }
      yield [0.3, (k) => { p.lid.rotation.x = -1.15 * (1 - k); }];
      p.sfx("ding"); look(p, g.head.x, g.head.z); p.say("Please rate 5 stars.", 2.4);
      yield 1.8;
    },
    settle() { this.lid.rotation.x = 0; },
  });
  robot.lid = robot.part(rm.lid, rm.s, 0, 14 * rm.s, -11.5 * rm.s, { oz: 0 }); robot.part(rm.flag, rm.s, 0.3, 12 * rm.s, -0.4);

  // Cornbot shows you around
  const cm = M.cornbot();
  let tip = 0;
  const TIPS = () => [
    g.vr ? "Point at anyone and pull the trigger. They love it." : "Click on anyone. They love it.",
    `${CAST.length} pals to meet. The board keeps score.`,
    "Want a challenge? There are games on the other side of that gate.",
    "Three new faces by the frozen pond. Mind the one with the fists.",
    g.vr ? "Left stick walks, right stick turns. Or point at the snow and pull the trigger." : "Click the snow to walk there.",
    g.vr ? "Squeeze the grip to make a snowball. Let go to throw it." : "Press Space to throw a snowball.",
    "The Glims only glow at night. Ring the bell!",
    "Gretchen's cabin is on the right. The door's open.",
  ];
  const corn = add({
    id: "cornbot", name: "Cornbot", model: cm, x: 1.45, z: 2.5, a: -0.35, roam: 0, pitch: 480, h: 1.42, rad: 0.36,
    *act(p, g) {
      const t = g.done && tip % 2 ? "You met everyone! Best. Christmas. Ever." : TIPS()[tip % TIPS().length]; tip++;
      p.wave = 1.6; p.sfx("beepboop");
      if (t.includes("gate")) p.show(g.gate.mid());
      p.say(t, 5);
      yield* hop(p, 0.14, 0.3, 1);
      yield 1.2;
    },
    show(at) { this.wave = 0; this.aim = 4; look(this, at.x, at.z); }, // points at something
    tick(dt) {
      this.aim = Math.max(0, (this.aim || 0) - dt); this.reach = (this.reach || 0) + ((this.aim > 0 ? 1 : 0) - (this.reach || 0)) * Math.min(1, dt * 7); this.al.rotation.x = -1.45 * this.reach;
      this.wave = Math.max(0, (this.wave || 0) - dt); const w = this.wave > 0 ? 1 : 0; this.lift = (this.lift || 0) + (w - (this.lift || 0)) * Math.min(1, dt * 9); this.ar.rotation.z = 0.16 + this.lift * (2.35 + Math.sin(this.phase * 3) * 0.3); this.al.rotation.z = -0.16 - Math.sin(this.phase * 0.4) * 0.05;
    },
  });
  const pv = { oy: 11.5 };
  corn.al = corn.part(cm.arm, cm.s, -0.24, 0.72, 0, pv); corn.ar = corn.part(cm.arm, cm.s, 0.24, 0.72, 0, pv);
  g.corn = corn;

  // Popper has one job
  const pop = add({
    id: "popper", name: "Popper", model: M.popper(), x: -3.1, z: -3.9, a: 0.5, roam: 1.1, speed: 0.6, pitch: 760,
    hello: ["I'm fine. I'm calm. I'm FINE.", "Hug? No? Okay."],
    *act(p, g, how) {
      const [sx, sz] = PLACES.snowman;
      if (how === "auto" && g.snowmanUp) { yield* go(p, sx - 0.1, sz - 0.95, 0.5); look(p, sx, sz); }
      p.sfx("fuse"); p.say("fsssss...", 1.4);
      yield [1.5, (k, dt) => {
        p.squash = Math.sin(k * 46) * 0.07 + k * 0.12; p.flash = (k * (6 + k * 10)) % 1 > 0.5 ? 1 : 0.1;
        if (Math.random() < dt * 40) g.fx.add({ x: p.x, y: p.h, z: p.z, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: rnd(1, 2), s: 0.03, life: 0.5, c: 0xffe07a, glow: true });
      }];
      p.squash = 0; p.mesh.visible = false; p.gone = true; p.sfx("boom");
      g.fx.burst(p.x, 0.8, p.z, 130, { speed: 5, up: 3.2, colors: CONFETTI, size: 0.055, life: 2.4, drag: 1.9, g: -3 });
      g.fx.burst(p.x, 0.7, p.z, 26, { speed: 2.4, up: 0.6, colors: [0xfff3c4, 0xffd23f, 0xffa42e], size: 0.16, life: 0.4, g: 0, drag: 3, glow: true });
      if (g.snowmanUp && Math.hypot(p.x - sx, p.z - sz) < 1.9) g.blowSnowman();
      for (let i = 0; i < 6; i++) g.later(0.25 + i * 0.17, () => g.rainPresent(p.x + rnd(-1.5, 1.5), p.z + rnd(-0.5, 1.8)));
      g.shout(p, ["PRESENTS!", "...my snowman!", "Best. Christmas. Ever.", "WHOA!"]);
      yield 3.4;
      p.x = p.home[0]; p.z = p.home[1]; p.mesh.visible = true; p.gone = false;
      g.fx.burst(p.x, 0.5, p.z, 24, { speed: 1.4, colors: CONFETTI, life: 0.8 }); p.sfx("boing");
      yield* hop(p, 0.3, 0.36, 1);
      p.say("...what did I miss?", 2.6);
      yield 1.6;
    },
  });
  pop.top = function () { return this._top.set(this.x, this.gone ? 1 : this.y + this.h + 0.1, this.z); };

  // The neighbours
  [[0xd8343e, 0x3b5f8f, -7.4, -4.4], [0x2f8a4a, 0x8a3b2f, 0.6, -5.2], [0x3f6fd0, 0x5a7a3a, 6.2, -4.7]].forEach(([hat, coat, x, z], i) => add({
    id: "gnome" + i, name: "Neighbor", model: M.gnome(hat, coat), x, z, roam: 1.6, speed: 0.4, pitch: 150 + i * 30,
    hello: ["Hm hm hm.", "Lovely weather.", "Hello, neighbor!"],
    *act(p) { p.sfx("hum"); p.say(pick(["Hmm! Got a cup of sugar?", "Hm hm. Got any bread?", "Mind the ice.", "The big one is friendly. Promise.", "Pleasure doing business."]), 2.8); yield* hop(p, 0.2, 0.36, 2); yield 1; },
  }));

  // The yeti by the cabin
  const ym = M.yeti();
  const yeti = add({
    id: "yeti", name: "Yeti", model: ym, x: 5.9, z: 3.7, a: -0.9, roam: 0.5, speed: 0.3, pitch: 92, h: 2.28, rad: 0.72,
    hello: ["...hello, small one."],
    *act(p, g) {
      p.sfx("bighum");
      yield [0.7, (k) => { p.reach = k; }];
      p.say("For you.", 2.2);
      const [x, z] = ahead(p, 0.95, 0.36);
      g.fx.burst(x, 1.5, z, 22, { speed: 0.7, up: 0.9, g: -0.5, colors: [0xff7fb0, 0xe0313a, 0xffc0d8], size: 0.045, life: 1.5 });
      Sound.play("sparkle", { x, y: 1.5, z });
      yield 2.4;
      p.say("Welcome to Gretchen's World.", 3);
      yield 1.6;
      yield [0.8, (k) => { p.reach = 1 - k; }];
    },
    settle() { this.reach = 0; },
    tick() { this.arm.rotation.x = 1.35 - (this.reach || 0) * 1.45 + Math.sin(this.phase * 0.3) * 0.03; },
  });
  yeti.arm = yeti.part(ym.arm, ym.s, 0.52, 1.36, 0.02, { oz: 3, oy: 4.5 });
  const fl = new THREE.Mesh(ym.flower.mesh({ s: 0.03 }), yeti.mat); fl.position.set(0, 0.1, 0.74); yeti.arm.add(fl);
  yeti.reach = 0;

  // Three newcomers have moved in by the frozen pond.
  // Wallop loves everybody. Unfortunately he also hits like a cannon.
  const wm = M.wallop();
  const wallop = add({
    id: "wallop", name: "Wallop", model: wm, x: -6, z: 6.5, a: 1.9, roam: 1.5, speed: 1.05, pitch: 610, h: 1.12, rad: 0.4,
    hello: ["HI! Hi hi hi HI!", "You're my favourite! You're ALL my favourite!", "Do you like bubbles? I MAKE bubbles!"],
    *act(p, g, how) {
      if (how === "snowball") { p.say("A PRESENT! For ME?!", 2.2); yield* hop(p, 0.35, 0.3, 3); return; }
      look(p, g.head.x, g.head.z);
      p.say(pick(["HIGH FIVE!", "Okay okay okay, watch THIS!", "Gentle one. I promise."]), 1.7); yield* hop(p, 0.26, 0.28, 2);
      p.sfx("whirr"); yield [0.6, (k) => { p.wind = k; p.squash = -0.1 * k; }];
      p.wind = 0; p.sfx("wham");
      const [x, z] = ahead(p, 0.95, -0.26); // a real one of these boils the water round its fist
      g.fx.burst(x, 0.55, z, 46, { speed: 2.6, up: 0.9, g: 0.7, drag: 2.4, colors: [0xbfe9ff, 0xffffff, 0x7fd0ff], size: 0.05, life: 1.2, glow: true, floor: false });
      g.fx.burst(x, 0.12, z, 34, { speed: 3.2, up: 1.5, size: 0.05, life: 0.8 });
      const [bx, bz] = ahead(p, -0.55), back = !g.world.blocked(bx, bz, 0.35), x0 = p.x, z0 = p.z;
      yield [0.34, (k) => { p.hit = 1 - k * k; p.spin = Math.sin(k * 3.14) * 0.5; if (back) { p.x = x0 + (bx - x0) * k; p.z = z0 + (bz - z0) * k; } p.y = Math.sin(k * 3.14) * 0.16; }];
      p.hit = p.spin = p.y = p.squash = 0;
      p.say(pick(["SORRY! Too much? SORRY!", "Was that gentle?! That was my GENTLE one!", "Sorry! Sorry. ...Again?"]), 2.6);
      yield 1.8;
    },
    settle() { this.wind = this.hit = 0; },
    tick() { // up on his toes, fists going
      const w = this.wind || 0, h = this.hit || 0, b = Math.sin(this.phase * 0.9) * 0.12;
      this.cl.rotation.set(-0.3 + b, 0.3, 0); this.cl.position.z = 0.12 + b * 0.12;
      this.cr.rotation.set(-0.3 - b - w * 1.1 + h * 0.35, -0.3 + h * 0.3, 0); this.cr.position.z = 0.12 - b * 0.12 - w * 0.1 + h * 0.4;
    },
  });
  M.dress(wallop, wm); wallop.settle();

  // Otis is mostly asleep. The cork is there to be polite.
  const om = M.otis();
  const otis = add({
    id: "otis", name: "Otis", model: om, x: -9.1, z: 5.2, a: 1.9, roam: 0, pitch: 118, h: 1.86, rad: 0.5,
    hello: ["Mm? Oh. Hello there.", "Is it spring yet?", "Five more minutes."],
    *act(p, g, how) {
      look(p, g.head.x, g.head.z);
      if (how === "snowball") { p.sfx("tok"); p.say("Mm. Snack.", 2.4); yield [1.2, (k) => { p.nod = Math.sin(k * 9) * 0.1 * (1 - k); }]; p.nod = 0; return; }
      p.sfx("yawn"); p.say(pick(["Mmm... all right. Once.", "Oh, go on then."]), 2);
      yield [1.1, (k) => { p.nod = -0.16 * Math.sin(k * 3.14); p.squash = 0.05 * Math.sin(k * 3.14); }];
      p.sfx("corkpop"); g.fx.burst(p.x + Math.sin(p.a) * 0.95, 1.95, p.z + Math.cos(p.a) * 0.95, 14, { speed: 1.2, up: 1, colors: [0xffffff, 0xbfe9ff], size: 0.03, life: 0.7 });
      yield [1.5, (k) => { p.toss = k; p.nod = Math.sin(k * 3.14) * 0.07; }]; // up it goes, and he hasn't moved
      p.toss = p.nod = 0; p.sfx("tok"); p.squash = -0.05;
      yield [0.25, (k) => { p.squash = -0.05 * (1 - k); }];
      p.say(pick(["Still got it.", "Every time.", "...and back to sleep."]), 2.4); p.clap = 1; yield 1.6;
    },
    settle() { this.toss = this.nod = this.clap = 0; },
    tick(dt) {
      const k = this.toss || 0, tip = 24.2 * om.s, up = om.up + Math.sin(this.phase * 0.12) * 0.03 - (this.nod || 0), q = Math.sin(k * 3.1416) * 1.5;
      this.clap = Math.max(0, (this.clap || 0) - dt * 0.7);
      this.tusk.rotation.x = -up; this.cork.position.set(0.09, 0.93 + Math.sin(up) * tip + q, 0.33 + Math.cos(up) * tip); this.cork.rotation.x = 1.5708 - up + k * 18.85;
      const f = 0.3 + Math.sin(this.phase * 0.16) * 0.06 + (this.clap > 0 ? Math.abs(Math.sin(this.phase * 1.6)) * 0.9 * Math.min(1, this.clap * 2) : 0);
      this.fl.rotation.z = f; this.fr.rotation.z = -f;
    },
  });
  M.dress(otis, om); otis.settle();

  // Earl would like it known that he is not tea.
  const hm = M.earl();
  const earl = add({
    id: "earl", name: "Earl", model: hm, x: -6.75, z: 4.3, a: 1.1, roam: 0.6, speed: 0.13, pitch: 265, h: 0.72, rad: 0.32,
    hello: ["I'm not tea.", "Nobody home.", "Yes, it's a kettle. Move on."],
    *act(p, g) {
      look(p, g.head.x, g.head.z);
      p.say(pick(["Oh good. Company.", "Do not put me on the stove."]), 1.5); yield 1.3;
      p.sfx("lid"); yield [0.16, (k) => { p.hide = k; }];
      yield 0.5;
      p.sfx("kettle");
      yield [1.7, (k, dt) => { // coming to the boil
        p.body.rotation.z = Math.sin(k * 90) * 0.05 * k; p.lift = k > 0.5 ? Math.abs(Math.sin(k * 60)) * 0.05 : 0;
        if (Math.random() < dt * (20 + 90 * k)) { const [x, z] = ahead(p, 0.02, 0.4); g.fx.add({ x, y: 0.5, z, vx: Math.cos(p.a) * rnd(0.3, 0.9), vz: -Math.sin(p.a) * rnd(0.3, 0.9), vy: rnd(0.7, 1.5), g: 0.5, drag: 1.4, s: rnd(0.04, 0.11) * (0.5 + k), life: rnd(0.5, 1.1), c: 0xf4f8ff, floor: false }); }
      }];
      p.body.rotation.z = p.lift = 0; yield 0.7;
      p.sfx("lid"); yield [0.4, (k) => { p.hide = 1 - k; }];
      p.hide = 0; p.say(pick(["...Are you still here?", "I live alone on purpose.", "Tea's off."]), 2.6); yield 2;
    },
    settle() { this.hide = this.lift = 0; },
    tick() {
      const h = this.hide || 0, look2 = Math.sin(this.phase * 0.23) * 0.004;
      this.eye.position.y = 0.43 - h * 0.2; this.eye.visible = h < 0.9; this.lid.position.y = 0.6 - h * 0.15 + (this.lift || 0) + look2; this.lid.rotation.x = -0.1 * (1 - h);
      for (const [c, s] of [[this.cl, 1], [this.cr, -1]]) { c.visible = h < 0.6; c.rotation.set(0, s * 0.35, -s * (0.12 + Math.sin(this.phase * 0.31 + s) * 0.05)); }
    },
  });
  M.dress(earl, hm); earl.settle();

  // The Glims: asleep by day, glowing by night, and shy if you stare
  g.glims = [[-6.9, 0, -3.1, 0.3, 0], [-4.1, 0.88, -6, 0.5, 1], [8.05, 0, 3.4, -1.9, 2]].map(([x, y, z, a, pose], i) => {
    const p = new Pal(g, { id: "glim" + i, model: M.glim(pose), x, z, a, roam: 0, face: false, pitch: 1100, h: 0.5, rad: 0.24, *act() {} });
    p.y = p.y0 = y; p.found = false; p.shy = 0;
    p.poke = function () {
      if (g.night < 0.6) { this.flash = 1; this.say("Zzz. Come back at night.", 2.4); return; }
      this.flash = 1; this.sfx("giggle");
      const first = !this.found; this.found = true;
      const n = g.glims.filter((q) => q.found).length;
      this.say(first ? pick(["You found me!", "Shh. You saw nothing.", "Eep! Hello."]) : "Hee hee.", 2.6, first ? n + " of 3 Glims" : "");
      g.fx.burst(this.x, this.y + 0.3, this.z, 26, { speed: 1, up: 1.1, g: -0.8, colors: [0x9fd8ff, 0xc7a8ff, 0xffffff], size: 0.035, life: 1.2, glow: true });
      if (first && n === 3) g.meet("glims");
    };
    p.tick = function (dt, head) {
      const dx = this.x - head.x, dy = this.y + 0.25 - head.y, dz = this.z - head.z, d = Math.hypot(dx, dy, dz);
      const seen = (dx * g.gaze.x + dy * g.gaze.y + dz * g.gaze.z) / d > 0.985 && d > 2.4 && !this.found && g.night > 0.6;
      if (seen && !this.was) Sound.play("hush", this.mid());
      this.was = seen;
      this.shy += ((seen ? 1 : 0) - this.shy) * Math.min(1, dt * 9);
      const up = 0.32 + 0.68 * Math.min(1, g.night);
      this.mat.uniforms.uGlow.value = (up * (1 - this.shy * 0.8) + (g.night > 0.6 ? Math.sin(this.phase * 0.4) * 0.08 : 0)) * (this.found ? 1.25 : 1);
      this.squash = -this.shy * 0.35 - (g.night < 0.5 ? 0.12 : 0);
      if (d < 3 || this.found) this.ta = Math.atan2(-dx, -dz);
      this.y = this.y0 + (this.found ? Math.abs(Math.sin(this.phase * 0.5)) * 0.08 : 0);
    };
    return p;
  });
  return pals;
}

/* ------------------------------------------------------------- ducklings */
export class Ducks {
  constructor(g) {
    this.g = g; this.trail = [];
    const s = g.shark;
    for (let i = 0; i < 160; i++) this.trail.push([s.x - 0.5 - i * 0.05 * Math.cos(i * 0.02), s.z - 0.2 + Math.sin(i * 0.045) * 0.7 + i * 0.012]);
    this.list = M.DUCKLINGS.map((d, i) => {
      const m = M.duckling(d), mat = voxMat(), mesh = new THREE.Mesh(m.v.mesh({ s: m.s }), mat);
      g.scene.add(mesh);
      const p = this.spot(i);
      const o = { mesh, mat, x: p[0], z: p[1], y: 0, vx: 0, vy: 0, vz: 0, a: 0, k: 1, i, r: 0.24, name: d[0], held: null, air: false, flash: 0 };
      o.mid = () => mesh.position.clone().add(new THREE.Vector3(0, 0.18, 0));
      o.hop = () => { if (o.k >= 1) o.k = 0; if (i % 3 === 0) Sound.play("squeak", o.mid()); };
      o.poke = () => { o.k = 0; o.flash = 1; Sound.play("squeak", o.mid()); g.meet("shark"); };
      return o;
    });
  }
  spot(i) {
    let left = 0.62 + i * 0.36, prev = [this.g.shark.x, this.g.shark.z];
    for (const p of this.trail) { const d = Math.hypot(p[0] - prev[0], p[1] - prev[1]); if (d >= left) { const k = left / (d || 1); return [prev[0] + (p[0] - prev[0]) * k, prev[1] + (p[1] - prev[1]) * k]; } left -= d; prev = p; }
    return prev;
  }
  update(dt) {
    const s = this.g.shark, t0 = this.trail[0];
    if (Math.hypot(s.x - t0[0], s.z - t0[1]) > 0.08) { this.trail.unshift([s.x, s.z]); if (this.trail.length > 220) this.trail.pop(); }
    for (const d of this.list) {
      d.flash = Math.max(0, d.flash - dt * 2.5);
      d.mat.uniforms.uHi.value += ((d.hover ? 0.5 : 0) + d.flash - d.mat.uniforms.uHi.value) * Math.min(1, dt * 14);
      if (d.held) continue;
      if (d.air) {
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.mesh.rotation.x += dt * 5;
        if (d.y <= 0) { d.y = 0; d.air = false; d.k = 0; d.mesh.rotation.x = 0; Sound.play("squeak", d.mid()); }
        d.mesh.position.set(d.x, d.y, d.z);
        continue;
      }
      const [tx, tz] = this.spot(d.i), dx = tx - d.x, dz = tz - d.z, q = Math.hypot(dx, dz), v = Math.min(q * 4, q > 1.2 ? 2.6 : 1.3);
      const go = q > 0.04;
      if (go) { d.x += (dx / q) * v * dt; d.z += (dz / q) * v * dt; const a = Math.atan2(dx, dz); d.a += wrapA(a - d.a) * Math.min(1, dt * 9); d.w = (d.w || 0) + dt * 13; }
      d.k = Math.min(1, d.k + dt * 2.6);
      const hopY = d.k < 1 ? Math.sin(d.k * Math.PI) * 0.26 : 0;
      d.mesh.position.set(d.x, hopY + (go ? Math.abs(Math.sin(d.w)) * 0.03 : 0), d.z);
      d.mesh.rotation.set(0, d.a, go ? Math.sin(d.w) * 0.12 : 0);
    }
  }
}
