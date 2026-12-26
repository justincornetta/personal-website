// The cast, modelled cube by cube. Everyone faces +z. Heights are in metres.
import { Vox, hash, jit, shade, LAMP } from "./voxel.js";

const INK = 0x1b1b22, WHITE = 0xf7f9ff, RED = 0xe0313a, GOLD = 0xf5c542, GREEN = 0x3cb043;

// two eyes with a glint, on the front of a head
function eyes(v, xl, xr, y, z, h = 2, c = INK) {
  for (const x of [xl, xr]) { v.box(x, y, z, x + 1, y + h - 1, z, c); v.set(x, y + h - 1, z, WHITE); }
}

// Shark: a rubber duck in a shark suit
export function shark() {
  const v = new Vox(17, 20, 25), G = jit(0x87868f, 0.05), D = 0x66656f, B = jit(0xf4f1ea, 0.02);
  v.ball(8.5, 6, 10, 7, 5, 9, (x, y, z) => (y < 4 || (z > 15 && y < 8) ? B(x, y, z) : G(x, y, z)));
  for (let k = 0; k < 6; k++) v.box(8 - (k > 3 ? 1 : 0), 6 + k, 3 - (k >> 1), 8 + (k > 3 ? 1 : 0), 7 + k, 4 - (k >> 1), k > 4 ? D : G); // tail
  v.box(5, 11, 0, 11, 11, 1, D).box(4, 12, 0, 5, 13, 0, D).box(11, 12, 0, 12, 13, 0, D);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) v.box(8 + s * (6 + k), 5 - (k >> 1), 8 - k, 8 + s * (6 + k), 6 - (k >> 1), 12 - k, D); // side fins
  v.ball(8.5, 12, 15, 5.8, 5.6, 6, G);
  v.ball(8.5, 10.5, 19, 4.7, 3.7, 5.4, (x, y, z) => (y >= 12 ? G(x, y, z) : B(x, y, z)));
  for (let z = 14; z < 25; z++) for (let x = 2; x < 15; x++) { // the grin: teeth over a red mouth
    if (!v.at(x, 10, z)) continue;
    if (v.at(x, 10, z + 1) && v.at(x - 1, 10, z) && v.at(x + 1, 10, z)) continue;
    const t = (x + z) % 2;
    v.set(x, 10, z, t ? WHITE : RED); v.set(x, 9, z, t ? RED : WHITE);
  }
  for (const x of [3, 13]) { v.box(x, 13, 16, x, 14, 17, INK); v.set(x, 14, 17, WHITE); }
  v.set(2, 13, 16, null);
  for (let k = 0; k < 5; k++) v.box(8, 15 + k, 9 + (k >> 1), 8, 15 + k, 14 - k, k > 3 ? D : G); // dorsal fin
  v.box(4, 0, 10, 6, 0, 15, 0xff9a2e).box(10, 0, 10, 12, 0, 15, 0xff9a2e); // duck feet, still
  return { v, s: 0.045 };
}

// Fifteen ducklings, each one a different rubber duck
export const DUCKLINGS = [
  ["king", 0xa61e36, 0xa61e36, "crown"], ["hearts", 0xf79aa8, 0xf79aa8, "spots", 0xe0313a], ["surfer", 0xff6b2c, 0xff6b2c, "back", 0xf4f7ff], ["football", 0x5aa92e, 0x5aa92e, "helmet", 0xf4f7ff],
  ["sloth", 0x6a4a36, 0x8d6a4e, "none"], ["mohawk", 0xff5fae, 0xff5fae, "mohawk", GOLD], ["pup", 0x9a6b42, 0xb98553, "ears", 0x5a3a20], ["wave", 0xff7a3c, 0xff7a3c, "back", 0x5aa7e8],
  ["fox", 0xf0531f, 0xf0531f, "ears", 0xf0531f], ["pink", 0xffa6d2, 0xffa6d2, "none"], ["panda", 0x2c2c34, 0xf4f4f4, "ears", 0x2c2c34], ["shamrock", 0x86d02c, 0x86d02c, "hat", 0x1f7a3c],
  ["floral", 0x3a3a48, 0x3a3a48, "spots", 0xff8bd0], ["sailor", 0xffc93c, 0xffc93c, "cap", 0xf7f9ff], ["white", 0xf4f4f4, 0xf4f4f4, "none"],
];
export function duckling([, body, head, kind, c2]) {
  const v = new Vox(9, 14, 11), B = jit(body, 0.05), H = jit(head, 0.04);
  v.ball(4.5, 3.2, 4.8, 4.1, 3.3, 4.8, B);
  v.box(3, 5, 0, 5, 6, 1, B);
  v.ball(4.5, 8, 6.2, 3.2, 3.2, 3.2, H);
  v.box(3, 6, 9, 5, 7, 10, 0xff8a1e);
  for (const x of [1, 7]) v.box(x, 8, 7, x, 9, 7, INK);
  v.set(2, 9, 8, INK); v.set(6, 9, 8, INK);
  if (kind === "crown") for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, x = Math.floor(4.5 + Math.cos(a) * 2.4), z = Math.floor(6 + Math.sin(a) * 2.4); v.set(x, 11, z, GOLD); if (i % 3 === 0) v.set(x, 12, z, GOLD); }
  if (kind === "mohawk") v.box(4, 11, 4, 4, 12, 7, c2).box(4, 13, 5, 4, 13, 6, c2);
  if (kind === "ears") { v.box(1, 10, 5, 2, 11, 6, c2).box(6, 10, 5, 7, 11, 6, c2); if (head === 0xf4f4f4) for (const x of [2, 6]) v.box(x, 7, 8, x, 9, 8, INK); }
  if (kind === "hat") v.box(2, 11, 4, 6, 11, 8, c2).box(3, 12, 5, 5, 13, 7, c2);
  if (kind === "cap") v.box(2, 11, 4, 6, 11, 8, c2).box(3, 12, 5, 5, 12, 7, 0x2f5fb8);
  if (kind === "helmet") v.box(4, 11, 3, 4, 11, 8, c2).box(4, 5, 0, 4, 5, 1, c2);
  if (kind === "back") v.box(2, 6, 1, 6, 6, 3, c2).box(3, 7, 1, 5, 9, 2, c2);
  if (kind === "spots") for (let x = 0; x < 9; x++) for (let y = 0; y < 11; y++) for (let z = 0; z < 9; z++) if (v.at(x, y, z) && hash(x >> 1, y >> 1, z >> 1) > 0.8) v.set(x, y, z, c2);
  return { v, s: 0.032 };
}

