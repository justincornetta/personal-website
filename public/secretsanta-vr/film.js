// The projector: runs one scene after another, keeps picture and sound on the same clock, and turns the page in between.
import * as THREE from "three";
import { U, Shadow, clayMat, loadClay } from "./clay.js";
import { Human, Corn, Dog, EASE, clamp } from "./actor.js";
import { Puppet } from "./clay.js";
import { sky, snow, Dots, Bits, Swarm, rnd } from "./fx.js";
import { make, plate, paint, painted, INK } from "./props.js";
import { Sound } from "./sound.js";
import { BALANCE } from "./balance.js";
import { furnish } from "./decor.js";

const V3 = THREE.Vector3, UP = new THREE.Vector3(0, 1, 0), BASE = "/secretsanta-vr/", ART = "/secretsanta/art/";
/** 0 to 1 as time passes from a to a+d */
export const ez = (t, a, d, e = "sm") => EASE[e](clamp((t - a) / d));
/** goes up at a, comes back down at b */
export const bump = (t, a, up, b, down) => ez(t, a, up) * (1 - ez(t, b, down));

/* light for the people on each set (the sets themselves have baked light). p: place, c: colour, k: how fast it fades with distance */
export const LOOK = {
  hill: { gain: 3.6, key: [[-2.2, 4.2, 2.6], [1.05, 1.2, 1.8], 0.03], more: [[[2.9, 1.6, -1.6], [1.7, 1.0, 0.45], 0.25], [[-2.9, 1.6, -1.6], [1.7, 1.0, 0.45], 0.25], [[0.3, 2.6, 0.9], [1.5, 1.15, 0.7], 0.12]], sky: [0.14, 0.19, 0.36], ground: [0.16, 0.18, 0.27], rim: [0.30, 0.40, 0.75], at: [0, 1.2, -2.6], fov: 60 },
  office: { gain: 6.2, tint: [0.94, 0.95, 1.0], key: [[-0.2, 2.5, 0.7], [3.4, 2.3, 1.35], 0.10], more: [[[-1.4, 1.15, -1.95], [3.4, 2.0, 0.8], 1.1], [[1.9, 1.2, -1.2], [1.3, 0.75, 0.32], 0.7], [[-1.4, 1.8, -2.4], [0.35, 0.5, 1.1], 0.3]], sky: [0.34, 0.27, 0.22], ground: [0.26, 0.17, 0.10], rim: [0.42, 0.40, 0.55], at: [0, 0.8, -1.3], fov: 88 },
  kitchen: { gain: 6.0, tint: [0.95, 0.96, 1.0], key: [[0.2, 2.45, 0.1], [3.5, 2.5, 1.5], 0.10], more: [[[-2.2, 1.35, -2.0], [2.4, 1.4, 0.6], 0.9], [[1.8, 1.8, -3.2], [0.5, 0.75, 1.5], 0.35], [[-0.6, 1.9, 1.5], [0.9, 0.7, 0.5], 0.15]], sky: [0.36, 0.31, 0.25], ground: [0.28, 0.20, 0.13], rim: [0.40, 0.42, 0.60], at: [0, 0.7, -1.4], fov: 92 },
  cyber: { gain: 11, key: [[0.3, 3.4, 0.6], [2.7, 2.9, 2.5], 0.07], more: [[[-2.4, 1.6, -2.8], [0.4, 2.5, 0.9], 0.3], [[2.4, 1.6, -2.8], [0.3, 1.4, 2.5], 0.3], [[0, 0.3, -1.1], [0.5, 1.6, 0.6], 1.2]], sky: [0.16, 0.26, 0.24], ground: [0.10, 0.22, 0.14], rim: [0.25, 0.9, 0.5], at: [0, 0.8, -2], fov: 70, code: true },
  terminal: { gain: 3.7, tint: [0.94, 0.96, 1.0], key: [[2.6, 4.0, 0.2], [4.0, 3.3, 2.5], 0.05], more: [[[-3.5, 3.4, -3], [1.4, 1.15, 0.85], 0.10], [[5.2, 3.2, -4], [1.5, 1.2, 0.85], 0.10], [[1, 2.2, -8], [0.4, 0.6, 1.3], 0.1]], sky: [0.36, 0.34, 0.34], ground: [0.27, 0.22, 0.18], rim: [0.35, 0.42, 0.62], at: [2.6, 0.4, -2.4], fov: 104, far: 14 },
  vault: { gain: 11, key: [[0.1, 2.85, -1.2], [2.9, 2.0, 1.2], 0.10], more: [[[0, 1.9, -3.3], [2.0, 1.35, 0.6], 0.4], [[0, 2.4, -7.6], [0.6, 0.8, 1.6], 0.12], [[-1.4, 0.4, -0.8], [1.2, 0.15, 0.1], 0.8]], sky: [0.22, 0.19, 0.18], ground: [0.18, 0.13, 0.10], rim: [0.40, 0.42, 0.62], at: [0, 0.6, -2.6], fov: 96, far: 12 },
  living: { gain: 6.2, tint: [0.94, 0.95, 1.0], key: [[-0.1, 2.55, 0.7], [3.5, 2.45, 1.45], 0.08], more: [[[-2.3, 0.55, -2.4], [2.8, 1.25, 0.35], 0.5], [[1.2, 1.3, -1.8], [1.4, 0.95, 0.4], 0.5], [[2.7, 1.4, -1.6], [2.0, 1.35, 0.65], 0.6]], sky: [0.36, 0.29, 0.23], ground: [0.28, 0.18, 0.11], rim: [0.45, 0.38, 0.45], at: [0, 0.7, -1.4], fov: 96 },
  theater: { gain: 6.0, tint: [0.97, 0.96, 1.0], key: [[0.3, 3.0, 0.9], [4.6, 3.7, 2.5], 0.07], more: [[[-2.6, 2.6, -0.4], [2.2, 1.6, 0.9], 0.25], [[2.8, 2.4, -3.9], [0.7, 0.9, 2.0], 0.25], [[0, 0.15, -0.9], [1.0, 0.7, 0.35], 0.6]], sky: [0.34, 0.29, 0.29], ground: [0.28, 0.18, 0.12], rim: [0.42, 0.44, 0.70], at: [0, 0.7, -2.6], fov: 92 },
  limbo: { gain: 1, key: [[0.6, 2.8, 1.2], [3.2, 2.5, 1.7], 0.06], more: [[[0, 1.4, 0.2], [1.2, 0.9, 0.5], 0.5], [[-2, 1, -2], [0.5, 0.5, 1.2], 0.2], [[2, 1, -2], [1.2, 0.8, 0.3], 0.2]], sky: [0.35, 0.33, 0.36], ground: [0.2, 0.16, 0.14], rim: [0.3, 0.3, 0.5], at: [0, 1.2, -1.5], fov: 60 },
};

