// The village itself: houses, tree, lamps, hills, sky, snow. Laid out like the
// Gretchen's World screensaver, but full size and all the way round you.
import * as THREE from "three";
import { Vox, hash, jit, shade, WIN, LAMP, TWK, U, WORLD_MAT, groundMat, voxMat } from "./voxel.js";

const S = 0.1; // one world cube is 10 cm
const X0 = -14, Z0 = -12, W = 280, H = 78, D = 220;
export const RADIUS = 12.6; // how far you can walk from the middle
// Could anyone ever look at a face here? You stay inside an oval and your eyes
// stay below EYE, so the tops of high things and the far sides of far things
// are never drawn at all. (n is the way the face looks)
const EYE = 3.2, REACH = RADIUS + 1.6;
const inSight = (x, y, z, nx, ny, nz) => (ny > 0.5 ? y < EYE : ny < -0.5 ? y > 0.15 : nx * x + nz * z < REACH * (Math.abs(nz) > 0.5 ? 0.85 : 1));
const gx = (x) => Math.round((x - X0) / S), gz = (z) => Math.round((z - Z0) / S);

const SNOW = jit(0xf4f8ff, 0.02), WOOD = jit(0x7a4a24, 0.09), DARK = jit(0x4a2c17, 0.08), PINE = jit(0x8f5a2e, 0.08);
const LEAF = jit(0x2f8f3c, 0.12), GLASS = WIN + 0x9cc9ee, FRAME = 0x3d2414;
const STONE = (x, y, z) => {
  const row = (y / 3) | 0, k = (((x + z) + (row % 2) * 3) / 6) | 0;
  if (y % 3 === 2 || ((x + z) + (row % 2) * 3) % 6 === 5) return 0x6d7078;
  return shade(0x9a9da6, 0.9 + 0.2 * hash(k, row, 7));
};
const LOG = (x, y) => (y % 3 === 2 ? 0x5a3517 : shade(0x83502a, 0.94 + 0.12 * hash(x >> 3, y, 3)));
const THATCH = (x, y, z) => shade(0xe3bd55, 0.86 + 0.24 * hash(x, y, z >> 1));

export const PLACES = {
  tree: [-5.6, -1.2], bell: [2.7, -5.2], menorah: [3.7, -1.6], snowman: [-2.3, -2.6], board: [-2.55, 2.6],
  well: [-10.4, -4.6], cabin: [9.6, 1.4], fire: [11.35, 1.4], spawn: [0, 5.4], pond: [-7.6, 5.2], hole: [-8.35, 6.05],
  gate: [9.9, -5.2, -1.035], post: [5.35, -2.3], // the gate also says which way it faces
  lamps: [[-3.7, -5.1], [5.6, 5.6], [-6.4, 2.4]],
};

export class World {
  constructor(scene) {
    this.scene = scene;
    this.v = new Vox(W, H, D);
    this.paint();
    this.bake();
    this.backdrop();
    this.snow();
  }