export function cactus() {
  const v = new Vox(23, 28, 13), G = (x, y, z) => shade(0x3fae4a, ((x + 2 * z) % 3 ? 1 : 0.84) * (0.97 + 0.06 * hash(x, y, z))), T = 0x86db6d;
  v.cyl(11.5, 6.5, 0, 5, 4.6, 5.6, jit(0xc7583a, 0.05)).cyl(11.5, 6.5, 6, 7, 6.3, 6.3, 0xdd6e4b).cyl(11.5, 6.5, 7, 7, 5.2, 5.2, 0x5a3a22);
  v.cyl(11.5, 6.5, 8, 21, 4, 4, G).ball(11.5, 22, 6.5, 4, 3, 4, G);
  v.box(3, 13, 5, 8, 15, 7, G).box(2, 13, 5, 4, 19, 7, G).box(2, 20, 5, 4, 20, 7, T);
  v.box(15, 11, 5, 20, 13, 7, G).box(18, 11, 5, 20, 17, 7, G).box(18, 18, 5, 20, 18, 7, T);
  v.box(10, 25, 5, 13, 25, 8, 0xff7fb0).box(11, 26, 6, 12, 26, 7, GOLD).set(9, 24, 6, 0xff7fb0);
  eyes(v, 9, 13, 18, 10, 2);
  v.box(8, 18, 9, 14, 19, 9, G); v.box(9, 15, 10, 9, 15, 10, INK).box(14, 15, 10, 14, 15, 10, INK).box(10, 14, 10, 13, 14, 10, INK);
  for (const x of [8, 15]) v.set(x, 16, 9, 0xff9db0);
  return { v, s: 0.045 };
}

// Ember: a small purple dragon who is in charge of candles
export function ember() {
  const v = new Vox(17, 25, 23), P = jit(0x7a4fd0, 0.06), C = jit(0xffd9a0, 0.04), T = 0x35c4b5;
  v.ball(8.5, 7, 9.5, 5.4, 6.4, 5, (x, y, z) => (z > 11 && Math.abs(x - 8) < 4 ? (y % 2 ? C(x, y, z) : 0xf0c078) : P(x, y, z)));
  v.box(4, 0, 9, 6, 2, 14, P).box(10, 0, 9, 12, 2, 14, P).box(4, 0, 15, 6, 0, 15, WHITE).box(10, 0, 15, 12, 0, 15, WHITE);
  for (let k = 0; k < 7; k++) v.box(7, 3 + (k > 3 ? k - 3 : 0), 5 - k, 9, 5 + (k > 3 ? k - 3 : 0), 5 - k, P);
  v.box(6, 8, 0, 10, 9, 0, T).box(7, 10, 0, 9, 10, 0, T);
  v.ball(8.5, 16.5, 11.5, 5.6, 4.8, 5, P).ball(8.5, 15, 17, 3.8, 2.9, 3.6, P);
  v.box(7, 16, 20, 7, 16, 20, INK).box(9, 16, 20, 9, 16, 20, INK).box(6, 13, 20, 10, 13, 20, 0x54319c);
  for (const x of [4, 12]) { v.box(x, 17, 15, x, 19, 15, WHITE).box(x, 17, 16, x, 18, 16, INK); }
  v.box(5, 17, 16, 5, 19, 16, WHITE).box(11, 17, 16, 11, 19, 16, WHITE).box(5, 17, 17, 5, 18, 17, INK).box(11, 17, 17, 11, 18, 17, INK);
  for (const x of [5, 11]) v.box(x, 20, 9, x, 22, 9, GOLD).set(x, 23, 8, GOLD);
  for (let k = 0; k < 5; k++) v.box(8, 21 - k * 3, 8 - k, 8, 22 - k * 3, 9 - k, T);
  v.box(2, 7, 11, 3, 8, 15, P).box(13, 7, 11, 14, 8, 15, P);
  const w = new Vox(12, 11, 2);
  for (let x = 0; x < 12; x++) for (let y = 0; y < 11; y++) if (y > 3 - x * 0.3 && y < 5 + x * 0.55 && !(x > 8 && (y + x) % 4 === 0)) w.set(x, y, 0, x % 4 === 0 || y >= 4 + x * 0.5 ? 0x7a4fd0 : T);
  return { v, s: 0.045, wing: w };
}

