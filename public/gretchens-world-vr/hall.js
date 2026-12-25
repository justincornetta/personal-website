// Where the gate leads: a raft of ice adrift under the northern lights, with a
// snow globe for every game. Pick one and it takes you in. While a game gets
// ready this is the loading screen, and the globe shows how far along it is.
import * as THREE from "three";
import { U, Vox, cubeGeo, groundMat, hash, jit, shade, LAMP, TWK, voxMat } from "./voxel.js";
import { canvasPlane } from "./fx.js";
import { AURORA } from "./gate.js";
import { Sound } from "./sound.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0], ease = (k) => k * k * (3 - 2 * k), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GLASS = 0.46, CUBE = 0.0145, SNOW = jit(0xf4f8ff, 0.03), DOTS = 40;

/* ---------------------------------------------------------------- what's inside the globes */
// Little people, 9 cubes tall
function folk(coat, hat, eyes = 0x1b1b22) {
  const v = new Vox(6, 11, 5);
  v.box(1, 0, 1, 1, 1, 3, 0x3a2a22).box(4, 0, 1, 4, 1, 3, 0x3a2a22).box(1, 2, 1, 4, 5, 3, coat).box(1, 6, 1, 4, 8, 3, 0xf2c79a).box(0, 3, 2, 0, 5, 2, coat).box(5, 3, 2, 5, 5, 2, coat);
  v.set(1, 7, 4, eyes).set(4, 7, 4, eyes).box(1, 9, 1, 4, 9, 3, hat).box(2, 10, 2, 3, 10, 2, hat);
  return v.mesh({ s: CUBE });
}
function hut(v, x, z, w, d, h, wall, roof, win) {
  v.box(x, 3, z, x + w - 1, 2 + h, z + d - 1, (a, y) => (y % 3 === 2 ? shade(wall, 0.82) : wall));
  for (let k = 0; k <= w / 2 + 1; k++) v.box(x - 1 + k, 3 + h + k, z - 1, x + w - k, 3 + h + k, z + d, k % 2 ? roof : shade(roof, 0.88));
  v.box(x - 1, 3 + h, z + d, x + w, 3 + h, z + d, SNOW).box(x + (w >> 1) - 1, 3, z + d - 1, x + (w >> 1), 6, z + d - 1, 0x3a2413);
  if (w > 7) v.box(x + 1, 5, z + d - 1, x + 2, 6, z + d - 1, win).box(x + w - 3, 5, z + d - 1, x + w - 2, 6, z + d - 1, win);
}
function pine(v, x, z, h) { v.box(x, 3, z, x, 5, z, 0x4a2c17); for (let y = 0; y < h; y++) { const r = 3.6 * (1 - (y % 4) / 6) * (1 - y / (h + 1)); v.cyl(x + 0.5, z + 0.5, 5 + y, 5 + y, r, r, (a, b, c) => (hash(a, b, c) > 0.72 ? 0xf2f7ff : 0x2b7a3c)); } }
function ground(v, col) { for (let z = 0; z < 60; z++) for (let x = 0; x < 60; x++) { const r = Math.hypot(x - 29.5, z - 29.5); if (r < 26.5) for (let y = 0; y < 3; y++) v.set(x, y, z, col(x, y, z, r)); } }

