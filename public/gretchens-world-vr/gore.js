// The messy half of battle mode: chunks with weight, splatter on the snow, and
// bites taken out of whoever got hit. Blocky and silly on purpose.
import * as THREE from "three";
import { cubeGeo, voxMat } from "./voxel.js";
import { shy } from "./fx.js";

const rnd = (a, b) => a + Math.random() * (b - a);
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Chunks that tumble, bounce, come to rest and shrink away later.
export class Gibs {
  constructor(scene, world, eye, n = 620) {
    const geo = cubeGeo(1);
    this.tint = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true);
    geo.setAttribute("itint", this.tint);
    this.m = new THREE.InstancedMesh(geo, voxMat(true), n);
    this.m.instanceMatrix.array.fill(0);
    this.m.frustumCulled = false; this.m.visible = false;
    this.n = n; this.i = 0; this.world = world; this.eye = eye; this.onLand = null;
    this.p = Array.from({ length: n }, () => ({ on: 0 }));
    scene.add(this.m);
  }
  add(o) {
    const i = this.i++ % this.n, p = this.p[i], u = rnd(-1, 1), a = rnd(0, 6.283), q = Math.sqrt(1 - u * u);
    Object.assign(p, { on: 1, vx: 0, vy: 0, vz: 0, s: 0.05, c: 0xffffff, glow: false, wet: 0, life: 9, k: 1, r: rnd(0, 6), w: rnd(4, 16), ax: q * Math.cos(a), ay: u, az: q * Math.sin(a), bounce: 0.34 }, o);
    const C = this.tint.array, e = i * 4;
    C[e] = (p.c >> 16) & 255; C[e + 1] = (p.c >> 8) & 255; C[e + 2] = p.c & 255; C[e + 3] = p.glow || p.c > 0xffffff ? 170 : 0;
    this.tint.needsUpdate = true; this.write(i, p); this.m.visible = true;
  }
  write(i, p) {
    const M = this.m.instanceMatrix.array, o = i * 16, c = Math.cos(p.r), s = Math.sin(p.r), t = 1 - c, { ax: x, ay: y, az: z } = p, k = p.s * p.k * shy(this.eye, p, 0.4, 0.85);
    M[o] = (t * x * x + c) * k; M[o + 1] = (t * x * y + s * z) * k; M[o + 2] = (t * x * z - s * y) * k; M[o + 3] = 0;
    M[o + 4] = (t * x * y - s * z) * k; M[o + 5] = (t * y * y + c) * k; M[o + 6] = (t * y * z + s * x) * k; M[o + 7] = 0;
    M[o + 8] = (t * x * z + s * y) * k; M[o + 9] = (t * y * z - s * x) * k; M[o + 10] = (t * z * z + c) * k; M[o + 11] = 0;
    M[o + 12] = p.x; M[o + 13] = p.y; M[o + 14] = p.z; M[o + 15] = 1;
  }
  update(dt) {
    let any = false, alive = false;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (!p.on) continue;
      alive = true;
      if (p.on === 2) { p.life -= dt; if (p.life > 0) continue; p.on = 3; }
      any = true;
      if (p.on === 3) { p.k -= dt * 1.8; if (p.k <= 0) { p.k = 0; p.on = 0; } this.write(i, p); continue; }
      p.vy -= 10.5 * dt; p.r += p.w * dt;
      const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      if (this.world.solid(nx, p.y, nz)) { p.vx *= -0.3; p.vz *= -0.3; } else { p.x = nx; p.z = nz; }
      p.y += p.vy * dt;
      if (p.y < p.s * 0.45) {
        p.y = p.s * 0.45;
        if (p.wet && this.onLand) { this.onLand(p); p.wet = 0; }
        if (p.vy < -1.1) { p.vy *= -p.bounce; p.vx *= 0.55; p.vz *= 0.55; p.w *= 0.5; } else p.on = 2;
      }
      this.write(i, p);
    }
    if (any) this.m.instanceMatrix.needsUpdate = true;
    this.m.visible = alive;
  }
  clear() { for (const p of this.p) p.on = 0; this.m.instanceMatrix.array.fill(0); this.m.instanceMatrix.needsUpdate = true; this.m.visible = false; }
}