// Sticker Guy: an actual die-cut sticker, white border and all
export function sticker() {
  const v = new Vox(27, 33, 5), cx = 13.5, cy = 18.5;
  const R = (a) => { const k = Math.abs((((a / 6.2832) * 5 + 10.75) % 1) - 0.5) * 2; return 7.4 + 5.2 * k * k; }; // one point straight up
  for (let y = 5; y < 33; y++) for (let x = 0; x < 27; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, q = Math.hypot(dx, dy), r = R(Math.atan2(dy, dx));
    if (q < r + 1.6) v.box(x, y, 1, x, y, 3, q < r ? (q > r - 1.2 ? 0x16a394 : jit(0x25c7b4, 0.03)) : WHITE);
  }
  // one eye wide open, one not having it, and a flat little mouth
  v.box(15, 18, 4, 19, 22, 4, WHITE).box(17, 18, 4, 19, 20, 4, INK).box(8, 18, 4, 12, 20, 4, WHITE).box(8, 20, 4, 12, 21, 4, 0x159083).box(9, 18, 4, 11, 19, 4, INK);
  v.box(15, 25, 4, 17, 25, 4, 0x0b5c54).box(18, 26, 4, 19, 26, 4, 0x0b5c54).box(8, 23, 4, 12, 23, 4, 0x0b5c54);
  v.box(10, 14, 4, 16, 14, 4, 0x0b5c54).set(17, 15, 4, 0x0b5c54);
  v.box(10, 0, 2, 11, 8, 2, 0x4a4d55).box(16, 0, 2, 17, 8, 2, 0x4a4d55).box(9, 0, 2, 11, 1, 4, 0x33363d).box(16, 0, 2, 18, 1, 4, 0x33363d);
  return { v, s: 0.04 };
}

// Choccy: a carton of chocolate milk with a lot of energy
export function choccy() {
  const v = new Vox(17, 31, 13), C = jit(0xfff3dc, 0.02), B = jit(0x6b3f22, 0.06);
  for (let y = 3; y < 19; y++) v.box(3, y, 2, 13, y, 10, (x, yy, z) => (yy + Math.round(1.6 * Math.sin((x + z) * 0.75)) < 9 ? B(x, yy, z) : C(x, yy, z)));
  for (let k = 0; k < 5; k++) v.box(3, 19 + k, 2 + k, 13, 19 + k, 10 - k, k ? 0x8a5530 : 0x6b3f22);
  v.box(3, 24, 5, 13, 25, 7, 0xfff3dc);
  v.box(10, 22, 8, 10, 28, 8, (x, y) => (y % 2 ? RED : WHITE)).box(11, 29, 8, 13, 29, 8, (x) => (x % 2 ? RED : WHITE)).set(10, 29, 8, WHITE);
  eyes(v, 5, 10, 13, 11, 3); v.box(7, 11, 11, 9, 11, 11, INK).box(7, 10, 11, 9, 10, 11, 0xff7a86).set(4, 11, 11, 0xffb0a8); v.set(12, 11, 11, 0xffb0a8);
  v.box(5, 0, 5, 6, 2, 7, INK).box(10, 0, 5, 11, 2, 7, INK).box(5, 0, 8, 6, 0, 9, RED).box(10, 0, 8, 11, 0, 9, RED);
  v.box(1, 9, 5, 2, 10, 7, B).box(1, 6, 6, 1, 9, 7, B).box(14, 10, 5, 15, 11, 7, B).box(15, 11, 6, 15, 14, 7, B);
  return { v, s: 0.042 };
}

export function bucket() {
  const v = new Vox(21, 26, 21), M = (x, y, z) => shade(0xb4bdc8, (y % 5 === 0 ? 0.78 : 1) * (0.94 + 0.1 * hash(x + z, 1, 2)));
  v.cyl(10.5, 10.5, 1, 14, 6.6, 8.8, M).cyl(10.5, 10.5, 14, 15, 9.6, 9.6, 0xdfe6ee).cyl(10.5, 10.5, 12, 15, 8, 8, null).cyl(10.5, 10.5, 0, 0, 6, 6, 0x59606b);
  for (let i = 0; i < 90; i++) { const a = hash(i, 1, 1) * 6.28, r = hash(i, 2, 1) * 7; v.set(Math.floor(10.5 + Math.cos(a) * r), 12 + Math.floor(hash(i, 3, 1) * 4), Math.floor(10.5 + Math.sin(a) * r), i % 3 ? 0xd6f0ff : 0x9fd6f7); }
  [[6, 7, 0x2f8a4a], [13, 6, 0x9a5a22], [10, 11, 0x2f8a4a], [5, 13, 0x9a5a22], [15, 12, 0x2f8a4a]].forEach(([x, z, c], i) => {
    const y = 13 + (i % 2);
    v.box(x, y, z, x + 2, y + 5, z + 2, c).box(x, y + 2, z, x + 2, y + 3, z + 2, i % 2 ? 0xfff3dc : GOLD).box(x + 1, y + 6, z + 1, x + 1, y + 9, z + 1, c).set(x + 1, y + 10, z + 1, i % 2 ? RED : GOLD);
  });
  v.box(0, 11, 9, 1, 14, 11, 0x59606b).box(19, 11, 9, 20, 14, 11, 0x59606b);
  eyes(v, 7, 12, 7, 18, 3); v.box(8, 4, 17, 12, 4, 17, INK).set(7, 5, 17, INK); v.set(13, 5, 17, INK); v.set(5, 6, 17, 0xff9db0); v.set(15, 6, 17, 0xff9db0);
  return { v, s: 0.042 };
}

export function robot() {
  const v = new Vox(21, 17, 25), R = jit(0xdc2f3a, 0.04), W = 0x2a2c33;
  v.box(3, 5, 2, 17, 12, 22, R).box(3, 5, 2, 17, 6, 22, 0xb8284f).box(2, 3, 1, 18, 4, 23, W).box(3, 13, 2, 17, 13, 22, W);
  for (const x of [3, 17]) for (const z of [2, 22]) v.box(x, 5, z, x, 13, z, null);
  v.box(5, 8, 23, 15, 11, 23, W).box(6, 9, 23, 7, 10, 23, LAMP + 0x8fe3ff).box(13, 9, 23, 14, 10, 23, LAMP + 0x8fe3ff).box(8, 3, 24, 12, 4, 24, WHITE);
  for (const x of [1, 18]) for (const z of [5, 19]) for (let y = 0; y < 6; y++) for (let k = -3; k < 3; k++) if (Math.hypot(y - 2.5, k + 0.5) < 3.1) v.box(x, y, z + k, x + 1, y, z + k, Math.hypot(y - 2.5, k + 0.5) < 1.2 ? 0x9aa0ab : W);
  const lid = new Vox(17, 4, 23);
  lid.box(0, 0, 0, 16, 2, 22, jit(0xff8f86, 0.03)).box(1, 3, 1, 15, 3, 21, 0xffa79f);
  const flag = new Vox(5, 18, 1);
  flag.box(0, 0, 0, 0, 17, 0, 0x4a4d55).box(1, 13, 0, 4, 16, 0, 0xff9a2e);
  return { v, s: 0.04, lid, flag };
}