class Shot {
  constructor(film, def) {
    this.film = film; this.def = def; painted.list = this.pics = []; this.g = new THREE.Group(); this.props = new THREE.Group(); this.g.add(this.props); film.stage.add(this.g); this.actors = []; this.ticks = []; this.snd = []; this.cues = []; this.holds = []; this.hot = []; this.lead = def.lead ?? 2.4; this.tail = def.tail ?? 1.2;
    let push = this.lead, base = 0, n = 0; this.L = []; for (const src of [].concat(def.lines ?? def.id)) { for (const l of film.lines[src] || []) { push += def.gaps?.[n++] || 0; this.L.push({ ...l, src, at: base + l.t + push }); } const e = this.L[this.L.length - 1]; if (e) base = e.at + e.dur - push; } this.L.forEach((l, i) => ([l.lift, l.mus, l.fx] = BALANCE[def.id]?.[i] || [1, 0.4, 0.85])); const z = this.L[this.L.length - 1]; this.dur = (z ? z.at + z.dur : this.lead) + this.tail; def.build(this); if (z) for (const l of this.L) if (!l.quiet) { const a = this.cast?.[l.who]; if (a) a.say(l.at, l, l.loud); }
  }
  t(i) { return this.L[i].at; }
  e(i) { return this.L[i].at + this.L[i].dur; }
  w(i, k) { const l = this.L[i]; return l.at + l.w[Math.min(k, l.w.length - 1)]; }
  who(m) { this.cast = m; }
  loud(...is) { for (const i of is) this.L[i].loud = 1; }
  actor(a) { this.actors.push(a); this.g.add(a.root); return a; }
  human(n, parts, o) { return this.actor(new Human(this.film.clay[n], parts, o)); }
  corn(parts, size, n = "cornbot") { return this.actor(new Corn(this.film.clay[n], parts, size)); }
  dog(n = "commander") { return this.actor(new Dog(this.film.clay[n])); }
  puppet(n, parts) { const p = new Puppet(this.film.clay[n], parts); this.props.add(p.root); return p; }
  add(m, x = 0, y = 0, z = 0, ry = 0) { m.position.set(x, y, z); m.rotation.y = ry; this.props.add(m); return m; }
  tick(f) { this.ticks.push(f); return this; }
  sfx(t, name, from, vol = 1, o = {}) { this.snd.push({ t, name, from, vol, ...o }); return this; }
  /** change the music at time t */
  cue(t, name, o = {}) { this.cues.push({ t, name, o }); return this; }
  bits(geo, list, o) { const b = new Bits(geo, list, o); this.g.add(b.m); this.ticks.push((t) => b.update(t)); return b; }
  dots(n, f, o) { const d = new Dots(n, f, o); this.g.add(d.m); this.ticks.push((t, cam, T) => d.update(o?.idle ? T : t)); return d; }
  swarm(geo, n, f, o) { const d = new Swarm(geo, n, f, o); this.g.add(d.m); this.ticks.push((t, cam, T) => d.update(t, T)); return d; }
  /** keeps something upright in a hand, whatever the wrist does. at: offset in the actor's own directions */
  grip(a, side, o, { at = [0, 0, 0], rot = [0, 0, 0], from = -1, to = 1e9 } = {}) { this.g.add(o); const v = new V3(); this.ticks.push((t) => { if (t < from || t >= to) return; const y = a.root.rotation.y; a.hold[side].getWorldPosition(o.position); this.g.worldToLocal(o.position); o.position.add(v.set(...at).applyAxisAngle(UP, y)); o.rotation.set(rot[0], y + rot[1], rot[2], "YXZ"); o.scale.setScalar((o.userData.size || 1) * a.root.scale.x); }); return o; }
  /** colours the whole room and everyone in it; put back when the scene ends */
  tint(r, g, b, people = 1) { const L = LOOK[this.def.set], T = L.tint || [1, 1, 1], m = this.film.set[this.def.set], q = [r, g, b], p = q.map((v) => 1 + (v - 1) * people); m.material.uniforms.uTintC.value.setRGB(r * T[0], g * T[1], b * T[2]); U.uLC.value.forEach((c, i) => { const k = i ? L.more[i - 1]?.[1] : L.key[1]; if (k) c.setRGB(k[0] * p[0], k[1] * p[1], k[2] * p[2]); }); U.uSky.value.setRGB(...L.sky.map((v, i) => v * p[i])); U.uGround.value.setRGB(...L.ground.map((v, i) => v * p[i])); }
  hold(t, o = {}) { this.holds.push({ t, ...o }); return this; }
  pop(i, t) { return EASE.pop(clamp((t - 0.5 - i * 0.09) / 0.75)); }
  update(t, cam, T) {
    const intro = this.def.intro !== false && t < 3; this.n = (this.n || 0) + 1;
    this.actors.forEach((a, i) => { if (a.seen && !intro && (a.far || this.film.lite) && (i + this.n) % 2) return; a.seen = true; a.update(t, cam, T); // people in the back move on twos, like real clay
      if (intro && !a.late) a.root.scale.multiplyScalar(Math.max(1e-4, this.pop(i, t))); }); if (intro) this.props.scale.set(1, Math.max(1e-4, EASE.pop(clamp((t - 0.4) / 0.8))), 1); else this.props.scale.set(1, 1, 1);
    this.g.updateMatrixWorld(true); for (const f of this.ticks) f(t, cam, T);
  }
  close() { if (painted.list === this.pics) painted.list = null; for (const t of this.pics) if (!t.userData.keep) t.dispose(); this.g.removeFromParent(); this.g.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.dispose(); return; } if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); const m = o.material; if (m?.uniforms?.uMap?.value && !m.uniforms.uMap.value.userData?.keep) m.uniforms.uMap.value.dispose(); }); }
}

