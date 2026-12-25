// The Aurora Gate: a ring of carved ice at the edge of town, with a different
// sky inside it. Step through and you can choose a game (see hall.js).
import * as THREE from "three";
import { U, Vox, hash, jit, shade, LAMP, TWK, voxMat } from "./voxel.js";
import { PLACES } from "./world.js";
import { Sound } from "./sound.js";

const S = 0.06, R = 1.42, MID = 1.32; // cube size, radius of the opening, height of its middle
const [GX, GZ, GA] = PLACES.gate, sin = Math.sin(GA), cos = Math.cos(GA);

// The northern lights, shared by the window in the gate and the sky beyond it.
export const AURORA = `
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// one hanging curtain of light: s.x along it, s.y up, i tells them apart
vec3 curtain(vec2 s, float i, float t) {
  float x = s.x + i * 3.7;
  float y = s.y - sin(x * .9 + t * .23 + i) * .42 - sin(x * 2.3 - t * .17) * .16;
  float ray = .56 + .44 * sin(x * 12. + sin(x * 3.1 + t * .45) * 3.);
  float a = smoothstep(-.1, .07, y) * exp(-max(y, 0.) * 1.45) * ray;
  return a * mix(vec3(.08, 1., .6), mix(vec3(.12, .45, 1.), vec3(.8, .2, .95), .5 + .5 * sin(x * .5 + i * 2.1)), clamp(y * .85, 0., 1.));
}
// small square stars on a grid
float star(vec2 s, float t) {
  vec2 c = floor(s), f = fract(s) - .5; float h = h2(c);
  vec2 o = (vec2(h2(c + 7.), h2(c + 13.)) - .5) * .7; f = abs(f - o);
  return step(max(f.x, f.y), .025 + .05 * h2(c + 3.)) * step(.55, h) * (.6 + .4 * sin(t * (1. + h * 2.) + h * 40.));
}`;