// Glims: shy moon-coloured night sprites with leafy ears
export function glim(pose) {
  const v = new Vox(15, 17, 11), B = LAMP + 0x9fd8ff, D = LAMP + 0x7ab4f5, E = LAMP + 0xc7a8ff;
  if (pose === 1) { v.ball(7.5, 3, 5, 6.4, 3.6, 4.4, (x, y) => (y < 2 ? D : B)); v.box(1, 5, 4, 2, 8, 5, E).box(12, 5, 4, 13, 8, 5, E); v.box(4, 3, 9, 5, 3, 9, INK).box(9, 3, 9, 10, 3, 9, INK); return { v, s: 0.035 }; }
  v.ball(7.5, 5, 5.5, 4.8, 5, 4.4, (x, y) => (y < 2 ? D : B)); v.ball(7.5, 8.5, 5.5, 4.4, 3.6, 4, B);
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) v.box(7 + s * (3 + (k >> 1)), 11 + k, 5, 7 + s * (3 + (k >> 1)) + (k < 3 ? s : 0), 11 + k, 6, E);
  v.box(5, 8, 9, 5, 9, 9, INK).box(9, 8, 9, 9, 9, 9, INK).box(7, 6, 9, 7, 6, 9, INK).set(4, 7, 8, E); v.set(10, 7, 8, E);
  if (pose === 2) v.box(1, 6, 5, 3, 7, 6, B).box(0, 7, 5, 0, 9, 6, B).box(11, 6, 5, 13, 7, 6, B).box(14, 7, 5, 14, 9, 6, B);
  return { v, s: 0.035 };
}

// Cornbot: the host. Part corn, part robot.
export function cornbot() {
  const v = new Vox(21, 38, 15), K = (x, y, z) => ((x + z + (y >> 1)) % 2 ? shade(0xffd43a, 0.96 + 0.08 * hash(x, y, z)) : 0xf0b51e), M = 0x8d96a3, H = jit(0x5fae3c, 0.09);
  v.box(7, 0, 5, 8, 7, 8, M).box(12, 0, 5, 13, 7, 8, M).box(6, 0, 5, 8, 1, 10, 0x59606b).box(12, 0, 5, 14, 1, 10, 0x59606b);
  v.cyl(10.5, 7, 8, 27, 5.2, 4.9, K).ball(10.5, 28, 7, 4.9, 5, 4.9, K);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + 0.35, n = i % 2 ? 9 : 12; if (Math.sin(a) > 0.86) continue; for (let k = 0; k < n; k++) { const r = 5.4 + (k > n - 4 ? (k - n + 4) * 0.7 : 0); for (const o of [-0.16, 0, 0.16]) v.set(Math.floor(10.5 + Math.cos(a + o) * r), 7 + k, Math.floor(7 + Math.sin(a + o) * r), H); } }
  v.box(6, 20, 10, 14, 27, 12, 0x2c3140);
  v.box(8, 23, 13, 9, 25, 13, LAMP + 0x7df3ff).box(11, 23, 13, 12, 25, 13, LAMP + 0x7df3ff).box(8, 21, 13, 12, 21, 13, LAMP + 0x7df3ff).set(7, 22, 13, LAMP + 0x7df3ff); v.set(13, 22, 13, LAMP + 0x7df3ff);
  v.box(5, 17, 2, 15, 18, 12, (x, y, z) => (Math.hypot(x - 10, z - 7) > 4.4 ? RED : undefined)).box(12, 12, 12, 13, 17, 12, RED).box(12, 11, 12, 13, 11, 12, WHITE);
  v.box(10, 33, 6, 10, 35, 6, M).box(9, 36, 5, 11, 37, 7, LAMP + 0xff6b5a);
  for (let i = 0; i < 10; i++) v.set(8 + Math.floor(hash(i, 1, 1) * 5), 32 + (i % 2), 5 + Math.floor(hash(i, 2, 1) * 4), 0xe9d79a);
  const arm = new Vox(4, 12, 4);
  arm.box(1, 2, 1, 2, 11, 2, M).box(0, 0, 1, 0, 2, 2, 0x59606b).box(3, 0, 1, 3, 2, 2, 0x59606b).box(0, 10, 0, 3, 11, 3, 0x59606b);
  return { v, s: 0.038, arm };
}