/* ---- the storybook that floats between scenes */
class Book {
  constructor() {
    const W = 0.98, H = 0.70; this.W = W; this.H = H; this.g = new THREE.Group(); this.g.position.set(0, 1.42, -1.42); this.g.rotation.x = -0.16; this.g.visible = false;
    this.g.add(make((c) => { c.box(W * 2 + 0.09, H + 0.07, 0.022, { c: "#7a1f24", at: [0, 0, -0.030], e: 0.01, gloss: 0.3 }); for (const s of [1, -1]) c.box(W, H, 0.022, { c: "#efe6d2", at: [s * W / 2, 0, -0.012], e: 0.008 }); c.box(0.03, H + 0.075, 0.03, { c: "#5c161a", at: [0, 0, -0.034] }); }));
    this.blank = paint(960, 686, (x, w, h) => { this.cream(x, w, h); }); this.blank.userData.keep = true;
    this.left = plate(this.blank, W, H, { bump: 0.25 }); this.left.position.set(-W / 2, 0, 0.0025); this.right = plate(this.blank, W, H, { bump: 0.25 }); this.right.position.set(W / 2, 0, 0.0025); this.g.add(this.left, this.right);
    this.nx = 26; const mk = (back) => { const m = plate(this.blank, W, H, { nx: this.nx, bump: 0.2 }); m.material.side = back ? THREE.BackSide : THREE.FrontSide; m.frustumCulled = false; if (back) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); } this.g.add(m); return m; }; this.front = mk(false); this.back = mk(true);
    this.pic = plate(this.blank, 0.90, 0.60, { glow: 1 }); this.pic.material.uniforms.uGlow.value = 0; this.pic.position.set(W / 2, 0, 0.006); this.g.add(this.pic); this.cache = {};
  }
  cream(x, w, h) { x.fillStyle = "#f7efdd"; x.fillRect(0, 0, w, h); x.strokeStyle = "#d9b45c"; x.lineWidth = 3; x.strokeRect(26, 26, w - 52, h - 52); x.lineWidth = 1.2; x.strokeRect(36, 36, w - 72, h - 72); }
  page(img, words) { return paint(960, 686, (x, w, h) => { this.cream(x, w, h); if (img) x.drawImage(img, 39, 49, 882, 588); if (words) { x.fillStyle = INK; let s = 50; x.font = `500 ${s}px Fraunces, serif`; const L = []; let l = ""; for (const q of words.split(" ")) { if (x.measureText(l + q).width > w - 190) { L.push(l); l = ""; } l += q + " "; } L.push(l); L.forEach((q, i) => x.fillText(q.trim(), w / 2, h / 2 + (i - (L.length - 1) / 2) * s * 1.42)); x.fillStyle = "#c79a3c"; x.font = "40px serif"; x.fillText("✻", w / 2, 92); x.fillText("✻", w / 2, h - 88); } }); }
  async art(n) { if (!n || this.cache[n]) return this.cache[n]; const im = new Image(); im.src = n.startsWith("data") ? n : n.includes("/") ? n : ART + n; await im.decode(); return (this.cache[n] = im); }
  open(prev, next, words) { for (const t of this.tex || []) t.dispose(); const A = this.page(prev), B = this.page(null, words), C = this.page(next); this.tex = [A, B, C]; const s = (m, t) => { m.material.uniforms.uMap.value = t; }; s(this.front, A); s(this.back, B); s(this.right, C); s(this.pic, C); this.pic.material.uniforms.uMap.value = C; }
  bend(k) { // k 0: lying right, 1: lying left
    const P = this.front.geometry.attributes.position, n = this.nx + 1, W = this.W, H = this.H; let x = 0, z = 0; const lift = Math.sin(k * Math.PI);
    for (let i = 0; i < n; i++) { const u = i / this.nx, a = Math.PI * clamp(k * 1.35 - 0.35 * u) + lift * 0.5 * (u - 0.4) * -1; if (i) { x += Math.cos(a) * (W / this.nx); z += Math.max(-0.01, Math.sin(a)) * (W / this.nx); } for (const [r, y] of [[0, H / 2], [1, -H / 2]]) P.setXYZ(r * n + i, x, y, z + 0.004 + (k > 0.5 ? 0.002 : 0)); }
    P.needsUpdate = true; this.front.geometry.computeVertexNormals(); const N = this.front.geometry.attributes.normal; N.needsUpdate = true; const g = this.back.geometry; g.attributes.position.array.set(P.array); g.attributes.position.needsUpdate = true; for (let i = 0; i < N.count; i++) g.attributes.normal.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); g.attributes.normal.needsUpdate = true;
  }
}

