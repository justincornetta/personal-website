// The boxing cage in the town square: a raised six-sided ring with candy-cane
// posts, wire walls, scoreboards and fairy lights, and the stands full of
// everyone in town. Built once, and only shown while someone is boxing.
import * as THREE from "three";
import { Vox, hash, jit, shade, LAMP, TWK, U, WORLD_MAT } from "./voxel.js";
import { canvasPlane } from "./fx.js";

const rnd = (a, b) => a + Math.random() * (b - a);
export const CX = 0.35, CZ = 1.7, FLOOR = 0.5; // the middle of the ring, and how high it stands
export const R = 3.35, WALL = R * Math.sqrt(3) / 2; // corner radius, and middle-to-wall
const SIDES = [0, 1, 2, 3, 4, 5].map((i) => { const a = (30 + i * 60) * Math.PI / 180; return [Math.cos(a), Math.sin(a), a]; }); // which way each wall faces
const CORNERS = [0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60) * Math.PI / 180; return [Math.cos(a) * R, Math.sin(a) * R]; });

// Keep a point inside the wire, m metres off it. Returns true if it had to move.
export function fence(p, m) {
  let moved = false;
  for (const [nx, nz] of SIDES) { const d = (p.x - CX) * nx + (p.z - CZ) * nz - (WALL - m); if (d > 0) { p.x -= nx * d; p.z -= nz * d; moved = true; } }
  return moved;
}
// How far a point is from the nearest stretch of wire
export const toWall = (x, z) => WALL - Math.max(...SIDES.map(([nx, nz]) => (x - CX) * nx + (z - CZ) * nz));

const RED = 0xd8343e, CREAM = 0xfff3dc, GOLD = 0xf5c542, NAVY = 0x24345c, WOOD = jit(0x8a5a30, 0.1), DARK = jit(0x4a2c17, 0.08);