// Pools and splashes on the ground. The newest ones replace the oldest.
export class Splats {
  constructor(scene, n = 170) {
    const c = document.createElement("canvas"), N = 24; c.width = c.height = N;
    const g = c.getContext("2d"); g.fillStyle = "#fff";
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, a = Math.atan2(dy, dx), r = 6.4 + 1.9 * Math.sin(a * 3 + 0.6) + 1.5 * Math.sin(a * 7 + 2) + 0.9 * Math.sin(a * 11);
      const drop = [[3, 5, 1.6], [20, 7, 1.2], [18, 20, 1.7], [5, 19, 1.1], [12, 1.6, 1.1], [22, 14, 0.9]].some(([u, v, q]) => Math.hypot(x + 0.5 - u, y + 0.5 - v) < q);
      if (Math.hypot(dx, dy) < r || drop) g.fillRect(x, y, 1, 1);
    }
    const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), n);
    this.m.instanceMatrix.array.fill(0); this.m.frustumCulled = false; this.m.renderOrder = 3; this.m.visible = false;
    this.m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    this.i = 0; this.n = n; this.grow = []; this.col = new THREE.Color();
    scene.add(this.m);
  }
  put(x, z, r, c, secs = 0) {
    const i = this.i++ % this.n, a = Math.floor(rnd(0, 4)) * 1.5708 + rnd(-0.3, 0.3);
    this.grow = this.grow.filter((q) => q.i !== i);
    this.m.setColorAt(i, this.col.setHex(c & 0xffffff)); this.m.instanceColor.needsUpdate = true;
    const q = { i, x, z, r, a, t: 0, secs, y: 0.006 + (this.i % 60) * 0.00012 };
    this.write(q, secs ? 0.35 : 1); if (secs) this.grow.push(q);
    this.m.visible = true;
  }
  write(q, k) {
    const M = this.m.instanceMatrix.array, o = q.i * 16, s = q.r * 2 * k, c = Math.cos(q.a) * s, n = Math.sin(q.a) * s;
    M.fill(0, o, o + 16); M[o] = c; M[o + 2] = -n; M[o + 5] = 1; M[o + 8] = n; M[o + 10] = c; M[o + 12] = q.x; M[o + 13] = q.y; M[o + 14] = q.z; M[o + 15] = 1;
    this.m.instanceMatrix.needsUpdate = true;
  }
  update(dt, night) {
    this.m.material.color.setScalar(1 - night * 0.7);
    this.grow = this.grow.filter((q) => { q.t += dt; const k = Math.min(1, q.t / q.secs); this.write(q, 0.35 + 0.65 * Math.sqrt(k)); return k < 1; });
  }
  clear() { this.m.instanceMatrix.array.fill(0); this.m.instanceMatrix.needsUpdate = true; this.grow = []; this.m.visible = false; }
}

// Take a bite out of a model: clear a rough ball of cubes, paint what shows
// underneath, and return what came off.
export function bite(v, cx, cy, cz, r, gore) {
  const off = [], q = Math.ceil(r);
  for (let y = cy - q; y <= cy + q; y++) for (let z = cz - q; z <= cz + q; z++) for (let x = cx - q; x <= cx + q; x++) {
    const id = v.at(x, y, z);
    if (!id || Math.hypot(x - cx, y - cy, z - cz) > r + rnd(-0.45, 0.45)) continue;
    off.push({ x, y, z, c: v.pal[id] });
    v.g[x + v.w * (z + v.d * y)] = 0;
  }
  for (const o of off) for (const [a, b, c] of SIDES) if (v.at(o.x + a, o.y + b, o.z + c)) v.set(o.x + a, o.y + b, o.z + c, gore[(Math.random() * gore.length) | 0]);
  return off;
}

// March a ray through a model, in cubes. Returns the first cube it meets. A
// near miss of about one cube still counts, so shots feel fair.
export function march(v, o, d, t0, t1, dt) {
  for (let t = t0; t < t1; t += dt) {
    const x = Math.floor(o.x + d.x * t), y = Math.floor(o.y + d.y * t), z = Math.floor(o.z + d.z * t);
    if (v.at(x, y, z)) return { x, y, z, t };
  }
  for (let t = t0; t < t1; t += dt * 1.6) {
    const x = Math.floor(o.x + d.x * t), y = Math.floor(o.y + d.y * t), z = Math.floor(o.z + d.z * t);
    for (const [a, b, c] of SIDES) if (v.at(x + a, y + b, z + c)) return { x: x + a, y: y + b, z: z + c, t };
  }
  return null;
}
