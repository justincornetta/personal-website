// Battle mode: the whole town against you. Runs the waves, everything that
// flies through the air, your health, and how it ends.
import * as THREE from "three";
import { U, Vox, LAMP, cubeGeo, voxMat } from "./voxel.js";
import { canvasPlane } from "./fx.js";
import { Gibs, Splats } from "./gore.js";
import { Arsenal, bombBlock } from "./arms.js";
import { Foe, roster, shapes } from "./foes.js";
import { PLACES } from "./world.js";
import { Sound } from "./sound.js";
import { Team, TEAM } from "./team.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The biggest festive lettering that still fits
const fit = (g, text, px, room) => { const set = (n) => (g.font = `700 ${n}px 'Mountains of Christmas', serif`); set(px); set(Math.min(px, (px * room) / g.measureText(text).width)); };
const ducks = (from, n, at) => Array.from({ length: n }, (_, i) => ["duck" + (from + i), at + i * 0.35]);

// Who comes when (seconds into the wave). gap: how often anyone may attack.
export const WAVES = [
  { title: "The Welcoming Committee", night: 0, gap: 1.25, who: [["gnome0", 0], ...ducks(0, 4, 2), ["gnome1", 8], ["sticker", 15]] },
  { title: "Snack Attack", night: 0.4, gap: 1.1, who: [["choccy", 0], ...ducks(4, 4, 3), ["cactus", 6], ["popper", 12], ["gnome2", 15]] },
  { title: "Pond Life", night: 0.6, gap: 1.05, who: [["earl", 0], ["wallop", 5], ["otis", 13]] },
  { title: "Last Call", night: 0.8, gap: 1, who: [["bucket", 0], ["snowman", 2], ["robot", 7], ...ducks(8, 3, 12), ["shark", 16]] },
  { title: "Lights Out", night: 1, gap: 0.95, who: [["glim0", 0], ["glim1", 1], ["glim2", 2], ["ember", 7], ...ducks(11, 4, 13), ["yeti", 17]] },
  { title: "Your Host", night: 1, gap: 0.8, who: [["cornbot", 0.5]] },
];
// Difficulty: their health, how hard they hit, how often they dare, how fast
// they arrive, how you heal (a slow trickle up to `rest`, cocoa for the rest).
export const DIAL = { tough: 1.6, spite: 1.15, pace: 0.75, rush: 0.6, heal: 3, rest: 50, cocoa: 35 };
const GATES = [[-8.6, -3.4], [-1.2, -4.6], [1.6, -4.2], [6.6, -4.4], [7.2, 5.2], [-8.6, 2.2], [-3.2, 7], [4.4, 7.2], [-10.2, 0.4], [0.2, -3], [3.6, 3.6], [-4.4, 4.4], [7.4, 0.2], [-7.2, -1.2], [9.2, 1.4]];
const LINES = ["Clean up on aisle snow!", "You're on the naughty list now.", "That's coming out of your tip!", "We were FRIENDS!", "Somebody get the big one!", "This is a family village!"];
const DIED = ["Silent night.", "Well, that escalated.", "The ducklings send their regards.", "Tell Santa we said hi.", "One star. Would not visit again."];

/* ---------------------------------------------------------------- the short way round */
class Nav {
  constructor(world) {
    Object.assign(this, { c: 0.34, x0: -13.3, z0: -10.7, w: 79, h: 63 });
    const n = this.w * this.h; this.free = new Uint8Array(n); this.d = new Uint16Array(n); this.q = new Uint16Array(n);
    this.scan(world);
  }
  scan(world) { for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.free[i + this.w * j] = world.blocked(this.x0 + (i + 0.5) * this.c, this.z0 + (j + 0.5) * this.c, 0.27) ? 0 : 1; }
  cell(x, z) { return [Math.max(1, Math.min(this.w - 2, Math.floor((x - this.x0) / this.c))), Math.max(1, Math.min(this.h - 2, Math.floor((z - this.z0) / this.c)))]; }
  flood(x, z) {
    const { w, d, q, free } = this, [a, b] = this.cell(x, z); d.fill(65535);
    let n = 0, i = 0;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const c = a + k + w * (b + j); d[c] = Math.abs(j) + Math.abs(k); q[n++] = c; }
    while (i < n) { const c = q[i++], e = d[c] + 1; for (const s of [1, -1, w, -w]) { const m = c + s; if (m < w || m >= free.length - w || !free[m] || d[m] <= e) continue; d[m] = e; q[n++] = m; } }
  }
  twin() { const n = this.d.length; return Object.assign(Object.create(Nav.prototype), this, { d: new Uint16Array(n), q: new Uint16Array(n) }); } // the same town, the way to somebody else
  dir(x, z, fx, fz) {
    const { w, d } = this, [a, b] = this.cell(x, z), here = a + w * b;
    let best = d[here], bx = 0, bz = 0;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { if (!j && !k) continue; const v = d[here + k + w * j]; if (j && k && (d[here + k] === 65535 || d[here + w * j] === 65535)) continue; if (v < best) { best = v; bx = k; bz = j; } }
    if (!bx && !bz) return [fx, fz];
    const tx = this.x0 + (a + bx + 0.5) * this.c - x, tz = this.z0 + (b + bz + 0.5) * this.c - z, q = Math.hypot(tx, tz) || 1;
    return [tx / q, tz / q];
  }
}

