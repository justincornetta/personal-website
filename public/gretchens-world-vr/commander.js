// Commander: a chocolate Doberman in a blue Christmas sweater. Sits, shakes,
// leans into a good scratch, fetches presents, and keeps an eye on you.
import * as THREE from "three";
import { Vox, hash, jit, shade } from "./voxel.js";
import { canvasPlane } from "./fx.js";
import { Sound } from "./sound.js";
import { Pal, CAST } from "./pals.js";

const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const S = 0.023; // one cube, in metres
const COAT = 0x432a20, RUST = 0xb0662f, INK = 0x17120f, WHITE = 0xf2f5fc, BLUE = 0x2a4fa0, NAVY = 0x213f86, NOSE = 0x2c1b19;
const coat = jit(COAT, 0.07), rust = jit(RUST, 0.06);

/* ------------------------------------------------------------- the model */
// The knit, as rows of stitches: a fir tree and a snowflake
const TREE = ["...#...", "..###..", "...#...", "..###..", ".#####.", "..###..", ".#####.", "#######", "...#..."];
const FLAKE = ["#..#..#", ".#.#.#.", "..###..", "###.###", "..###..", ".#.#.#.", "#..#..#"];
// z: how far along the back. x: how far off the spine. y: how high up the side.
function knit(z, x, y, top) {
  if (z < 7 || z > 30) return (top ? x : y) % 2 ? NAVY : shade(NAVY, 1.2); // ribbed hems
  const at = (art, z0, y0) => { const r = art[top ? Math.abs(x) + 1 : y0 - y]; return !!r && r[z - z0] === "#"; }, v = top ? x : y;
  if (z === 29 || z === 28) return (v + z) % 2 ? WHITE : BLUE;
  if (z >= 20 && z <= 26) return at(TREE, 20, 13) ? WHITE : BLUE;
  if (z === 18) return v % 2 ? WHITE : BLUE;
  if (z >= 9 && z <= 15) return at(FLAKE, 9, 13) ? WHITE : BLUE;
  if (z === 17 || z === 7) return v % 4 === 0 ? WHITE : BLUE;
  return BLUE;
}
function torso() {
  const v = new Vox(15, 17, 37);
  // along the back: [z, middle height, half height, half width]
  const K = [[0, 10, 3.2, 3], [3, 9.8, 5, 4.6], [8, 9.8, 5, 4.8], [14, 9.8, 4.9, 4.7], [21, 8.6, 6.2, 5.4], [28, 8.2, 6.9, 5.8], [33, 8.8, 5.6, 5], [36.5, 9.6, 3, 3]];
  for (let z = 0; z < 37; z++) {
    let i = 0; while (i < K.length - 2 && z > K[i + 1][0]) i++;
    const u = clamp((z - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1), k = K[i].map((q, j) => q + (K[i + 1][j] - q) * u);
    const wool = z > 2, belly = z < 15 ? 7 + (15 - z) * 0.12 : 0, grow = wool ? 0.45 : 0;
    for (let y = 0; y < 17; y++) for (let x = 0; x < 15; x++) {
      const dx = Math.abs(x - 7) / (k[3] + grow), dy = Math.abs(y + 0.5 - k[1]) / (k[2] + grow);
      if (dx ** 2.4 + dy ** 2.4 > 1) continue;
      v.set(x, y, z, wool && y >= belly ? knit(z, x - 7, y, y > k[1] + k[2] * 0.72) : coat);
    }
  }
  return v;
}
function neck() {
  const v = new Vox(13, 12, 16);
  for (let y = 0; y < 12; y++) {
    const r = 5.3 - y * 0.09, cz = 6.5 + y * 0.28;
    const c = y < 3 ? (x, yy, z) => ((x + z) % 2 ? NAVY : shade(NAVY, 1.18)) : y === 6 || y === 7 ? (x, yy, z) => (z > cz + 2 && x > 2 && x < 10 ? 0xb46c42 : 0x59606b) : coat;
    const q = y < 3 ? 0.7 : y === 6 || y === 7 ? 0.55 : 0;
    v.cyl(6.5, cz, y, y, r + q, r + q, c);
  }
  return v;
}
function head() {
  const v = new Vox(11, 11, 20);
  v.ball(5.5, 5.4, 5.6, 4.7, 4.5, 5.6, (x, y, z) => (y < 4 && z > 5 && Math.abs(x - 5) > 1 ? rust(x, y, z) : coat(x, y, z)));
  v.box(2, 3, 7, 8, 7, 9, coat);
  for (let z = 9; z < 19; z++) { // the long nose: dark along the top, rust down the sides
    const w = z < 12 ? 3 : 2, top = z < 11 ? 5 : 4;
    v.box(5 - w, 2, z, 5 + w, top, z, (x, y, zz) => (y === top || (z < 11 && y > 3) ? coat(x, y, zz) : rust(x, y, zz)));
  }
  v.box(4, 3, 18, 6, 4, 19, NOSE).set(5, 2, 18, NOSE);
  for (const s of [-1, 1]) { // eyes, amber round a dark middle, and the two rust thumbprints above them
    const o = 5 + s * 3, i = 5 + s * 2;
    v.box(Math.min(o, i), 6, 10, Math.max(o, i), 7, 10, INK).set(o, 6, 10, 0x5c3219).set(i, 6, 10, 0x3a2114);
    v.box(Math.min(o, i), 5, 9, Math.max(o, i), 8, 9, coat).set(i, 8, 9, RUST).set(o, 8, 9, RUST).set(i, 9, 8, RUST);
    v.set(5 + s * 4, 4, 9, rust);
  }
  return v;
}
function ear(s) { // tall, upright, sharp
  const v = new Vox(6, 11, 4);
  for (let y = 0; y < 11; y++) {
    const w = [6, 6, 6, 5, 5, 4, 4, 3, 2, 2, 1][y], x0 = s > 0 ? 6 - w : 0;
    v.box(x0, y, 0, x0 + w - 1, y, 1, coat);
    if (w > 2 && y > 0) v.box(x0 + 1, y, 1, x0 + w - 2, y, 1, 0x7d4a3c);
    if (y < 6) v.set(s > 0 ? x0 + w - 1 : x0, y, 2, coat).set(s > 0 ? x0 : x0 + w - 1, y, 2, coat);
  }
  return v;
}
// Leg bones hang down from their top end. The lower one has the paw on it.
const paw = (v, x0, x1, z0, z1) => v.box(x0, 0, z0, x1, 1, z1, rust).box(x0, 2, z0, x1, 2, z1 - 1, rust).box(x0, 0, z1, x0, 0, z1, INK).box(x1, 0, z1, x1, 0, z1, INK).set((x0 + x1) >> 1, 1, z1, shade(RUST, 0.8));
function bones() {
  const fu = new Vox(5, 11, 6), fl = new Vox(5, 12, 9), bu = new Vox(5, 13, 10), bl = new Vox(5, 13, 10);
  for (let y = 0; y < 11; y++) fu.box(y > 5 ? 0 : 1, y, y > 5 ? 0 : 1, y > 5 ? 4 : 3, y, y > 5 ? 5 : 4, coat);
  fl.box(1, 2, 2, 3, 11, 4, (x, y, z) => (y > 7 + (hash(x, z, 3) > 0.5 ? 1 : 0) ? coat(x, y, z) : rust(x, y, z))); paw(fl, 0, 4, 2, 6);
  for (let y = 0; y < 13; y++) { const w = y > 8 ? 9 : 4 + (y >> 1); bu.box(y > 5 ? 0 : 1, y, 9 - w, y > 5 ? 4 : 3, y, y > 9 ? 8 : 9, coat); }
  for (let y = 2; y < 13; y++) { const z = y > 6 ? 1 + ((y - 6) >> 1) : 1; bl.box(1, y, z, 3, y, z + 3, y > 6 ? coat : rust); } paw(bl, 0, 4, 1, 6);
  return { fu, fl, bu, bl };
}
export function commander() { return { v: torso(), s: S }; }

/* ------------------------------------------------------------- the pose */
// Everything the body can do, in cubes and radians. Whatever isn't named is 0.
const POSE = { y: 0, pitch: 0, ff: 0, bf: 0, neck: 0, head: 0, tilt: 0, jaw: 0, paw: 0, ears: 0 };
const SIT = { y: -5.6, pitch: -0.62, ff: -1, bf: 9 }, BOW = { y: -4.2, pitch: 0.42, ff: 7, neck: -0.35, ears: 0.1 }, HELD = { y: -3, ff: -2, bf: 3, neck: -0.1 }, LIE = { y: -10.5, ff: 11, bf: 7, neck: 0.1 };
const FRONT = [4.2, 18, 9.5], BACK = [4.2, 20, -11.5], ORIGIN = 22; // where the legs start: out, up, along
const UP_F = 9, LOW_F = 10, UP_B = 10.4, LOW_B = 11;

/* ------------------------------------------------------------- the dog */
export function addCommander(g) {
  if (!CAST.some((c) => c[0] === "commander")) CAST.splice(-1, 0, ["commander", "Commander"]); // on the board, above the Glims
  const add = (o) => { const p = new Pal(g, o); g.pals.push(p); return p; };
  const V = () => new THREE.Vector3(), _a = V(), _b = V(), at = V();
  let trick = 0;
  const lines = ["Woof!", "Boof.", "Hi. HI. Hello. Hi.", "You smell like snow.", "I like my sweater.", "Throw a present. I'll get it."];

  const dog = add({
    id: "commander", name: "Commander", model: commander(), x: -1.15, z: 2.9, a: 0.5, roam: 1.6, speed: 0.95, gait: 0, pitch: 150, h: 1.06, rad: 0.42,
    pose: {}, v: 0, step: 0, wag: 0.3, yaw: 0, nod: 0, blinkAt: 2, sniffed: 0, solo: 20,
    // a dog barks where the others chatter
    say(text, secs, sub = this.sub) { this.sub = ""; this.jaw = 0.26; g.bubbles.say(this, text, (secs || 1.6 + text.length * 0.05) + (sub ? 0.8 : 0), sub); Sound.play(/oof|HI/.test(text) ? "bark" : "boof", this.mouth()); },
    mouth() { return this.skull.localToWorld(at.set(0, 0, 15 * S)).clone(); },
    act(p, _, how) { return how === "auto" ? zoom(p) : [sitUp, shake, zoom, howl][trick++ % 4](p); },
    // hands stay on while you scratch, so this one keeps hold of the hand
    poke(how, spot) {
      this.flash = how === "boop" ? 0.3 : 1; g.meet(this.id);
      if (how === "boop") { this.hand = spot; if (!this.busy || this.trick) { this.drop(); this.busy = true; this.trick = false; this.run(petted(this)); } return; }
      if (this.busy) return;
      this.busy = true; this.run(how === "snowball" ? chomp(this) : this.act(this, g, how));
    },
    settle() { this.hand = null; this.pose = {}; this.trick = false; this.v = 0; this.drop(); },
    drop() { const q = this.prize; this.prize = null; if (q && q.held === this) { Object.assign(q, { held: null, y: 0.12, vx: 0, vy: 0, vz: 0, rest: false }); q.mesh.scale.setScalar(1); } },
    // Pointing and touching: a dog is long, not egg-shaped
    parts() { const c = Math.cos(this.a + this.spin), s = Math.sin(this.a + this.spin), y = this.y + (24 + (this.now.y || 0)) * S; return [[_a.set(this.x + s * 0.2, y, this.z + c * 0.2), 0.2], [_b.set(this.x - s * 0.17, y, this.z - c * 0.17), 0.19], [this.skull.localToWorld(at.set(0, 3 * S, 6 * S)), 0.19]]; },
    holds(p, grow) { return this.parts().some(([m, r]) => m.distanceTo(p) < r + grow); },
    hit(o, d) {
      let best = 0;
      for (const [m, r0] of this.parts()) { const x = m.x - o.x, y = m.y - o.y, z = m.z - o.z, k = x * d.x + y * d.y + z * d.z, r = r0 + Math.max(0, k) * 0.014, q = r * r - (x * x + y * y + z * z - k * k); if (k > 0.05 && q > 0) { const near = Math.max(0.05, k - Math.sqrt(q)); if (!best || near < best) best = near; } }
      return best;
    },
    // Left alone: keep you company, or find something to do
    stroll(head) {
      const d = Math.hypot(head.x - this.x, head.z - this.z);
      this.t = rnd(2, 5); this.pose = {};
      if (d > 4.4) { this.run(come(this)); return; }
      const r = Math.random();
      if (r < 0.3) { this.pose = SIT; this.t = rnd(4, 8); } else if (r < 0.42) { this.pose = LIE; this.t = rnd(6, 11); } else if (r < 0.6) this.run(sniff(this));
      else for (let i = 0; i < 6; i++) { const a = rnd(0, 6.283), q = rnd(0.8, 2.2), x = this.x + Math.cos(a) * q, z = this.z + Math.sin(a) * q; if (this.clear(x, z, head) && Math.hypot(x - head.x, z - head.z) > 1.5) { this.run(trot(this, x, z, this.speed)); return; } }
    },
    tick(dt, head) { notice(this, dt); live(this, dt, head); },
  });
  g.commander = dog;
  dog.hello = lines;

  /* ----------------------------------------------- putting the body together */
  const b = bones(), hull = (dog.hull = new THREE.Group()), L = {};
  dog.body.add(hull);
  dog.mesh.geometry.dispose(); dog.mesh.geometry = dog.model.v.mesh({ s: S, oy: 22 - 14, oz: 18 });
  hull.add(dog.mesh);
  const nk = dog.part(neck(), S, 0, 5 * S, 13 * S, { oy: 2, oz: 6.5 }); hull.add(nk);
  const sk = (dog.skull = dog.part(head(), S, 0, 9 * S, 3 * S, { oy: 3, oz: 4 })); nk.add(sk);
  const jv = new Vox(5, 3, 11); jv.box(0, 0, 0, 4, 0, 8, rust).box(1, 1, 1, 3, 1, 9, 0xe0707c); const jaw = dog.part(jv, S, 0, -1 * S, 5 * S, { oy: 1.5, oz: 0 }); sk.add(jaw);
  const ears = [1, -1].map((s) => { const e = dog.part(ear(s), S, s * 2.6 * S, 5.6 * S, 0.6 * S, { oz: 1 }); sk.add(e); return e; });
  const lv = new Vox(8, 3, 1); lv.box(0, 0, 0, 1, 1, 0, 0x36211a).box(6, 0, 0, 7, 1, 0, 0x36211a); const lids = dog.part(lv, S, 0, 3 * S, 7.15 * S, { oz: 0.5 }); sk.add(lids); lids.visible = false;
  const ev = new Vox(13, 1, 1); ev.set(0, 0, 0, WHITE).set(12, 0, 0, WHITE); const glint = dog.part(ev, S * 0.45, 0, 4.3 * S, 7.05 * S, { oz: 0.5 }); sk.add(glint);
  const tv = new Vox(3, 3, 5); tv.box(0, 0, 0, 2, 2, 3, coat).box(1, 1, 4, 1, 1, 4, coat); const tail = dog.part(tv, S, 0, 4.6 * S, -17.4 * S, { oz: 0 }); hull.add(tail);
  // the name tag, on its ring
  const tag = new THREE.Group(), gv = new Vox(13, 5, 1); gv.box(0, 0, 0, 12, 4, 0, 0xe9ecf1).set(0, 0, 0, null).set(12, 0, 0, null).set(0, 4, 0, null).set(12, 4, 0, null).set(6, 4, 0, 0x59606b);
  const plate = new THREE.Mesh(gv.mesh({ s: 0.0085, oy: 5 }), dog.mat), name = canvasPlane(256, 72, 0.00041);
  name.g.fillStyle = "#1b1b22"; name.g.textAlign = "center"; name.g.textBaseline = "middle"; name.g.font = "38px Monocraft, monospace"; name.g.fillText("COMMANDER", 128, 38); name.tex.needsUpdate = true; name.m.position.set(0, -0.0215, 0.0052);
  tag.add(plate, name.m); tag.position.set(0, 4 * S, 8 * S); nk.add(tag);
  for (const [k, s, f] of [["fl", 1, 1], ["fr", -1, 1], ["bl", 1, 0], ["br", -1, 0]]) L[k] = { s, f, up: dog.part(f ? b.fu : b.bu, S, 0, 0, 0, f ? { oy: 9.5, oz: 3 } : { oy: 10.8, oz: 5.5 }), low: dog.part(f ? b.fl : b.bl, S, 0, 0, 0, f ? { oy: 10.5, oz: 3.2 } : { oy: 11.4, oz: 4 }), lift: 0, swing: 0 };
  dog.now = { ...POSE }; dog.jaw = 0;

  // Put one leg down where it should stand, and bend the joint to suit
  function leg(l, n) {
    const [ox, oy, oz] = l.f ? FRONT : BACK, c = Math.cos(n.pitch), s = Math.sin(n.pitch), dy = oy - ORIGIN, U = l.f ? UP_F : UP_B, W = l.f ? LOW_F : LOW_B;
    const py = ORIGIN + n.y + dy * c - oz * s, pz = dy * s + oz * c, shake2 = l === L.fr ? n.paw : 0;
    const ty = l.lift + shake2 * 12, tz = oz + (l.f ? n.ff : n.bf) + l.swing + shake2 * 8;
    let y = ty - py, z = tz - pz; const far = Math.hypot(y, z), d = clamp(far, 3, U + W - 0.06);
    y /= far; z /= far;
    const base = Math.atan2(-z, -y), bend = Math.acos(clamp((U * U + d * d - W * W) / (2 * U * d), -1, 1)), a = base + (l.f ? bend : -bend);
    const ky = py - Math.cos(a) * U, kz = pz - Math.sin(a) * U;
    l.up.position.set(l.s * ox * S, py * S, pz * S); l.up.rotation.x = a;
    l.low.position.set(l.s * ox * S, ky * S, kz * S); l.low.rotation.x = Math.atan2(-(pz + z * d - kz), -(py + y * d - ky));
  }

  /* ----------------------------------------------- noticing things */
  // What's in the air, who rang the bell, and whether it's time to show off
  const inHand = new Set(), flying = new Set(); let rung = false;
  function notice(p, dt) {
    if (p.carried) { if (p.prize) p.drop(); p.watch = null; return; }
    for (const q of g.presents) {
      if (q.held && q.held !== p) { inHand.add(q); p.watch = q; } else if (inHand.delete(q) && Math.hypot(q.vx, q.vy, q.vz) > 1.5) thrown(q);
    }
    for (const q of g.balls) {
      const up = q.live && !q.held && Math.hypot(q.vx, q.vy, q.vz) > 1.5;
      if (up && !flying.has(q)) { flying.add(q); thrown(q); } else if (!up) flying.delete(q);
    }
    const ring = !!g.bell && g.bell.swing > 0.9;
    if (ring && !rung) g.later(1.9, () => { if (!p.busy && !p.carried) { p.busy = true; p.run(howl(p)); } });
    rung = ring;
    if ((p.solo -= dt) < 0) { p.solo = rnd(45, 80); if (!p.busy) { p.busy = true; p.run(p.act(p, g, "auto")); } }
  }

  /* ----------------------------------------------- every frame */
  const was = { x: dog.x, z: dog.z }, look = V();
  function live(p, dt, head) {
    const v = p.carried ? 0 : Math.min(6, Math.hypot(p.x - was.x, p.z - was.z) / Math.max(dt, 0.001)); was.x = p.x; was.z = p.z;
    p.v += (v - p.v) * Math.min(1, dt * 12);
    const n = p.now, t = p.phase, going = clamp(p.v / 0.5, 0, 1), run = clamp((p.v - 1.7) / 1.2, 0, 1), near = Math.hypot(head.x - p.x, head.z - p.z);
    const goal = going > 0.4 ? { ...POSE, neck: run * 0.35, ears: run * 0.5, head: -run * 0.15, jaw: p.pose.jaw || 0 } : { ...POSE, ...(p.carried ? HELD : p.pose) };
    for (const k in n) n[k] += (goal[k] - n[k]) * Math.min(1, dt * (k === "jaw" || k === "paw" ? 14 : 8));

    // legs: opposite corners when walking, front pair and back pair in a gallop
    p.step += p.v * dt * (p.v > 1.7 ? 5.6 : 9.5);
    for (const [k, off, gal] of [["fl", 0, 0], ["fr", Math.PI, 0.5], ["bl", Math.PI, Math.PI], ["br", 0, Math.PI + 0.5]]) {
      const l = L[k], a = p.step + off + (gal - off) * run, reach = 3.4 + run * 3.6;
      l.swing = Math.sin(a) * reach * going; l.lift = Math.max(0, Math.cos(a)) * (2.6 + run * 2) * going;
    }
    const rock = Math.sin(p.step + 0.6) * 0.1 * run, bounce = (Math.abs(Math.cos(p.step)) * 0.5 * (1 - run) + Math.max(0, Math.sin(p.step)) * 2.2 * run) * going;
    const pitch = n.pitch + rock, y = n.y + bounce + Math.sin(t * 0.42) * 0.12 - run;
    hull.position.y = (ORIGIN + y) * S; hull.rotation.x = pitch;
    p.wag += ((p.happy > 0 ? 1 : near < 3 ? 0.5 : 0.12) - p.wag) * Math.min(1, dt * 4); p.happy = Math.max(0, (p.happy || 0) - dt);
    hull.rotation.y = Math.sin(t * 3.6) * 0.06 * p.wag * (1 - going); tail.rotation.set(-0.7, Math.sin(t * 3.6) * 0.85 * p.wag, 0);
    for (const k in L) leg(L[k], { ...n, y, pitch });

    // eyes on whatever matters: something in the air, or else you
    const w = p.watch && !p.watch.rest && p.watch !== p.prize ? p.watch : null;
    if (w) look.copy(w.mesh.position); else look.copy(head);
    const dx = look.x - p.x, dz = look.z - p.z, ang = wrapA(Math.atan2(dx, dz) - p.a - p.spin), see = (w || near < 5) && Math.abs(ang) < 2 && !p.dream && run < 0.5;
    const yaw = see ? clamp(ang, -1.15, 1.15) : Math.sin(t * 0.13) * 0.25, up = see ? clamp(Math.atan2(look.y - 1, Math.max(0.6, Math.hypot(dx, dz) - 0.4)), -0.5, 0.65) : 0;
    p.yaw += (yaw - p.yaw) * Math.min(1, dt * 7); p.nod += (up - p.nod) * Math.min(1, dt * 7);
    nk.rotation.set(0.42 + n.neck - pitch * 0.85 - p.nod * 0.25, p.yaw * 0.4, 0); sk.rotation.set(-0.26 + n.head - p.nod * 0.75 - n.neck * 0.7, p.yaw * 0.6, n.tilt);
    // the tag swings, the ears listen, the mouth opens and shuts, the eyes blink
    tag.rotation.x = -nk.rotation.x - pitch + Math.sin(t * 2.1) * (0.04 + going * 0.16);
    p.flick = Math.max(0, (p.flick || 0) - dt * 4); if (Math.random() < dt * 0.25) { p.flick = 1; p.side = (Math.random() * 2) | 0; }
    ears.forEach((e, i) => { const f = p.flick && p.side === i ? Math.sin(p.flick * 9) * 0.22 * p.flick : 0; e.rotation.set(-n.ears * 0.9 - run * Math.abs(Math.sin(p.step)) * 0.2, 0, (i ? 1 : -1) * (0.17 + n.ears * 0.25) + f); });
    p.jaw = Math.max(0, p.jaw - dt); const pant = p.happy > 0 || p.breath > 0 ? 0.24 + Math.sin(t * 4.4) * 0.09 : 0; p.breath = clamp((p.breath || 0) + (run > 0.6 ? dt * 2 : -dt), 0, 5);
    jaw.rotation.x = p.prize ? 0.12 : Math.max(n.jaw, p.jaw > 0 ? 0.5 * Math.sin(Math.min(1, p.jaw / 0.26) * 3.14) : 0, pant);
    if ((p.blinkAt -= dt) < -0.13) p.blinkAt = rnd(1.8, 5); lids.visible = p.blinkAt < 0 || !!p.dream; glint.visible = !lids.visible;
    if (p.prize) { // held by the bow, just under the nose
      const q = p.prize; sk.updateWorldMatrix(true, false); sk.localToWorld(at.set(0, -1 * S, 16 * S));
      q.x = at.x; q.z = at.z; q.y = Math.max(0, at.y - 0.21); q.ry = p.a; q.mesh.position.set(q.x, q.y, q.z); q.mesh.rotation.set(0, q.ry, Math.sin(p.step) * 0.08 * going);
    }
    { const h = head; if (going > 0.4 && !p.carried) { const d = Math.hypot(p.x - h.x, p.z - h.z); if (d < 0.9 && d > 0.01) { const x = p.x + ((p.x - h.x) / d) * dt * 1.5, z = p.z + ((p.z - h.z) / d) * dt * 1.5; if (!g.world.blocked(x, z, 0.3)) { p.x = x; p.z = z; } } } }
  }

  /* ----------------------------------------------- getting about */
  // Head for a spot (or something that moves) and find a way round whatever is
  // in between. Never through you. Gives up after a while.
  function* chase(p, to, sp, near = 0.15, secs = 7, ready = null) {
    let left = secs, side = 0, sideT = 0, got = false;
    p.moving = true;
    while (left > 0 && !got) yield [0.12, (k, dt) => {
      const [tx, tz] = to(), dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); left -= dt; sideT -= dt;
      if (p.carried) { left = 0; return; }
      if (d < near) { got = !ready || ready(); return; }
      const want = Math.atan2(dx, dz), go = Math.min(d, sp * dt), h = g.head;
      const free = (a) => { const s = Math.sin(a), c = Math.cos(a); for (const q of [go + 0.05, 0.35]) { const x = p.x + s * Math.min(q, d), z = p.z + c * Math.min(q, d), e = Math.hypot(x - h.x, z - h.z); if (g.world.blocked(x, z, 0.26) || (e < 1.05 && e < Math.hypot(p.x - h.x, p.z - h.z))) return false; } return true; };
      let a = null;
      if (sideT <= 0) side = 0;
      if (!side && free(want)) a = want;
      else for (let i = 1; i < 9 && a === null; i++) for (const s of side ? [side] : [1, -1]) if (free(want + s * i * 0.36)) { a = want + s * i * 0.36; if (!side) { side = s; sideT = 0.5; } break; }
      if (a === null) { side = -side; return; }
      p.ta = a; p.x += Math.sin(a) * go; p.z += Math.cos(a) * go;
    }];
    p.moving = false;
    return got;
  }
  function* trot(p, x, z, sp) { return yield* chase(p, () => [x, z], sp, 0.15, 5); }
  const face = (p) => { p.ta = Math.atan2(g.head.x - p.x, g.head.z - p.z); };
  // a spot next to you, on whichever side the dog is already
  const beside = (p, r) => { const h = g.head, a = Math.atan2(p.x - h.x, p.z - h.z); return [h.x + Math.sin(a) * r, h.z + Math.cos(a) * r]; };

  function* come(p) { yield* chase(p, () => beside(p, 1.7), Math.hypot(g.head.x - p.x, g.head.z - p.z) > 6 ? 2.7 : 1.5, 0.25, 9); face(p); p.happy = 1.5; yield 0.4; p.pose = SIT; yield 2; }
  function* sniff(p) { p.pose = { neck: 1.15, head: 0.25 }; p.dream = false; yield 0.5; Sound.play("sniff", p.mouth()); yield 1.5; p.pose = {}; yield 0.2; }

  /* ----------------------------------------------- tricks */
  function* sitUp(p) {
    face(p); p.trick = true; p.pose = SIT; p.happy = 3.5; yield 0.6;
    p.say(pick(["Sitting. See? SITTING.", "I sat. Where's the treat?", "Such good sitting."]), 2.6);
    for (const s of [1, -1]) { p.pose = { ...SIT, tilt: 0.42 * s, ears: -0.12 }; yield 1.1; }
    p.pose = SIT; yield 0.9; p.trick = false;
  }
  function* shake(p) {
    face(p); p.trick = true; p.pose = SIT; yield 0.6;
    p.pose = { ...SIT, paw: 1, tilt: -0.18 }; p.happy = 3; yield 0.35;
    p.say(pick(["Paw! This one's the good one.", "Shake? Shake.", "Pleasure to meet you."]), 2.6);
    yield [2, (k) => { p.now.paw = 1 + Math.sin(k * 19) * 0.1; }];
    p.pose = SIT; yield 0.8; p.trick = false;
  }
  function* zoom(p) {
    face(p); p.pose = BOW; p.happy = 1.5; yield 0.7;
    p.say(pick(["ZOOMIES!", "Can't stop! Won't stop!", "WOOF!"]), 1.8); yield 0.35;
    p.pose = {}; const cx = p.x, cz = p.z, turn = Math.random() < 0.5 ? 1 : -1, a0 = rnd(0, 6.28);
    for (let i = 0; i < 7; i++) {
      const a = a0 + turn * i * 1.15, x = cx + Math.cos(a) * 1.8, z = cz + Math.sin(a) * 1.8;
      if (g.world.blocked(x, z, 0.35) || Math.hypot(x - g.head.x, z - g.head.z) < 1.2) continue;
      g.fx.burst(p.x, 0.06, p.z, 7, { speed: 1, up: 0.9, size: 0.04, life: 0.5 });
      yield* chase(p, () => [x, z], 3.1, 0.3, 1.4);
    }
    face(p); p.happy = 3; yield 0.5; p.pose = SIT; p.say(pick(["...okay. Done.", "Phew."]), 1.8); yield 2;
  }
  function* howl(p) {
    face(p); p.trick = true; p.pose = SIT; yield 0.6;
    p.pose = { ...SIT, neck: -0.25, head: -0.75, jaw: 0.42, ears: 0.55 }; yield 0.3;
    g.bubbles.say(p, "Awoooooo!", 2.4, p.sub); p.sub = ""; Sound.play("howl", p.mouth()); yield 2;
    p.pose = SIT; yield 1; p.trick = false;
  }

  // A good scratch lasts as long as your hand does
  function* petted(p) {
    face(p); p.pose = SIT; let off = 0, beat = 0; p.happy = 2;
    g.bubbles.say(p, pick(["Yes. There. Right there.", "Best. Day. Ever.", "Don't stop."]), 2.4, p.sub); p.sub = ""; Sound.play("boof", p.mouth());
    while (off < 0.9) yield [0.1, (k, dt) => {
      const on = p.hand && p.holds(p.hand, 0.08); off = on ? 0 : off + dt; p.happy = 1; p.dream = !!on; // eyes shut
      p.pose = on ? { ...SIT, tilt: 0.24, ears: 0.6, neck: 0.12 } : SIT;
      if (on && (beat -= dt) < 0) { beat = 0.55; const m = p.mouth(); g.fx.add({ x: p.x + rnd(-0.25, 0.25), y: m.y + 0.25, z: p.z + rnd(-0.25, 0.25), vy: 0.5, g: 0.1, drag: 0.6, s: 0.05, life: 1.1, c: pick([0xff6b8a, 0xffa6c0, 0xe0313a]), glow: true, floor: false }); }
    }];
    p.hand = null; p.dream = false; yield 0.5;
    if (Math.random() < 0.6) p.say(pick(["More?", "Again. Woof.", "Other ear next time."]), 2);
    yield 1;
  }
  function* chomp(p) {
    Sound.play("chomp", p.mouth()); p.jaw = 0.26; p.happy = 3; p.now.jaw = 0.6;
    yield [0.4, (k) => { p.y = Math.sin(k * 3.14) * 0.22; }]; p.y = 0;
    p.say(pick(["Got it! ...where is it?", "Cold. Delicious. Again!", "WOOF! Throw another!"]), 2.4); yield 1.6;
  }

  /* ----------------------------------------------- fetch */
  // Whatever you throw. Presents come back. Snowballs are a mystery.
  function thrown(q) {
    const p = dog;
    p.watch = q; if (p.busy && !p.trick) return;
    if (q.ball && (g.time < p.sniffed || Math.random() < 0.35)) return;
    p.drop(); p.hand = null; p.trick = false; p.dream = false; p.pose = {}; p.busy = true;
    p.run(q.ball ? mystery(p, q) : fetch(p, q));
  }
  function* mystery(p, q) {
    p.sniffed = g.time + 14; const m = q.mesh.position; let x = m.x, z = m.z;
    yield* chase(p, () => { if (q.live) { x = m.x; z = m.z; } return [x, z]; }, 3, 0.7, 3.5);
    if (q.live) yield 0.3;
    yield* sniff(p); face(p); p.say(pick(["It was RIGHT here.", "...where did it go?", "You threw it. I saw you throw it."]), 2.6); p.pose = { tilt: 0.38 }; yield 2; p.pose = {};
  }
  function* fetch(p, q) {
    const gone = () => q.held || !g.presents.includes(q);
    Sound.play("bark", p.mouth()); p.jaw = 0.26; yield 0.18;
    const got = yield* chase(p, () => (gone() ? [p.x, p.z] : [q.x, q.z]), 3.4, 0.62, 8, () => gone() || (q.y < 0.4 && Math.hypot(q.vx, q.vz) < 1)); // not while it sails overhead
    for (let i = 0; i < 20 && !gone() && !q.rest; i++) yield 0.1;
    if (gone()) { p.watch = null; face(p); yield 0.3; return; }
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (!got || d > 1.1) { p.watch = null; yield* chase(p, () => beside(p, 1.7), 1.6, 0.3, 6); face(p); p.say("It's somewhere I can't go.", 2.6); yield 1.5; return; }
    p.ta = Math.atan2(q.x - p.x, q.z - p.z); p.pose = { neck: 1.0, head: 0.3, jaw: 0.4 }; yield 0.35;
    if (gone()) return;
    q.held = p; q.rest = false; q.mesh.scale.setScalar(0.8); p.prize = q; Sound.play("chomp", p.mouth()); p.pose = {}; yield 0.3;
    yield* chase(p, () => beside(p, 1.45), 2.5, 0.2, 9);
    face(p); yield 0.35; p.pose = { neck: 0.9, head: 0.2 }; yield 0.35;
    p.drop(); p.watch = null; p.happy = 5; p.pose = {}; yield 0.25; p.pose = SIT;
    p.say(pick(["Again!", "Throw it. Throw it. Throw it.", "I brought you a present!", "Woof! One more!"]), 2.4); yield 1.6;
  }
  live(dog, 0.016, g.head);
  return dog;
}