export class Cage {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.position.set(CX, 0, CZ); this.root.visible = false; scene.add(this.root);
    this.floor(); this.walls(); this.lights(); this.boards(); this.stands();
  }
  put(geo, mat, list) { // many copies of one shape: [x, y, z, turn]
    const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    list.forEach(([x, y, z, a], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(UP, a), one)));
    m.computeBoundingSphere(); this.root.add(m); return m;
  }
  floor() {
    const S = 0.1, W = 70, D = 62, h = FLOOR / S, v = new Vox(W, h, D);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const px = (x + 0.5 - W / 2) * S, pz = (z + 0.5 - D / 2) * S, d = Math.max(...SIDES.map(([a, b]) => px * a + pz * b));
      if (d > WALL + 0.12) continue;
      // the mat: a snowflake in the middle, rings of colour out to the wire
      const q = Math.hypot(px, pz), an = Math.atan2(pz, px), k = Math.abs((((an / (Math.PI / 3)) % 1) + 1) % 1 - 0.5) * 2; // 1 on the six arms
      const off = q * Math.sin((1 - k) * Math.PI / 6), flake = q < 1.06 && (off < 0.075 || (Math.abs(q - 0.62 - off) < 0.09 && off < 0.3) || q < 0.2);
      const g = 0.965 + 0.05 * hash(x, 1, z);
      let c = d > WALL - 0.02 ? GOLD : d > WALL - 0.36 ? shade(RED, g) : d > WALL - 0.46 ? CREAM : flake ? 0xffffff : q < 1.3 ? shade(0x3a66b0, g) : q < 1.42 ? CREAM : shade(0xb9c9e4, g);
      v.set(x, h - 1, z, c);
      if (d > WALL - 0.1) for (let y = 0; y < h - 1; y++) v.set(x, y, z, ((x + z + y) >> 1) % 4 < 2 ? RED : CREAM);
    }
    const m = new THREE.Mesh(v.mesh({ s: S, ground: true }), WORLD_MAT); this.root.add(m);
  }
  walls() {
    const post = new Vox(5, 52, 5);
    for (let y = 0; y < 48; y++) post.box(0, y, 0, 4, y, 4, (x, yy, z) => (((yy + x + z) >> 2) % 2 ? RED : CREAM));
    for (const x of [0, 4]) for (const z of [0, 4]) post.box(x, 0, z, x, 47, z, null);
    post.box(0, 47, 0, 4, 47, 4, GOLD).box(1, 48, 1, 3, 50, 3, LAMP + 0xffd98a).box(0, 51, 0, 4, 51, 4, 0xf4f8ff);
    this.put(post.mesh({ s: 0.05 }), WORLD_MAT, CORNERS.map(([x, z]) => [x, FLOOR, z, 0]));
    const L = Math.round(R / 0.05) - 4, rail = new Vox(L, 2, 2); rail.box(0, 0, 0, L - 1, 1, 1, (x) => ((x >> 3) % 2 ? 0xd9c49a : GOLD));
    const rails = [];
    for (const [nx, nz, a] of SIDES) for (const y of [0.02, 0.7, 2.24]) rails.push([nx * WALL, FLOOR + y, nz * WALL, Math.PI / 2 - a]);
    this.put(rail.mesh({ s: 0.05 }), WORLD_MAT, rails);
    // wire
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.strokeStyle = "#fff"; g.lineWidth = 5;
    for (const [a, b, d, e] of [[0, 0, 64, 64], [64, 0, 0, 64]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(R / 0.15, 2.2 / 0.15); t.anisotropy = 4;
    this.wire = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, color: 0x8b9ab8 });
    const w = this.put(new THREE.PlaneGeometry(R - 0.2, 2.2), this.wire, SIDES.map(([nx, nz, a]) => [nx * WALL, FLOOR + 1.16, nz * WALL, Math.PI / 2 - a])); w.renderOrder = 9;
  }
  lights() {
    // fairy lights from post to post, over your head
    const COL = [0xff5a4f, 0xffd23f, 0x5ad1ff, 0xff8bd0, 0x9dff7a, 0xffffff], bulbs = [];
    for (let k = 0; k < 3; k++) for (let i = 1; i < 26; i++) { const u = i / 26, [ax, az] = CORNERS[k], [bx, bz] = CORNERS[k + 3]; bulbs.push([ax + (bx - ax) * u, FLOOR + 2.52 + 1.25 * Math.sin(u * Math.PI), az + (bz - az) * u, COL[(i + k * 2) % 6]]); }
    for (let q = 0; q < 6; q++) { const one = new Vox(1, 1, 1); one.set(0, 0, 0, TWK + COL[q]); this.put(one.mesh({ s: 0.065, oy: 0.5 }), WORLD_MAT, bulbs.filter((b) => b[3] === COL[q]).map((b) => [b[0], b[1], b[2], 0.4])); }
    // two big lamps hang from the middle and light the mat
    const lamp = new Vox(13, 9, 13); lamp.cyl(6.5, 6.5, 0, 5, 6.4, 2.4, NAVY).cyl(6.5, 6.5, 0, 0, 5, 5, LAMP + 0xfff0c4).box(6, 6, 6, 6, 8, 6, GOLD);
    this.put(lamp.mesh({ s: 0.05 }), WORLD_MAT, [[-0.75, FLOOR + 3.2, 0, 0], [0.75, FLOOR + 3.2, 0, 0]]);
    // soft beams for the walk-on
    const cone = new THREE.CylinderGeometry(0.1, 0.95, 5.2, 18, 1, true); cone.translate(0, -2.6, 0);
    this.beams = [0, 1, 2, 3].map((i) => {
      const m = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color([0xff6a5a, 0xffe07a, 0x6ac8ff, 0xffe07a][i]) }, k: { value: 0 } }, vertexShader: "varying float h; void main() { h = -position.y / 5.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform vec3 c; uniform float k; varying float h; void main() { gl_FragColor = vec4(c * k * (1. - h) * .34, 1.); }" }));
      const [x, z] = CORNERS[[1, 2, 4, 5][i]]; m.position.set(x * 0.9, FLOOR + 4.7, z * 0.9); m.renderOrder = 15; m.visible = false; this.root.add(m); return m;
    });
    this.show = 0;
  }
  boards() {
    const p = (this.board = canvasPlane(1024, 300, 0.00235)); p.m.material.transparent = false; p.m.material.depthWrite = true;
    const geo = p.m.geometry, at = (d, turn) => SIDES.map(([nx, nz, a]) => [nx * (WALL + d), FLOOR + 2.72, nz * (WALL + d), Math.PI / 2 - a + turn]);
    this.put(geo, p.m.material, at(-0.03, Math.PI)); this.put(geo, p.m.material, at(0.1, 0));
    const back = new Vox(50, 16, 1); back.box(0, 0, 0, 49, 15, 0, 0x4a2c17); this.put(back.mesh({ s: 0.05, oy: 8 }), WORLD_MAT, at(0.035, 0));
  }
  // The scoreboard. a is the red corner, b the gold one.
  score({ a, b, round, clock, note }) {
    const key = [a.name, b.name, Math.ceil(a.hp), Math.ceil(b.hp), round, clock, note].join("|"); if (key === this.shown) return; this.shown = key;
    const { g, tex } = this.board; g.fillStyle = "#101626"; g.fillRect(0, 0, 1024, 300); g.strokeStyle = "#f5c542"; g.lineWidth = 10; g.strokeRect(5, 5, 1014, 290);
    g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "84px Monocraft, monospace"; g.fillText(clock, 512, 104); g.font = "34px Monocraft, monospace"; g.fillStyle = "#f5c542"; g.fillText(round, 512, 40);
    for (const [f, x, col, side] of [[a, 40, "#ff6b66", "left"], [b, 984, "#ffd24a", "right"]]) {
      const W = 420, k = Math.max(0, f.hp / f.max), hp = k > 0.55 ? "#5fd35a" : k > 0.28 ? "#f5c542" : "#ff4a3a", x0 = side === "left" ? x : x - W;
      g.textAlign = side; g.fillStyle = col; let px = 44; g.font = `${px}px Monocraft, monospace`; const w = g.measureText(f.name).width; if (w > 330) g.font = `${(px * 330) / w | 0}px Monocraft, monospace`; g.fillText(f.name, x, 96);
      g.fillStyle = "#33202a"; g.fillRect(x0, 154, W, 58); g.fillStyle = hp; const L = W * k; g.fillRect(side === "left" ? x0 + W - L : x0, 154, L, 58); // both bars drain towards the middle line
      g.fillStyle = "#fff"; g.font = "42px Monocraft, monospace"; g.fillText(String(Math.max(0, Math.ceil(f.hp))), x, 184);
    }
    g.textAlign = "center"; g.fillStyle = "#cfe0ff"; g.font = "34px Monocraft, monospace"; g.fillText(note || "", 512, 256); tex.needsUpdate = true;
  }

  // Nothing on yet: the boards advertise
  idle() {
    const { g, tex } = this.board; this.shown = ""; g.fillStyle = "#101626"; g.fillRect(0, 0, 1024, 300); g.strokeStyle = "#f5c542"; g.lineWidth = 10; g.strokeRect(5, 5, 1014, 290); g.textBaseline = "middle"; g.textAlign = "center";
    g.fillStyle = "#ff8078"; g.font = "700 104px 'Mountains of Christmas', serif"; g.fillText("Fight Night", 512, 112); g.fillStyle = "#ffe9b0"; g.font = "38px Monocraft, monospace"; g.fillText("Three rounds. One cage. Cocoa after.", 512, 220); tex.needsUpdate = true;
  }

  stands() {
    this.seats = [];
    const stand = (side, tiers, from = 4.15, w = 4.1) => {
      const [nx, nz, a] = SIDES[side], S = 0.1, depth = 6;
      const v = new Vox(Math.round(w / S), tiers * 4 + 1, depth * tiers);
      for (let t = 0; t < tiers; t++) { const h = 2 + t * 4; v.box(0, 0, t * depth, v.w - 1, h, t * depth + depth - 1, (x, y, z) => (y === h ? WOOD(x >> 3, y, z) : (x % 10 < 2 ? DARK(x, y, z) : (x + y) % 9 < 5 ? RED : CREAM))); }
      const m = new THREE.Mesh(v.mesh({ s: S, oz: 0, ground: true }), WORLD_MAT); m.position.set(nx * from, 0, nz * from); m.rotation.y = Math.PI / 2 - a; this.root.add(m);
      for (let t = 0; t < tiers; t++) { const n = Math.floor(w / 0.62), d = from + (t + 0.5) * depth * S; for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * 0.62 + (t % 2) * 0.16 - 0.08; this.seats.push({ side, t, u, x: CX + nx * d - nz * u, z: CZ + nz * d + nx * u, y: 0.3 + t * 0.4 }); } }
    };
    stand(4, 3); stand(1, 3, 4.75); stand(0, 3); stand(2, 3); stand(3, 1, 4.1, 3.4);
    // the plank the spectators stand on, south side
    const pl = new Vox(26, 5, 8); pl.box(0, 0, 0, 25, 4, 7, (x, y, z) => (y === 4 ? WOOD(x >> 2, y, z) : (x >> 1) % 2 ? RED : CREAM)); const pm = new THREE.Mesh(pl.mesh({ s: 0.1, ground: true }), WORLD_MAT); pm.position.set(0, 0, 3.72); this.root.add(pm);
  }
  // Fill the stands with extra townsfolk; the regulars are seated by boxing.js
  crowd(free) {
    const folk = [], small = (paint) => { const v = new Vox(9, 19, 7); paint(v); return v.mesh({ s: 0.07 }); };
    const gnome = (hat, coat) => small((v) => { v.box(2, 0, 2, 3, 0, 4, 0x4a2c17).box(5, 0, 2, 6, 0, 4, 0x4a2c17).box(1, 1, 1, 7, 6, 5, jit(coat, 0.05)).box(2, 7, 1, 6, 9, 5, 0xf1c3a0).box(2, 3, 6, 6, 7, 6, 0xeef0f4).box(3, 1, 6, 5, 2, 6, 0xeef0f4).set(4, 8, 6, 0xe89a80).set(3, 9, 5, 0x1b1b22); v.set(5, 9, 5, 0x1b1b22); v.box(1, 10, 0, 7, 10, 6, 0xf4f1ea).box(2, 11, 1, 6, 12, 5, hat).box(3, 13, 2, 5, 15, 4, hat).box(4, 16, 3, 5, 17, 3, hat).set(5, 18, 3, 0xffffff); v.box(0, 3, 2, 0, 6, 4, coat).box(8, 3, 2, 8, 6, 4, coat); });
    const cookie = small((v) => { const C = jit(0xb9713a, 0.05); v.box(2, 0, 2, 3, 4, 4, C).box(5, 0, 2, 6, 4, 4, C).box(2, 5, 2, 6, 9, 4, C).box(0, 7, 2, 8, 8, 4, C).box(1, 10, 1, 7, 15, 4, C).box(2, 16, 2, 6, 16, 4, C); for (const y of [6, 8]) v.set(4, y, 5, 0xe0313a); v.set(3, 13, 5, 0x1b1b22); v.set(5, 13, 5, 0x1b1b22); v.box(3, 11, 5, 5, 11, 5, 0xffffff); for (const x of [0, 8]) v.set(x, 8, 5, 0xffffff); });
    const flake = small((v) => { const W = jit(0xf6f9ff, 0.02); v.ball(4.5, 3, 3.5, 4, 3.4, 3.4, W).ball(4.5, 9, 3.5, 3.2, 3, 3, W); v.set(3, 10, 6, 0x1b1b22); v.set(5, 10, 6, 0x1b1b22); v.box(4, 9, 6, 4, 9, 6, 0xff8a1e).box(2, 6, 1, 6, 6, 5, 0x3cb043).box(2, 12, 1, 6, 12, 5, 0x3b5f8f).box(3, 13, 2, 5, 14, 4, 0x3b5f8f); });
    const geos = [gnome(0xd8343e, 0x3b5f8f), gnome(0x3f6fd0, 0x8a3b2f), gnome(0x2f8a4a, 0x7a4fd0), gnome(0xf0a52e, 0x2f7a5a), cookie, flake];
    free.forEach((s) => folk.push({ ...s, k: (Math.random() * geos.length) | 0, ph: rnd(0, 6.28), sp: rnd(0.8, 1.25), a: Math.atan2(CX - s.x, CZ - s.z) + rnd(-0.15, 0.15), z0: rnd(0.9, 1.12) }));
    this.folk = geos.map((geo, k) => { const list = folk.filter((f) => f.k === k), m = new THREE.InstancedMesh(geo, WORLD_MAT, Math.max(1, list.length)); m.count = list.length; m.userData.list = list; m.frustumCulled = false; m.position.set(-CX, 0, -CZ); this.root.add(m); return m; });
  }
  update(dt, t, hype) {
    this.show += ((this.showing ? 1 : 0) - this.show) * Math.min(1, dt * 2.5);
    this.beams.forEach((b, i) => { b.visible = this.show > 0.02; b.material.uniforms.k.value = this.show; b.rotation.set(Math.sin(t * 0.9 + i * 1.7) * 0.42 + (b.position.z > 0 ? 0.42 : -0.42), 0, Math.cos(t * 0.7 + i * 2.1) * 0.42 + (b.position.x > 0 ? -0.3 : 0.3)); });
    this.wire.color.setHex(0x8b9ab8).multiplyScalar(1 - U.uNight.value * 0.35);
    for (const m of this.folk || []) { // bob along, and jump when it gets loud
      const A = m.instanceMatrix.array;
      m.userData.list.forEach((f, i) => {
        const o = i * 16, w = t * (3.2 + hype * 6.5) * f.sp + f.ph, up = Math.max(0, Math.sin(w)) * (0.015 + hype * 0.24), s = f.z0, q = 1 + Math.sin(w) * 0.03, a = f.a + Math.sin(w * 0.5) * 0.08, c = Math.cos(a) * s, n = Math.sin(a) * s;
        A[o] = c; A[o + 1] = 0; A[o + 2] = -n; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = s * q; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = n; A[o + 9] = 0; A[o + 10] = c; A[o + 11] = 0; A[o + 12] = f.x; A[o + 13] = f.y + up; A[o + 14] = f.z; A[o + 15] = 1;
      });
      m.instanceMatrix.needsUpdate = true;
    }
  }
}

/* ---------------------------------------------------------------- gloves */
// One boxing glove, knuckles towards -z like your mittens. flip: right hand.
export function glove(col, right, cuff = CREAM) {
  const v = new Vox(15, 14, 21), C = (x, y, z) => shade(col, 0.95 + 0.09 * hash(x, y, z)), D = shade(col, 0.72);
  v.ball(7.5, 7.5, 7, 6.6, 6.3, 6.8, C).ball(7.5, 6, 10, 6, 5.6, 5, C);
  v.box(2, 7, 2, 12, 7, 2, (x, y, z) => (v.at(x, y, z) ? D : undefined));
  const s = right ? -1 : 1, tx = 7 + s * 6; // the thumb sits on the inside
  v.ball(tx + 0.5, 6.5, 9, 2, 2.6, 4.2, (x, y, z) => shade(col, 0.88));
  for (let z = 14; z < 21; z++) for (let y = 1; y < 13; y++) for (let x = 2; x < 13; x++) { const q = Math.hypot(x - 7, y - 6.5); if (q < 5.4 && q > 3) v.set(x, y, z, z === 14 || z === 20 ? D : z > 16 && z < 19 && y > 9 ? GOLD : cuff); }
  return { v, s: 0.0118 };
}