/* ---------------------------------------------------------------- everything in the air */
class Shots {
  constructor(b, n = 150) {
    this.b = b; this.n = n; this.list = []; this.geo = b.shapes; this.spare = {}; this.mat = voxMat();
    const geo = cubeGeo(1); this.tint = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); geo.setAttribute("itint", this.tint);
    this.m = new THREE.InstancedMesh(geo, voxMat(true), n); this.m.count = 0; this.m.frustumCulled = false; b.scene.add(this.m);
  }
  fire(o) {
    const b = this.b, q = { t: 0, life: 6, g: 0, s: 0.05, len: 1, c: 0xffffff, dmg: 5, vx: 0, vy: 0, vz: 0, ...o };
    if (o.kind) { const k = (this.spare[o.kind] = this.spare[o.kind] || []); q.mesh = k.pop() || new THREE.Mesh(this.geo[o.kind], this.mat); q.mesh.position.set(q.x, q.y, q.z); q.mesh.rotation.set(0, Math.atan2(q.vx, q.vz), 0); this.b.scene.add(q.mesh); q.size = 0.12; }
    this.list.push(q); b.team.shot(q); return q;
  }
  drop(q) { q.dead = true; if (q.mesh) { this.b.scene.remove(q.mesh); this.spare[q.kind].push(q.mesh); q.mesh = null; } }
  clear() { for (const q of this.list) if (!q.dead) this.drop(q); this.list.length = 0; this.m.count = 0; }
  // It landed, hit a wall, or got shot out of the air
  burst(q, hit) {
    const b = this.b, k = q.kind;
    if (k === "parcel") b.boom(q.x, Math.max(0.25, q.y), q.z, q.R, q.dmg, q.ghost ? q.ghost.pal : q.mine ? b.me : q.by, true);
    else if (k === "bottle") { b.splash(q.x, q.z, q.R, q.dmg, q); Sound.play("shatter", V(q.x, q.y, q.z)); b.fx.burst(q.x, q.y, q.z, 22, { speed: 2.6, up: 1.4, colors: [0x2f8a4a, 0x7fd69a, 0xffe9a8], size: 0.035, life: 0.7 }); b.splats.put(q.x, q.z, 0.5, 0xd8b04a); }
    else if (k === "corn") { b.splash(q.x, q.z, q.R, q.dmg, q); Sound.play("popcorn", V(q.x, q.y, q.z)); b.light(V(q.x, 0.6, q.z), 0.8, 4); for (let i = 0; i < 14; i++) b.gibs.add({ x: q.x, y: q.y + 0.1, z: q.z, vx: rnd(-2.6, 2.6), vy: rnd(1.5, 4), vz: rnd(-2.6, 2.6), s: rnd(0.05, 0.08), c: pick([0xfff3c4, 0xffd43a]), life: 4 }); }
    else if (k === "fire") { b.fx.burst(q.x, q.y, q.z, 16, { speed: 2, up: 0.8, colors: [0xffe07a, 0xffa42e, 0xff5a2e], size: 0.06, life: 0.5, glow: true }); if (q.y < 0.3) b.splats.put(q.x, q.z, 0.3, 0x5a4a44); }
    else if (k === "bubble") { b.splash(q.x, q.z, q.R, q.dmg, q); Sound.play("splat", V(q.x, q.y, q.z)); b.fx.burst(q.x, q.y, q.z, 26, { speed: 2.6, up: 0.8, g: 0.6, drag: 2.4, colors: [0xbfe9ff, 0xffffff, 0x7fd0ff], size: 0.045, life: 0.8, glow: true, floor: false }); }
    else if (q.snow) { b.fx.burst(q.x, q.y, q.z, k === "rock" ? 30 : 14, { speed: 2.4, up: 1.2, size: k === "rock" ? 0.08 : 0.04, life: 0.7 }); Sound.play("splat", V(q.x, q.y, q.z)); if (k === "rock" && !hit) b.splash(q.x, q.z, q.R, q.dmg * 0.7, q); }
    else if (q.milk) { if (q.y < 0.2) b.splats.put(q.x, q.z, rnd(0.08, 0.16), 0x5a3018); }
    else if (k) { b.gibs.add({ x: q.x, y: Math.max(0.1, q.y), z: q.z, vx: -q.vx * 0.15, vy: 1.4, vz: -q.vz * 0.15, s: 0.07, c: k === "star" ? 0x25c7b4 : k === "cork" ? 0xb98a5a : 0x9aa0ab, life: 3 }); if (!hit) Sound.play(k === "cork" ? "tok" : "chip", V(q.x, q.y, q.z)); }
    this.drop(q);
  }
  update(dt) {
    const b = this.b, h = b.own, M = this.m.instanceMatrix.array, C = this.tint.array, A = V(), Z = V(); let n = 0;
    for (const q of this.list) {
      if (q.dead) continue;
      q.t += dt;
      if (q.rest) { q.fuse -= dt; q.mesh.scale.setScalar(1 + 0.12 * Math.abs(Math.sin(q.t * (8 + 14 / (q.fuse + 0.4))))); if ((q.tick = (q.tick || 0) - dt) < 0) { q.tick = 0.09 + q.fuse * 0.18; Sound.play("tick2", V(q.x, q.y, q.z)); } if (q.fuse <= 0) { q.mesh.scale.setScalar(1); this.burst(q); } continue; }
      A.set(q.x, q.y, q.z); q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; Z.set(q.x, q.y, q.z);
      const R = q.size || q.s;
      if (!q.mine && !b.ko && b.arms.stops(A, Z, R * 0.6)) { // off the shield, and back where it came from
        b.arms.clank(Z); b.blocks++;
        if (!q.mesh) { q.dead = true; b.team.tell("q", q.id, A.x, A.y, A.z, 1); if (q.milk) b.fx.burst(Z.x, Z.y, Z.z, 4, { speed: 1.4, colors: [0x5a3018], size: 0.03, life: 0.4 }); continue; }
        q.mine = true; q.vx *= -1.1; q.vz *= -1.1; q.vy = Math.abs(q.vy) * 0.3 + 1.6; q.g = Math.max(q.g, 5); q.x = A.x; q.y = A.y; q.z = A.z; b.team.tell("r", q.id, q.x, q.y, q.z, q.vx, q.vy, q.vz, q.g); continue;
      }
      if (!q.mine && !b.over && !b.ko && Math.hypot(q.x - h.x, q.z - h.z) < 0.2 + R && q.y > 0.1 && q.y < h.y + 0.14) {
        if (q.milk) { b.milk(); Sound.play("splat", Z.clone()); }
        b.team.tell("q", q.id, q.x, q.y, q.z, q.R && q.kind !== "rock" ? 0 : 1);
        if (q.R && q.kind !== "rock") { this.burst(q); continue; }
        b.wound(q.dmg, q.by); if (q.mesh) this.burst(q, true); else q.dead = true; continue;
      }
      if (q.mine && !q.ghost) { const f = b.foes.find((e) => e.live && e.holds(Z, 0.08)); if (f) { f.hit(q.dmg * 2.6, Z.clone(), V(q.vx, 0, q.vz).normalize(), { bite: 2.4, push: 2 }); b.team.tell("q", q.id, q.x, q.y, q.z, 1, 1); this.burst(q, true); continue; } }
      if (q.y < (q.mesh ? 0.1 : 0.03) || q.t > q.life || b.world.solid(q.x, q.y, q.z)) {
        if (q.fuse && q.t < q.life) { q.rest = true; q.y = Math.max(0.16, q.y < 0.1 ? 0.16 : A.y); q.x = A.x; q.z = A.z; q.mesh.position.set(q.x, q.y, q.z); q.mesh.rotation.set(0, q.mesh.rotation.y, 0); b.warn(q.x, q.z, q.R, q.fuse); Sound.play("land", V(q.x, q.y, q.z)); continue; }
        this.burst(q); if (!q.mesh) q.dead = true; continue;
      }
      if (q.trail && Math.random() < dt * 60) b.fx.add({ x: q.x, y: q.y, z: q.z, vx: rnd(-0.3, 0.3), vy: rnd(0, 0.6), vz: rnd(-0.3, 0.3), g: 0, s: rnd(0.04, 0.09), life: 0.35, c: q.trail, glow: true, floor: false });
      if (q.mesh) { q.mesh.position.copy(Z); if (q.spin) { q.mesh.rotation.x += q.spin[0] * dt; q.mesh.rotation.y += q.spin[1] * dt * 0.3; q.mesh.rotation.z += q.spin[2] * dt; } continue; }
      if (n >= this.n) continue;
      const v = Math.hypot(q.vx, q.vy, q.vz) || 1, fx = q.vx / v, fy = q.vy / v, fz = q.vz / v, r = Math.hypot(fx, fz) || 1, rx = fz / r, rz = -fx / r, o = n * 16, s = q.s, l = q.s * q.len;
      M[o] = rx * s; M[o + 1] = 0; M[o + 2] = rz * s; M[o + 3] = 0; M[o + 4] = fy * rz * s; M[o + 5] = (fz * rx - fx * rz) * s; M[o + 6] = -fy * rx * s; M[o + 7] = 0; M[o + 8] = fx * l; M[o + 9] = fy * l; M[o + 10] = fz * l; M[o + 11] = 0; M[o + 12] = q.x; M[o + 13] = q.y; M[o + 14] = q.z; M[o + 15] = 1;
      C[n * 4] = (q.c >> 16) & 255; C[n * 4 + 1] = (q.c >> 8) & 255; C[n * 4 + 2] = q.c & 255; C[n * 4 + 3] = q.glow ? 170 : 0; n++;
    }
    if (this.list.length > 24 || !n) this.list = this.list.filter((q) => !q.dead);
    this.m.count = n; this.m.visible = n > 0; this.m.instanceMatrix.needsUpdate = true; this.tint.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- the fight */
export class Battle {
  constructor({ g, rig, camera, hands, buzz, sticks, hopTo, track, put, lock, breathe, warm, exit, leave, paused }) {
    Object.assign(this, { g, rig, camera, hands, buzz, sticks, hopTo, track, put, lock, breathe, warm, exit, leave, paused });
    this.scene = new THREE.Group(); this.eyes = new THREE.Group(); this.scene.visible = this.eyes.visible = false; g.scene.add(this.scene); camera.add(this.eyes);
    this.world = g.world; this.fx = g.fx; this.own = this.head = g.head; this.gaze = g.gaze; // (head: whoever somebody is after just now)
    Object.assign(this, { on: false, over: null, time: 0, hp: 100, max: 100, last: -9, grace: 0, red: 0, slow: 1, meshed: 0, main: "right", bombs: 3, live: [], heads: [], mugs: [], timers: [], foes: [], blocks: 0, ko: 0, whom: null, acting: false, waves: WAVES.length, supplies: 0, used: new Set(), wave: -1 });
    this.team = new Team(this);
    this.me = { you: true, name: "your own bomb", x: 0, z: 0 };
  }
  // Built a piece at a time while the loading screen is up
  async load(progress) {
    progress(0.02, "Drawing a map of the town");
    this.nav = new Nav(this.world); this.navAt = 0; this.next = {};
    this.gibs = new Gibs(this.scene, this.world, this.head); this.splats = new Splats(this.scene);
    this.gibs.onLand = (p) => { if (Math.random() < p.wet) this.splats.put(p.x, p.z, rnd(0.05, 0.13), p.c > 0xffffff ? p.c & 0xffffff : p.c); };
    await this.breathe();
    progress(0.06, "Sharpening the axes"); this.shapes = shapes(); this.shots = new Shots(this); await this.breathe();
    progress(0.1, "Loading the guns"); this.arms = new Arsenal(this); await this.breathe();
    const bb = bombBlock(); this.bombGeo = bb.v.mesh({ s: bb.s, oy: 5 });
    const mug = new Vox(11, 12, 8); mug.cyl(4, 4, 0, 7, 3.6, 3.6, 0xd8343e).cyl(4, 4, 3, 7, 2.7, 2.7, 0x5a3018).box(8, 2, 3, 9, 2, 4, 0xd8343e).box(9, 3, 3, 9, 4, 4, 0xd8343e).box(8, 5, 3, 9, 5, 4, 0xd8343e).box(1, 4, 1, 6, 4, 6, (x, y, z) => (mug.at(x, y, z) ? undefined : 0x5a3018)).box(2, 8, 3, 3, 9, 4, LAMP + 0xffffff).box(4, 8, 2, 5, 8, 3, LAMP + 0xffffff); this.mugGeo = mug.mesh({ s: 0.034 });
    // warning rings on the ground
    this.rings = Array.from({ length: 10 }, () => { const mk = (a, b, o) => { const q = new THREE.RingGeometry(a, b, 36); q.rotateX(-Math.PI / 2); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: 0xff3b2a, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 8; m.visible = false; this.scene.add(m); return m; }; return { a: mk(0.93, 1, 0.9), b: mk(0, 0.93, 0.28), t: 0 }; });
    this.visor(); this.panels();
    this.light0 = 0; this.lightR = 5; this.lightP = V(0, -50, 0);
    await this.breathe();
    const cast = roster(this.shapes); this.total = cast.length;
    for (const [i, o] of cast.entries()) { progress(0.14 + (0.72 * i) / cast.length, `Making ${o.name} angry`); this.foes.push(new Foe(this, o, i)); await this.breathe(); }
    progress(0.86, "Turning everyone against you");
    const crate = new THREE.Group(); for (const q of [...Object.values(this.shapes), this.bombGeo, this.mugGeo]) crate.add(new THREE.Mesh(q, this.shots.mat)); // things that aren't in the scene yet
    await this.warm(this.scene, this.eyes, crate);
    progress(1, "They're ready for you");
  }

  /* ------------------------------------------------------------ what you see on your eyes and arms */
  visor() {
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), gr = x.createRadialGradient(64, 64, 18, 64, 64, 64);
    gr.addColorStop(0, "rgba(150,0,8,0)"); gr.addColorStop(0.55, "rgba(150,0,8,.28)"); gr.addColorStop(1, "rgba(120,0,6,.95)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const quad = (geo, mat, z, order) => { const m = new THREE.Mesh(geo, mat); m.position.z = z; m.renderOrder = order; m.frustumCulled = false; m.visible = false; this.eyes.add(m); return m; };
    const soft = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0, ...o });
    this.hurtQ = quad(new THREE.PlaneGeometry(1.9, 1.9), soft({ map: new THREE.CanvasTexture(c) }), -0.5, 990);
    this.dirQ = quad(new THREE.RingGeometry(0.15, 0.172, 10, 1, Math.PI / 2 - 0.32, 0.64), soft({ color: 0xff3b2a }), -0.5, 995);
    const s = document.createElement("canvas"); s.width = s.height = 32; const y = s.getContext("2d"); y.fillStyle = "#4a2614";
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const a = Math.atan2(j - 14, i - 16), r = 8 + 2.6 * Math.sin(a * 5) + 1.7 * Math.sin(a * 3 + 1); if (Math.hypot(i - 16, j - 14) < r || (Math.abs(i - 14) < 1.5 && j > 14 && j < 29) || (Math.abs(i - 20) < 1 && j > 14 && j < 25)) y.fillRect(i, j, 1, 1); }
    const mt = new THREE.CanvasTexture(s); mt.magFilter = THREE.NearestFilter; mt.colorSpace = THREE.SRGBColorSpace;
    this.milks = Array.from({ length: 5 }, () => Object.assign(quad(new THREE.PlaneGeometry(0.17, 0.17), soft({ map: mt }), -0.46, 985), { t: 0 }));
  }
  milk() { const m = this.milks.reduce((a, q) => (q.t < a.t ? q : a)); m.t = 3.4; m.position.set(rnd(-0.26, 0.26), rnd(-0.16, 0.2), -0.46); m.rotation.z = rnd(-0.4, 0.4); m.scale.setScalar(rnd(0.7, 1.4)); }
  panels() {
    this.wrist = canvasPlane(512, 288, 0.00042); this.wrist.m.rotation.y = Math.PI; this.wrist.m.position.set(0, 0.112, -0.006); this.wrist.m.renderOrder = 12; this.arms.shield.add(this.wrist.m);
    this.sign = canvasPlane(1200, 340, 0.0034); this.sign.m.renderOrder = 30; this.sign.m.visible = false; this.sign.m.material.depthTest = false; this.scene.add(this.sign.m); this.signT = 0;
    this.menu = [["again", 560, 170, 0.0021], ["peace", 560, 170, 0.0021], ["score", 900, 560, 0.0021]].map(([id, w, h, s]) => { const p = canvasPlane(w, h, s); p.id = id; p.m.renderOrder = 32; p.m.material.depthTest = false; p.m.visible = false; this.scene.add(p.m); return p; });
    this.hudDirty = true;
  }
  hud() { this.hudDirty = true; }
  later(secs, fn) { this.timers.push({ t: secs, fn }); }
  drawHud() {
    this.hudDirty = false;
    const { g, c, tex } = this.wrist, hp = Math.max(0, Math.ceil(this.hp)), col = hp > 55 ? "#5fd35a" : hp > 28 ? "#f5c542" : "#ff4a3a";
    this.page({ hp, max: this.max, col, left: this.left, mate: this.mate(), bombs: this.bombs, gun: this.arms.cur.name, i: this.arms.i, ammo: this.arms.cur.melee ? "" : this.arms.load > 0 ? "..." : `${this.arms.cur.ammo}/${this.arms.cur.mag}` });
    const mate = this.mate(), key = [hp, this.left, this.bombs, this.arms.i, mate].join(); // only repaint the shield when something on it changed
    if (key === this.shownHud) return;
    this.shownHud = key;
    g.fillStyle = "#101319"; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = "#f5c542"; g.lineWidth = 8; g.strokeRect(4, 4, c.width - 8, c.height - 8);
    g.textBaseline = "middle"; g.textAlign = "left"; g.font = "44px Monocraft, monospace"; g.fillStyle = "#fff"; g.fillText("HP", 30, 56); g.textAlign = "right"; g.fillText(String(hp), 484, 56);
    g.fillStyle = "#3a1216"; g.fillRect(112, 34, 270, 44); g.fillStyle = col; g.fillRect(112, 34, (270 * hp) / this.max, 44);
    g.textAlign = "left"; g.font = "36px Monocraft, monospace"; const rows = [...(mate ? [["Friend", mate, /^\d/.test(mate) ? "#9dff7a" : "#ff4a3a"]] : []), ["Town left", String(this.left), "#ff8a7a"], ["Bombs", String(this.bombs), "#f5c542"]];
    rows.forEach(([a, b, k], i) => { const y = mate ? 116 + i * 50 : 140 + i * 68; g.textAlign = "left"; g.fillStyle = "#ffe7c2"; g.fillText(a, 30, y); g.textAlign = "right"; g.fillStyle = k; g.fillText(b, 484, y); });
    g.textAlign = "center"; g.fillStyle = "#9fb0cc"; g.font = "24px Monocraft, monospace"; g.fillText(this.arms.cur.name, 256, 258);
    tex.needsUpdate = true;
  }
  mate() { const q = this.team.list.find((e) => e.heard); return !q ? "" : q.ko === 1 ? "DOWN" : q.ko ? "OUT" : q.idle ? "paused" : String(q.hp); }
  announce(title, sub = "", secs = 3.4, col = "#fff", stay = false) { // stay: only the words change
    const { g, c, tex, m } = this.sign; g.clearRect(0, 0, c.width, c.height); g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "#000"; g.shadowBlur = 18; g.lineWidth = 14; g.strokeStyle = "#1a0508"; fit(g, title, 132, 1130); g.strokeText(title, 600, 120); g.fillStyle = col; g.fillText(title, 600, 120);
    if (sub) { g.lineWidth = 10; g.font = "46px Monocraft, monospace"; g.strokeText(sub, 600, 250); g.fillStyle = "#ffe07a"; g.fillText(sub, 600, 250); }
    g.shadowBlur = 0; tex.needsUpdate = true;
    const { own, g: { gaze } } = this, f = Math.hypot(gaze.x, gaze.z) || 1, x = m.position.x - own.x, z = m.position.z - own.z;
    if (!stay || !m.visible || (x * gaze.x + z * gaze.z) / (f * (Math.hypot(x, z) || 1)) < 0.6) { m.position.set(own.x + (gaze.x / f) * 5.4, own.y + 1.15, own.z + (gaze.z / f) * 5.4); m.lookAt(own.x, own.y + 0.5, own.z); }
    m.visible = true; this.signT = secs;
  }
  speak(f, text, secs = 1.5 + text.length * 0.045) { if (this.team.follows || (this.time < (this.hush || 0) && !f.boss)) return; this.hush = this.time + 1.6; this.team.tell("v", f.n, text, secs); this.voice(f, text, secs); }
  voice(f, text, secs) { const a = this.acting; this.acting = false; this.g.bubbles.say(f, text, secs); Sound.talk(f.pitch * 0.72, Math.min(9, 2 + ((text.length / 5) | 0)), f.mid().clone()); this.acting = a; }

  /* ------------------------------------------------------------ start and stop */
  // how: "again" for another go, "follow" when a friend has started one
  start(vr, how) {
    this.vr = vr; this.team.begin(how); this.clean(); this.scene.visible = this.eyes.visible = true; this.put(PLACES.spawn[0], PLACES.spawn[1] - 1.4);
    Object.assign(this, { on: true, over: null, time: 0, hp: this.max, last: -9, grace: 0, red: 0, slow: 1, bombs: 3, wave: -1, waveT: 0, rest: 2.6, queue: [], left: this.total, kills: 0, heads0: 0, blocks: 0, took: 0, killer: null, hush: 0, next: {}, hopAt: 0, used: new Set(), timers: [], ko: 0, supplies: 0, waited: 0, asked: false });
    this.g.snowman.visible = true; this.g.party = 0;
    this.g.dusk(0); this.arms.reset(); this.arms.show(true); this.nav.scan(this.world); this.nav.flood(this.head.x, this.head.z);
    this.announce("Something's wrong...", "The whole town is staring at you.", 3.2, "#ff6b5a"); Sound.tune("carol"); Sound.play("bell3", V(2.7, 2.1, -5.2)); this.hud(); this.brief = false;
    if (vr && !this.told) this.briefing();
  }
  restart() { this.start(this.vr, "follow"); this.hopTo({ x: this.own.x, z: this.own.z }); } // your friend went again, and you come along (hopTo closes your eyes for a moment)
  clean() {
    for (const f of this.foes) { f.out = true; f.dead = false; f.max = f.hp0 * (f.kind === "duck" || f.kind === "popper" ? 1 : DIAL.tough); f.root.visible = false; this.g.bubbles.clear(f); }
    this.gibs.clear(); this.splats.clear(); this.shots.clear();
    for (const q of this.live) this.scene.remove(q.mesh); this.live = [];
    for (const q of this.heads) { this.scene.remove(q.mesh); q.mesh.geometry.dispose(); } this.heads = [];
    for (const q of this.mugs) this.scene.remove(q.mesh); this.mugs = [];
    for (const r of this.rings) { r.t = 0; r.a.visible = r.b.visible = false; }
    for (const p of this.menu) p.m.visible = false; for (const m of this.milks) { m.t = 0; m.visible = false; }
    this.hurtQ.visible = this.dirQ.visible = this.sign.m.visible = false; this.g.marker.visible = false;
    for (const h of this.hands) { h.bomb = null; h.hop = false; }
  }
  stop() { this.on = false; this.team.end(); this.over = null; this.clean(); this.arms.show(false); this.scene.visible = this.eyes.visible = false; this.exit(); }

  /* ------------------------------------------------------------ waves */
  director(dt) {
    if (this.over || this.brief) return;
    const alive = this.foes.filter((f) => !f.out && !f.dead).length;
    if (this.rest > 0) { this.wait(dt); this.rest -= dt; if (this.rest <= 0) this.begin(this.wave + 1); return; }
    this.waveT += dt;
    for (const f of this.foes) if (f.live && !f.home && this.team.standing.length) { // anyone who loses you for too long digs down and comes up closer
      f.lost = this.as(f.who, () => f.sees()) ? 0 : (f.lost || 0) + dt;
      if (f.lost > 11) { f.lost = 0; const [x, z] = this.gate(f); f.x = x; f.z = z; f.y = f.fly ? 1 : 0; f.up = 0; f.calm(); Sound.play("rise", V(x, 0.1, z)); }
    }
    if (this.queue.length && (this.queue[0][1] <= this.waveT || alive === 0)) { const [id] = this.queue.shift(); this.enter(this.foes.find((q) => q.id === id)); }
    if (!this.queue.length && alive <= (this.wave < WAVES.length - 2 && this.waveT > 34 ? 1 : 0) && this.wave < WAVES.length - 1) { this.rest = 5; this.supply(); }
  }
  // Before the first wave: is a friend on the way?
  wait(dt) {
    const { together } = this.g; if (this.wave >= 0 || !together) return;
    this.waited += dt;
    if (this.team.company) { if (this.waited > 0 && this.asked) { this.asked = false; this.rest = Math.min(this.rest, 3.2); } return; }
    const n = together.near("survival"); // 2: already on the way in, 1: could come
    if (!this.asked && this.waited < 1) { this.asked = n > 0; if (n) { this.rest = 14; this.later(3.3, () => !this.over && this.wave < 0 && !this.team.company && this.announce("Waiting for your friend", "They can join you now, or later.", 5, "#ffe07a")); } }
    if (this.asked && n === 2 && this.waited < 45) this.rest = Math.max(this.rest, 1);
    if (this.asked && !n) { this.asked = false; this.rest = Math.min(this.rest, 2); }
  }
  enter(f) {
    if (this.used.has(f)) return;
    this.used.add(f); const small = f.kind === "duck" || f.kind === "popper"; f.max = f.hp0 * (small ? 1 : DIAL.tough) * (this.team.company ? (small ? TEAM.small : TEAM.tough) : 1);
    const p = f.home || this.gate(f); f.spawn(p[0], p[1]);
    if (f.home) { f.up = 0.98; this.g.snowman.visible = false; }
    if (f.lines.length) this.later(0.9, () => f.live && f.say(pick(f.lines)));
  }
  begin(n) {
    this.waveT = 0; this.herald(n); this.line(n);
  }
  line(n) { this.queue = WAVES[n].who.map(([id, t]) => [id, t * DIAL.rush]).filter(([id]) => !this.used.has(this.foes.find((q) => q.id === id))).sort((a, b) => a[1] - b[1]); }
  resume() { // you have the lead now
    this.queue = []; if (this.wave >= 0) this.line(this.wave);
    if (this.left <= 0 && this.wave >= 0) this.later(1, () => !this.over && !this.team.follows && this.win());
  }
  herald(n) {
    const w = WAVES[n]; this.wave = n; this.gap = w.gap; this.g.nightGoal = w.night;
    this.announce(w.title, n === WAVES.length - 1 ? "Cornbot has had enough" : `Wave ${n + 1} of ${WAVES.length}`); Sound.play("wave"); if (n === WAVES.length - 1) Sound.tune("carol2");
  }
  gate(f) {
    const who = this.team.someone(), h = this.team.headOf(who), gaze = who ? who.f.gaze : this.g.gaze, near = (x, z) => this.team.heads.some((q) => Math.hypot(x - q.x, z - q.z) < 4.2), ok = GATES.filter(([x, z]) => !this.world.blocked(x, z, 0.34)).map(([x, z]) => { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz) || 1; return { x, z, s: -Math.abs(d - 7.5) + 2.4 * ((dx * gaze.x + dz * gaze.z) / d) + rnd(0, 3.4) - (near(x, z) ? 20 : 0) - this.foes.filter((q) => !q.out && Math.hypot(q.x - x, q.z - z) < 1).length * 4 + (f.pond && x < -3 && z > 2 ? 3.5 : 0) }; }).sort((a, b) => b.s - a.s)[0];
    return ok ? [ok.x + (f.kind === "duck" ? rnd(-0.3, 0.3) : 0), ok.z] : [0, -3];
  }
  spot(min, max) { for (let i = 0; i < 30; i++) { const a = rnd(0, 6.283), r = rnd(min, max), x = this.head.x + Math.cos(a) * r, z = this.head.z + Math.sin(a) * r, [c, d] = this.nav.cell(x, z); if (!this.world.blocked(x, z, 0.3) && this.nav.d[c + this.nav.w * d] < 65535) return [x, z]; } return [0, 0.5]; }
  supply() { // between waves: cocoa, and more bombs
    const all = [null, ...this.team.list.filter((q) => q.nav)];
    for (let i = 0; i < (all.length > 1 ? TEAM.mugs : 2); i++) { const [x, z] = this.as(all[i % all.length], () => this.spot(2, 4.5)); this.mug(x, z); }
    this.supplies++; this.bonus();
  }
  bonus() { this.bombs = Math.min(6, this.bombs + 2); this.hud(); this.announce("Breathe.", "Cocoa heals you. +2 bombs.", 3.2, "#9dff7a"); Sound.play("found"); this.team.wave(); }
  mug(x, z, id = `${this.team.me}:${++this.team.n}`) { const m = new THREE.Mesh(this.mugGeo, voxMat()); m.position.set(x, 0, z); this.scene.add(m); this.mugs.push({ mesh: m, id, x, z, t: 0 }); }
  may(kind) { const k = { peck: 0.6, melee: 0.75, shot: 1 }[kind]; const { team, whom } = this, key = kind + (whom ? whom.id : ""); if (this.over || !team.standing.includes(whom) || this.time < (this.next[key] || 0)) return false; this.next[key] = this.time + this.gap * k * rnd(0.85, 1.25) * DIAL.pace * (team.company ? TEAM.pace * (team.standing.length < 2 ? TEAM.rage : 1) : 1); return true; } // (everyone gets their own share)
  // Let somebody think about this player for a moment (null is you)
  as(q, fn) {
    if (!q) return fn();
    const { head, gaze, nav, whom } = this; this.head = q.f.head; this.gaze = q.f.gaze; this.nav = q.nav || nav; this.whom = q;
    try { return fn(); } finally { Object.assign(this, { head, gaze, nav, whom }); }
  }

  /* ------------------------------------------------------------ hurting and being hurt */
  // One of them got whoever they're after. If that's not you, that player's own game sees to it
  hurt(n, from, melee, lunge) { if (this.whom) { this.team.tell("o", this.whom.id, n, from.n, melee ? 1 : 0, lunge ? 1 : 0); return false; } return this.wound(n, from, melee); }
  wound(n, from, melee) { const a = this.acting; this.acting = false; try { return this.ouch(n, from, melee); } finally { this.acting = a; } }
  ouch(n, from, melee) {
    if (this.over || !this.on || this.ko || this.brief) return false;
    if (melee && from && !from.you && this.arms.faces(from)) { this.arms.clank(this.arms.sp); this.blocks++; return true; }
    if (this.time < this.grace) return false;
    if (from && !from.you) { n *= DIAL.spite; n = Math.max(n, Math.min(TEAM.most, n * this.team.spite)); }
    this.hp -= n; this.took += n; this.last = this.time; this.grace = this.time + (n > 8 ? 0.35 : 0.06); this.red = Math.min(1, this.red + 0.22 + n / 45);
    if (from) { this.dirT = 0.9; this.dirA = Math.atan2(from.x - this.own.x, from.z - this.own.z); }
    Sound.play(n > 5 ? "hurt" : "ouch"); this.shake(Math.min(1, 0.4 + n / 25), 60 + n * 5); this.shake(Math.min(1, 0.4 + n / 25), 60 + n * 5, true); this.hud();
    if (this.hp <= 0 && !this.team.fall(from)) this.lose(from);
    return false;
  }
  scald(f, R, dmg) { this.team.tell("a", f.n, R, dmg); if (Math.hypot(f.x - this.own.x, f.z - this.own.z) < R) this.wound(dmg, f); }
  slam(x, z, R, dmg, by) { this.team.tell("l", x, z, R, dmg, by.n); const a = this.acting; this.acting = false; this.thump(x, z, R, dmg, by); this.acting = a; }
  thump(x, z, R, dmg, by) {
    Sound.play("blast", V(x, 0.3, z)); this.fx.burst(x, 0.1, z, 50, { speed: 4.6, up: 1.6, size: 0.08, life: 0.7, drag: 2 }); this.splats.put(x, z, R * 0.5, 0x9fb0cc);
    const d = Math.hypot(this.own.x - x, this.own.z - z); this.shake(Math.max(0, 1 - d / 9), 160); this.shake(Math.max(0, 1 - d / 9), 160, true); if (d < R) this.wound(dmg, by);
  }
  splash(x, z, R, dmg, q) { const d = Math.hypot(this.own.x - x, this.own.z - z); if (q.mine) { if (!this.team.follows) for (const f of this.foes) if (f.live && Math.hypot(f.x - x, f.z - z) < R + f.rad) f.hit(dmg * 2.5, f.mid().clone(), V(f.x - x, 0, f.z - z).normalize(), { bite: 2, by: q.ghost && q.ghost.id }); } else if (d < R) this.wound(dmg * (1 - (d / R) * 0.45), q.by); }
  boom(x, y, z, R, dmg, by, you) {
    const p = V(x, y, z), d0 = Math.hypot(this.own.x - x, this.own.z - z); Sound.play("blast", p); this.light(V(x, y + 0.5, z), 3.2, R * 3.4);
    this.fx.burst(x, y, z, 34, { speed: R * 1.9, up: 1.2, colors: [0xfff3c4, 0xffd23f, 0xffa42e, 0xff5a2e], size: 0.2, life: 0.42, g: 0, drag: 3.4, glow: true, floor: false });
    this.fx.burst(x, y + 0.2, z, 26, { speed: R * 0.9, up: 1.3, colors: [0x4a4d55, 0x6d7078, 0x8d96a3], size: 0.24, life: 1.5, g: 0.5, drag: 2.2, floor: false });
    for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), q = rnd(1.5, 5.5); this.gibs.add({ x, y: y + 0.1, z, vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: rnd(2, 6.5), s: rnd(0.05, 0.12), c: pick([0xf4f8ff, 0xdcecff, 0x5a3a22, 0x7a4a24]), life: rnd(4, 8) }); }
    this.splats.put(x, z, R * 0.52, 0x3d4048, 0.12); const k0 = Math.max(0, 1 - d0 / 14); this.shake(k0, 220); this.shake(k0, 220, true);
    for (const f of this.foes) { if (f.out || f.gone || f === by || (this.team.follows && !f.dead)) continue; const m = f.mid(), d = Math.max(0, Math.hypot(m.x - x, m.y - y, m.z - z) - f.rad * 0.6); if (d < R) { const k = 1 - 0.7 * (d / R) ** 2, dir = V(m.x - x, 0.3, m.z - z).normalize(); f.hit(dmg * k * (by && by.you ? 1 : 1.5), m.clone().addScaledVector(dir, -f.rad * 0.7), dir, { blast: true, bite: 3.4, push: 5 * k, by: by && by.id }); } }
    for (const q of this.live) if (q.mesh.visible && !q.held && !q.ghost && Math.hypot(q.x - x, q.y - y, q.z - z) < R) q.t = Math.min(q.t, 0.12);
    if (you && d0 < R) { const w = this.world.ray(p, V(this.own.x - x, this.own.y - 0.3 - y, this.own.z - z).normalize(), d0) < d0 - 0.2 ? 0.25 : 1, mine = by && by.you && Object.assign(by, { x, z }); this.wound(dmg * (1 - 0.65 * (d0 / R)) * w * (by && by.you ? 0.24 : 1), mine || by); }
  }
  killed(f, how) {
    this.left--; this.kills++; if (!f.hitBy) { this.team.mine++; if (how === "head") this.heads0++; }
    this.hud(); Sound.play("found2");
    if (f.boss) { this.slow = 0.25; this.slowT = 1.5; }
    else if (how === "blast" && f.h > 0.6 && !this.team.company) { this.slow = 0.45; this.slowT = 0.22; }
    if (this.team.follows) return; // the lead does the rest
    if (Math.random() < 0.3) { const o = this.foes.find((q) => q.live && q !== f && q.kind !== "duck"); if (o) this.later(0.5, () => o.live && o.say(pick(LINES))); }
    if (f.kind !== "duck" && this.hp < 60 && !this.mugs.length && Math.random() < 0.4) this.mug(f.x, f.z);
    if (this.left <= 0) this.later(1.6, () => !this.over && !this.team.follows && this.win());
  }
  loose(geo, x, y, z, a, d, r, f) {
    if (this.heads.length > 7) { const q = this.heads.shift(); this.scene.remove(q.mesh); q.mesh.geometry.dispose(); }
    const m = new THREE.Mesh(geo, voxMat()); this.scene.add(m);
    this.heads.push({ mesh: m, x, y, z, r, vx: d.x * rnd(1.2, 2.6) + rnd(-0.8, 0.8), vy: rnd(3, 4.6), vz: d.z * rnd(1.2, 2.6) + rnd(-0.8, 0.8), a, w: V(rnd(-9, 9), rnd(-3, 3), rnd(-9, 9)), t: 0, gore: f.gore, pool: f.pool, wet: f.wet !== false, n: 0 }); m.rotation.y = a;
  }
  stepHeads(dt) {
    for (const q of this.heads) {
      q.t += dt; if (q.still) continue;
      q.vy -= 9.8 * dt; const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt; if (this.world.solid(nx, q.y, nz)) { q.vx *= -0.5; q.vz *= -0.5; } else { q.x = nx; q.z = nz; } q.y += q.vy * dt;
      if (q.wet && q.y > q.r + 0.05 && Math.random() < dt * 40) this.fx.add({ x: q.x, y: q.y, z: q.z, vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), vy: rnd(-0.4, 0.8), g: -8, s: 0.035, life: 0.6, c: pick(q.gore) });
      if (q.y < q.r) { q.y = q.r; if (q.vy < -1) { q.vy *= -0.42; q.n++; Sound.play("land", V(q.x, q.y, q.z)); if (q.wet) this.splats.put(q.x, q.z, rnd(0.14, 0.26), q.pool); } else q.vy = 0; q.vx *= 0.72; q.vz *= 0.72; q.w.multiplyScalar(0.62); if (q.w.length() < 0.25 && q.vy === 0) q.still = true; }
      const s = q.w.length(); if (s > 0.01) q.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(q.w.clone().divideScalar(s), s * dt)); q.mesh.position.set(q.x, q.y, q.z);
    }
  }

  /* ------------------------------------------------------------ shooting */
  look(o, d) {
    let t = Math.min(this.world.ray(o, d, 24), d.y < -0.001 ? -o.y / d.y : 99);
    for (const f of this.foes) { const h = f.strike(o, d, t); if (h && h.t < t) t = h.t; }
    if (t > 23.5) return null;
    return { t, p: V(o.x + d.x * (t - 0.02), o.y + d.y * (t - 0.02), o.z + d.z * (t - 0.02)) };
  }
  trace(o, d, w, muzzle) {
    const wall = this.world.ray(o, d, 34), floor = d.y < -0.001 ? -o.y / d.y : 99; let t = Math.min(wall, floor, 34), f = null, hit = null, q = null;
    for (const e of this.foes) { const h = e.strike(o, d, t); if (h && h.t < t) { t = h.t; f = e; hit = h; } }
    for (const e of [...this.shots.list, ...this.live]) { if (e.dead || e.held || !e.mesh || !e.mesh.visible) continue; const x = e.x - o.x, y = e.y - o.y, z = e.z - o.z, k = x * d.x + y * d.y + z * d.z; if (k > 0 && k < t && x * x + y * y + z * z - k * k < 0.034) { t = k; q = e; f = null; } }
    const sm = this.g.snowman; // he was only standing there
    if (sm.visible) { const x = sm.position.x - o.x, z = sm.position.z - o.z, k = (x * d.x + z * d.z) / (d.x * d.x + d.z * d.z || 1), y = o.y + d.y * k; if (k > 0 && k < t && y > 0 && y < 1.6 && Math.hypot(o.x + d.x * k - sm.position.x, o.z + d.z * k - sm.position.z) < 0.36) { if (this.team.follows) { this.team.tell("sn"); this.struck = V(sm.position.x, y, sm.position.z); this.streak(muzzle, this.struck, w); return true; } const e = this.rouse(), h = e.strike(o, d, 34); if (h) { t = h.t; f = e; hit = h; q = null; } } }
    const p = (this.struck = V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t));
    this.streak(muzzle, p, w);
    if (q) { if (q.bomb) { if (q.ghost) this.team.tell("bz", q.id); else q.t = 0; } else { q.mine = true; this.team.tell("q", q.id, q.x, q.y, q.z, 0, 1); this.shots.burst(q); } this.fx.burst(p.x, p.y, p.z, 6, { speed: 1.6, colors: [0xffe07a], size: 0.03, life: 0.3, glow: true }); return true; }
    if (f) { const far = Math.max(0.55, Math.min(1, 1.25 - t / (w.pellets ? 14 : 40))), dmg = w.dmg * far * (hit.head ? 1.9 : 1); f.hit(dmg, p, d, { cube: hit, head: hit.head, bite: w.bite, push: w.push * 0.5, few: !!w.pellets || w.auto, close: w.pellets && t < 2.6 }); Sound.play(hit.head ? "crack" : "thud", p); if (hit.head) this.fx.burst(p.x, p.y, p.z, 5, { speed: 1.5, up: 1.5, colors: [0xfff3c4], size: 0.03, life: 0.3, glow: true }); return true; }
    if (t >= 33.9) return false;
    if (t === floor) { this.fx.burst(p.x, 0.03, p.z, w.pellets ? 4 : 8, { speed: 0.9, up: 1.6, size: 0.035, life: 0.5 }); if (Math.random() < 0.6) Sound.play("snowhit", p); } else this.chip(p, d);
    return false;
  }
  rouse() { const e = this.foes.find((q) => q.home); this.enter(e); if (!e.dead) { e.y = 0; e.place(); } return e; }
  chip(p, d, hard) { // knock splinters off the scenery, in its own colours
    const c = this.world.colour(p.x + d.x * 0.06, p.y + d.y * 0.06, p.z + d.z * 0.06) || 0x8d96a3;
    for (let i = 0; i < (hard ? 9 : 4); i++) this.gibs.add({ x: p.x - d.x * 0.08, y: p.y, z: p.z - d.z * 0.08, vx: -d.x * rnd(0.5, 2) + rnd(-1, 1), vy: rnd(0.5, 2.4), vz: -d.z * rnd(0.5, 2) + rnd(-1, 1), s: rnd(0.02, hard ? 0.07 : 0.04), c: c & 0xffffff, life: 4 });
    Sound.play("chip", p); if (!hard && Math.random() < 0.25) Sound.play("ping", p);
  }
  dig(o, d, max) { const t = this.world.ray(o, d, max); if (t < max) { this.chip(V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t), d, true); this.shake(0.8, 60); } }
  near(o, d, reach, cos) { let best = null, bd = reach; for (const f of this.foes) { if (!f.live) continue; const m = f.mid(), x = m.x - o.x, y = m.y - o.y, z = m.z - o.z, L = Math.hypot(x, z), k = L - f.rad; if (k < bd && (x * d.x + z * d.z) / ((L || 1) * (Math.hypot(d.x, d.z) || 1)) > cos && Math.abs(y) < 1.9) { bd = k; best = f; } } return best; }
  streak(a, b, w) { const L = a.distanceTo(b); if (L < 1 || (w.pellets && Math.random() < 0.5)) return; const d = b.clone().sub(a).divideScalar(L); for (let i = 0; i < 4; i++) { const k = rnd(0.1, 0.95) * L; this.fx.add({ x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k, vx: d.x * 14, vy: d.y * 14, vz: d.z * 14, g: 0, drag: 0, s: 0.014, life: 0.06, c: 0xffe9a0, glow: true, floor: false }); } }
  light(p, k, r) { this.light0 = Math.max(this.light0, k); this.lightP.copy(p); this.lightR = r; }
  shake(power, ms, off) { const h = this.hand(off); if (h && power > 0.03) this.buzz(h, Math.min(1, power), ms); }

  /* ------------------------------------------------------------ bombs */
  newBomb(x, y, z) { const mesh = new THREE.Mesh(this.bombGeo, voxMat()); mesh.position.set(x, y, z); this.scene.add(mesh); const q = { mesh, x, y, z, vx: 0, vy: 0, vz: 0, t: 2.5, fuse: 0, bomb: true, held: null, w: V(rnd(-6, 6), rnd(-4, 4), rnd(-6, 6)) }; this.live.push(q); return q; }
  dropBomb() { for (const h of this.hands) if (h.bomb) { h.bomb.held = null; h.bomb.gone = true; this.scene.remove(h.bomb.mesh); h.bomb = null; this.bombs++; } }
  toss(q, v) { if (!q.ghost) { q.id = ++this.team.n; this.team.tell("bt", q.id, q.x, q.y, q.z, v.x, v.y, v.z); } q.held = null; q.vx = v.x; q.vy = v.y; q.vz = v.z; q.t = 2.3; Sound.play("fuse2", V(q.x, q.y, q.z)); Sound.play("throw", V(q.x, q.y, q.z)); }
  stepBombs(dt) {
    for (const q of this.live) {
      if (q.held) continue;
      q.t -= dt; const bl = Math.sin(q.t * q.t * 9 + q.t * 14) > 0.2 ? 1 : 0; q.mesh.material.uniforms.uHi.value = bl * (q.t < 1.2 ? 1.3 : 0.6);
      if (Math.random() < dt * 50) this.fx.add({ x: q.x, y: q.y + 0.14, z: q.z, vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), vy: rnd(0.5, 1.4), g: -2, s: 0.025, life: 0.4, c: 0xffe07a, glow: true });
      if (q.t <= (q.ghost ? -0.8 : 0)) { // (somebody else's goes off when they say so)
        if (q.ghost) this.scene.remove(q.mesh); else this.team.tell("bx", q.id, q.x, Math.max(0.25, q.y), q.z);
        q.gone = true; this.scene.remove(q.mesh); q.mesh.visible = false; this.boom(q.x, Math.max(0.25, q.y), q.z, 3, 125, q.ghost ? q.ghost.pal : this.me, true); continue;
      }
      q.vy -= 9.8 * dt; const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt; if (this.world.solid(nx, q.y, nz)) { q.vx *= -0.45; q.vz *= -0.45; Sound.play("land", V(q.x, q.y, q.z)); } else { q.x = nx; q.z = nz; } q.y += q.vy * dt;
      if (q.y < 0.08) { q.y = 0.08; if (q.vy < -1.2) { q.vy *= -0.36; Sound.play("land", V(q.x, q.y, q.z)); } else q.vy = 0; q.vx *= 0.6; q.vz *= 0.6; q.w.multiplyScalar(0.4); }
      q.mesh.position.set(q.x, q.y, q.z); q.mesh.rotation.x += q.w.x * dt; q.mesh.rotation.y += q.w.y * dt; q.mesh.rotation.z += q.w.z * dt;
    }
    this.live = this.live.filter((q) => !q.gone);
  }

  /* ------------------------------------------------------------ your hands */
  hand(off) { const want = off ? (this.main === "right" ? "left" : "right") : this.main; return this.hands.find((h) => h.src && h.src.handedness === want); }
  press(h, what, down) { // from the controllers
    if (this.over) { if (what === "trigger" && down) this.choose(h.o, h.d); return; }
    if (this.brief) { if (what === "trigger" && down) this.ready(); return; }
    if (h === this.hand()) { if (what === "trigger") this.arms.down = down; else if (down) this.arms.reload(); return; }
    if (this.ko) return;
    if (what === "grip") {
      if (down && !h.bomb) { if (this.bombs > 0) { this.bombs--; h.bomb = this.newBomb(h.p.x, h.p.y, h.p.z); h.bomb.held = h; Sound.play("cock", h.p.clone()); this.buzz(h, 0.6, 50); this.hud(); } else Sound.play("dry", h.p.clone()); }
      else if (!down && h.bomb) { const a = h.hist[0], b = h.hist[h.hist.length - 1], v = V(); if (a && b && b.t > a.t) v.copy(b.p).sub(a.p).divideScalar(b.t - a.t).multiplyScalar(1.75); if (v.length() > 14) v.setLength(14); if (v.length() > 1.5) v.y += 0.8; this.toss(h.bomb, v); h.bomb = null; }
    } else h.hop = down ? true : this.hop(h);
  }
  hop(h) { if (this.ko === 1) return (h.hop = h.goal = null); const p = h.goal; this.g.marker.visible = false; h.goal = null; if (h.hop && p && this.time > this.hopAt) { this.hopAt = this.time + 1; this.hopTo(p); } else if (h.hop && !p && h.src && h.src.hand) this.arms.pickGun(this.arms.i + 1); return false; }
  buttons(h) { // A and B change weapon; Y (or B on the other hand) swaps hands
    const b = h.src.gamepad ? h.src.gamepad.buttons : [], now = [4, 5].map((i) => !!(b[i] && b[i].pressed)), was = h.btn || [false, false]; h.btn = now;
    if (h === this.hand()) { if (now[0] && !was[0]) this.arms.pickGun(this.arms.i + 1); if (now[1] && !was[1]) this.arms.pickGun(this.arms.i - 1); }
    else if (now[1] && !was[1] && !h.bomb) { this.main = this.main === "right" ? "left" : "right"; this.arms.down = false; Sound.play("cock"); }
  }
  vrHands(dt) {
    this.track();
    for (const h of this.hands) {
      if (!h.src) continue;
      h.beam.visible = !!this.over; h.dot.visible = false; if (this.over) h.beam.scale.set(0.004, 0.004, 3);
      this.sticks(h, dt, this.ko === 1 ? 1e-6 : 2.6); if (!this.over) this.buttons(h);
      if (h.bomb) { const p = h.p.clone().addScaledVector(h.d, 0.05); h.bomb.x = p.x; h.bomb.y = p.y + 0.04; h.bomb.z = p.z; h.bomb.mesh.position.set(p.x, p.y + 0.04, p.z); h.bomb.mesh.quaternion.copy(h.rq); }
      if (h.hop && this.ko === 1) { h.hop = false; h.goal = null; this.g.marker.visible = false; }
      if (h.hop) { const o = h.o, d = h.d, k = d.y < -0.03 ? -o.y / d.y : 99, x = o.x + d.x * k, z = o.z + d.z * k, ok = k < 8.5 && k < this.world.ray(o, d, 9) + 0.25 && !this.world.blocked(x, z); h.goal = ok ? V(x, 0, z) : null; const m = this.g.marker; m.visible = ok; if (ok) { m.position.set(x, 0.03, z); m.rotation.y = this.g.time; } }
    }
    const a = this.hand(), b = this.hand(true);
    const armed = !this.over && this.ko !== 2;
    this.arms.show(!!a && armed); this.arms.shield.visible = !!b && !this.over && !this.ko;
    if (a && armed) this.arms.step(dt, { p: a.p, q: a.rq, gq: a.gq, vr: true });
    if (b && !this.over) this.arms.guard({ p: b.p, gq: b.gq, left: b.src.handedness === "left", vr: true }, dt);
  }
  flatHands(dt, raise) {
    const q = this.camera.getWorldQuaternion(new THREE.Quaternion()), eye = this.head.clone(), look = this.gaze.clone(), bob = Math.sin(this.time * 9) * 0.004 * (this.moving ? 1 : 0.2);
    this.arms.show(!this.over && this.ko !== 2); if (this.ko) { this.arms.shield.visible = false; raise = false; } if (this.over || this.ko === 2) return;
    this.arms.step(dt, { p: V(0.17, -0.17 + bob, -0.42).applyQuaternion(q).add(eye), q, eye, look, vr: false });
    this.arms.guard({ p: V(raise ? -0.1 : -0.44, raise ? -0.08 : -0.42, -0.5).applyQuaternion(q).add(eye), q, raise, vr: false }, dt);
  }
  lobFlat() { if (this.bombs <= 0 || this.over || this.ko) { Sound.play("dry"); return; } this.bombs--; this.hud(); const p = this.head.clone().addScaledVector(this.gaze, 0.5); this.toss(this.newBomb(p.x, p.y - 0.1, p.z), this.gaze.clone().multiplyScalar(9).add(V(0, 2.4, 0))); }

  /* ------------------------------------------------------------ how it ends */
  lose(from) {
    this.over = "dead"; this.hp = 0; this.killer = from; this.slow = 0.3; this.slowT = 1.4; this.red = 1; this.arms.down = false; Sound.tune("none"); Sound.play("dead"); this.hud();
    this.dropBomb(); this.ko = 0;
    this.announce(this.team.company ? "They got you both" : "You died", from ? `${from.you ? "Your own bomb got you" : "Killed by " + from.name}` : "", 3, "#ff4a3a");
    this.endT = 2.6;
  }
  win() {
    this.over = "won"; this.ko = 0; this.arms.down = false; this.g.nightGoal = 1; Sound.tune("jingle"); Sound.play("win"); this.announce("The town is yours.", `All ${this.total} down. Merry Christmas.`, 4, "#9dff7a"); this.endT = 3; this.g.party = 40;
    const key = this.team.company ? "gw-battle-best-team" : "gw-battle-best";
    try { const best = Number(localStorage.getItem(key) || 0); this.record = !best || this.time < best; if (this.record) localStorage.setItem(key, String(this.time)); } catch { this.record = false; }
  }
  stats() { const s = Math.round(this.time), a = this.arms; return [["Time", `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${this.over === "won" && this.record ? " (best)" : ""}`], ["Down", `${this.kills} of ${this.total}`], ...(this.team.company ? [["By you", String(this.team.mine)], ["Friend helped up", String(this.team.helps)]] : []), ["Accuracy", `${a.shots ? Math.round((100 * a.hits) / a.shots) : 0}%`], ["Heads popped", String(this.heads0)], ["Shield blocks", String(this.blocks)]]; }
  // A big board in front of you: a title, rows of two columns, and maybe a last line
  board(title, col, rows, foot, size = 38) {
    const { g, c, tex } = this.menu.find((q) => q.id === "score"); g.clearRect(0, 0, c.width, c.height); g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(16,19,25,.94)"; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = "#f5c542"; g.lineWidth = 10; g.strokeRect(5, 5, c.width - 10, c.height - 10);
    fit(g, title, 88, 800); g.fillStyle = col; g.fillText(title, 450, 80); g.font = `${size}px Monocraft, monospace`;
    const wide = Math.max(...rows.map(([k, v]) => g.measureText(`${k}  ${v}`).width)); // shrink the text rather than let two columns touch
    if (wide > 780) g.font = `${Math.floor((size * 780) / wide)}px Monocraft, monospace`;
    const gap = Math.min(68, (foot ? 330 : 380) / rows.length);
    rows.forEach(([k, v], i) => { const y = 168 + i * gap; g.textAlign = "left"; g.fillStyle = "#f5c542"; g.fillText(k, 60, y); g.textAlign = "right"; g.fillStyle = "#fff"; g.fillText(v, 840, y); });
    if (foot) { g.textAlign = "center"; g.fillStyle = "#9dff7a"; g.fillText(foot, 450, 516); }
    tex.needsUpdate = true;
  }
  hang(p, side, up, far = 2.3) { const f = Math.hypot(this.gaze.x, this.gaze.z) || 1, fx = this.gaze.x / f, fz = this.gaze.z / f, h = this.head, m = p.m; m.position.set(h.x + fx * far - fz * side, Math.max(0.9, h.y + up), h.z + fz * far + fx * side); m.lookAt(h.x, m.position.y, h.z); m.visible = true; m.updateMatrixWorld(true); }
  // The first time in the headset: what every button does, and it waits for you.
  briefing() {
    this.brief = true; this.told = true; this.sign.m.visible = false;
    const bare = this.hands.some((h) => h.src && h.src.hand); // no controllers, just hands
    if (bare) this.board("Before they notice you", "#ff6b5a", [["Right pinch", "fire"], ["Left pinch at snow", "hop there"], ["Left pinch at sky", "change weapon"], ["Left hand up", "shield and health"], ["Controllers", "add bombs and walking"]], "Pinch when you're ready", 34);
    else this.board("Before they notice you", "#ff6b5a", [["Right trigger", "fire"], ["Right grip", "reload"], ["A or B", "change weapon"], ["Left grip", "bomb: let go to throw"], ["Left trigger", "hop where you point"], ["Left hand up", "shield and health"], ["Sticks", "walk and turn"], ["Y", "swap hands"]], "Pull the trigger when you're ready", 34);
    this.hang(this.menu.find((q) => q.id === "score"), 0, -0.05, 1.75);
  }
  ready() { this.brief = false; for (const p of this.menu) p.m.visible = false; Sound.play("cock"); this.announce("Something's wrong...", "The whole town is staring at you.", 2.6, "#ff6b5a"); }
  ending() {
    this.done(this.over, this.stats());
    if (!this.vr) return;
    const draw = { again: ["Fight again", "#b3202a"], peace: ["Back to town", "#3e8f3a"] };
    for (const p of this.menu) {
      if (p.id === "score") this.board(this.over === "won" ? "The town is yours." : pick(DIED), this.over === "won" ? "#9dff7a" : "#ff6b5a", this.stats());
      else { const { g, c, tex } = p, [t, col] = draw[p.id]; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1a1a1a"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = col; g.fillRect(8, 8, c.width - 16, c.height - 16); g.fillStyle = "#fff"; g.font = "50px Monocraft, monospace"; g.fillText(t, c.width / 2, c.height / 2 + 2); tex.needsUpdate = true; }
      this.hang(p, p.id === "again" ? -0.68 : p.id === "peace" ? 0.68 : 0, p.id === "score" ? 0.32 : -0.52);
    }
  }
  choose(o, d) {
    for (const p of this.menu) { if (!p.m.visible || p.id === "score") continue; const n = V(0, 0, 1).transformDirection(p.m.matrixWorld), c = p.m.position, k = ((c.x - o.x) * n.x + (c.y - o.y) * n.y + (c.z - o.z) * n.z) / (d.x * n.x + d.y * n.y + d.z * n.z || 1e-6); if (k < 0) continue; const q = p.m.worldToLocal(V(o.x + d.x * k, o.y + d.y * k, o.z + d.z * k)); if (Math.abs(q.x) < 0.62 && Math.abs(q.y) < 0.21) { Sound.play("ding"); if (p.id === "again") this.start(this.vr, "again"); else this.leave("town"); return; } }
  }

  /* ------------------------------------------------------------ every frame */
  tick(real, input = {}) {
    if (!this.on) return;
    if (this.slowT > 0 && (this.slowT -= real) <= 0) this.slow = 1;
    const dt = real * this.slow; this.time += this.over ? 0 : dt; this.clock = (this.clock || 0) + dt; this.meshed = 0;
    this.team.step(real); const lead = !this.team.follows;
    if ((this.navAt -= dt) < 0) { this.navAt = 0.3; this.nav.flood(this.head.x, this.head.z); }
    if (input.vr) this.vrHands(real); else this.flatHands(real, input.raise);
    for (const f of this.foes) if (lead) this.team.drive(f, dt); else this.team.mirror(f, dt);
    const L = lead ? this.foes.filter((f) => !f.out && !f.dead && !f.fly) : [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], x = b.x - a.x, z = b.z - a.z, d = Math.hypot(x, z), m = (a.rad + b.rad) * 0.85; if (d < m && d > 0.001) { const k = ((m - d) / d) * 0.5 * Math.min(1, dt * 12), wa = b.weight / (a.weight + b.weight); if (a.sp) a.slide(-x * k * 2 * wa, -z * k * 2 * wa); if (b.sp) b.slide(x * k * 2 * (1 - wa), z * k * 2 * (1 - wa)); } }
    this.shots.update(dt); this.stepBombs(dt); this.stepHeads(dt); this.gibs.update(dt); this.splats.update(dt, this.g.night);
    for (const m of this.mugs) { m.t += dt; m.mesh.position.y = 0.12 + Math.sin(m.t * 3) * 0.05; m.mesh.rotation.y = m.t * 1.6; if (!this.over && !this.ko && Math.hypot(m.x - this.own.x, m.z - this.own.z) < 0.75 && this.hp < this.max) { m.gone = true; this.team.took.add(m.id); this.team.tell("m", m.id); this.scene.remove(m.mesh); this.hp = Math.min(this.max, this.hp + DIAL.cocoa); Sound.play("slurp"); this.fx.burst(m.x, 0.5, m.z, 14, { speed: 1, up: 1.4, colors: [0xffffff, 0xff8bd0], size: 0.035, life: 0.7, glow: true }); this.hud(); } }
    this.mugs = this.mugs.filter((m) => !m.gone);
    for (const r of this.rings) if (r.t > 0) { r.t -= dt; const k = 1 - Math.max(0, r.t) / r.T; r.b.scale.set(r.R * k, 1, r.R * k); r.a.material.opacity = 0.55 + 0.4 * Math.sin(this.time * 26); if (r.t <= 0) r.a.visible = r.b.visible = false; }
    for (const q of this.timers) if ((q.t -= dt) <= 0) q.fn();
    this.timers = this.timers.filter((q) => q.t > 0);
    if (lead) this.director(dt);
    if (!this.over && !this.ko && this.time - this.last > 5 && this.hp < DIAL.rest) { const a = Math.ceil(this.hp); this.hp = Math.min(DIAL.rest, this.hp + dt * DIAL.heal); if (Math.ceil(this.hp) !== a) this.hud(); }
    if (!this.over && this.ko !== 2 && this.hp < 30 && (this.beat = (this.beat || 0) - real) < 0) { this.beat = 0.5 + this.hp / 60; Sound.play("heart"); this.shake(0.25, 40); }
    if (this.over && this.endT > 0 && (this.endT -= real) <= 0) this.ending();
    // your eyes
    this.red = Math.max(this.over === "dead" ? 0.75 : this.ko === 1 ? 0.55 : this.ko ? 0 : this.hp < 30 ? 0.3 : 0, this.red - real * 1.3); this.hurtQ.visible = this.red > 0.01; this.hurtQ.material.opacity = Math.min(1, this.red);
    this.dirT = Math.max(0, (this.dirT || 0) - real); this.dirQ.visible = this.dirT > 0 && !this.over; if (this.dirQ.visible) { this.dirQ.material.opacity = Math.min(1, this.dirT * 2); this.dirQ.rotation.z = this.dirA - Math.atan2(this.gaze.x, this.gaze.z); }
    for (const m of this.milks) if (m.t > 0) { m.t -= real; m.visible = m.t > 0; m.material.opacity = Math.min(0.93, m.t * 0.8); m.position.y -= real * 0.012; }
    if (this.signT > 0) { this.signT -= real; this.sign.m.material.opacity = Math.min(1, this.signT * 2); if (this.signT <= 0) this.sign.m.visible = false; }
    // the flash of guns and bombs on everything around you
    this.light0 *= Math.exp(-real * 15); U.uLP.value[7].set(this.lightP.x, this.lightP.y, this.lightP.z, this.lightR); U.uLC.value[7].set(1, 0.72, 0.36).multiplyScalar(this.light0);
    if (this.hudDirty) this.drawHud();
  }
  warn(x, z, R, secs) { if (this.acting) this.team.tell("w", x, z, R, secs); const r = this.rings.find((q) => q.t <= 0) || this.rings[0]; r.t = r.T = secs; r.R = R; for (const m of [r.a, r.b]) { m.position.set(x, 0.022, z); m.visible = true; } r.a.scale.set(R, 1, R); r.b.scale.set(0.01, 1, 0.01); }
}