// Popper: a party popper with a short fuse
export function popper() {
  const v = new Vox(17, 28, 15), T = [0x1fa7a0, GOLD, WHITE];
  for (let y = 4; y < 20; y++) { const r = 2.6 + (y - 4) * 0.26; v.cyl(8.5, 7.5, y, y, r, r, (x, yy, z) => T[(((x + yy + z) / 3) | 0) % 3]); }
  v.cyl(8.5, 7.5, 20, 21, 7.2, 7.2, 0xd4442f).cyl(8.5, 7.5, 21, 21, 5.6, 5.6, 0x7a1f2a);
  for (let i = 0; i < 34; i++) { const a = hash(i, 5, 1) * 6.28, r = hash(i, 6, 1) * 5.6; const h = 22 + Math.floor(hash(i, 7, 1) * 5); v.box(Math.floor(8.5 + Math.cos(a) * r), 21, Math.floor(7.5 + Math.sin(a) * r), Math.floor(8.5 + Math.cos(a) * r), h, Math.floor(7.5 + Math.sin(a) * r), [RED, GOLD, GREEN, 0x5ad1ff, 0xff8bd0, WHITE][i % 6]); }
  v.box(5, 12, 11, 7, 15, 12, WHITE).box(10, 12, 11, 12, 15, 12, WHITE).box(6, 13, 13, 6, 14, 13, INK).box(11, 13, 13, 11, 14, 13, INK).box(7, 9, 11, 10, 10, 11, INK);
  v.box(5, 0, 6, 7, 4, 8, 0x59606b).box(10, 0, 6, 12, 4, 8, 0x59606b).box(5, 0, 9, 7, 1, 10, 0x33363d).box(10, 0, 9, 12, 1, 10, 0x33363d);
  return { v, s: 0.042 };
}

// The neighbours: knitted gnomes, mostly hat and beard
export function gnome(hat, coat) {
  const v = new Vox(17, 38, 13), H = (x, y, z) => ((y >> 1) % 4 === 0 ? shade(hat, 1.25) : shade(hat, 0.95 + 0.1 * hash(x, y, z))), C = jit(coat, 0.07), B = jit(0xeef0f4, 0.05);
  v.box(4, 0, 4, 7, 2, 10, 0x4a2c17).box(9, 0, 4, 12, 2, 10, 0x4a2c17);
  v.cyl(8.5, 6.5, 3, 15, 6.3, 4.8, C);
  v.ball(8.5, 17, 6.5, 4.8, 4, 4.8, 0xf1c3a0);
  for (let y = 5; y < 18; y++) { const w = Math.min(5, 1 + (y - 5) * 0.6); v.box(Math.floor(8.5 - w), y, 10, Math.floor(8 + w), y, y > 12 ? 12 : 11, B); }
  v.box(6, 18, 11, 10, 18, 11, 0xf1c3a0).box(5, 17, 11, 11, 17, 12, B);
  v.ball(8.5, 18.6, 12, 1.7, 1.6, 1.2, 0xe89a80);
  v.cyl(8.5, 6.5, 19, 20, 6.3, 6, 0xf4f1ea);
  for (let y = 21; y < 36; y++) { const k = (y - 21) / 15, r = 5.6 * (1 - k * 0.86); v.cyl(8.5 + k * k * 3, 6.5 - k * 2, y, y, r, r, H); }
  v.ball(12, 36, 4.5, 1.8, 1.8, 1.8, WHITE);
  v.box(1, 8, 5, 3, 13, 8, C).box(14, 8, 5, 15, 13, 8, C).box(1, 6, 5, 3, 7, 8, 0xf5c542).box(14, 6, 5, 15, 7, 8, 0xf5c542);
  return { v, s: 0.036 };
}

// The yeti: enormous, gentle, always brings a flower
export function yeti() {
  const v = new Vox(37, 53, 25), F = (x, y, z) => shade(0xeaf1fb, 0.86 + 0.16 * hash(x, y >> 1, z)), S = 0x8fb4d9;
  v.cyl(12.5, 12, 0, 11, 5.2, 5.6, F).cyl(24.5, 12, 0, 11, 5.2, 5.6, F).box(9, 0, 14, 15, 1, 18, S).box(21, 0, 14, 27, 1, 18, S);
  v.ball(18.5, 21, 12, 12.4, 14, 9.6, F).ball(18.5, 40, 13, 8.8, 9.6, 8, F);
  v.box(13, 37, 19, 23, 43, 20, S).box(14, 36, 19, 22, 36, 20, S);
  v.box(14, 40, 21, 16, 42, 21, WHITE).box(20, 40, 21, 22, 42, 21, WHITE).box(15, 40, 22, 16, 41, 22, INK).box(20, 40, 22, 21, 41, 22, INK);
  v.box(16, 37, 21, 20, 37, 21, 0x3a5f86).set(15, 38, 21, 0x3a5f86); v.set(21, 38, 21, 0x3a5f86); v.box(16, 36, 21, 16, 36, 21, WHITE).box(20, 36, 21, 20, 36, 21, WHITE);
  for (const s of [0, 1]) { const x = s ? 26 : 9; v.box(x, 45, 11, x + 1, 49, 13, 0xd9c7a0).box(s ? 27 : 8, 48, 11, s ? 28 : 9, 51, 13, 0xf0e2c0); }
  v.ball(6, 21, 12, 4, 10.5, 4.4, F).ball(6, 11, 13, 3.4, 3, 3.6, S);
  v.box(9, 31, 5, 28, 33, 20, (x, y, z) => (Math.hypot(x - 18.5, z - 12.5) > 7.6 && v.at(x, y, z) ? RED : undefined));
  const arm = new Vox(9, 9, 24);
  arm.ball(4.5, 4.5, 8, 4, 4.2, 8.5, F).ball(4.5, 4.5, 18, 3.4, 3.4, 3.6, S).box(4, 5, 19, 4, 8, 19, GREEN);
  const flower = new Vox(9, 14, 9);
  flower.box(4, 0, 4, 4, 9, 4, 0x3a8f3a).box(5, 4, 4, 6, 5, 4, 0x4fb04a);
  for (const [x, z] of [[2, 4], [6, 4], [4, 2], [4, 6]]) flower.ball(x + 0.5, 11, z + 0.5, 2, 1.6, 2, 0xe8323c);
  flower.box(4, 11, 4, 4, 12, 4, GOLD);
  return { v, s: 0.044, arm, flower };
}