/* ---------------------------------------------------------------- the ring */
function carve() {
  const W = 86, H = 66, D = 15, cx = W / 2, cy = MID / S, z0 = 4, ri = R / S - 0.4, ro = ri + 8.6, v = new Vox(W, H, D);
  const TAU = Math.PI * 2, wedge = (a) => ((a / TAU + 1.0208) % 1) * 24;
  const each = (r0, r1, f) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy); if (r > r0 && r < r1) f(x, y, r, Math.atan2(dy, dx), dx, dy); } };
  // blocks of ice, each cut from a slightly different piece, with a raised trim
  each(ri, ro, (x, y, r, a) => {
    const w = wedge(a), i = w | 0, seam = w - i < 0.09, trim = r < ri + 1.7 || r > ro - 1.7, brass = i % 6 === 0;
    for (let z = trim ? z0 - 1 : z0; z <= (trim ? z0 + 7 : z0 + 6); z++) {
      const base = brass ? 0xd99a2b : trim ? 0x3f7fc0 : [0xcdeaff, 0xb9def8, 0xdcf2ff][(hash(i, 4, 2) * 3) | 0];
      v.set(x, y, z, shade(seam && !brass ? 0x5d9bd2 : base, 0.94 + 0.12 * hash(x, y, z)));
    }
  });
  // a snowflake carved into every other block; they glow
  const FLAKE = ["#.#.#", ".###.", "##.##", ".###.", "#.#.#"], rm = (ri + ro) / 2;
  for (let i = 0; i < 12; i++) {
    const a = ((i * 2 + 1.5) / 24 - 0.0208) * TAU, px = Math.floor(cx + Math.cos(a) * rm), py = Math.floor(cy + Math.sin(a) * rm);
    FLAKE.forEach((row, j) => [...row].forEach((q, k) => { if (q === "#" && py + j - 2 >= 0) v.set(px + k - 2, py + j - 2, z0 + 6, TWK + 0x5dffd0); }));
  }
  // icicles inside the top, snow lying on the shoulders
  for (let i = 0; i < 26; i++) {
    const a = (0.24 + 0.52 * (i / 25)) * Math.PI, x = Math.floor(cx + Math.cos(a) * (ri - 0.6)), y = Math.floor(cy + Math.sin(a) * (ri - 0.6)), n = 1 + hash(i, 3, 5) * 5.4;
    for (let k = 0; k < n; k++) v.set(x, y - k, z0 + 2 + (i % 3), k > n - 2 ? 0xffffff : 0xd6f0ff);
  }
  for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx; if (Math.abs(dx) > ro * 0.8) continue;
    for (let z = z0 - 1; z <= z0 + 7; z++) { let y = H - 1; while (y > 0 && !v.at(x, y, z)) y--; const n = 1 + (hash(x >> 1, 6, z >> 1) > 0.5 ? 1 : 0) + (Math.abs(dx) < ro * 0.45 ? 1 : 0); for (let k = 1; k <= n; k++) v.set(x, y + k, z, jit(0xf4f8ff, 0.02)); }
  }
  // garlands with little lights, swinging down from the crown
  for (const s of [-1, 1]) for (let i = 0; i < 44; i++) {
    const a = Math.PI / 2 - s * (0.2 + (i / 43) * 1.05), r = ro - 0.4 + Math.sin((i / 43) * Math.PI * 3) ** 2 * -1.6, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    v.ball(x, y, z0 + 8, 1.7, 1.7, 1.4, jit(0x2f8f3c, 0.14));
    if (i % 5 === 2) v.set(Math.floor(x), Math.floor(y), z0 + 9, i % 10 === 2 ? TWK + 0xffd23f : TWK + 0xff5a4f);
  }
  // the crown: a six-armed star
  const ty = cy + ro + 5, zc = z0 + 5;
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + Math.PI / 6; for (let r = 0; r < 7.4; r += 0.5) for (const z of [zc, zc + 1]) v.set(Math.floor(cx + Math.cos(a) * r), Math.floor(ty + Math.sin(a) * r), z, r > 6 ? TWK + 0xffffff : 0xf5c542); for (const b of [-0.6, 0.6]) for (let r = 0; r < 2.6; r += 0.5) v.set(Math.floor(cx + Math.cos(a) * 4 + Math.cos(a + b) * r), Math.floor(ty + Math.sin(a) * 4 + Math.sin(a + b) * r), zc, 0xf5c542); }
  v.ball(cx, ty, zc + 1, 2, 2, 2, LAMP + 0xfff3c4);
  // a stone plinth with a lantern on either side
  const stone = (x, y, z) => (y % 4 === 3 || (x + z + (((y / 4) | 0) % 2) * 3) % 7 === 0 ? 0x6d7078 : shade(0x9a9da6, 0.9 + 0.2 * hash((x + z) >> 2, y >> 2, 3)));
  for (const s of [-1, 1]) {
    const x = Math.round(cx + s * 36.5), z = z0 + 3;
    v.box(x - 5, 0, z - 4, x + 4, 1, z + 5, stone).box(x - 4, 2, z - 3, x + 3, 11, z + 4, stone).box(x - 5, 12, z - 4, x + 4, 12, z + 5, stone);
    v.box(x - 2, 13, z - 1, x + 1, 18, z + 2, LAMP + 0xffc65a);
    for (const a of [-3, 2]) for (const b of [-2, 3]) v.box(x + a, 13, z + b, x + a, 18, z + b, 0x33363d);
    v.box(x - 4, 19, z - 3, x + 3, 19, z + 4, 0x33363d).box(x - 3, 20, z - 2, x + 2, 20, z + 3, 0xf4f8ff).box(x - 1, 21, z, x, 21, z + 1, 0xf4f8ff);
  }
  // snow drifted up against its feet
  for (const [x, z, a, b, c] of [[15, 9, 7, 3, 5], [71, 10, 8, 3.4, 5], [23, 12, 5, 1.8, 4], [63, 12, 5, 2, 4]]) v.ball(x, 0, z, a, b, c, (i, j, k) => (v.at(i, j, k) ? undefined : 0xf4f8ff));
  return v.mesh({ s: S, oz: z0 + 3, seen: (x, y, z, f) => f !== 5 && !(f === 2 && y > 50) }); // (nobody gets behind it, or above it)
}