// Each one: a still scene in cubes, the people who live there, and how they move
const SCENES = {
  survival(add) {
    const v = new Vox(60, 34, 60), RED = LAMP + 0xff3b22;
    ground(v, (x, y, z, r) => (hash(x >> 1, 2, z >> 1) > 0.9 && r > 6 ? 0xa3202a : r < 7 ? 0xb9a9a4 : SNOW(x, y, z)));
    hut(v, 8, 12, 14, 10, 8, 0x6d4a35, 0x3b2620, RED); hut(v, 37, 10, 13, 10, 9, 0x72757f, 0x2f2a33, RED); hut(v, 24, 5, 10, 7, 7, 0x5d3b20, 0x54402a, RED);
    v.box(40, 20, 12, 49, 27, 16, null); // somebody's roof has had a bad night
    pine(v, 10, 36, 13); pine(v, 49, 34, 11); v.box(24, 3, 34, 35, 4, 35, 0x7a4a24).box(25, 5, 34, 27, 5, 34, 0x8f5a2e).box(32, 5, 35, 34, 6, 35, 0x8f5a2e); // a barricade
    add(v);
    const you = add(folk(0x2f6fd0, 0xe0313a)), them = [0x8f5a2e, 0x7a4fd0, 0x2f8f3c, 0xd99a2b, 0x3f7fc0].map((c, i) => add(folk(c, shade(c, 0.6), i % 2 ? RED : LAMP + 0xffc020)));
    const shot = add(new Vox(1, 1, 3).box(0, 0, 0, 0, 0, 2, LAMP + 0xffe07a).mesh({ s: CUBE }));
    return (t, k) => {
      const w = Math.floor(t * 1.7), at = w % 5, f = (t * 1.7) % 1;
      them.forEach((m, i) => { const a = t * 0.32 + i * 1.257, hit = i === at && f > 0.42, r = 0.27 - 0.09 * Math.abs(Math.sin(t * 0.5 + i * 2)); m.position.set(Math.cos(a) * r, 0.045 + Math.abs(Math.sin(t * 7 + i)) * 0.012 + (hit ? Math.sin((f - 0.42) * 5.4) * 0.05 : 0), 0.03 + Math.sin(a) * r * 0.9); m.rotation.set(hit ? -0.9 * Math.sin((f - 0.42) * 5.4) : 0, Math.atan2(-m.position.x, 0.03 - m.position.z), 0); });
      const p = them[at].position, a = Math.atan2(p.x, p.z - 0.03); you.position.set(0, 0.045, 0.03); you.rotation.y = a;
      shot.visible = f < 0.42; const q = f / 0.42; shot.position.set(p.x * q, 0.1, 0.03 + (p.z - 0.03) * q); shot.rotation.y = a; you.scale.setScalar(1.15 + k * 0.1);
    };
  },
  boxing(add) {
    const v = new Vox(60, 34, 60), GOLD = 0xf5c542;
    ground(v, SNOW);
    v.cyl(30, 30, 3, 6, 15.5, 15.5, (x, y) => [0x8f1a24, 0x8f1a24, 0xb3202a, 0x2c4f93][y - 3]); v.cyl(30, 30, 6, 6, 9, 9, 0xe9eefc).cyl(30, 30, 6, 6, 7.6, 7.6, 0x2c4f93);
    for (let i = 0; i < 6; i++) { // posts, and wire between them
      const a = (i / 6) * 6.283 + 0.5236, b = a + 1.0472, x = 30 + Math.cos(a) * 14.4, z = 30 + Math.sin(a) * 14.4, x2 = 30 + Math.cos(b) * 14.4, z2 = 30 + Math.sin(b) * 14.4;
      v.box(Math.floor(x), 6, Math.floor(z), Math.floor(x), 15, Math.floor(z), GOLD);
      for (let k = 0; k <= 30; k++) for (const y of i === 1 ? [8] : [8, 11, 14]) if (y === 14 || k % 2) v.set(Math.floor(x + ((x2 - x) * k) / 30), y, Math.floor(z + ((z2 - z) * k) / 30), y === 14 ? 0xe0313a : 0xb9c3d6);
    }
    for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283; if (Math.sin(a) > 0.72) continue; const r = 19.5 + (i % 2) * 3.4, x = Math.floor(30 + Math.cos(a) * r), z = Math.floor(30 + Math.sin(a) * r), c = [0xe0313a, 0x2f8f3c, 0x3f7fc0, 0x7a4fd0, 0xd99a2b][i % 5], h = 3 + (i % 2) * 2; v.box(x, 3, z, x + 1, h + 2, z + 1, c).box(x, h + 3, z, x + 1, h + 4, z + 1, 0xf2c79a).box(x, h + 5, z, x + 1, h + 5, z + 1, shade(c, 0.7)); }
    for (const x of [16, 43]) v.box(x, 3, 14, x, 25, 14, 0x33363d).box(x - 2, 26, 13, x + 2, 27, 15, LAMP + 0xfff3c4);
    add(v);
    const A = add(folk(0xe0313a, 0xb3202a)), B = add(folk(0x3f7fc0, 0x2c4f93)), g = (c) => add(new Vox(3, 3, 3).box(0, 0, 0, 2, 2, 2, c).mesh({ s: CUBE * 0.9, oy: 1.5 })), G = [g(0xff5a4f), g(0xff5a4f), g(0x5ad1ff), g(0x5ad1ff)];
    return (t, k) => {
      const w = Math.floor(t * 1.5), f = (t * 1.5) % 1, turn = Math.sin(t * 0.35) * 0.9 + 0.6, by = w % 2, hand = (w >> 1) % 2, reach = Math.sin(Math.min(1, f * 2.2) * 3.1416);
      [A, B].forEach((m, i) => {
        const s = i ? -1 : 1, hit = by !== i && f > 0.2 && f < 0.6 ? Math.sin((f - 0.2) * 7.85) : 0, r = 0.085 + hit * 0.02, x = Math.cos(turn) * r * s, z = Math.sin(turn) * r * s, a = Math.atan2(-x, -z);
        m.position.set(x, 0.1 + Math.abs(Math.sin(t * 6 + i * 2)) * 0.01, z); m.rotation.set(-hit * 0.5, a, 0); m.scale.setScalar(1.25 + k * 0.08);
        for (const h of [0, 1]) { const e = by === i && hand === h ? reach : 0, o = h ? 1 : -1, d = 0.05 + e * 0.075, side = 0.045 * o * (1 - e * 0.8); G[i * 2 + h].position.set(x + Math.sin(a) * d + Math.cos(a) * side, 0.185 + e * 0.01, z + Math.cos(a) * d - Math.sin(a) * side); G[i * 2 + h].rotation.y = a; }
      });
    };
  },
  town(add) {
    const v = new Vox(60, 36, 60), WARM = LAMP + 0xffc65a;
    ground(v, (x, y, z, r) => (Math.hypot(x - 17, (z - 42) * 1.3) < 6.4 ? 0x9fd2f0 : Math.abs(x - 30 + Math.sin(z * 0.3)) < 2.6 && r < 24 && z > 22 ? 0xb4bccd : SNOW(x, y, z)));
    hut(v, 24, 9, 15, 11, 10, 0x9a9da6, 0x5a3a2c, WARM); hut(v, 40, 24, 12, 11, 7, 0x83502a, 0x8a2f2a, WARM); hut(v, 8, 17, 12, 10, 7, 0x9c6433, 0xd9b04c, WARM);
    v.box(16, 3, 33, 16, 5, 33, 0x4a2c17); for (let y = 0; y < 17; y++) { const r = 5.2 * (1 - (y % 5) / 8) * (1 - y / 18); v.cyl(16.5, 33.5, 5 + y, 5 + y, r, r, (a, b, c) => (hash(a, b, c) > 0.87 ? TWK + pick([0xff5a4f, 0xffd23f, 0x5ad1ff]) : 0x2f8f3c)); } v.box(16, 22, 33, 16, 23, 33, LAMP + 0xffe07a);
    v.ball(40, 4.6, 44, 2.6, 2.6, 2.6, 0xffffff).ball(40, 8.4, 44, 1.9, 1.9, 1.9, 0xffffff).set(40, 9, 46, 0xff8a2b).box(39, 11, 43, 41, 11, 45, 0x1b1b22);
    add(v);
    const a = add(folk(0xf5c542, 0x3cb043)), b = add(folk(0xe0313a, 0xffffff)), c = add(folk(0x3f7fc0, 0xe0313a));
    return (t) => [[a, 0.02, 0.12, 0.5], [b, -0.06, 0.2, 2.4], [c, 0.13, 0.05, -2]].forEach(([m, x, z, w], i) => { const q = t * 0.5 + i * 2; m.position.set(x + Math.sin(q) * 0.035, 0.045 + Math.abs(Math.sin(t * 4 + i * 2)) * 0.012, z + Math.cos(q) * 0.03); m.rotation.y = w + Math.sin(q * 0.7) * 0.8; });
  },
};
const LINES = { survival: ["That one bites.", "Pack a lunch. And a shield."], boxing: ["Ooh, I referee that one!", "Three rounds. I count every point."], town: ["Going home? Cocoa's still warm."] };