/* ------------------------------------------------------------ the pond folk */
// These three come with moving parts: { name: [grid, x, y, z, mesh options] },
// placed in metres. dress(p, m) hangs them on anyone who has a part() method.
export function dress(p, m) { for (const [k, [v, x, y, z, opt]] of Object.entries(m.parts)) p[k] = p.part(v, m.s, x, y, z, opt); return p; }

// Wallop: a mantis shrimp, every colour at once, with a punch far too big for
// a creature this friendly
export function wallop() {
  const v = new Vox(23, 30, 31), T = jit(0x1f9d8b, 0.07), D = 0x12695f, O = 0xff7a2e, L = 0xffb45e, B = 0x2f6fe0, P = 0x8c5bff;
  const both = (x0, y0, z0, x1, y1, z1, c) => v.box(11 + x0, y0, z0, 11 + x1, y1, z1, c).box(11 - x1, y0, z0, 11 - x0, y1, z1, c); // the same on the left and the right
  const shell = (x, y, z) => (hash(x >> 1, y >> 1, z >> 1) > 0.86 ? 0xd8f28a : T(x, y, z));
  // tail: six plates lying on the snow, each with an orange hem, then the fan
  for (let k = 0; k < 6; k++) { const z = 15 - k * 2, r = 5.6 - k * 0.24; for (let q = 0; q < 2; q++) for (let x = 0; x < 23; x++) for (let y = 0; y < 8; y++) { const a = (x - 11) / r, c = y / (6.2 - k * 0.45); if (a * a + c * c <= 1) v.set(x, y, z - q, y < 1 ? O : q ? D : shell(x, y, z)); } }
  for (let k = 0; k < 6; k++) both(2 + k, 1, 4 - k > 0 ? 4 - k : 0, 3 + k, 2, 6 - (k >> 1), k > 3 ? O : B);
  both(1, 1, 1, 2, 2, 4, P); v.box(10, 1, 0, 12, 2, 4, T).box(10, 1, 0, 12, 2, 0, L);
  // chest, standing up out of the tail, with a pale front
  v.ball(11.5, 9, 16.5, 5.2, 8, 4.8, (x, y, z) => (z > 18 && Math.abs(x - 11) < 4 ? (y % 3 ? 0xffe2b0 : 0xf2bd78) : shell(x, y, z)));
  for (const z of [14, 17, 20]) { both(4, 0, z, 5, 3, z, O); both(6, 0, z, 6, 0, z, L); }
  // head: a huge grin, blue cheek paddles, and eyes on stalks, wide with joy
  v.ball(11.5, 18.4, 17.5, 5.6, 4.2, 4.8, T);
  v.box(7, 16, 21, 15, 18, 22, 0xffe2b0).box(8, 16, 23, 14, 17, 23, INK).box(8, 17, 23, 14, 17, 23, WHITE).box(9, 15, 22, 13, 15, 23, INK).box(10, 15, 23, 12, 15, 23, 0xff6b6b);
  both(4, 18, 23, 4, 19, 23, INK); both(6, 16, 17, 8, 20, 19, B); both(9, 15, 17, 9, 21, 19, O); both(3, 22, 17, 4, 24, 18, O);
  for (const s of [-1, 1]) v.ball(11.5 + s * 4.6, 26, 18, 3.2, 3, 3, (x, y) => (y === 25 || y === 26 ? 0x8a5fe0 : y > 26 ? 0xdcc4ff : 0xb794ff));
  both(4, 24, 20, 5, 27, 21, INK); for (const x of [7, 16]) v.set(x, 27, 21, WHITE); // pupils, each with a glint
  v.box(10, 22, 18, 10, 26, 18, L).box(12, 22, 19, 12, 27, 19, L); // feelers
  // the clubs: round, scarlet, always half raised
  const club = new Vox(8, 8, 14), C = (x, y, z) => (z > 11 && y > 3 && y < 6 ? 0xffd27a : shade(0xe8392e, 0.92 + 0.14 * hash(x, y, z)));
  club.box(3, 3, 0, 4, 4, 7, O).box(3, 5, 1, 4, 5, 6, L).ball(4, 4, 9.6, 3.6, 3.5, 4, C);
  const opt = { oy: 4, oz: 1 };
  return { v, s: 0.042, parts: { cl: [club, 0.27, 0.4, 0.12, opt], cr: [club, -0.27, 0.4, 0.12, opt] } };
}