const AHEAD = 0.38; // the big furniture stands up while it is still dark, only the small things pop up in the light

export class Film {
  constructor({ scene, renderer, camera, rig, quad }) {
    Object.assign(this, { scene, renderer, camera, rig, quad }); this.stage = new THREE.Group(); scene.add(this.stage); this.clay = {}; this.set = {}; this.lines = {}; this.defs = []; this.mode = "off"; this.T = 0; this.t = 0; this.head = new V3(0, 1.6, 0); this.shadow = new Shadow(1024); this.sky = { night: sky({ moon: [0.35, 0.42, -0.85] }), code: sky({ code: true }) }; for (const k in this.sky) { scene.add(this.sky[k]); this.sky[k].visible = false; } this.snow = {}; this.dark = 1; this.goal = 0; this.pop = 99;
    this.limbo = new THREE.Group(); this.limbo.visible = false; scene.add(this.limbo); this.book = new Book(); this.limbo.add(this.book.g); this.book.g.visible = true;
    this.dust = new Dots(150, (i, t, o) => { const a = rnd(i) * 6.28 + t * (0.25 + 0.3 * rnd(i + 7)), r = 0.7 + 2.6 * rnd(i + 3); o.x = Math.sin(a) * r; o.y = 0.2 + ((rnd(i + 1) * 3 + t * 0.25) % 3); o.z = -Math.cos(a) * r - 0.6; o.s = 0.02 + 0.03 * rnd(i + 2); o.r = 1; o.g = 0.78; o.b = 0.36; o.a = 0.5 + 0.5 * Math.sin(t * 3 + i); }, { add: true }); this.limbo.add(this.dust.m);
    this.stream = new Dots(170, (i, t, o) => { const u = this.st ?? 0, b = rnd(i) * 1.1, k = clamp((u - 1.35 - b) / 1.1); if (k <= 0 || k >= 1) { o.a = 0; return; } const a = rnd(i + 2) * 6.28, r = (0.15 + 1.3 * rnd(i + 4)) * k; o.x = 0.45 + Math.cos(a) * r - 0.45 * k; o.y = 1.42 + Math.sin(a) * r * 0.75 + k * 0.2; o.z = -1.35 + k * (1.1 + rnd(i + 9)); o.s = 0.03 + 0.035 * rnd(i + 5); o.r = 1; o.g = 0.8; o.b = 0.42; o.a = Math.sin(k * Math.PI); }, { add: true }); this.limbo.add(this.stream.m);
  }
  async loadSet(n) { if (this.set[n]) return; const t = await loadClay(`${BASE}sets/${n}.clay`); const x = await new THREE.TextureLoader().loadAsync(`${BASE}sets/${n}.webp`); x.flipY = true; x.colorSpace = THREE.NoColorSpace; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; const m = new THREE.Mesh(t.geo.main, clayMat({ lm: x, lmk: t.lmk * LOOK[n].gain, glow: 3, bump: 0.62 })); m.geometry.userData.keep = true; if (t.geo.back) { const b = new THREE.Mesh(t.geo.back, m.material); b.geometry.userData.keep = true; m.add(b); } if (LOOK[n].tint) m.material.uniforms.uTintC.value.setRGB(...LOOK[n].tint); m.frustumCulled = false; m.visible = false; this.scene.add(m); this.set[n] = m; m.userData.live = furnish(this, n); }
  async loadCast(names) { await Promise.all(names.map(async (n) => { if (!this.clay[n]) { this.clay[n] = await loadClay(`${BASE}clay/${n}.clay`); for (const g of Object.values(this.clay[n].geo)) g.userData.keep = true; } })); }
  look(n) {
    const L = LOOK[n]; if (this.lk === n) return; this.lk = n; const P = U.uLP.value, C = U.uLC.value; P[0].set(...L.key[0], L.key[2]); C[0].setRGB(...L.key[1]); L.more.forEach(([p, c, k], i) => { P[i + 1].set(...p, k); C[i + 1].setRGB(...c); }); U.uSky.value.setRGB(...L.sky); U.uGround.value.setRGB(...L.ground); U.uRim.value.setRGB(...L.rim); this.shadow.aim(new V3(...L.key[0]), new V3(...L.at), L.fov, 0.2, L.far || 8);
    for (const k in this.set) { this.set[k].visible = k === n; this.set[k].material.uniforms.uTintC.value.setRGB(...(LOOK[k].tint || [1, 1, 1])); } this.sky.night.visible = !L.code && n !== "limbo"; this.sky.code.visible = !!L.code; for (const k in this.snow) this.snow[k].visible = k === n; this.limbo.visible = n === "limbo"; Sound.setRoom({ hill: 0.3, terminal: 1.5, vault: 1.0, cyber: 1.2, limbo: 1.8 }[n] ?? 0.45, { hill: 0.04, terminal: 0.3, cyber: 0.3, limbo: 0.35 }[n] ?? 0.16); Sound.bed(n);
  }
  extras() { const S = this.snow; S.hill = snow(1500, [16, 8, 16], { size: 0.022, at: [0, 0, -3] }); S.office = snow(500, [7, 5, 4], { size: 0.03, at: [-1.4, -0.5, -5.0] }); S.kitchen = snow(700, [9, 5, 4], { size: 0.03, at: [0.6, -0.5, -5.2] }); S.living = snow(400, [6, 5, 4], { size: 0.03, at: [-0.7, -0.5, -5.8] }); S.terminal = snow(1400, [24, 9, 12], { size: 0.06, at: [0, -1, -13.4] }); S.vault = snow(500, [8, 6, 8], { size: 0.04, at: [0, 0, -11.6] }); for (const k in S) { S[k].visible = false; this.scene.add(S[k]); } }
  /** put the viewer on their mark, facing the action */
  mark(at = [0, 0, 0]) { const [x, z, yaw, y = 0] = at; const c = this.camera, vr = this.renderer.xr.isPresenting; if (vr) { const q = new THREE.Euler().setFromQuaternion(c.quaternion, "YXZ"); this.rig.rotation.y = yaw - q.y; const o = new V3(c.position.x, 0, c.position.z).applyAxisAngle(new V3(0, 1, 0), this.rig.rotation.y); this.rig.position.set(x - o.x, y + (c.position.y < 1.38 ? 1.5 - c.position.y : 0), z - o.z); } else { this.rig.rotation.y = yaw; this.rig.position.set(x, y, z); this.onMark?.(); } }
  get def() { return this.defs[this.i]; }
  build(i) { this.shot?.close(); this.lk = null; this.i = i; this.shot = new Shot(this, this.defs[i]); this.t = 0; this.hi = 0; return this.shot; }
  /** book the sounds from time a until the next hold */
  book_(a) { const S = this.shot, h = S.holds[this.hi], b = h ? h.t : 1e9; Sound.hush(); if (!Sound.ctx) return; const c0 = Sound.ctx.currentTime + 0.04 - a; this.c0 = c0; for (const l of S.L) { const v = Sound.buf["v-" + l.src]; if (l.at >= a - 0.02 && l.at < b && v && !l.mute) { const who = S.cast?.[l.who]; Sound.shot(v, { at: c0 + l.at, off: l.off, dur: l.dur + 0.06, from: l.who === "narr" ? null : l.from || who, vol: (l.vol ?? (l.who === "narr" ? 0.95 : 1.35)) * l.lift, bus: Sound.voice, near: 2.2, wet: 0.35, tag: "v" }); } } for (const s of S.snd) if (s.t >= a - 0.02 && s.t < b) Sound.play(s.name, s.from, s.vol * (this.def.fxvol ?? 1), { at: c0 + s.t, rate: s.rate, wet: s.wet, near: s.near, loop: s.loop }); }
  roll(i) { this.mode = "play"; this.build(i); const d = this.def; this.look(d.set); this.mark(d.you); this.prime(); this.pop = AHEAD; this.dark = 1; this.goal = 0; this.fadeK = 2.4; this.begin(0); if (d.music !== undefined) Sound.tune(d.music, { vol: d.mvol ?? 0.6, fade: 0.8 }); if (this.onScene) this.onScene(i); else this.next(i + 1); }
  begin(a) { this.t = a; this.book_(a); }
  /** all that a scene will ever show goes to the graphics chip now, in the dark, so nothing stutters when it first appears */
  prime() { this.renderer.compile(this.shot.g, this.camera, this.scene); for (const p of this.shot.pics) if (p.isTexture) this.renderer.initTexture(p); }
  next(i) { const d = this.defs[i]; if (d) { this.book.art(d.art).catch(() => {}); if (d.set) this.loadSet(d.set).catch(() => {}); } }
  /** turn the page to scene i */
  turn(i) { this.mode = "turn"; this.st = -0.55; this.to = i; this.goal = 1; this.fadeK = 2.4; this.stage2 = 0; Sound.hush(); Sound.play("whoosh", null, 0.5); Sound.tune(null, { fade: 0.8 }); }
  go(i) { if (i >= this.defs.length) return this.finish(); this.turn(i); }
  finish() { this.shot?.close(); this.shot = null; this.onEnd?.(); }
  release() { const S = this.shot, h = S?.holds[this.hi]; if (this.mode === "play" && h && this.t >= h.t - 1e-3) { this.hi++; this.begin(h.t); h.done?.(); return true; } return false; }
  get held() { const h = this.shot?.holds[this.hi]; return this.mode === "play" && h && this.t >= h.t - 1e-3 ? h : null; }
  step(dt) {
    this.T += dt; U.uTime.value = this.T % 3600; if (this.pop < 90) { this.pop += dt; if (this.pop > 4) this.pop = 99; U.uPop.value = this.pop; }
    const k = this.fadeK || 2.4; this.dark += clamp(this.goal - this.dark, -dt * k, dt * k); this.quad.visible = this.dark > 0.002; this.quad.material.opacity = this.dark;
    this.set[this.lk]?.userData.live(this.T);
    if (this.mode === "turn") this.stepTurn(dt); else if (this.mode === "play") {
      const S = this.shot, h = S.holds[this.hi]; let t = this.t + dt; if (Sound.ctx && this.c0 !== undefined && Sound.ctx.state === "running") { const e = Sound.ctx.currentTime - this.c0 - t; t += Math.abs(e) > 0.2 ? e : e * 0.06; } if (h && t >= h.t) { t = h.t; h.wait = (h.wait || 0) + dt; S.def.idle?.(S, h, dt); if (h.auto && h.wait > h.auto) this.release(); } for (const c of S.cues) if (c.t > this.t && c.t <= t) Sound.tune(c.name, { vol: S.def.mvol ?? 0.6, fade: 0.8, ...c.o }); this.t = t; S.update(t, this.head, this.T);
      if (this.t >= S.dur) { if (S.def.last) this.finish(); else this.go(this.i + 1); }
    } else if (this.shot) { this.t += dt; this.shot.update(this.t, this.head, this.T); }
  }
  stepTurn(dt) {
    const a = this.st; this.st += dt; const u = this.st, at = (x) => a < x && u >= x;
    if (this.stage2 === 0) { if (this.shot) this.shot.update((this.t += dt), this.head, this.T); if (u >= 0 && this.dark >= 0.999) { const prev = this.book.cache[this.def?.art], d = this.defs[this.to]; this.stage2 = 1; this.shot?.close(); this.shot = null; this.st = 0; U.uPop.value = 99; this.pop = 99; this.look(d.set); this.warm = 2; this.prev = prev; } else if (u > 0) this.st = 0; return; }
    if (this.stage2 === 1) { this.st = 0; if (--this.warm > 0) return; const d = this.defs[this.to], im = this.book.cache[d.art]; if (this.ready ? !this.ready(this.to) : !this.set[d.set] || (!im && !d.noArt)) { this.warm = 1; this.look("limbo"); this.dust.update(this.T); return; } if (d.quick && this.set[d.set]) { this.roll(this.to); return; } if (!this.set[d.set].userData.seen) { this.set[d.set].userData.seen = 1; this.look(d.set); this.warm = 2; return; } this.stage2 = 2; this.book.open(this.prev, im, this.lines[[].concat(d.lines ?? d.id)[0]]?.slice(0, 2).map((l) => l.text).join(" ")); this.look("limbo"); this.mark([0, 0, 0]); this.goal = 0; this.book.bend(0); this.book.pic.visible = false; Sound.play("shimmer", null, 0.5); return; }
    const B = this.book; this.dust.update(this.T); this.stream.update(this.T); B.g.position.y = 1.42 + Math.sin(this.T * 1.1) * 0.01; B.g.position.z = !this.renderer.xr.isPresenting && this.camera.aspect < 1 ? -2.7 : -1.42; const k = EASE.io(clamp((u - 0.35) / 1.05)); B.bend(k); if (at(0.4)) Sound.play("page", [0.4, 1.4, -1.3], 1); if (at(1.35)) Sound.play("gliss", [0.4, 1.4, -1.3], 0.8);
    const z = ez(u, 1.4, 1.35, "io"); B.pic.visible = z > 0; if (z > 0) { B.pic.scale.setScalar(1 + z * 1.6); B.pic.position.set(B.W / 2 * (1 - z), 0.04 * z, 0.006 + z * 0.42); B.pic.material.uniforms.uGlow.value = z * z * 1.6; }
    if (at(2.35)) { this.goal = 1; this.fadeK = 2.8; } if (u > 2.4 && this.dark >= 0.999) { this.roll(this.to); Sound.play("poof", null, 0.7); }
  }
  /** for testing: jump straight to a moment */
  seek(id, t) { const i = this.defs.findIndex((d) => d.id === id); if (this.i !== i || !this.shot) { this.build(i); this.look(this.def.set); this.mark(this.def.you); } this.mode = "qa"; this.t = t; this.T = t; U.uTime.value = t; U.uPop.value = this.def.intro === false ? 99 : t + AHEAD; this.dark = this.goal = 0; this.quad.visible = false; for (const h of this.shot.holds) void h; this.head.setFromMatrixPosition(this.camera.matrixWorld); this.shot.update(t, this.head, t); this.shot.update(t, this.head, t); this.set[this.lk]?.userData.live(t); }
  /** the shadow moves on twos as well, and slower still when the headset is short of breath */
  draw() { this.fr = (this.fr || 0) + 1; if (this.mode === "qa" || this.fr === 1 || this.fr % (2 + (this.lite || 0)) === 0) this.shadow.render(this.renderer, this.scene); this.renderer.render(this.scene, this.camera); }
}