/* ---------------------------------------------------------------- glass, snow, sky */
const glass = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uHot: { value: 0 }, uCol: { value: new THREE.Color(0x9fe8ff) } },
  vertexShader: `varying vec3 vN, vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uHot; uniform vec3 uCol; varying vec3 vN, vW;
    void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vW), r = reflect(-v, n);
      float f = pow(1. - abs(dot(n, v)), 2.4);
      vec3 q = abs(r - normalize(vec3(-.55, .72, .5))); float win = step(max(q.x, max(q.y, q.z)), .13) * step(.018, abs(r.x + .5)); // a little window, reflected
      gl_FragColor = vec4(uCol * f * (.7 + uHot * .8) + vec3(.8, .95, 1.) * win * .5 + uCol * uHot * .05, 1.);
      #include <colorspace_fragment>
    }`,
});
const SEEDS = (() => { const s = new Float32Array(70 * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); return s; })();
function flurry(uTurn) { // snow that lives in the globe, and swirls when it's stirred
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("seed", new THREE.InstancedBufferAttribute(SEEDS, 4)); g.instanceCount = 70;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uTurn },
    vertexShader: `attribute vec4 seed; uniform float uTime, uTurn;
      void main() {
        float r = sqrt(seed.x), a = seed.z * 6.283 + uTurn * (1.2 - r * .5) + sin(uTime * .7 + seed.w * 40.) * .15, y = 1. - mod(seed.y * 2. + uTime * (.08 + seed.w * .1) + uTurn * .12, 2.);
        vec3 p = vec3(cos(a) * r, y, sin(a) * r) * .94;
        float s = (.006 + .007 * seed.w) * length(modelMatrix[0].xyz); if (length(p) > .93 || p.y < -.55) s = 0.;
        vec4 mv = modelViewMatrix * vec4(p * ${GLASS}, 1.); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `void main() { gl_FragColor = vec4(1.); }`,
  }));
  m.frustumCulled = false; return m;
}
function heaven() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime },
    vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform float uTime; varying vec3 vD;
      ${AURORA}
      void main() {
        vec3 d = normalize(vD); float az = atan(d.x, -d.z), x = 3.4 * sin(az) + 1.5 * cos(az * 2.) + .8 * sin(az * 3.), e = d.y * 3.2;
        vec3 c = mix(vec3(.018, .075, .115), vec3(.008, .012, .05), clamp(d.y * 1.2 + .3, 0., 1.));
        c = mix(c, vec3(.004, .02, .04), smoothstep(-.02, -.7, d.y));
        c += (curtain(vec2(x * 1.1 + uTime * .02, e - .75), 0., uTime) * .55 + curtain(vec2(x * .8 - uTime * .015, e * 1.1 - 1.7), 1., uTime) * .4) * smoothstep(1., .5, d.y);
        c += (h2(gl_FragCoord.xy) - .5) / 300.;
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}

/* ---------------------------------------------------------------- one globe */
class Globe {
  constructor(hall, o) {
    Object.assign(this, { hall, hot: 0, up: 0, sink: 0, stir: 0, turn: { value: rnd(0, 9) }, over: false, said: 0 }, o);
    this.root = new THREE.Group(); this.ball = new THREE.Group(); this.root.add(this.ball); hall.root.add(this.root);
    this.mat = voxMat();
    const add = (q) => { const m = new THREE.Mesh(q.isBufferGeometry ? q : q.mesh({ s: CUBE, seen: (x, y, z, f) => f !== 3 }), this.mat); this.inner.add(m); return m; };
    this.inner = new THREE.Group(); this.inner.position.y = -0.21; this.ball.add(this.inner); this.act = SCENES[o.id] ? SCENES[o.id](add) : () => {};
    this.glass = new THREE.Mesh(new THREE.SphereGeometry(GLASS, 36, 24), glass()); this.glass.material.uniforms.uCol.value.set(o.col); this.glass.renderOrder = 12; this.ball.add(this.glass, flurry(this.turn));
    // a brass foot with little lights in it
    const f = new Vox(44, 7, 44), rim = LAMP + o.col; f.cyl(22, 22, 0, 1, 21, 20, 0x9a6418).cyl(22, 22, 2, 4, 17.5, 18.5, (x, y, z) => (y === 3 && ((Math.atan2(z - 21.5, x - 21.5) * 6.4 + 60) | 0) % 4 === 0 ? rim : 0xd99a2b)).cyl(22, 22, 5, 6, 20, 19, 0xf0bd4a);
    this.foot = new THREE.Mesh(f.mesh({ s: 0.0155, seen: (x, y, z, q) => q !== 3 }), this.mat); this.foot.position.y = -0.47; this.ball.add(this.foot);
    this.sign = canvasPlane(1000, 330, 0.00108); this.sign.m.renderOrder = 22; this.root.add(this.sign.m); this.write();
  }
  write(line = this.line) {
    const { g, c, tex } = this.sign; g.clearRect(0, 0, c.width, c.height); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.font = "700 168px 'Mountains of Christmas', serif"; g.lineWidth = 22; g.strokeStyle = "#07111f"; g.strokeText(this.name, 500, 118); g.fillStyle = "#fff"; g.fillText(this.name, 500, 118);
    let px = 46; g.font = `${px}px Monocraft, monospace`; const w = g.measureText(line).width; if (w > 960) g.font = `${(px * 960) / w | 0}px Monocraft, monospace`;
    g.lineWidth = 14; g.strokeText(line, 500, 262); g.fillStyle = "#" + new THREE.Color(this.col).getHexString(); g.fillText(line, 500, 262); tex.needsUpdate = true; this.wrote = line;
  }
  mid() { return this.root.getWorldPosition(this._m || (this._m = V())); }
  update(dt, t, head) {
    this.hot += ((this.over ? 1 : 0) - this.hot) * Math.min(1, dt * 8); this.stir = Math.max(0, this.stir - dt * 0.55); this.turn.value += dt * (0.25 + this.hot * 0.9 + this.stir * 7);
    this.act(t * (1 + this.hot * 0.25), this.hot);
    const s = this.size * (1 + this.hot * 0.07) * (1 - this.sink); this.ball.scale.setScalar(Math.max(0.001, s)); this.ball.visible = this.sink < 0.98;
    this.ball.position.y = Math.sin(t * 0.9 + this.x * 3) * 0.012 + this.hot * 0.05 - this.sink * 0.6; this.ball.rotation.y = this.face + Math.sin(t * 0.3 + this.x) * 0.16;
    this.glass.material.uniforms.uHot.value = this.hot + this.stir * 0.6; this.mat.uniforms.uGlow.value = 1 + this.hot * 0.5; this.mat.uniforms.uHi.value = this.hot * 0.1;
    const m = this.sign.m, k = 1 - Math.min(1, this.sink * 2); m.visible = k > 0.02; m.material.opacity = k * (0.82 + this.hot * 0.18); m.scale.setScalar((0.86 + 0.14 * this.size) * (1 + this.hot * 0.06)); this.lift = (this.lift || 0) + ((this === this.hall.sel ? 0.17 : 0) - (this.lift || 0)) * Math.min(1, dt * 5); m.position.set(0, GLASS * this.size + 0.23 + this.hot * 0.05 + this.lift, 0.05); m.lookAt(head.x, m.getWorldPosition(this._s || (this._s = V())).y, head.z);
  }
  // Where a pointing ray meets the glass
  hit(o, d) { const m = this.mid(), x = m.x - o.x, y = m.y - o.y, z = m.z - o.z, k = x * d.x + y * d.y + z * d.z, r = GLASS * this.size * 1.12, q = x * x + y * y + z * z - k * k; return this.sink < 0.3 && k > 0 && q < r * r ? Math.max(0.05, k - Math.sqrt(r * r - q)) : -1; }
}

/* ---------------------------------------------------------------- the hall itself */
export class Hall {
  constructor(kit, host, games) {
    Object.assign(this, { kit, host, g: kit.g, on: false, over: true, ownsCamera: true, elsewhere: true, state: "off", t: 0, clock: 0, vr: false, drag: null, sel: null, look: { yaw: 0, pitch: 0 } });
    this.root = new THREE.Group(); this.root.visible = false; kit.scene.add(this.root);
    this.scenery();
    // the games in an arc in front of you, and the way home low in the middle
    const n = games.length, all = games.map((e, i) => ({ ...e, a: (i - (n - 1) / 2) * 0.98, d: 2.05, y: 1.32, size: 1 }));
    all.push({ id: "town", name: "Back to town", line: "Friendly. No fighting.", col: 0xffd98a, a: 0, d: 1.72, y: 0.93, size: 0.56 });
    this.globes = all.map((e) => { const x = Math.sin(e.a) * e.d, z = -Math.cos(e.a) * e.d, q = new Globe(this, { ...e, x, z, face: -e.a }); q.root.position.set(x, e.y, z); q.home = V(x, e.y, z); return q; });
    this.stands();
    this.panel = canvasPlane(1400, 400, 0.00118); this.panel.m.renderOrder = 23; this.root.add(this.panel.m);
    // the loading ring: forty cubes round the globe
    const cube = cubeGeo(1); this.tint = new THREE.InstancedBufferAttribute(new Uint8Array(DOTS * 4), 4, true); cube.setAttribute("itint", this.tint);
    this.ring = new THREE.InstancedMesh(cube, voxMat(true), DOTS); this.ring.frustumCulled = false; this.ring.visible = false; this.root.add(this.ring);
  }

  scenery() {
    this.root.add(heaven());
    const st = []; for (let i = 0; i < 620; i++) { const a = hash(i, 41, 1) * 6.283, e = -0.75 + hash(i, 42, 1) * 2.2, r = 170; st.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(st, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdcecff, size: 3, sizeAttenuation: false, transparent: true, depthWrite: false })); stars.frustumCulled = false; stars.renderOrder = 6; this.root.add(stars);
    // underfoot: the same old blue stone as in front of the gate, with one great snowflake
    const N = 256, span = 6.8, px = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * span, z = ((j + 0.5) / N - 0.5) * span, r = Math.hypot(x, z), a = Math.atan2(x, -z), w = (((a / 1.0472 + 6.5) % 1) - 0.5) * 1.0472, along = Math.cos(w) * r, side = Math.abs(Math.sin(w) * r), h1 = hash(i, 1, j);
      const arm = side < 0.045 && along < 2.35 && along > 0.3, twig = [0.8, 1.3, 1.8].some((k) => along > k && Math.abs(along - k - side * 0.7) < 0.045 && side < 0.52 - k * 0.12), ring = Math.abs(r - 2.5) < 0.05 || Math.abs(r - 0.3) < 0.04 || Math.abs(r - 0.18) < 0.02;
      const st2 = hash(Math.floor(r / 0.34), 8, Math.floor((a + 3.2) * (2 + r * 2.1))), snow = r > 2.62 + (hash(i >> 3, 4, j >> 3) - 0.5) * 0.3;
      let c = snow ? [236 + h1 * 12, 243 + h1 * 8, 253] : arm || twig || ring ? [206 + h1 * 20, 242, 255] : [70 + st2 * 26, 96 + st2 * 28, 134 + st2 * 26];
      const shadow = [[-2.05, -1.75, 0.42], ...[-0.49, 0.49].map((q) => [Math.sin(q) * 2.05, -Math.cos(q) * 2.05, 0.52]), [0, -1.72, 0.36]].reduce((m, [a1, b1, q]) => Math.min(m, clamp((Math.hypot(x - a1, z - b1) - q * 0.7) / (q * 0.6))), 1);
      c = c.map((q) => q * (0.5 + 0.5 * shadow)); const o = (i + N * j) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
    const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
    const disc = new THREE.CircleGeometry(3.32, 56); disc.rotateX(-Math.PI / 2); const uv = disc.attributes.uv, p = disc.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / span + 0.5, p.getZ(i) / span + 0.5);
    const floor = new THREE.Mesh(disc, groundMat(tex)); floor.renderOrder = 1; this.root.add(floor);
    // shards of ice standing round the edge, low in front so you can see out
    const c = new Vox(7, 18, 7); for (let y = 0; y < 18; y++) { const r = 3.4 * (1 - y / 19); for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) if (Math.abs(x - 3) + Math.abs(z - 3) <= r * 1.25) c.set(x, y, z, shade(y > 13 ? 0xeafaff : 0x9fd0f4, 0.9 + 0.2 * hash(x, y, z))); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), spikes = new THREE.InstancedMesh(c.mesh({ s: 0.055, seen: (x, y, z, f) => f !== 3 }), voxMat(), 58);
    for (let i = 0; i < 58; i++) { const a = (i / 58) * 6.283 + hash(i, 1, 3) * 0.08, front = Math.cos(a) > 0.35, k = front ? 0.22 + hash(i, 2, 3) * 0.3 : 0.4 + hash(i, 2, 3) * 0.95, r = 3.1 + hash(i, 3, 3) * 0.3; spikes.setMatrixAt(i, M.compose(V(Math.sin(a) * r, -0.06, -Math.cos(a) * r), Q.setFromEuler(E.set((hash(i, 4, 3) - 0.5) * 0.5 - Math.cos(a) * 0.16, a, (hash(i, 5, 3) - 0.5) * 0.5)), V(k * (0.8 + hash(i, 6, 3) * 0.5), k, k))); }
    spikes.computeBoundingSphere(); this.root.add(spikes);
    // other rafts drift past, somebody home on every one
    const v = new Vox(24, 26, 24); for (let z = 0; z < 24; z++) for (let x = 0; x < 24; x++) { const r = Math.hypot(x - 11.5, z - 11.5), d = Math.floor((10.6 - r) * 1.05 + hash(x, 3, z) * 3); if (r < 11) for (let y = Math.max(0, 11 - d); y < 12; y++) v.set(x, y, z, y > 10 ? SNOW(x, y, z) : shade(0x6f9cc8, 0.75 + 0.3 * hash(x, y, z) + y * 0.02)); }
    v.box(6, 12, 7, 12, 15, 12, 0x83502a).box(8, 13, 13, 8, 14, 13, null).box(8, 13, 12, 8, 14, 12, LAMP + 0xffc65a).box(11, 13, 12, 11, 14, 12, LAMP + 0xffc65a); for (let k = 0; k < 5; k++) v.box(5 + k, 16 + k, 6, 13 - k, 16 + k, 13, k === 4 ? 0x7f1219 : SNOW);
    for (const [x, z, h] of [[17, 8, 11], [16, 16, 8]]) { v.box(x, 12, z, x, 13, z, 0x4a2c17); for (let y = 0; y < h; y++) { const r = 3 * (1 - (y % 3) / 5) * (1 - y / (h + 1)); v.cyl(x + 0.5, z + 0.5, 13 + y, 13 + y, r, r, (a, b, e) => (hash(a, b, e) > 0.7 ? 0xf2f7ff : 0x2b7a3c)); } }
    this.isles = new THREE.InstancedMesh(v.mesh({ s: 0.34 }), voxMat(), 8); this.isles.frustumCulled = false; this.root.add(this.isles);
    this.isleAt = [[-13, 1.5, -21, 1], [11, 4.6, -26, 0.9], [2.5, -4, -19, 0.8], [22, -1, -13, 1.1], [-24, 5, -9, 0.9], [17, 3, 15, 1.1], [-15, -2, 17, 1], [2, 7, 25, 0.8]];
  }
  stands() {
    const v = new Vox(16, 14, 16); v.cyl(8, 8, 0, 1, 7.6, 7, 0x3f7fc0).cyl(8, 8, 2, 11, 4.6, 4.6, (x, y, z) => shade(y % 5 === 4 ? 0x7fb4e4 : 0xcdeaff, 0.92 + 0.14 * hash(x, y, z))).cyl(8, 8, 12, 13, 6.4, 7.2, 0xb9def8); v.box(7, 5, 12, 8, 6, 12, TWK + 0x5dffd0);
    const m = new THREE.InstancedMesh(v.mesh({ s: 0.06, seen: (x, y, z, f) => f !== 3 }), voxMat(), this.globes.length), M = new THREE.Matrix4();
    this.globes.forEach((q, i) => m.setMatrixAt(i, M.compose(V(q.x, 0, q.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), q.face), V(0.6 + 0.4 * q.size, (q.y - 0.475 * q.size) / 0.84, 0.6 + 0.4 * q.size)))); m.computeBoundingSphere(); this.root.add(m);
  }

  /* ------------------------------------------------------------ in and out */
  start(vr) {
    Object.assign(this, { vr, on: true, state: "choose", t: 0, sel: null, wait: false, drag: null, words: "" }); this.root.visible = true; this.ring.visible = false;
    this.slim = !vr && innerWidth < innerHeight * 0.8; // a phone held upright: bigger titles, and Cornbot keeps quiet
    for (const q of this.globes) { q.sink = 1; q.over = false; q.sign.m.scale.setScalar(this.slim && q.id !== "town" ? 1.3 : 1); q.size = q.id === "town" ? 0.56 : 1; q.root.position.copy(q.home); q.write(); }
    const { g, kit } = this; g.dusk(1); this.mood();
    kit.put(0, 0.35, 0); Object.assign(this.look, { yaw: 0, pitch: -0.06 }); if (!vr) this.eye();
    // Cornbot came along
    const c = g.corn; this.hello = c.hello; c.hello = null; this.root.add(c.root); Object.assign(c, { x: -2.05, y: 0, z: -1.75 }); c.a = c.ta = Math.atan2(2.05, 2.1); c.root.visible = true; c.place();
    this.sayAt = 1.1; this.heading(); Sound.tune("hall");
  }
  stop() {
    this.on = false; this.state = "off"; this.root.visible = false; document.getElementById("view").style.cursor = "";
    const c = this.g.corn; c.hello = this.hello; this.g.scene.add(c.root); this.g.bubbles.clear(c);
    for (const h of this.kit.hands) h.beam.visible = h.dot.visible = false;
    if (!this.vr) this.kit.camera.position.set(0, 1.6, 0);
    this.kit.exit();
  }
  mood() { U.uSunCol.value.setRGB(0.1, 0.17, 0.26); U.uSkyCol.value.setRGB(0.11, 0.21, 0.32); U.uGndCol.value.setRGB(0.05, 0.09, 0.15); U.uFogCol.value.setRGB(0.012, 0.045, 0.085); }
  // On a screen: a step back if it's tall and narrow, so everything fits
  eye() { const { rig, camera } = this.kit, tall = innerWidth / innerHeight; rig.rotation.y = 0; rig.position.set(0, 0, tall < 0.8 ? 2.2 : tall < 1.3 ? 1.3 : 0.7); camera.position.set(0, 1.55, 0); camera.rotation.set(this.look.pitch, this.look.yaw, 0, "YXZ"); camera.updateMatrixWorld(true); }

  /* ------------------------------------------------------------ choosing */
  async pick(q) {
    if (!q || this.state !== "choose") return;
    if (q.needs && !q.needs(this.vr)) { Sound.play("nope", q.mid()); q.stir = 0.4; q.write("Needs a headset, or a mouse and keys"); return; }
    Object.assign(this, { state: "load", sel: q, t: 0, k: 0, ready: q.id === "town", words: q.id === "town" ? "" : "Shaking it up", tipAt: 0, tip: (Math.random() * 9) | 0 });
    for (const e of this.globes) e.over = false;
    q.stir = 1; Sound.play("shake", q.mid()); this.g.corn.wave = 2; this.g.corn.say(q.id === "town" ? "See you there!" : pick(["Good luck!", "In you go!", "Mind your head!"]), 2.2);
    if (this.ready) return;
    try { await this.host.load(q.id, (k, text) => { this.k = k; if (text) this.words = text; }); this.ready = true; this.k = 1; }
    catch (e) { console.warn("That game didn't load:", e); if (this.sel === q && this.state === "load") this.fail(q); }
  }
  fail(q) { Object.assign(this, { state: "choose", sel: null }); this.ring.visible = false; Sound.play("nope", q.mid()); q.write("It wouldn't open. Try again?"); this.heading(); }
  text(lines, back) { // [text, y, size, colour, font]
    const { g, c, tex } = this.panel; g.clearRect(0, 0, c.width, c.height); if (back) { g.fillStyle = "rgba(6,20,34,.86)"; g.fillRect(20, 30, 1360, 340); g.fillStyle = "#" + new THREE.Color(back).getHexString(); g.fillRect(20, 30, 1360, 8); g.fillRect(20, 362, 1360, 8); } g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.strokeStyle = "#07111f";
    for (const [t, y, size, col, fancy] of lines) { let px = size; const f = () => (g.font = fancy ? `700 ${px}px 'Mountains of Christmas', serif` : `${px}px Monocraft, monospace`); f(); const w = g.measureText(t).width; if (w > 1340) { px = ((px * 1340) / w) | 0; f(); } g.lineWidth = px * 0.24; g.strokeText(t, 700, y); g.fillStyle = col; g.fillText(t, 700, y); }
    tex.needsUpdate = true;
  }
  heading() {
    const { m } = this.panel, tap = !matchMedia("(any-pointer: fine)").matches;
    m.position.set(0, 2.42 + (this.slim ? 0.12 : 0), -2.5); m.rotation.set(0.08, 0, 0); m.scale.setScalar(this.slim ? 1.4 : 1);
    this.text([["Where to?", 130, 190, "#fff", true], [this.vr ? "Point at a globe and pull the trigger" : tap ? "Tap a globe" : "Click a globe", 300, this.slim ? 74 : 50, "#9dffe6"]]);
  }
  hover(q) { if (q && !q.over) { Sound.play("glass", q.mid()); if (q.wrote !== q.line) q.write(); if (this.clock > (this.sayAt2 || 0) && LINES[q.id] && this.t > 3 && !this.slim) { this.sayAt2 = this.clock + 7; this.g.corn.say(pick(LINES[q.id]), 2.4); } } for (const e of this.globes) e.over = e === q; }
  at(o, d) { let best = null, bk = 1e9; for (const q of this.globes) { const k = q.hit(o, d); if (k > 0 && k < bk) { bk = k; best = q; } } return best ? { q: best, k: bk } : null; }

  press(h, what, down) { if (down && what === "trigger" && h.over) { this.kit.buzz(h, 0.7, 70); this.pick(h.over); } }
  key(code, down) { if (!down) return; if (code === "Escape") this.host.leave("town"); const n = /^(Digit|Numpad)([1-9])$/.exec(code); if (n) this.pick(this.globes[n[2] - 1]); }
  pointer(kind, e) {
    if (kind === "down") { this.drag = { x: e.clientX, y: e.clientY, m: 0 }; return; }
    if (kind !== "move" && kind !== "up") return;
    const d = V((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(this.kit.camera), o = this.kit.camera.getWorldPosition(V()), at = this.state === "choose" ? this.at(o, d.sub(o).normalize()) : null;
    if (kind === "up") { if (this.drag && this.drag.m < 9 && at) this.pick(at.q); this.drag = null; return; }
    if (this.drag) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.m += Math.abs(dx) + Math.abs(dy); this.drag.x = e.clientX; this.drag.y = e.clientY; this.look.yaw += dx * 0.0042; this.look.pitch = clamp(this.look.pitch + dy * 0.0042, -1.1, 1.1); }
    if (this.state === "choose") this.hover(at && at.q); document.getElementById("view").style.cursor = at ? "pointer" : "grab";
  }

  /* ------------------------------------------------------------ every frame */
  hands(dt) {
    const { hands, turn, rig, track, buzz } = this.kit, head = this.g.head; let over = null; track();
    for (const h of hands) {
      if (!h.src) continue;
      const at = this.state === "choose" ? this.at(h.o, h.d) : null; if (at && at.q !== h.over) buzz(h, 0.25, 15); h.over = at && at.q; if (at) over = at.q;
      h.beam.visible = this.state === "choose"; h.beam.scale.set(0.0035, 0.0035, at ? at.k : 1.6); h.dot.visible = !!at; if (at) { h.dot.position.copy(h.o).addScaledVector(h.d, at.k); h.dot.scale.setScalar(1.3); }
      const ax = h.src.gamepad && h.src.gamepad.axes.length >= 4 ? h.src.gamepad.axes : null; if (!ax) continue;
      if (h.src.handedness === "right") { if (Math.abs(ax[2]) > 0.6 && h.snap) { h.snap = false; turn(-Math.sign(ax[2]) * (Math.PI / 6)); } else if (Math.abs(ax[2]) < 0.35) h.snap = true; }
      else if (Math.hypot(ax[2], ax[3]) > 0.16) { const z = this.g.gaze, f = Math.hypot(z.x, z.z) || 1, dx = ((-ax[3] * z.x - ax[2] * z.z) / f) * 1.7 * dt, dz = ((-ax[3] * z.z + ax[2] * z.x) / f) * 1.7 * dt, x = head.x + dx, y = head.z + dz; if (Math.hypot(x, y) < 2.5 && this.globes.every((q) => Math.hypot(x - q.x, y - q.z) > 0.6 || Math.hypot(head.x - q.x, head.z - q.z) < 0.6)) { rig.position.x += dx; rig.position.z += dz; head.x = x; head.z = y; } }
    }
    if (this.state === "choose") this.hover(over);
  }
  tick(dt, { vr }) {
    this.vr = vr; this.t += dt; this.clock += dt; const { g, sel } = this, t = this.clock, L = U.uLP.value, C = U.uLC.value;
    if (vr) this.hands(dt); else { this.look.yaw += ((this.kit.keys.has("ArrowLeft") ? 1 : 0) - (this.kit.keys.has("ArrowRight") ? 1 : 0)) * dt * 1.6; this.eye(); }
    // who stands where: they rise as you arrive, and step back for the one you choose
    this.globes.forEach((q, i) => {
      const rise = clamp((this.t - 0.25 - i * 0.16) / 0.7);
      if (this.state === "choose") q.sink = sel ? q.sink : Math.min(q.sink, 1 - ease(rise)); else if (q !== sel) q.sink = Math.min(1, q.sink + dt * 2.6);
      if (q === sel) { q.sink = Math.max(0, q.sink - dt * 3); const k = 1 - Math.exp(-dt * 4.2); if (this.state === "load") { q.root.position.lerp(this.spot || (this.spot = V(0, 1.42, -1.62)), k); q.size += (1.12 - q.size) * k; } }
      q.update(dt, t, g.head);
    });
    if (this.state === "load") this.loading(dt); else if (this.state === "dive") this.dive(dt);
    // rafts bobbing by, snow going the wrong way
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = V(0, 1, 0); this.isleAt.forEach(([x, y, z, k], i) => this.isles.setMatrixAt(i, M.compose(V(x + Math.sin(t * 0.05 + i) * 1.4, y + Math.sin(t * 0.22 + i * 1.7) * 0.5, z), Q.setFromAxisAngle(UP, i * 1.3 + t * 0.012), V(k, k, k)))); this.isles.instanceMatrix.needsUpdate = true;
    if (Math.random() < dt * 16) { const a = rnd(0, 6.283), r = rnd(1.6, 6); g.fx.add({ x: Math.cos(a) * r, y: rnd(-1.4, 0.2), z: Math.sin(a) * r, vx: rnd(-0.1, 0.1), vz: rnd(-0.1, 0.1), vy: rnd(0.3, 0.7), g: 0, drag: 0.05, s: rnd(0.012, 0.035), life: rnd(3, 6), c: pick([0xffffff, 0x9dffe6, 0xbfe0ff]), glow: true, floor: false }); }
    // light: the sky overhead, and each globe on whatever is near it
    C.forEach((c) => c.set(0, 0, 0)); L[0].set(0, 5.5, -1, 11); C[0].set(0.16, 0.85, 0.7).multiplyScalar(0.5 + 0.1 * Math.sin(t * 0.8));
    this.globes.forEach((q, i) => { if (i > 5) return; const m = q.mid(), c = this._c || (this._c = new THREE.Color()); c.set(q.col); L[1 + i].set(m.x, m.y + 0.2, m.z + 0.12, 2.5 * Math.max(0.7, q.size)); C[1 + i].set(c.r, c.g, c.b).multiplyScalar((1.05 + q.hot * 0.9 + q.stir * 0.5) * (1 - q.sink)); });
    // Cornbot
    if (this.sayAt && this.t > this.sayAt) { this.sayAt = 0; if (this.state === "choose" && !this.slim) { g.corn.wave = 2; g.corn.say(this.met ? pick(["Back again! Which one?", "Another go?"]) : "Every globe's a game. Pick one!", 3.6); this.met = true; } }
    g.corn.update(dt, g.head);
  }
  loading(dt) {
    const q = this.sel, m = q.root.position, town = q.id === "town"; this.shown = this.t < dt * 1.5 ? 0 : this.shown + (Math.min(this.k, this.t / 1.5) - this.shown) * Math.min(1, dt * 6);
    if (q.stir < 0.35) q.stir = 0.35;
    this.ring.visible = !town;
    if (!town) {
      const M = this.ring.instanceMatrix.array, c = new THREE.Color(q.col), r = 0.66;
      for (let i = 0; i < DOTS; i++) { const a = (i / DOTS) * 6.283, lit = i / DOTS < this.shown, now = lit && (i + 1) / DOTS >= this.shown, s = Math.min(1, this.t * 3) * (lit ? 0.038 : 0.026) * (now ? 1.7 + 0.4 * Math.sin(this.clock * 12) : 1), o = i * 16; M.fill(0, o, o + 16); M[o] = M[o + 5] = M[o + 10] = s; M[o + 12] = m.x + Math.sin(a) * r; M[o + 13] = m.y + Math.cos(a) * r - s / 2; M[o + 14] = m.z; M[o + 15] = 1; this.tint.array.set(lit ? [c.r * 255, c.g * 255, c.b * 255, 170] : [92, 140, 184, 170], i * 4); }
      this.ring.instanceMatrix.needsUpdate = this.tint.needsUpdate = true;
      if (this.clock > this.tipAt) { this.tipAt = this.clock + 4.2; this.tip++; this.said = null; }
      const tips = (q.tips && q.tips(this.vr)) || [""], tip = tips[this.tip % tips.length], key = this.words + tip;
      if (key !== this.said) { this.said = key; this.text([[this.words, 132, 74, "#fff"], [tip, 268, 48, "#9dffe6"]], q.col); }
      this.panel.m.position.set(0, 0.62, -1.22); this.panel.m.rotation.set(-0.42, 0, 0); this.panel.m.visible = true; // clear of the stands behind it
    } else this.panel.m.visible = false;
    if (this.ready && this.t > (town ? 0.7 : 1.9)) { this.state = "dive"; this.t = 0; this.shut = false; this.from = m.clone(); this.size0 = q.size; Sound.play("dive"); for (const h of this.kit.hands) this.kit.buzz(h, 0.5, 260); }
  }
  // The globe grows until it closes over you, and its little people are as tall
  // as you are, standing on the same floor
  dive() {
    const q = this.sel, h = this.g.head, k = clamp(this.t / 1.25), e = k ** 2.6, BIG = 8.4; this.ring.visible = false; this.panel.m.visible = false; q.stir = 0.5 * (1 - k); q.over = false;
    q.root.position.lerpVectors(this.from, this.to || (this.to = V()), e); this.to.set(h.x, 0.1665 * BIG, h.z - 2.15); q.size = this.size0 + (BIG - this.size0) * e;
    if (!this.shut && k > 0.78) { this.shut = true; this.host.swap(q.id); }
  }
}