// Otis: a narwhal in a nightcap. The cork on his tusk is there to be polite.
export function otis() {
  const v = new Vox(27, 42, 31), G = (x, y, z) => (hash(x >> 1, y >> 1, z >> 1) > 0.8 ? 0x3e5872 : shade(0x6b8aa8, 0.95 + 0.08 * hash(x, y, z))), C = jit(0xf3efe4, 0.025), CAP = (x, y) => (y % 4 < 2 ? 0x2d4fa3 : 0xf7f3e6);
  v.ball(13.5, 11, 15, 10, 12, 8.4, (x, y, z) => (z > 17 && Math.abs(x + 0.5 - 13.5) < 7.4 - Math.abs(y - 10) * 0.22 ? C(x, y, z) : G(x, y, z)));
  v.ball(13.5, 21, 15.5, 8.8, 9, 8.2, (x, y, z) => (z > 18 && y < 19 && Math.abs(x + 0.5 - 13.5) < 6.4 ? C(x, y, z) : G(x, y, z)));
  v.box(6, 0, 11, 20, 0, 19, 0x3e5872); // sat firmly on his tail, flukes out behind
  for (let k = 0; k < 7; k++) v.box(10 - (k >> 2), 1 + (k >> 1), 8 - k, 16 + (k >> 2), 5 + (k >> 1) - (k >> 2), 9 - k, G);
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) v.box(13 + s * k, 4 + (k >> 2), Math.max(0, (k >> 1) - 1), 13 + s * k, 5 + (k >> 2), 4 + (k > 6 ? -1 : k >> 1), k > 6 ? 0x3e5872 : 0x55728e);
  // sleepy eyes, rosy cheeks, a small contented mouth
  for (const x of [7, 18]) { v.box(x, 21, 21, x + 1, 22, 23, INK).set(x + 1, 22, 23, WHITE); v.box(x - 1, 23, 20, x + 2, 23, 23, 0x3e5872); v.box(x - 1, 18, 22, x + 1, 18, 23, 0xf2a3a3); }
  v.box(11, 17, 23, 15, 17, 24, INK).set(10, 18, 23, INK).set(16, 18, 23, INK);
  // nightcap, flopped over to one side
  v.cyl(13.5, 14.5, 28, 29, 7.6, 7.2, 0xf7f3e6).cyl(13.5, 14.5, 30, 35, 6.6, 4.2, CAP).cyl(15, 14, 36, 38, 3.8, 2.8, CAP);
  for (let k = 0; k < 8; k++) v.ball(17 + k, 38 - k * k * 0.16, 13.5, 2.4 - k * 0.12, 2.2, 2.2, (x, y) => ((x + y) % 4 < 2 ? 0x2d4fa3 : 0xf7f3e6));
  v.ball(24.6, 27.5, 13.5, 2.3, 2.3, 2.3, GOLD);
  const tusk = new Vox(4, 4, 25), cork = new Vox(6, 6, 6), fin = new Vox(4, 14, 7);
  for (let z = 0; z < 25; z++) { const t = z > 16 ? 1 : 0; tusk.box(t, t, z, 3 - t, 3 - t, z, (x, y) => ((z + x + (3 - y)) % 5 < 2 ? 0xd9c08c : 0xfff6dc)); }
  cork.cyl(3, 3, 0, 5, 2.9, 2.9, jit(0xb98a5a, 0.1)); for (const [x, y, z] of [[1, 2, 1], [4, 4, 2], [2, 1, 4]]) cork.set(x, y, z, 0x7d5836);
  for (let y = 0; y < 14; y++) { const w = y > 10 ? 2 : y > 3 ? 3 : 2; fin.box(1, y, 3 - w + (y < 6 ? 1 : 0), 2, y, 3 + w - (y > 10 ? 1 : 0), y < 2 ? 0x3e5872 : G); }
  const tip = 24.2 * 0.046, up = 0.9;
  return { v, s: 0.046, parts: { tusk: [tusk, 0.09, 0.93, 0.33, { oy: 2, oz: 0 }], cork: [cork, 0.09, 0.93 + Math.sin(up) * tip, 0.33 + Math.cos(up) * tip, { oy: 3 }], fl: [fin, 0.47, 0.74, 0.06, { oy: 12 }], fr: [fin, -0.47, 0.74, 0.06, { oy: 12 }] }, up };
}

// Earl: a hermit crab who moved into a copper kettle and never looked back
export function earl() {
  const v = new Vox(25, 17, 21), K = (x, y, z) => (hash(x >> 1, y >> 1, z >> 1) > 0.93 ? 0x63a990 : shade(0xc9713a, (y === 7 || y === 8 ? 1.22 : 0.94) * (0.96 + 0.08 * hash(x, y, z)))), R = jit(0xe2563f, 0.06), D = 0x8a4a24;
  v.cyl(12.5, 10.5, 3, 4, 6.2, 7.2, K).cyl(12.5, 10.5, 5, 9, 7.6, 7.4, K).cyl(12.5, 10.5, 10, 12, 6.9, 5.6, K).cyl(12.5, 10.5, 12, 12, 4.6, 4.6, INK).cyl(12.5, 10.5, 2, 2, 5.6, 5.6, D);
  // spout one side, handle the other
  v.box(19, 6, 9, 20, 8, 11, K).box(21, 7, 9, 21, 10, 11, K).box(22, 9, 9, 22, 12, 11, K).box(23, 11, 9, 23, 13, 11, K).box(23, 13, 10, 23, 13, 10, INK);
  v.box(2, 11, 10, 6, 11, 10, D).box(1, 5, 10, 1, 10, 10, D).box(2, 4, 10, 5, 4, 10, D).box(0, 6, 9, 1, 9, 11, 0x4a2c17);
  // legs, tucked under
  for (const s of [-1, 1]) for (const [z, o] of [[7, 0], [10, 1], [13, 0]]) { for (let k = 4; k < 7 + o; k++) v.box(12 + s * k, 1, z, 12 + s * k, 2, z + 1, R); v.box(12 + s * (7 + o), 0, z, 12 + s * (7 + o), 1, z + 1, 0xb23a28); }
  const lid = new Vox(13, 5, 13), eye = new Vox(11, 7, 4), claw = new Vox(9, 12, 5), nip = new Vox(6, 8, 4), dark = 0xb23a28;
  lid.cyl(6.5, 6.5, 0, 0, 5.8, 5.8, K).cyl(6.5, 6.5, 1, 1, 4.8, 4.4, K).cyl(6.5, 6.5, 2, 2, 1.4, 1.4, D).ball(6.5, 3.8, 6.5, 1.6, 1.5, 1.6, 0x4a2c17);
  for (const x of [1, 7]) { eye.box(x + 1, 0, 1, x + 1, 2, 1, R).box(x, 3, 0, x + 2, 5, 2, 0xfff4e0).box(x, 6, 0, x + 2, 6, 2, R).box(x, 5, 2, x + 2, 5, 3, R).box(x + 1, 3, 3, x + 1, 4, 3, INK).box(x + 1, 3, 2, x + 1, 4, 2, INK); } // half shut: nothing impresses him
  // one big claw, one small one, pincers up
  claw.box(4, 0, 2, 4, 1, 2, dark).ball(4.5, 4.4, 2.5, 3.9, 3.2, 2.4, R).box(1, 6, 1, 2, 9, 3, R).box(2, 10, 1, 3, 10, 3, R).box(6, 6, 1, 7, 8, 3, dark).box(5, 9, 1, 6, 9, 3, dark).box(3, 7, 2, 3, 7, 2, WHITE).box(5, 7, 2, 5, 7, 2, WHITE);
  nip.box(3, 0, 1, 3, 1, 1, dark).ball(3, 2.9, 2, 2.6, 2, 1.9, R).box(1, 4, 1, 1, 6, 2, R).box(4, 4, 1, 4, 5, 2, dark).set(2, 7, 1, R);
  return { v, s: 0.036, parts: { lid: [lid, 0, 0.6, 0, {}], eye: [eye, 0, 0.43, 0.02, {}], cl: [claw, 0.23, 0.09, 0.28, {}], cr: [nip, -0.22, 0.08, 0.28, {}] } };
}