  /* ------------------------------------------------------------ building */
  // A house in local space: x along the front, z from the back to the front.
  // turn 0 faces +z, turn 1 faces -x.
  house({ x, z, w, d, wall, turn = 0, base = 0, wallCol, roofCol, rise = 1, post = FRAME, door, windows = [], hollow = false, mid = 0, chimney = 0 }) {
    const v = this.v, ox = gx(x), oz = gz(z);
    const P = turn ? (lx, y, lz, c) => v.set(ox + d - 1 - lz, y, oz + lx, c) : (lx, y, lz, c) => v.set(ox + lx, y, oz + lz, c);
    const col = (c, lx, y, lz) => (typeof c === "function" ? c(lx, y, lz) : c);
    const half = w / 2, over = 3;
    for (let y = 0; y < wall; y++) for (let lz = 0; lz < d; lz++) for (let lx = 0; lx < w; lx++) {
      const edge = lx < 2 || lz < 2 || lx >= w - 2 || lz >= d - 2;
      if (hollow && !edge) continue;
      const corner = (lx < 2 || lx >= w - 2) && (lz < 2 || lz >= d - 2);
      let c = y < base ? STONE(lx + lz, y, 0) : corner ? post : mid && (y === mid || y === mid + 1) ? post : col(wallCol, lx + lz, y, 0);
      P(lx, y, lz, c);
    }
    // gable roof, ridge running front to back, with a snow blanket
    for (let lz = -over; lz < d + over; lz++) for (let lx = -over; lx < w + over; lx++) {
      const t = half - Math.abs(lx + 0.5 - half), top = wall + Math.floor(t * rise);
      const gable = lz >= 0 && lz < d && lx >= 0 && lx < w;
      if (gable && (!hollow || lz < 2 || lz >= d - 2)) for (let y = wall; y < top; y++) P(lx, y, lz, col(roofCol, lx, y, lz));
      for (let k = 0; k < 2; k++) P(lx, top + k - 1, lz, col(roofCol, lx, top + k, lz));
      const drift = 1 + (hash(lx >> 1, 5, lz >> 1) > 0.45 ? 1 : 0);
      for (let k = 0; k < drift; k++) P(lx, top + 1 + k, lz, SNOW);
      if ((lz === d + over - 1 || lz === -over || lx === -over || lx === w + over - 1) && hash(lx, 9, lz) > 0.62) P(lx, top - 2, lz, 0xdcecff);
    }
    const front = d - 1;
    for (const [wx, wy, ww, wh, side] of windows) {
      const put = side === "l" ? (a, y, e, c) => P(e, y, a, c) : side === "r" ? (a, y, e, c) => P(w - 1 - e, y, a, c) : (a, y, e, c) => P(a, y, front - e, c);
      for (let a = -1; a <= ww; a++) for (let b = -1; b <= wh; b++) {
        const rim = a < 0 || b < 0 || a === ww || b === wh;
        if (rim) { put(wx + a, wy + b, -1, FRAME); put(wx + a, wy + b, 0, FRAME); continue; }
        const bar = a === (ww >> 1) || (wh > 7 && b === (wh >> 1));
        put(wx + a, wy + b, 0, bar ? FRAME : null);
        put(wx + a, wy + b, 1, bar ? FRAME : GLASS);
      }
      for (let a = -1; a <= ww; a++) { put(wx + a, wy - 2, -2, SNOW); put(wx + a, wy - 2, -1, FRAME); }
    }
    if (door) {
      const [dx, dw, dh, open] = door;
      for (let a = -1; a <= dw; a++) for (let y = 0; y <= dh; y++) {
        const rim = a < 0 || a === dw || y === dh;
        if (rim) { P(dx + a, y, front, FRAME); P(dx + a, y, front + 1, FRAME); if (open) P(dx + a, y, front - 1, FRAME); }
        else if (open) { P(dx + a, y, front, null); P(dx + a, y, front - 1, null); }
        else { P(dx + a, y, front, a % 3 === 2 ? 0x55331a : WOOD); if (a === dw - 2 && y === (dh >> 1)) P(dx + a, y, front + 1, 0xf5c542); }
      }
      if (!open) for (let i = 0; i < 40; i++) { // wreath
        const a = (i / 40) * 6.283, r = 2.6;
        P(Math.floor(dx + dw / 2 + Math.cos(a) * r), Math.floor(dh * 0.74 + Math.sin(a) * r), front + 1, i % 9 === 4 ? 0xe0313a : 0x2f8f3c);
      }
    }
    if (chimney) {
      const cx = Math.round(w * chimney), cz = d >> 1;
      for (let y = wall; y < wall + half * rise + 7; y++) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++)
        P(cx + a, y, cz + b, STONE(a + b, y, 0));
      for (let a = -1; a < 7; a++) for (let b = -1; b < 7; b++) P(cx + a, Math.floor(wall + half * rise + 7), cz + b, a > 1 && a < 4 && b > 1 && b < 4 ? 0x222222 : SNOW);
      this.smoke = this.smoke || [];
      const lx = cx + 3, lz = cz + 3;
      this.smoke.push(turn ? [X0 + (ox + d - 1 - lz) * S, (wall + half * rise + 8) * S, Z0 + (oz + lx) * S] : [X0 + (ox + lx) * S, (wall + half * rise + 8) * S, Z0 + (oz + lz) * S]);
    }
    return P;
  }

  lamp(x, z) {
    const v = this.v, a = gx(x), b = gz(z);
    v.cyl(a + 0.5, b + 0.5, 0, 2, 2.4, 1.6, 0x4a4d55);
    v.box(a, 0, b, a, 27, b, DARK);
    v.box(a, 27, b, a + 6, 27, b, DARK).box(a + 1, 25, b, a + 2, 26, b, DARK);
    v.box(a + 5, 21, b - 1, a + 7, 26, b + 1, 0x33363d).box(a + 5, 22, b - 1, a + 7, 24, b + 1, LAMP + 0xffc65a);
    v.box(a + 4, 27, b - 2, a + 8, 27, b + 2, 0x33363d).box(a + 4, 28, b - 2, a + 8, 28, b + 2, SNOW);
    this.lampAt = this.lampAt || [];
    this.lampAt.push(new THREE.Vector3(x + 0.65, 2.3, z));
  }

  paint() {
    const v = this.v;
    // back row, left to right, as on the TV
    this.house({ x: -9.2, z: -9.8, w: 46, d: 36, wall: 24, base: 9, wallCol: jit(0x9c6433, 0.08), roofCol: jit(0x4b2d22, 0.08), rise: 0.7, door: [19, 9, 20], windows: [[6, 12, 8, 7], [33, 12, 8, 7], [12, 12, 8, 7, "l"], [12, 12, 8, 7, "r"]], chimney: 0.74 });
    this.house({ x: -2.6, z: -10.4, w: 42, d: 38, wall: 46, base: 0, wallCol: STONE, roofCol: jit(0x4b2d22, 0.08), rise: 0.75, mid: 23, door: [26, 9, 20], windows: [[6, 9, 8, 9], [6, 31, 8, 9], [27, 31, 8, 9], [14, 30, 8, 9, "l"], [14, 30, 8, 9, "r"], [14, 9, 8, 9, "r"]] });
    this.house({ x: 3.9, z: -9.9, w: 40, d: 34, wall: 23, base: 0, wallCol: jit(0x5d3b20, 0.09), roofCol: THATCH, rise: 0.95, door: [25, 9, 19], windows: [[7, 11, 9, 7], [11, 11, 8, 7, "r"], [11, 11, 8, 7, "l"]] });
    this.cabin();
    // the well
    const wx = gx(PLACES.well[0]), wz = gz(PLACES.well[1]);
    v.cyl(wx, wz, 0, 7, 8.4, 8.4, (x, y, z) => STONE(x, y, z)).cyl(wx, wz, 2, 7, 6, 6, null).cyl(wx, wz, 0, 4, 6, 6, 0x3b7fc4);
    v.box(wx - 8, 0, wz, wx - 7, 21, wz + 1, WOOD).box(wx + 6, 0, wz, wx + 7, 21, wz + 1, WOOD).box(wx - 8, 16, wz, wx + 7, 17, wz + 1, DARK);
    v.box(wx, 9, wz, wx, 16, wz, 0xcbb58a).box(wx - 2, 7, wz - 2, wx + 1, 10, wz + 1, PINE);
    for (let k = 0; k < 7; k++) v.box(wx - 10 + k, 21 + k, wz - 7, wx + 9 - k, 21 + k, wz + 8, WOOD).box(wx - 10 + k, 22 + k, wz - 7, wx - 9 + k, 22 + k, wz + 8, SNOW).box(wx + 8 - k, 22 + k, wz - 7, wx + 9 - k, 22 + k, wz + 8, SNOW);
    // bell frame (the bell swings, so it is its own model)
    const bx = gx(PLACES.bell[0]), bz = gz(PLACES.bell[1]);
    v.box(bx - 9, 0, bz - 1, bx - 8, 24, bz, WOOD).box(bx + 7, 0, bz - 1, bx + 8, 24, bz, WOOD).box(bx - 11, 25, bz - 1, bx + 10, 26, bz, DARK).box(bx - 11, 27, bz - 1, bx + 10, 27, bz, SNOW);
    v.box(bx - 10, 0, bz - 3, bx - 7, 1, bz + 2, STONE).box(bx + 6, 0, bz - 3, bx + 9, 1, bz + 2, STONE);
    for (const [x, z] of PLACES.lamps) this.lamp(x, z);
    this.tree();
    // table for the menorah
    const mx = gx(PLACES.menorah[0]), mz = gz(PLACES.menorah[1]);
    v.box(mx - 9, 7, mz - 4, mx + 8, 8, mz + 3, WOOD).box(mx - 9, 9, mz - 4, mx + 8, 9, mz + 3, SNOW);
    for (const a of [-8, 7]) for (const b of [-3, 2]) v.box(mx + a, 0, mz + b, mx + a, 6, mz + b, DARK);
    // notice board
    const nx = gx(PLACES.board[0]), nz = gz(PLACES.board[1]);
    this.boardAt = [nx, nz];
    // benches, fences, barrels, wood pile
    for (const [x, z] of [[-0.9, -5.4], [-8.2, 3.2]]) { const a = gx(x), b = gz(z); v.box(a - 8, 4, b - 2, a + 8, 4, b + 2, PINE).box(a - 7, 0, b - 1, a - 6, 3, b + 1, DARK).box(a + 6, 0, b - 1, a + 7, 3, b + 1, DARK).box(a - 8, 5, b - 2, a - 3, 5, b, SNOW); }
    for (const [x, z] of [[-4.55, -6.2], [-4.1, -6.0], [7.95, -6.2], [1.95, -6.4]]) v.cyl(gx(x), gz(z), 0, 7, 2.9, 2.9, (a, y) => (y === 1 || y === 6 ? 0x3b3e45 : shade(0x7a4a24, 0.9 + 0.2 * hash(a, 1, 2)))).cyl(gx(x), gz(z), 8, 8, 2.6, 2.6, SNOW);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6 - r; k++) { const a = gx(9.3) + k * 3 + r * 1.5, b = gz(-2.6); v.box(Math.round(a), r * 3, b, Math.round(a) + 1, r * 3 + 1, b + 9, (x, y, z) => (z === b + 9 ? 0xd9a86c : shade(0x6d4322, 0.9 + 0.2 * hash(x, y, 1)))); }
    for (let i = 0; i < 74; i++) { // a ring of picket fence round the square, with gaps for the view
      const t = (i / 74) * Math.PI * 2, R = 12.9;
      const x = Math.cos(t) * R, z = Math.sin(t) * R * 0.78 + 0.1;
      if (z < -6 || z > 9.4 || x > 13.3 || (x > 6.8 && z > -2 && z < 5)) continue;
      v.box(gx(x), 0, gz(z), gx(x) + 1, 8, gz(z), jit(0x8a5a30, 0.1)).set(gx(x), 9, gz(z), SNOW);
      const t2 = ((i + 1) / 74) * Math.PI * 2, x2 = Math.cos(t2) * R, z2 = Math.sin(t2) * R * 0.78 + 0.1;
      for (let k = 0; k <= 12; k++) { const a = gx(x + ((x2 - x) * k) / 12), b = gz(z + ((z2 - z) * k) / 12); v.set(a, 6, b, 0x7d5029); v.set(a, 3, b, 0x7d5029); v.set(a, 7, b, SNOW); }
    }
    // by the pond: a crate of spare corks, and a cold little fire ring that someone objects to
    const kx = gx(-9.95), kz = gz(3.95);
    v.box(kx, 0, kz, kx + 8, 5, kz + 6, (x, y, z) => (y === 5 || y === 2 ? 0x5a3517 : PINE(x, y, z))).box(kx + 1, 3, kz + 1, kx + 7, 5, kz + 5, null);
    for (let i = 0; i < 26; i++) v.set(kx + 1 + ((hash(i, 1, 9) * 7) | 0), 3 + ((hash(i, 2, 9) * 3.4) | 0), kz + 1 + ((hash(i, 3, 9) * 5) | 0), jit(0xb98a5a, 0.12));
    const rx = gx(-6.05), rz = gz(3.55);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; v.box(rx + Math.round(Math.cos(a) * 3.2), 0, rz + Math.round(Math.sin(a) * 3.2), rx + Math.round(Math.cos(a) * 3.2) + 1, 1, rz + Math.round(Math.sin(a) * 3.2) + 1, i % 2 ? 0x8d9097 : 0x74777f); }
    v.box(rx - 1, 0, rz, rx + 2, 0, rz, 0x3a2413).box(rx, 1, rz - 1, rx, 1, rz + 2, 0x4a2c17);
    // snowdrifts banked against things
    for (let i = 0; i < 46; i++) {
      const a = hash(i, 1, 1) * 6.283, r = 9.5 + hash(i, 2, 1) * 3.6, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8;
      if (z > 8.6 || (x > 6.5 && z > -2.2 && z < 5.2) || Math.hypot(x + 7.6, z - 5.2) < 2.8 || Math.hypot(x - 9.2, z + 4.8) < 3) continue;
      v.ball(gx(x), 0, gz(z), 5 + hash(i, 3, 1) * 8, 2 + hash(i, 4, 1) * 2.4, 4 + hash(i, 5, 1) * 7, (a1, y, c1) => (v.at(a1, y, c1) ? undefined : SNOW(a1, y, c1)));
    }
  }

  // Gretchen's cabin: walk in, there's a fire going.
  cabin() {
    const w = 52, d = 44, x = 7.4, z = -1.2; // front faces -x
    const P = this.house({ x, z, w, d, wall: 25, turn: 1, wallCol: LOG, roofCol: jit(0x7a2a26, 0.08), rise: 0.8, hollow: true, door: [30, 12, 21, true], windows: [[8, 9, 12, 9], [16, 9, 12, 8, "l"], [16, 9, 12, 8, "r"]], chimney: 0 });
    // ceiling beams
    for (const lz of [12, 24, 36]) for (let lx = 2; lx < w - 2; lx++) P(lx, 25, lz, DARK);
    // fireplace on the back wall
    const cx = 26;
    for (let lx = cx - 9; lx <= cx + 8; lx++) for (let lz = 2; lz < 7; lz++) for (let y = 0; y < 40; y++) {
      const mouth = lx > cx - 6 && lx < cx + 5 && y < 9 && lz > 2;
      const top = 25 + Math.floor((w / 2 - Math.abs(lx + 0.5 - w / 2)) * 0.8);
      if (y > 14 && (lx < cx - 5 || lx > cx + 4)) continue;
      if (y < top) P(lx, y, lz, mouth ? null : STONE(lx + lz, y, 0));
    }
    for (let lx = cx - 11; lx <= cx + 10; lx++) for (let lz = 2; lz < 9; lz++) P(lx, 14, lz, DARK);
    for (let lx = cx - 4; lx <= cx + 3; lx++) { P(lx, 0, 4, 0x3a2413); P(lx, 0, 5, 0x5a3517); P(lx, 1, 4, 0x5a3517); }
    [-8, -4, 3, 7].forEach((o, i) => { // stockings
      const c = [0xe0313a, 0x3cb043, 0x3b7fc4, 0xf5c542][i];
      for (let y = 9; y < 13; y++) for (const k of [0, 1]) P(cx + o + k, y, 8, y === 12 ? 0xffffff : c);
      P(cx + o + 2, 9, 8, c);
    });
    // stone chimney stack outside
    for (let y = 25; y < 54; y++) for (let a = 0; a < 7; a++) for (let b = 0; b < 6; b++) if (y > 44) P(cx - 4 + a, y, 1 + b, STONE(a + b, y, 0));
    for (let a = -1; a < 8; a++) for (let b = -1; b < 7; b++) P(cx - 4 + a, 54, 1 + b, SNOW);
    this.smoke.push([x + (d - 4) * S, 5.6, z + cx * S]);
    // dresser along the far wall, a rug, an armchair
    for (let lx = 38; lx < 50; lx++) for (let lz = 3; lz < 9; lz++) for (let y = 0; y < 8; y++) P(lx, y, lz, y === 7 ? 0x6a3b1b : lz === 8 && (y === 3 || lx === 43 || lx === 44) ? 0x4a2c17 : 0x8a4f26);
    for (const lx of [41, 47]) for (const y of [1, 5]) P(lx, y, 9, 0xf5c542);
    for (let lx = 4; lx < 14; lx++) for (let lz = 8; lz < 18; lz++) for (let y = 0; y < 12; y++) {
      const arm = lx < 6 || lx > 11, back = lz < 10; // (faces the door)
      if ((y < 5 || (arm && y < 7) || back) && !(y < 1)) P(lx, y, lz, jit(0x2f7a5a, 0.06)(lx, y, lz));
    }
    this.shelf = { x: x + (d - 6.5) * S, y: 0.82, z: z + 44 * S };
    this.cabinBox = [x + 0.2, z + 0.2, x + d * S - 0.2, z + w * S - 0.2];
  }

  tree() {
    const v = this.v, cx = gx(PLACES.tree[0]), cz = gz(PLACES.tree[1]);
    v.cyl(cx, cz, 0, 9, 2.6, 2.2, DARK);
    const tiers = [[7, 17, 15.5], [15, 26, 13], [24, 34, 10.2], [32, 41, 7.4], [39, 49, 4.6]];
    for (const [y0, y1, r] of tiers) for (let y = y0; y <= y1; y++) {
      const rr = r * (1 - (y - y0) / (y1 - y0 + 3));
      for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
        const q = Math.hypot(x, z), jag = 1.6 * Math.sin(Math.atan2(z, x) * 9 + y0) + hash(x, y, z) * 1.3;
        if (q > rr + jag * 0.6) continue;
        const snowy = q > rr - 2.2 && y - y0 < 3 && hash(x, 3, z) > 0.45 && y > y0;
        v.set(cx + x, y, cz + z, snowy ? SNOW : LEAF);
      }
    }
    // lights and baubles on a spiral
    const cols = [0xff5a4f, 0xffd23f, 0x5ad1ff, 0xff8bd0, 0x9dff7a, 0xffffff];
    for (let i = 0; i < 150; i++) {
      const y = 8 + (i / 150) * 39, a = i * 0.62;
      let r = 0;
      for (let q = 17; q > 0; q -= 0.5) if (v.at(Math.floor(cx + Math.cos(a) * q), Math.floor(y), Math.floor(cz + Math.sin(a) * q))) { r = q; break; }
      if (!r) continue;
      const x = Math.floor(cx + Math.cos(a) * (r + 0.7)), z = Math.floor(cz + Math.sin(a) * (r + 0.7));
      v.set(x, Math.floor(y), z, TWK + cols[i % 6]);
      if (i % 7 === 3 && y < 30) v.ball(x + 0.5, Math.floor(y) - 0.5, z + 0.5, 1.4, 1.4, 1.4, [0xe0313a, 0xf5c542, 0x3b7fc4][i % 3]);
    }
    this.starAt = new THREE.Vector3(PLACES.tree[0], 5.05, PLACES.tree[1]);
  }

  /* ------------------------------------------------------------ baking */
  solid(x, y, z) { return this.v.at(gx0(x), Math.floor(y / S), gz0(z)); }
  colour(x, y, z) { return this.v.pal[this.solid(x, y, z)] || 0; }
  // Is a person-sized circle here blocked? (walls, not snow or low steps)
  blocked(x, z, r = 0.24) {
    if (Math.hypot(x, z / 0.8) > RADIUS) return true;
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2, q = i === 8 ? 0 : r;
      if (this.tall[gx0(x + Math.cos(a) * q) + W * gz0(z + Math.sin(a) * q)]) return true;
    }
    return Math.hypot(x - PLACES.snowman[0], z - PLACES.snowman[1]) < r + 0.35;
  }
  // Make a spot solid underfoot, for things that aren't part of the grid
  block(x, z, r) {
    for (let a = gx0(x - r); a <= gx0(x + r); a++) for (let b = gz0(z - r); b <= gz0(z + r); b++) if (a >= 0 && b >= 0 && a < W && b < D && Math.hypot(X0 + (a + 0.5) * S - x, Z0 + (b + 0.5) * S - z) <= r) this.tall[a + W * b] = 1;
  }
  // March a ray through the village; returns the distance to the first wall.
  ray(o, dir, max) {
    for (let t = 0.2; t < max; t += 0.08) if (this.solid(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t)) return t;
    return max;
  }

  bake() {
    const v = this.v, g = v.g, sd = U.uSunDir.value;
    const m = Math.max(Math.abs(sd.x), sd.y, Math.abs(sd.z));
    const dx = sd.x / m, dy = sd.y / m, dz = sd.z / m;
    const lit = (x, y, z) => { // x,y,z in cubes
      for (let k = 0; k < 110; k++) {
        x += dx; y += dy; z += dz;
        const a = x | 0, b = y | 0, c = z | 0;
        if (b >= H || a < 0 || c < 0 || a >= W || c >= D) return 1;
        if (g[a + W * (c + D * b)]) return 0;
      }
      return 1;
    };
    this.tall = new Uint8Array(W * D);
    for (let y = 3; y < 15; y++) for (let i = 0, o = W * D * y; i < W * D; i++) if (g[o + i]) this.tall[i] = 1;
    const sun = (x, y, z, nx, ny, nz) => (nx * sd.x + ny * sd.y + nz * sd.z <= 0 ? 0 : lit(x + 0.5 + nx * 0.6, y + 0.5 + ny * 0.6, z + 0.5 + nz * 0.6));
    this.tris = 0;
    const N3 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], cut = (n, k, of) => Math.round((n * k) / of);
    const seen = (x, y, z, f) => inSight(X0 + (x + 0.5) * S, (y + (f === 2 ? 1 : 0)) * S, Z0 + (z + 0.5) * S, ...N3[f]);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) { // in pieces, so that what's behind you isn't drawn
      const geo = v.mesh({ s: S, ox: -X0 / S, oz: -Z0 / S, x0: cut(W, a, 6), x1: cut(W, a + 1, 6), z0: cut(D, b, 3), z1: cut(D, b + 1, 3), sun, ground: true, seen });
      if (!geo.index.count) continue;
      const mesh = new THREE.Mesh(geo, WORLD_MAT);
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.tris += geo.index.count / 3;
    }
    // the snow: paint, shadow and contact shade in one 512 px map (6 cm a pixel)
    const N = 512, span = 32, px = new Uint8Array(N * N * 4), sh = new Float32Array(N * N);
    const near = (x, z) => { const a = gx0(x), c = gz0(z); return a >= 0 && c >= 0 && a < W && c < D && g[a + W * c] ? 1 : 0; };
    const [bx0, bz0, bx1, bz1] = this.cabinBox;
    const path = (x, z) => { // trodden lanes from the square to each door
      const seg = (ax, az, bx, bz, r) => { const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) - r; };
      return Math.min(seg(0, 5, 0.4, -6, 0.75), seg(0, 0.4, 7, 2.3, 0.7), seg(0.2, -3.6, -6.8, -5.8, 0.6), seg(0.3, -3.6, 6.9, -5.8, 0.6), seg(0.8, -2.9, 5.6, -3.2, 0.62), seg(5.6, -3.2, 8.9, -4.6, 0.68), Math.hypot(x, z - 0.4) - 2.1);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * span, z = ((j + 0.5) / N - 0.5) * span;
      const fx = (x - X0) / S, fz = (z - Z0) / S;
      sh[i + N * j] = fx < 0 || fz < 0 || fx >= W || fz >= D ? 1 : near(x, z) ? 0 : lit(fx, 0.2, fz);
      const h1 = hash(i, 1, j), h2 = hash(i >> 2, 2, j >> 2), h3 = hash(i >> 4, 5, j >> 4);
      let r = 236 + h2 * 9 + h1 * 6, gg = 241 + h2 * 6 + h1 * 5, b = 250 + h1 * 5;
      const p = path(x, z) + (h2 - 0.5) * 0.35;
      if (p < 0) { const st = hash(i >> 2, 3, j >> 1), k = p < -0.12 ? 0.74 : 0.86; r = (st > 0.7 ? 178 : 206) * k + 40; gg = (st > 0.7 ? 178 : 206) * k + 42; b = (st > 0.7 ? 188 : 218) * k + 46; }
      else if (h3 > 0.9 && h1 > 0.6) { r -= 14; gg -= 10; b -= 2; }
      const pond = Math.hypot((x - PLACES.pond[0]) / 1.25, z - PLACES.pond[1]) - 1.9 + (h3 - 0.5) * 0.25;
      if (pond < 0) { const crack = hash((i + j) >> 3, 7, (i - j + 900) >> 3) > 0.86; r = crack ? 214 : 150 + h2 * 16; gg = crack ? 236 : 201 + h2 * 12; b = 240; }
      else if (pond < 0.18) { r = 250; gg = 253; b = 255; }
      // in front of the gate: a round of old blue stone with a snowflake let into it
      const ux = x - PLACES.gate[0], uz = z - PLACES.gate[1], ga = PLACES.gate[2], qx = ux * Math.cos(ga) - uz * Math.sin(ga), qz = ux * Math.sin(ga) + uz * Math.cos(ga) - 1.35, qr = Math.hypot(qx, qz);
      if (qr < 1.62) {
        const w = ((Math.atan2(qz, qx) / 1.0472 + 6) % 1) - 0.5, along = Math.cos(w * 1.0472) * qr, side = Math.abs(Math.sin(w * 1.0472) * qr); // (folded, so one arm makes six)
        const arm = side < 0.05 && along < 1.12, twig = [0.42, 0.74].some((k) => along > k && Math.abs(along - k - side * 0.75) < 0.05 && side < 0.3), rim = qr > 1.3 && qr < 1.42, st = hash(Math.floor(qr / 0.28), 8, Math.floor((Math.atan2(qz, qx) + 3.2) * (2 + qr * 2.4)));
        if (qr < 0.12 || arm || twig || rim) { r = 206 + h1 * 20; gg = 240; b = 255; } else { r = 92 + st * 26; gg = 116 + st * 26; b = 150 + st * 24; }
      }
      const hole = Math.hypot(x - PLACES.hole[0], z - PLACES.hole[1]) - 0.6 + (h2 - 0.5) * 0.14; // Otis likes to keep one open
      if (hole < 0) { const deep = hole < -0.16; r = deep ? 24 + h2 * 10 : 60; gg = deep ? 62 + h2 * 14 : 118; b = deep ? 104 + h1 * 12 : 160; } else if (hole < 0.13) { r = 226; gg = 243; b = 252; }
      if (x > bx0 - 0.12 && x < bx1 + 0.12 && z > bz0 - 0.12 && z < bz1 + 0.12) { // cabin floorboards and rug
        const pl = Math.floor(x / 0.25), e = hash(pl, 4, j >> 5); r = 122 + e * 26; gg = 76 + e * 17; b = 42 + e * 9;
        if (i % 4 === 0 && Math.abs(x / 0.25 - Math.round(x / 0.25)) < 0.13) { r *= 0.7; gg *= 0.7; b *= 0.7; }
        const u = Math.abs(x - 9.7) / 0.95, w2 = Math.abs(z - 1.4) / 1.3;
        if (u < 1 && w2 < 1) { const rim = Math.max(u, w2), s2 = ((i >> 1) + (j >> 1)) % 8 === 0; [r, gg, b] = rim > 0.86 ? [245, 226, 190] : rim > 0.74 ? [60, 140, 74] : s2 ? [245, 226, 190] : [184, 42, 50]; }
      }
      const o = (i + N * j) * 4;
      px[o] = Math.min(255, r); px[o + 1] = Math.min(255, gg); px[o + 2] = Math.min(255, b);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < N && y < N) { s += sh[x + N * y]; n++; } }
      px[(i + N * j) * 4 + 3] = (s / n) * 255;
    }
    const tex = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.flipY = false; tex.needsUpdate = true;
    const plane = new THREE.PlaneGeometry(span, span);
    plane.rotateX(-Math.PI / 2);
    const uv = plane.attributes.uv; // row 0 of the map is the far (-z) edge
    for (let i = 0; i < uv.count; i++) uv.setXY(i, plane.attributes.position.getX(i) / span + 0.5, plane.attributes.position.getZ(i) / span + 0.5);
    const ground = new THREE.Mesh(plane, groundMat(tex));
    ground.renderOrder = 1;
    this.scene.add(ground);
    this.v.g = null; // keep only what we need at runtime
    this.v.at = null;
    const keep = g; // occupancy for rays and snowballs
    this.solid = (x, y, z) => { const a = gx0(x), b = Math.floor(y / S), c = gz0(z); return a < 0 || b < 0 || c < 0 || a >= W || b >= H || c >= D ? 0 : keep[a + W * (c + D * b)]; };
  }

  /* ------------------------------------------------------------ far away */
  backdrop() {
    // stepped snow hills all round
    const C = 0.8, N = 104, half = (N * C) / 2, hs = new Float32Array(N * N);
    const nz = (x, z) => { const a = Math.floor(x), b = Math.floor(z), u = x - a, w = z - b, s = (t) => t * t * (3 - 2 * t); const l = (p, q, t) => p + (q - p) * s(t); return l(l(hash(a, 11, b), hash(a + 1, 11, b), u), l(hash(a, 11, b + 1), hash(a + 1, 11, b + 1), u), w); };
    const height = (x, z) => { const r = Math.hypot(x, z * 1.12), t = Math.max(0, Math.min(1, (r - 14.6) / 20)); return r < 15 ? -0.05 : Math.round((t * t * (3 - 2 * t) * (3.2 + 7.5 * nz(x / 9 + 40, z / 9 + 40)) + 0.35 * nz(x / 2.4, z / 2.4) * Math.min(1, t * 9)) * 5) / 5; };
    this.height = height;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hs[i + N * j] = height((i + 0.5) * C - half, (j + 0.5) * C - half);
    // Hills and pines are welded together into eight slices of horizon: only the
    // slices in front of you are drawn, and only the sides that face the town.
    const slices = Array.from({ length: 8 }, () => ({ pos: [], nor: [], col: [], bake: [], idx: [], ends: [] }));
    const slice = (x, z) => slices[Math.floor((Math.atan2(z, x) / 6.28319 + 1) * 8) % 8];
    const quad = (p, n, c, ao) => {
      const x = (p[0][0] + p[2][0]) / 2, z = (p[0][2] + p[2][2]) / 2;
      if (!inSight(x, n[1] ? p[0][1] : 1, z, ...n)) return;
      const t = slice(x, z), b = t.pos.length / 3;
      for (const q of p) { t.pos.push(...q); t.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); t.col.push((c >> 16) & 255, (c >> 8) & 255, c & 255, 0); t.bake.push(ao, 255, 0, 0); }
      t.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const h = hs[i + N * j], x0 = i * C - half, x1 = x0 + C, z0 = j * C - half, z1 = z0 + C;
      if (Math.max(Math.abs(x0), Math.abs(x1)) < 15.3 && Math.max(Math.abs(z0), Math.abs(z1)) < 15.3 && h < 0) continue;
      const c = shade(0xeaf2ff, 0.96 + 0.05 * hash(i, 1, j));
      quad([[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0]], [0, 1, 0], c, 255);
      const side = (o, a, b, n) => { if (o < h) quad([[a[0], o, a[1]], [b[0], o, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], n, 0xd3e0f4, 215); };
      if (i < N - 1) side(hs[i + 1 + N * j], [x1, z1], [x1, z0], [1, 0, 0]);
      if (i > 0) side(hs[i - 1 + N * j], [x0, z0], [x0, z1], [-1, 0, 0]);
      if (j < N - 1) side(hs[i + N * (j + 1)], [x0, z1], [x1, z1], [0, 0, 1]);
      if (j > 0) side(hs[i + N * (j - 1)], [x1, z0], [x0, z0], [0, 0, -1]);
    }
    for (const t of slices) t.hills = t.idx.length;

    // snowy pines on the hills
    const p = new Vox(13, 24, 13);
    p.box(6, 0, 6, 6, 4, 6, DARK);
    for (const [y0, y1, r] of [[3, 9, 6.2], [8, 14, 5], [13, 18, 3.7], [17, 22, 2.3]]) for (let y = y0; y <= y1; y++) {
      const rr = r * (1 - (y - y0) / (y1 - y0 + 1.6));
      p.cyl(6.5, 6.5, y, y, rr, rr, (x, yy, z) => (Math.hypot(x - 6, z - 6) > rr - 1.3 && hash(x, yy, z) > 0.4 ? 0xf2f7ff : jit(0x2b6b3c, 0.12)(x, yy, z)));
    }
    const spots = [];
    for (let i = 0; spots.length < 74 && i < 900; i++) {
      const a = hash(i, 21, 1) * 6.283, r = 15.4 + hash(i, 22, 1) * 20, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x, z * 1.12) < 15.4 || spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 1.7)) continue;
      spots.push([x, z, 0.75 + hash(i, 23, 1) * 0.75, (spots.length * 7) % 4]);
    }
    const tree = p.mesh({ s: 0.2 }), A = tree.attributes, P = A.position.array, I = tree.index.array;
    spots.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])); // near ones first, so that far ones can go first (see thin)
    for (const [x, z, k, turn] of spots) {
      const y = height(Math.floor((x + half) / C) * C + C / 2 - half, Math.floor((z + half) / C) * C + C / 2 - half), c = [1, 0, -1, 0][turn], s = [0, 1, 0, -1][turn], t = slice(x, z);
      for (let f = 0; f < P.length / 12; f++) {
        const n = [0, 1, 2].map((i) => A.normal.array[f * 16 + i] / 127), nx = n[0] * c + n[2] * s, nz = n[2] * c - n[0] * s, mid = [0, 1, 2].map((i) => ((P[f * 12 + i] + P[f * 12 + 6 + i]) / 2) * k);
        if (!inSight(x + mid[0] * c + mid[2] * s, y + mid[1], z + mid[2] * c - mid[0] * s, nx, n[1], nz)) continue;
        const b = t.pos.length / 3;
        for (let q = f * 4; q < f * 4 + 4; q++) {
          const a = P[q * 3] * k, d = P[q * 3 + 2] * k;
          t.pos.push(x + a * c + d * s, y + P[q * 3 + 1] * k, z + d * c - a * s); t.nor.push(nx * 127, n[1] * 127, nz * 127, 0);
          for (let i = 0; i < 4; i++) { t.col.push(A.acol.array[q * 4 + i]); t.bake.push(A.bake.array[q * 4 + i]); }
        }
        for (let i = 0; i < 6; i++) t.idx.push(b + I[f * 6 + i] - f * 4);
      }
      t.ends.push(t.idx.length);
    }
    this.far = slices.map((t) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(t.pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(t.nor), 4, true));
      geo.setAttribute("acol", new THREE.BufferAttribute(new Uint8Array(t.col), 4, true));
      geo.setAttribute("bake", new THREE.BufferAttribute(new Uint8Array(t.bake), 4, true));
      geo.setIndex(t.idx);
      this.scene.add(new THREE.Mesh(geo, WORLD_MAT));
      this.tris += t.idx.length / 3;
      return { geo, hills: t.hills, ends: t.ends };
    });

    // sky: gradient, far ridges, stars, aurora
    const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uNight: U.uNight, uTime: U.uTime },
      vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: `uniform float uNight, uTime; varying vec3 vD;
        float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
        float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(i), h1(i + 1.), f); }
        void main() {
          vec3 d = normalize(vD);
          float e = d.y, az = atan(d.x, -d.z);
          float up = clamp(e * 1.15, 0., 1.);
          vec3 day = mix(vec3(.60, .81, .98), vec3(.10, .37, .84), pow(up, .7));
          vec3 night = mix(vec3(.052, .075, .19), vec3(.006, .010, .040), pow(up, .55));
          vec3 c = mix(day, night, uNight);
          float ca = cos(az), sa = sin(az);
          float band = sin(ca * 3.1 + uTime * .05) * .5 + sin(sa * 4.7 - uTime * .035 + ca * 2.) * .5;
          float mid = .36 + band * .10, ray = .65 + .35 * sin(az * 34. + sin(uTime * .22 + az * 7.) * 2.2);
          float cur = smoothstep(mid - .05, mid, e) * exp(-max(e - mid, 0.) * 7.) * ray * smoothstep(.25, -.75, d.z);
          c += uNight * cur * mix(vec3(.05, .42, .25), vec3(.24, .10, .42), clamp((e - mid) * 4., 0., 1.)) * .62;
          float k = az * 57.3;
          float r1 = .085 + .055 * n1(k / 17. + 9.) + .018 * n1(k / 5.), r2 = .045 + .04 * n1(k / 12. + 60.);
          vec3 m1 = mix(vec3(.55, .68, .86), vec3(.035, .05, .13), uNight), m2 = mix(vec3(.68, .79, .93), vec3(.05, .07, .16), uNight);
          c = mix(c, m1, smoothstep(r1 + .002, r1 - .002, e));
          c = mix(c, m2, smoothstep(r2 + .002, r2 - .002, e));
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 340.;
          gl_FragColor = vec4(max(c, 0.), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    this.scene.add(sky);

    // stars: little square points that only come out at night
    const st = [];
    for (let i = 0; i < 520; i++) { const a = hash(i, 31, 1) * 6.283, e = 0.16 + hash(i, 32, 1) * 1.35, r = 170; st.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(st, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xe8efff, size: 3, sizeAttenuation: false, transparent: true, depthWrite: false }));
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 6;
    this.scene.add(this.stars);

    // sun, moon and clouds, in cubes
    const disc = (c, r, bite) => { const v = new Vox(r * 2, r * 2, 2); v.ball(r, r, 1, r, r, 9, c); if (bite) v.ball(r + 5, r + 3, 1, r * 0.85, r * 0.85, 9, null); return v.mesh({ s: 1, oy: r }); };
    this.sun = new THREE.Mesh(disc(LAMP + 0xffe07a, 7), voxMat());
    this.moon = new THREE.Mesh(disc(LAMP + 0xfff6d8, 8, true), voxMat());
    this.sun.material.uniforms.uFog = this.moon.material.uniforms.uFog = { value: new THREE.Vector2(900, 1000) };
    this.sun.position.set(52, 68, -112); this.moon.position.set(48, 62, -112);
    this.sun.lookAt(0, 0, 0); this.moon.lookAt(0, 0, 0);
    this.scene.add(this.sun, this.moon);
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      const v = new Vox(20, 6, 10);
      for (let k = 0; k < 5; k++) v.ball(4 + hash(i, k, 1) * 12, 1.2 + hash(i, k, 2) * 1.4, 5, 3 + hash(i, k, 3) * 2.4, 1.6 + hash(i, k, 4) * 1.6, 2.4 + hash(i, k, 5) * 2, 0xffffff);
      const c = new THREE.Mesh(v.mesh({ s: 1.1 }), voxMat());
      c.material.uniforms.uFog = { value: new THREE.Vector2(120, 260) };
      const a = -2.2 + i * 0.9 + hash(i, 9, 9) * 0.4;
      c.userData = { a, r: 52 + hash(i, 8, 1) * 14, y: 21 + hash(i, 7, 1) * 9 };
      this.clouds.push(c);
      this.scene.add(c);
    }
  }

  // Falling snow: small squares that wrap round wherever you stand.
  snow() {
    const n = 1500, g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) s[i] = Math.random();
    g.setAttribute("seed", new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n;
    this.flakes = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uNight: U.uNight, uC: { value: new THREE.Vector3() }, uIn: { value: new THREE.Vector4(...this.cabinBox) } },
      vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uC; uniform vec4 uIn;
        void main() {
          vec3 B = vec3(18., 8.5, 18.);
          vec3 p = seed.xyz * B;
          p.y -= uTime * (.55 + seed.w * .5);
          p.x += sin(uTime * .7 + seed.w * 40.) * .35 + uTime * .12;
          p.z += cos(uTime * .6 + seed.w * 23.) * .35;
          p = mod(p - uC + B * .5, B) + uC - B * .5;
          p.y += 3.4 - uC.y;
          float s = .009 + .012 * seed.w;
          if (p.y < 0. || (p.x > uIn.x && p.x < uIn.z && p.z > uIn.y && p.z < uIn.w)) s = 0.;
          vec4 mv = viewMatrix * vec4(p, 1.);
          if (-mv.z < .45) s = 0.;
          mv.xy += position.xy * s;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uNight; void main() { gl_FragColor = vec4(mix(vec3(1.), vec3(.52, .6, .82), uNight), 1.);
        #include <colorspace_fragment>
      }`,
    }));
    this.flakes.frustumCulled = false;
    this.scene.add(this.flakes);
  }

  // Three steps down in detail for a struggling headset, far things first.
  thin(level) {
    this.flakes.geometry.instanceCount = [1500, 800, 500, 300][level];
    for (const { geo, hills, ends } of this.far) { const n = Math.round(ends.length * [1, 0.65, 0.4, 0.2][level]); geo.setDrawRange(0, n ? ends[n - 1] : hills); }
    if (level > 1) for (const c of this.clouds) c.visible = false;
  }

  update(t, head) {
    const n = U.uNight.value;
    this.flakes.material.uniforms.uC.value.set(head.x, 0, head.z);
    this.stars.material.opacity = Math.max(0, n * 1.3 - 0.3);
    this.stars.visible = n > 0.25;
    this.sun.visible = n < 0.97; this.moon.visible = n > 0.03;
    this.sun.position.y = 68 - n * 110; this.moon.position.y = -46 + n * 108;
    for (const c of this.clouds) { const a = c.userData.a + t * 0.004; c.position.set(Math.sin(a) * c.userData.r, c.userData.y, -Math.cos(a) * c.userData.r); c.rotation.y = -a; }
  }
}
const gx0 = (x) => Math.floor((x - X0) / S), gz0 = (z) => Math.floor((z - Z0) / S);

/* -------------------------------------------------------------- time of day */
const DAY = { sun: [0.66, 0.57, 0.42], sky: [0.47, 0.58, 0.78], gnd: [0.42, 0.42, 0.47], fog: [0.6, 0.81, 0.98] };
const NIGHT = { sun: [0.07, 0.1, 0.2], sky: [0.058, 0.082, 0.19], gnd: [0.04, 0.05, 0.11], fog: [0.036, 0.052, 0.135] };
export function setNight(n) {
  U.uNight.value = n;
  const mix = (a, b, w) => a.map((v, i) => v + (b[i] - v) * n + w[i] * 4 * n * (1 - n));
  U.uSunCol.value.setRGB(...mix(DAY.sun, NIGHT.sun, [0.1, -0.06, -0.12]));
  U.uSkyCol.value.setRGB(...mix(DAY.sky, NIGHT.sky, [0.03, -0.03, 0]));
  U.uGndCol.value.setRGB(...mix(DAY.gnd, NIGHT.gnd, [0.02, -0.02, 0]));
  U.uFogCol.value.setRGB(...mix(DAY.fog, NIGHT.fog, [0, 0, 0]));
}