/* ---------------------------------------------------------------- the window */
// Looks through the ring at things that are really behind it: each curtain hangs
// at its own distance, so your two eyes see depth.
function pane() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNear: { value: 0 }, uOpen: { value: 0 }, uTouch: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: `varying vec3 vP, vE; void main() { vP = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime, uNear, uOpen; uniform vec4 uTouch; varying vec3 vP, vE;
      ${AURORA}
      void main() {
        vec3 d = normalize(vP - vE); vec2 k = d.xy / max(-d.z, .12);
        float r = length(vP.xy) / ${R.toFixed(2)}, t = uTime;
        // a hand or a snowball sends rings across it
        vec2 q = vP.xy - uTouch.xy; float m = length(q), w = sin(m * 26. - uTouch.w * 11.) * exp(-m * 2.4) * uTouch.z;
        vec2 p = vP.xy + q / (m + .05) * w * .09;
        float up = clamp((p.y + k.y * 9.) * .06 + .45, 0., 1.);
        vec3 c = mix(vec3(.035, .16, .22), vec3(.012, .02, .085), up);
        c += star((p + k * 16.) * .75, t) * vec3(.85, .95, 1.) + star((p + k * 9.) * 1.3 + 31., t) * vec3(.4, .55, .7);
        c += curtain((p + k * 6.) * .34 + vec2(t * .02, .55), 2., t) * .5;
        c += curtain((p + k * 3.) * .55 + vec2(-t * .03, .5), 1., t) * .7;
        c += curtain((p + k * 1.1) * .95 + vec2(t * .05, .62), 0., t) * (.5 + .35 * uNear);
        // light running round the rim, and frost creeping in from it
        float a = atan(vP.y, vP.x);
        c += vec3(.2, 1., .8) * exp(-(1. - r) * 9.) * (.55 + .45 * sin(a * 3. - t * 1.7) * sin(a * 5. + t * 1.1)) * (.7 + uNear);
        vec2 cell = floor(vP.xy / .047); float h = h2(cell), edge = r + (h - .5) * .2 + .05 * sin(a * 11.) - .05 * uNear;
        c = mix(c, mix(vec3(.42, .72, .92), vec3(.93, .99, 1.), h2(cell + 5.)), smoothstep(.93, 1.02, edge) * .85);
        c += (abs(w) * .5 + uOpen * (1.1 - r * .4)) * vec3(.55, 1., .92);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

export class Gate {
  constructor(g, scene) {
    Object.assign(this, { g, id: "gate", hover: false, near: 0, open: 0, rip: 0, ripT: 9, told: 0, inside: false, enter: () => {} });
    this.root = new THREE.Group(); this.root.position.set(GX, 0, GZ); this.root.rotation.y = GA; scene.add(this.root);
    this.mat = voxMat(); this.ring = new THREE.Mesh(carve(), this.mat);
    this.pane = new THREE.Mesh(new THREE.CircleGeometry(R + 0.03, 48), pane()); this.pane.position.y = MID;
    const c = new Vox(3, 8, 3); c.box(1, 0, 1, 1, 7, 1, 0xffffff).box(0, 2, 1, 2, 5, 1, 0xd6f0ff).box(1, 2, 0, 1, 5, 2, 0xa9d8f7).set(1, 4, 1, LAMP + 0x9dffe6);
    this.shards = new THREE.InstancedMesh(c.mesh({ s: 0.034, oy: 4 }), voxMat(), 14); this.shards.frustumCulled = false; this.spinAt = 0;
    this.root.add(this.ring, this.pane, this.shards);
    for (let x = -2.45; x <= 2.45; x += 0.1) if (Math.abs(x) > 0.92) g.world.block(...this.at(x, 0), 0.24); else g.world.block(...this.at(x, -0.42), 0.12);
    this.light = new THREE.Vector3(...this.xyz(0, 1.5, 0.9));
    this.front = this.at(0, 2.1);
    this._mid = new THREE.Vector3(GX, MID, GZ); this._top = new THREE.Vector3(...this.xyz(0, 1.75, 0.5));
  }
  // from the gate's own left-right and in-out to the village's x and z, and back
  at(x, z) { return [GX + x * cos + z * sin, GZ - x * sin + z * cos]; }
  xyz(x, y, z) { const [a, b] = this.at(x, z); return [a, y, b]; }
  local(p) { const x = p.x - GX, z = p.z - GZ; return { x: x * cos - z * sin, y: (p.y || 0) - MID, z: x * sin + z * cos }; }
  mid() { return this._mid; }
  top() { return this._top; }
  // Where a pointing ray meets the window, and whether something is touching it
  hit(o, d) { const a = this.local(o), dz = d.x * sin + d.z * cos; if (a.z < 0 || dz > -1e-3) return -1; const k = -a.z / dz, x = a.x + (d.x * cos - d.z * sin) * k, y = a.y + d.y * k; return Math.hypot(x, y) < R + 0.35 ? k : -1; }
  holds(p, grow = 0) { const a = this.local(p); return Math.abs(a.z) < 0.07 + grow && Math.hypot(a.x, a.y) < R - 0.05; }

  ripple(p, k = 1) { const a = this.local(p); this.pane.material.uniforms.uTouch.value.set(a.x, a.y, 0, 0); this.rip = k; this.ripT = 0; Sound.play("ripple", this._mid); }
  poke(how, p) {
    if (how !== "point") { this.ripple(p || this._mid, how === "boop" ? 0.7 : 1.2); return; }
    const a = this.local(this.g.head);
    if (a.z < 2.9) this.enter(); else this.g.goTo(...this.front, GA + Math.PI);
  }
  // Someone just came through: light it up behind them
  flare() { this.open = 1; }

  update(dt, head, playing) {
    const a = this.local(head), far = Math.hypot(a.x, a.z), u = this.pane.material.uniforms, t = this.g.time;
    const want = far < 5.5 ? 1 - Math.max(0, far - 1.2) / 4.3 : 0;
    this.near += (want + (this.hover ? 0.35 : 0) - this.near) * Math.min(1, dt * 3);
    this.open = Math.max(0, this.open - dt * 0.9); this.ripT += dt; this.rip *= Math.exp(-dt * 1.7);
    u.uNear.value = Math.min(1.2, this.near); u.uOpen.value = this.open * this.open; u.uTouch.value.z = this.rip; u.uTouch.value.w = this.ripT;
    if (Math.abs(this.near - (this.hummed || 0)) > 0.03) { this.hummed = this.near; Sound.hum(0.2 + this.near * 0.55); }
    this.mat.uniforms.uGlow.value = 0.9 + this.near * 0.7 + this.open; this.mat.uniforms.uHi.value = this.hover ? 0.12 : 0;
    // shards of ice circle the ring, faster as you come closer
    this.spinAt += dt * (0.16 + this.near * 0.55);
    const M = this.shards.instanceMatrix.array;
    for (let i = 0; i < 14; i++) {
      const w = this.spinAt * (i % 2 ? 1 : 0.8) + (i / 14) * 6.283, r = 2.12 + 0.16 * Math.sin(t * 0.7 + i * 2.4), k = 0.75 + 0.6 * hash(i, 1, 8), y = MID + Math.sin(w) * r, e = w - 1.5708 + Math.sin(t + i) * 0.25, z = 0.32 + 0.16 * Math.sin(t * 0.9 + i), o = i * 16, q = y < 0.12 ? 0 : k;
      M.fill(0, o, o + 16); M[o] = M[o + 5] = Math.cos(e) * q; M[o + 1] = Math.sin(e) * q; M[o + 4] = -Math.sin(e) * q; M[o + 10] = q; M[o + 12] = Math.cos(w) * r; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
    }
    this.shards.instanceMatrix.needsUpdate = true;
    // snow near it falls upwards, and then in
    if (far < 16 && Math.random() < dt * (7 + this.near * 26)) { const w = Math.random() * 6.283, r = 1.2 + Math.random() * 1.3, [x, y, z] = this.xyz(Math.cos(w) * r, Math.max(0.05, MID + Math.sin(w) * r * 0.9 - 0.5), 0.25 + Math.random() * 0.9); this.g.fx.add({ x, y, z, vx: -Math.cos(w) * cos * 0.35 - sin * 0.3, vz: Math.cos(w) * sin * 0.35 - cos * 0.3, vy: 0.55 + Math.random() * 0.5, g: 0.2, drag: 0.4, s: 0.018 + Math.random() * 0.022, life: 1.1 + Math.random() * 0.7, c: Math.random() < 0.5 ? 0xffffff : 0x9dffe6, glow: true, floor: false }); }
    // stepping in
    const was = this.inside; this.inside = a.z > -0.7 && a.z < 0.46 && Math.abs(a.x) < 1.15;
    if (playing) return this.inside && !was;
    this.told -= dt;
    if ((far < 4.2 || this.hover) && this.told < 0 && !this.inside) { this.told = 14; this.g.bubbles.say(this, this.g.vr && !this.hover ? "Step in to choose a game" : a.z < 2.9 ? "Step in to choose a game" : "The Aurora Gate", 3.4); }
    if (this.inside && !was) this.enter();
    return false;
  }
}