export function snowman() {
  const v = new Vox(25, 36, 17), W = jit(0xf6f9ff, 0.02);
  v.ball(12.5, 7, 8.5, 8, 7.6, 8, W).ball(12.5, 17.5, 8.5, 6, 5.6, 6, W).ball(12.5, 25.5, 8.5, 4.7, 4.5, 4.7, W);
  v.cyl(12.5, 8.5, 29, 29, 6, 6, INK).cyl(12.5, 8.5, 30, 35, 3.9, 3.9, INK).cyl(12.5, 8.5, 30, 30, 4.2, 4.2, RED);
  v.cyl(12.5, 8.5, 21, 22, 5.4, 5.4, RED).box(15, 15, 13, 16, 21, 14, RED);
  v.box(10, 26, 12, 10, 27, 13, INK).box(14, 26, 12, 14, 27, 13, INK).box(12, 25, 13, 12, 25, 16, 0xff8a1e);
  for (const y of [14, 17, 20]) v.set(12, y, 14, INK);
  for (let k = 0; k < 7; k++) { v.set(6 - k, 18 + (k >> 1), 8, 0x5a3517); v.set(18 + k, 18 + (k >> 1), 8, 0x5a3517); }
  return { v, s: 0.045 };
}

export function present(i) {
  const v = new Vox(9, 9, 9), c = [RED, 0x2f6fd6, GREEN, 0x9b5de5][i % 4], r = [GOLD, WHITE, RED, GOLD][i % 4];
  v.box(1, 0, 1, 7, 5, 7, jit(c, 0.04)).box(4, 0, 1, 4, 5, 7, r).box(1, 0, 4, 7, 5, 4, r).box(0, 5, 0, 8, 5, 8, (x, y, z) => (x === 4 || z === 4 ? r : c));
  v.box(2, 6, 4, 6, 7, 4, r).set(4, 6, 4, r); v.set(3, 6, 4, null);
  return { v, s: 0.036 };
}

export function menorah() {
  const v = new Vox(31, 22, 7), G = jit(0xf5c542, 0.05);
  v.box(11, 0, 1, 19, 1, 5, G).box(14, 2, 2, 16, 8, 4, G).box(1, 9, 2, 29, 10, 4, G);
  const flames = new Vox(31, 22, 7);
  for (let i = 0; i < 9; i++) { const x = 2 + i * 3 + (i > 4 ? 1 : i === 4 ? 0.5 : 0) | 0, t = i === 4 ? 18 : 15; v.box(x, 11, 3, x + 1, t, 3, i === 4 ? WHITE : 0x9fd8ff); flames.box(x, t + 1, 3, x + 1, t + 2, 3, LAMP + 0xffa42e).set(x, t + 3, 3, LAMP + 0xffe07a); }
  return { v, s: 0.034, flames };
}

export function bell() {
  const v = new Vox(17, 17, 17), G = jit(0xf0b92e, 0.06);
  for (let y = 2; y < 14; y++) { const r = y < 4 ? 8 - (y - 2) * 0.7 : 6.4 - (y - 4) * 0.26; v.cyl(8.5, 8.5, y, y, r, r, G); }
  v.cyl(8.5, 8.5, 2, 9, 5, 4, null).cyl(8.5, 8.5, 14, 14, 2.6, 2.6, G).box(8, 15, 8, 8, 16, 8, 0x59606b).box(8, 3, 8, 8, 9, 8, 0x59606b).ball(8.5, 1.8, 8.5, 1.7, 1.7, 1.7, 0x59606b);
  return { v, s: 0.042 };
}

export function star() {
  const v = new Vox(21, 21, 5);
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const dx = x - 10, dy = y - 9.5, a = Math.atan2(dy, dx) - 1.5708, k = Math.abs((((a / 6.2832) * 5 + 10.5) % 1) - 0.5) * 2;
    if (Math.hypot(dx, dy) < 4 + 6.2 * k * k) v.box(x, y, Math.hypot(dx, dy) < 5 ? 0 : 1, x, y, Math.hypot(dx, dy) < 5 ? 4 : 3, LAMP + 0xffdf6a);
  }
  return { v, s: 0.036 };
}

export function mitten(left) {
  const v = new Vox(9, 7, 14), R = jit(left ? 0xd8343e : 0x2f8a4a, 0.05);
  v.box(1, 1, 3, 7, 5, 11, R).box(2, 0, 4, 6, 6, 10, R).box(2, 1, 1, 6, 5, 2, R);
  v.box(left ? 8 : 0, 2, 5, left ? 8 : 0, 4, 8, R).box(1, 0, 11, 7, 6, 13, WHITE);
  return { v, s: 0.0115 };
}
