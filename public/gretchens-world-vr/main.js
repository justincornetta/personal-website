// Gretchen's World VR: ties the village, the characters, the sound and your
// hands together. Works in a headset (WebXR) and, with a mouse, keys or a
// finger, on any screen.
import * as THREE from "three";
import { U, Vox, voxMat } from "./voxel.js";
import { World, PLACES, RADIUS, setNight } from "./world.js";
import * as M from "./models.js";
import { Particles, Pieces, Bubbles, Shadows, Sign, canvasPlane } from "./fx.js";
import { makePals, Ducks, CAST } from "./pals.js";
import { Sound } from "./sound.js";
import { GAMES, Host } from "./modes.js";
import { Gate } from "./gate.js";
import { Hall } from "./hall.js";
import { makeTogether } from "./together.js";

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const QA = location.hash.includes("qa"); // QA shortcut: #qa builds the world but leaves the clock to the tester

/* ---------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 400);
const rig = new THREE.Group(); // you: moving this moves your whole play space
rig.position.set(PLACES.spawn[0], 0, PLACES.spawn[1]);
camera.position.y = 1.6;
rig.add(camera);
scene.add(rig);
const village = new THREE.Group(); // everything in town, so it can all step aside at once
scene.add(village);
function resize() { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 82 : 68; camera.updateProjectionMatrix(); }
addEventListener("resize", resize);
resize();

const blinkQuad = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0x05070f, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
blinkQuad.position.z = -0.4; blinkQuad.renderOrder = 1000; blinkQuad.visible = false; blinkQuad.frustumCulled = false;
camera.add(blinkQuad);

/* ---------------------------------------------------------------- the game */
const g = {
  scene: village, time: 0, night: 0, nightGoal: 0, met: new Set(), done: false, menorahLit: false, snowmanUp: true,
  head: new THREE.Vector3(0, 1.6, 5.4), gaze: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0), presents: [], balls: [],
};
const V = () => new THREE.Vector3();
let timers = []; // little things the town still has to do; forgotten when you leave
g.later = (secs, fn) => timers.push({ t: secs, fn });

function build() {
  setNight(0);
  g.world = new World(village);
  g.fixed = [...village.children]; // ground, houses and sky: never moved by anyone
  g.fx = new Particles(scene, g.head);
  g.bubbles = new Bubbles(scene);
  g.shadows = new Shadows(village);
  makePals(g);
  g.ducks = null;
  const ducks = new Ducks(g);
  g.duckRow = ducks; g.ducks = ducks.list;

  // the bell
  const b = M.bell(), bell = (g.bell = new THREE.Group()), bm = new THREE.Mesh(b.v.mesh({ s: b.s, oy: 17 }), voxMat());
  bell.add(bm); bell.position.set(PLACES.bell[0], 2.5, PLACES.bell[1]); village.add(bell);
  Object.assign(bell, { swing: 0, cool: 0, r: 0.62, mat: bm.material, mid: () => new THREE.Vector3(PLACES.bell[0], 2.08, PLACES.bell[1]), poke: ringBell, top: () => new THREE.Vector3(PLACES.bell[0], 2.95, PLACES.bell[1]) });
  // the snowman
  const sm = M.snowman(), man = (g.snowman = new THREE.Group()), mm = new THREE.Mesh(sm.v.mesh({ s: sm.s }), voxMat());
  man.add(mm); man.position.set(PLACES.snowman[0], 0, PLACES.snowman[1]); man.rotation.y = 0.35; village.add(man);
  Object.assign(man, { body: mm, mat: mm.material, pieces: new Pieces(man, sm, 2), r: 0.8, rad: 0.38, h: 1.6, wob: 0, mid: () => new THREE.Vector3(PLACES.snowman[0], 0.8, PLACES.snowman[1]), top: () => new THREE.Vector3(PLACES.snowman[0], 1.72, PLACES.snowman[1]), poke() { this.wob = 1; g.bubbles.say(this, pick(["Brr.", "Do you smell carrots?", "Is Popper behind me?"]), 2.4); Sound.talk(330, 5, this.mid()); } });
  // the menorah, and the star that waits for everyone
  const me = M.menorah(), mt = new THREE.Mesh(me.v.mesh({ s: me.s }), voxMat());
  mt.position.set(PLACES.menorah[0], 1.0, PLACES.menorah[1]); village.add(mt);
  g.flames = new THREE.Mesh(me.flames.mesh({ s: me.s }), voxMat()); g.flames.position.copy(mt.position); g.flames.visible = false; village.add(g.flames);
  const st = M.star(); g.star = new THREE.Mesh(st.v.mesh({ s: st.s }), voxMat()); g.star.position.copy(g.world.starAt); g.star.material.uniforms.uGlow.value = 0.45; village.add(g.star);
  // toy versions of everyone on the shelf in Gretchen's cabin
  const sh = g.world.shelf;
  [M.shark(), M.cactus(), M.choccy(), M.robot(), M.ember()].forEach((m, i) => { const t = new THREE.Mesh(m.v.mesh({ s: 0.0085 }), voxMat()); t.position.set(sh.x + 0.32, sh.y - 0.02, sh.z - 0.54 + i * 0.255); t.rotation.y = -1.5708; village.add(t); });
  makeSigns();
  g.gate = new Gate(g, village);

  g.lamps = g.world.lampAt; g.lamps.splice(1, 0, g.gate.light); // the gate lights its own corner
  const L = U.uLP.value;
  L[0].set(PLACES.tree[0], 2.4, PLACES.tree[1], 9);
  g.lamps.forEach((p, i) => L[1 + i].set(p.x, p.y, p.z, 7.5));
  L[5].set(PLACES.fire[0] - 0.35, 0.75, PLACES.fire[1], 5.5);
  L[6].set(0.2, 2.2, -5.4, 7.5);
  L[7].set(PLACES.menorah[0], 1.75, PLACES.menorah[1], 5);
  const ball = new Vox(8, 8, 8); ball.ball(4, 4, 4, 3.9, 3.9, 3.9, 0xf8fbff);
  g.ballGeo = ball.mesh({ s: 0.0165, oy: 4 });
  g.presentGeo = [0, 1, 2, 3].map((i) => { const p = M.present(i); return p.v.mesh({ s: p.s }); });
  g.presentMat = voxMat();
  for (let i = 0; i < 7; i++) { const a = i * 0.8 + 0.2; addPresent(PLACES.tree[0] + Math.cos(a) * 1.55, 0, PLACES.tree[1] + Math.abs(Math.sin(a)) * 1.4 + 0.45, i); }
}

// Night comes slowly if you set g.nightGoal, or all at once with g.dusk
const sky = () => { setNight(g.night * g.night * (3 - 2 * g.night)); g.board.tone(g.night); g.how.tone(g.night); for (const m of g.toned) m.color.setScalar(1 - g.night * 0.32); };
g.dusk = (n) => { g.night = g.nightGoal = n; sky(); };
g.say = (o, t, s) => g.bubbles.say(o, t, s);
g.shout = (from, lines) => {
  const near = g.pals.filter((p) => p !== from && !p.busy && p.id !== "cornbot" && !p.id.startsWith("glim")).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z)).slice(0, 2);
  near.forEach((p, i) => g.later(0.7 + i * 0.9, () => { p.ta = Math.atan2(from.x - p.x, from.z - p.z); p.say(pick(lines), 2.4); }));
};
g.dizzy = (p) => { for (let i = 0; i < 9; i++) g.later(i * 0.16, () => { const a = g.time * 6 + i; g.fx.add({ x: p.x + Math.cos(a) * 0.4, y: p.h + 0.1, z: p.z + Math.sin(a) * 0.4, vy: 0.2, g: 0, s: 0.07, life: 0.7, c: 0xffe07a, glow: true }); }); };

// First hello with each of the pals counts towards the finale.
g.meet = (id) => {
  if (!CAST.some((c) => c[0] === id) || g.met.has(id)) return false;
  g.met.add(id);
  const p = g.pals.find((q) => q.id === id);
  if (p) p.sub = `New friend! ${g.met.size} of ${CAST.length}`;
  Sound.play("found");
  g.board.paint();
  g.corn.wave = 1.2;
  if (g.met.size === CAST.length) g.due = 4.2;
  return true;
};

function ringBell() {
  const b = g.bell;
  if (b.cool > 0) return;
  b.cool = 3.4; b.swing = 1;
  Sound.play("bell3", b.mid());
  g.nightGoal = g.nightGoal ? 0 : 1;
  g.bubbles.say(b, "DING! DONG!", 2);
  if (g.nightGoal && !g.toldGlims) { g.toldGlims = true; g.later(3.2, () => g.corn.say("Night! Look for three Glims, glowing in the corners.", 5)); }
}
g.lightMenorah = () => { g.menorahLit = true; g.flames.visible = true; };
g.blowSnowman = () => {
  g.snowmanUp = false; g.snowman.body.visible = false; g.snowman.pieces.blow(4.2);
  g.later(22, () => { g.snowman.pieces.mend(1.6); Sound.play("build", g.snowman.mid()); g.later(1.65, mendSnowman); });
};
function mendSnowman() { g.snowman.pieces.hide(); g.snowman.body.visible = true; g.snowmanUp = true; }

function finale() {
  if (g.done) return;
  g.done = true; g.nightGoal = 1; g.party = 48;
  Sound.tune("jingle");
  g.star.material.uniforms.uGlow.value = 1.5;
  g.lightMenorah();
  g.banner.visible = true;
  g.corn.say("You met everyone! Look up!", 5);
  g.board.paint();
}
function firework() {
  const a = rnd(-1.1, 1.1), r = rnd(9, 17), x = Math.sin(a) * r, z = -Math.cos(a) * r + 2, y = rnd(8.5, 13), c = pick([[0xff5a4f, 0xffb0a0], [0xffd23f, 0xfff3c4], [0x5ad1ff, 0xd6f0ff], [0x9dff7a, 0xe8ffd8], [0xff8bd0, 0xffe0f2], [0xc7a8ff, 0xffffff]]);
  Sound.play("whistle", { x, y: 3, z });
  for (let i = 0; i < 9; i++) g.later(i * 0.07, () => g.fx.add({ x, y: 1 + ((y - 1) * i) / 9, z, s: 0.1, life: 0.45, g: -1, c: 0xffe07a, glow: true, floor: false }));
  g.later(0.68, () => { Sound.play("burst", { x: x * 0.6, y: y * 0.6, z: z * 0.6 }); g.fx.burst(x, y, z, 84, { speed: 6.4, up: 0.5, colors: c, size: 0.13, life: 1.9, g: -1.7, drag: 1.5, glow: true, floor: false }); });
}

/* ---------------------------------------------------------------- signs */
function makeSigns() {
  const wood = (c, w, h) => { c.fillStyle = "#6a4022"; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 56) { c.fillStyle = (y / 56) % 2 ? "#74492a" : "#7d502e"; c.fillRect(14, y + 3, w - 28, 50); } c.fillStyle = "#fff8ea"; c.fillRect(34, 34, w - 68, h - 68); c.strokeStyle = "#d9c49a"; c.lineWidth = 6; c.strokeRect(46, 46, w - 92, h - 92); };
  const title = (c, t, w, y) => { c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#b3202a"; c.font = "700 76px 'Mountains of Christmas', serif"; c.fillText(t, w / 2, y); };
  const [bx, bz] = PLACES.board, S = 0.00185;
  g.board = new Sign(village, bx, bz, 0.72, 800, 960, S, 1.42, (c, w, h) => {
    wood(c, w, h); title(c, "Gretchen's Pals", w, 112);
    CAST.forEach(([id, name], i) => {
      const y = 192 + (i * 640) / CAST.length, met = g.met.has(id);
      c.fillStyle = met ? "#3e8f3a" : "#e9dcc0"; c.fillRect(96, y - 20, 40, 40); c.strokeStyle = "#2b1d12"; c.lineWidth = 5; c.strokeRect(96, y - 20, 40, 40);
      if (met) { c.strokeStyle = "#fff"; c.lineWidth = 8; c.beginPath(); c.moveTo(104, y); c.lineTo(113, y + 10); c.lineTo(129, y - 11); c.stroke(); }
      c.textAlign = "left"; c.fillStyle = met ? "#2b1d12" : "#7d6a52"; c.font = "40px Monocraft, monospace"; c.fillText(name, 166, y + 2);
    });
    c.textAlign = "center"; c.fillStyle = "#b3202a"; c.font = "34px Monocraft, monospace";
    c.fillText(g.met.size === CAST.length ? "Everyone! Merry Christmas!" : g.met.size ? `${g.met.size} of ${CAST.length} met` : `Go say hi to all ${CAST.length}`, w / 2, h - 96);
  });
  g.how = new Sign(village, 3.05, 3.7, -0.78, 860, 720, S, 1.36, (c, w, h) => {
    wood(c, w, h); title(c, "How to play", w, 108);
    [["Trigger", "say hi, or hop to a spot"], ["Grip", "make a snowball, let go to throw"], ["Left stick", "walk"], ["Right stick", "turn"], ["Bell", "day and night"], ["The gate", "games, for when you feel brave"]].forEach(([k, t], i) => {
      const y = 184 + i * 80; c.textAlign = "left"; c.fillStyle = "#b3202a"; c.font = "38px Monocraft, monospace"; c.fillText(k, 84, y); c.fillStyle = "#2b1d12"; c.font = "30px Monocraft, monospace"; c.fillText(t, 84, y + 38);
    });
  });
  for (const [s, w, h, a] of [[g.board, 800, 960, 0.72], [g.how, 860, 720, -0.78]]) { // posts and a snowy top
    const p = s.p.m.position, W = Math.ceil((w * S) / 0.05) + 4, H = Math.round((p.y + (h * S) / 2) / 0.05) + 2, v = new Vox(W, H + 2, 3);
    v.box(0, 0, 0, 1, H, 2, 0x5a3517).box(W - 2, 0, 0, W - 1, H, 2, 0x5a3517).box(0, H, 0, W - 1, H, 2, 0x5a3517).box(0, H + 1, 0, W - 1, H + 1, 2, 0xf4f8ff).box(2, H - Math.round((h * S) / 0.05) - 1, 0, W - 3, H - 1, 0, 0x4a2c17);
    const m = new THREE.Mesh(v.mesh({ s: 0.05 }), voxMat()); m.position.set(p.x - Math.sin(a) * 0.045, 0, p.z - Math.cos(a) * 0.045); m.rotation.y = a; village.add(m);
    (g.signs = g.signs || []).push(m, s.p.m);
  }
  // a fingerpost where the lane to the gate begins
  const [fx, fz] = PLACES.post, post = new Vox(6, 28, 6); g.toned = [];
  post.box(2, 0, 2, 3, 25, 3, (x, y) => (y % 7 === 6 ? 0x4a2c17 : 0x6a4022)).box(1, 26, 1, 4, 26, 4, 0xf4f8ff).box(2, 27, 2, 3, 27, 3, 0xf4f8ff).cyl(3, 3, 0, 1, 3, 2.4, 0xf4f8ff);
  const pm = new THREE.Mesh(post.mesh({ s: 0.09 }), voxMat()); pm.position.set(fx, 0, fz); village.add(pm); g.world.block(fx, fz, 0.16); g.signs.push(pm);
  // each plank is turned a little off its mark, so that you can read it from the square
  [["Games", PLACES.gate, 2.06, "#0f5f6b", 0.58], ["Pond", PLACES.pond, 1.75, "#2d5a96", 0.52], ["Gretchen's", [7.2, 1.8], 1.44, "#8f2a24", 0]].forEach(([text, [tx, tz], y, ink, off]) => {
    const k = new THREE.Group(), v = new Vox(22, 6, 2); k.position.set(fx, y, fz); k.rotation.y = Math.atan2(fz - tz, tx - fx) - off; village.add(k); g.signs.push(k);
    for (let x = 0; x < 22; x++) for (let j = 0; j < 6; j++) if (x < 19 || Math.abs(j - 2.5) < 22 - x) v.box(x, j, 0, x, j, 1, x < 19 && (j === 0 || j === 5) ? 0x5a3517 : 0x8f5a2e);
    const plank = new THREE.Mesh(v.mesh({ s: 0.048, ox: 3.5, oy: 3 }), voxMat()); k.add(plank);
    const c = canvasPlane(512, 128, 0.00152); c.g.fillStyle = "#fff3dc"; c.g.fillRect(6, 10, 500, 108); c.g.fillStyle = ink; c.g.textAlign = "center"; c.g.textBaseline = "middle"; c.g.font = "700 108px 'Mountains of Christmas', serif"; c.g.fillText(text, 256, 70); c.tex.needsUpdate = true;
    c.m.position.set(0.36, 0, 0.05); c.m.renderOrder = 4; const back = c.m.clone(); back.position.z = -0.05; back.rotation.y = Math.PI; k.add(c.m, back); g.toned.push(c.m.material);
  });
  // the greeting in the sky, for the finale
  const b = canvasPlane(2048, 420, 0.0062);
  b.g.textAlign = "center"; b.g.textBaseline = "middle"; b.g.font = "700 178px 'Mountains of Christmas', serif";
  b.g.shadowColor = "#b36bff"; b.g.shadowBlur = 42; b.g.fillStyle = "#fff"; b.g.fillText("Welcome to Gretchen's World", 1024, 206); b.g.shadowBlur = 0; b.g.fillText("Welcome to Gretchen's World", 1024, 206);
  b.tex.needsUpdate = true; b.m.position.set(-0.9, 9.5, -11.5); b.m.visible = false; b.m.renderOrder = 8; village.add(b.m);
  g.banner = b.m;
}

/* ---------------------------------------------------------------- presents, snowballs */
function addPresent(x, y, z, i = (Math.random() * 4) | 0) {
  let p;
  if (g.presents.length >= 26) { const k = g.presents.findIndex((q) => !q.held); p = g.presents.splice(k < 0 ? 0 : k, 1)[0]; p.mesh.geometry = g.presentGeo[i % 4]; } else { p = { mesh: new THREE.Mesh(g.presentGeo[i % 4], g.presentMat) }; village.add(p.mesh); }
  Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, ry: rnd(0, 6), wy: 0, held: null, rest: y === 0, r: 0.22, s: 1 });
  p.mid = () => new THREE.Vector3(p.x, p.y + 0.12, p.z);
  g.presents.push(p); drawPresent(p);
  return p;
}
function drawPresent(p) { p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.set(0, p.ry, 0); }
g.throwPresent = (x, y, z, tx, tz) => { const T = 1.0, p = addPresent(x, y, z); Object.assign(p, { vx: (tx - x) / T, vz: (tz - z) / T, vy: (4.9 * T * T - y) / T, wy: rnd(-6, 6), rest: false }); };
g.rainPresent = (x, z) => { if (g.world.blocked(x, z, 0.2)) return; const p = addPresent(x, rnd(5, 7), z); p.rest = false; p.wy = rnd(-5, 5); };
function stepPresents(dt) {
  for (const p of g.presents) {
    if (p.held || p.rest) continue;
    p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.ry += p.wy * dt;
    if (g.world.solid(p.x, p.y + 0.1, p.z)) { p.x -= p.vx * dt; p.z -= p.vz * dt; p.vx *= -0.3; p.vz *= -0.3; }
    if (p.y <= 0) { p.y = 0; if (p.vy < -1.2) { Sound.play("land", p.mid()); g.fx.burst(p.x, 0.05, p.z, 5, { speed: 0.8, up: 0.7, size: 0.035, life: 0.5 }); p.vy *= -0.32; p.vx *= 0.5; p.vz *= 0.5; p.wy *= 0.4; } else { p.vy = p.vx = p.vz = 0; p.rest = true; } }
    drawPresent(p);
  }
}
function newBall() {
  let b = g.balls.find((q) => !q.live);
  if (!b) { if (g.balls.length > 9) { b = g.balls[0]; } else { b = { mesh: new THREE.Mesh(g.ballGeo, voxMat()) }; village.add(b.mesh); g.balls.push(b); } }
  Object.assign(b, { live: true, held: null, ball: true, vx: 0, vy: 0, vz: 0, t: 0 });
  b.mesh.visible = true;
  return b;
}
function splat(b) {
  b.live = false; b.mesh.visible = false;
  const p = b.mesh.position;
  g.fx.burst(p.x, p.y, p.z, 20, { speed: 1.9, up: 1, size: 0.042, life: 0.7 }); Sound.play("splat", p.clone());
}
function stepBalls(dt) {
  for (const b of g.balls) {
    if (!b.live || b.held) continue;
    const p = b.mesh.position; b.t += dt;
    for (let k = 0; k < 3 && b.live; k++) {
      const h = dt / 3; b.vy -= 9.0 * h; p.x += b.vx * h; p.y += b.vy * h; p.z += b.vz * h;
      const hit = targets().find((t) => inside(t, p, 0.04));
      if (hit) { splat(b); hit.poke("snowball", p); } else if (p.y < 0.04 || b.t > 6 || g.world.solid(p.x, p.y, p.z)) splat(b);
    }
  }
}

/* ---------------------------------------------------------------- pointing at things */
let targetList = null;
function targets() {
  if (!targetList) targetList = [...g.pals.filter((p) => !p.gone), ...g.glims, ...g.ducks.filter((d) => !d.held), g.bell, ...(g.snowmanUp ? [g.snowman] : []), g.gate, ...(g.together ? g.together.targets : [])];
  return targetList;
}
// Characters are treated as upright egg shapes: wide as they are, tall as they are.
const eggX = (t) => (t.h ? t.rad * 1.05 : t.r), eggY = (t) => (t.h ? t.h * 0.53 : t.r);
function inside(t, p, grow = 0) { if (t.holds) return t.holds(p, grow); const m = t.mid(), rx = eggX(t) + grow, ry = eggY(t) + grow, x = (p.x - m.x) / rx, y = (p.y - m.y) / ry, z = (p.z - m.z) / rx; return x * x + y * y + z * z < 1; }
function aim(o, d) {
  const wall = g.world.ray(o, d, 26);
  let best = null, bt = wall + 0.5;
  for (const t of targets()) {
    if (t.hit) { const k = t.hit(o, d); if (k > 0 && k < bt) { bt = k; best = t; } continue; }
    const m = t.mid(), x = m.x - o.x, y = m.y - o.y, z = m.z - o.z, k = x * d.x + y * d.y + z * d.z;
    if (k < 0.05) continue;
    const rx = eggX(t) + k * 0.014, ry = eggY(t) + k * 0.014, ox = x / rx, oy = y / ry, oz = z / rx, dx = d.x / rx, dy = d.y / ry, dz = d.z / rx;
    const A = dx * dx + dy * dy + dz * dz, B = ox * dx + oy * dy + oz * dz, D = B * B - A * (ox * ox + oy * oy + oz * oz - 1);
    if (D > 0) { const near = Math.max(0, (B - Math.sqrt(D)) / A); if (near < bt) { bt = near; best = t; } }
  }
  if (best) return { t: best, dist: Math.max(0.15, bt) };
  if (d.y < -0.03) { const k = -o.y / d.y, x = o.x + d.x * k, z = o.z + d.z * k; if (k < wall + 0.25 && k < 13 && !g.world.blocked(x, z)) return { ground: new THREE.Vector3(x, 0, z), dist: k }; }
  return { dist: Math.min(wall, 9) };
}
function grabbable(o, d, p) { // nearest present or duckling at hand, or where you point
  let best = null, bd = 0.36;
  const all = [...g.presents.filter((q) => !q.held), ...g.ducks.filter((q) => !q.held)];
  for (const q of all) { const m = q.mid().distanceTo(p); if (m < bd) { bd = m; best = q; } }
  if (best) return best;
  let bt = 4.5;
  for (const q of all) { const m = q.mid().sub(o), k = m.dot(d); if (k > 0.2 && k < bt && m.addScaledVector(d, -k).length() < 0.2 + k * 0.02) { bt = k; best = q; } }
  return best;
}

/* ---------------------------------------------------------------- moving you */
let walked = 0, glide = null, blinkT = 0;
const inCabin = () => { const c = g.world.cabinBox; return g.head.x > c[0] && g.head.x < c[2] && g.head.z > c[1] && g.head.z < c[3]; };
function step(dx, dz) {
  const w = g.world, h = g.head, free = (x, z) => !w.blocked(x, z) || w.blocked(h.x, h.z);
  if (!free(h.x + dx, h.z + dz)) { if (free(h.x + dx, h.z)) dz = 0; else if (free(h.x, h.z + dz)) dx = 0; else return; }
  if (Math.hypot(h.x + dx, (h.z + dz) / 0.8) > RADIUS + 0.4) return;
  rig.position.x += dx; rig.position.z += dz; h.x += dx; h.z += dz;
  walked += Math.hypot(dx, dz);
  if (walked > 0.72) { walked = 0; Sound.play(inCabin() ? "plank" : "step", { x: h.x, y: 0.1, z: h.z }); }
}
function turn(a) {
  const p = rig.position, x = p.x - g.head.x, z = p.z - g.head.z, c = Math.cos(a), s = Math.sin(a);
  p.x = g.head.x + x * c + z * s; p.z = g.head.z - x * s + z * c; rig.rotation.y += a;
}
function hopTo(p) { rig.position.x += p.x - g.head.x; rig.position.z += p.z - g.head.z; g.head.x = p.x; g.head.z = p.z; blinkT = 1; Sound.play("blink"); }

g.goTo = (x, z) => { if (renderer.xr.isPresenting) hopTo({ x, z }); else glide = { x, z }; };

// Stand here, facing a (0 looks at the houses). In the headset this moves the
// whole room round you, so do it with your eyes closed.
function put(x, z, a = 0) {
  rig.position.y = 0;
  if (renderer.xr.isPresenting) { camera.getWorldPosition(g.head); camera.getWorldDirection(g.gaze); turn(a - Math.atan2(-g.gaze.x, -g.gaze.z)); rig.position.x += x - g.head.x; rig.position.z += z - g.head.z; }
  else { rig.rotation.y = 0; rig.position.set(x, 0, z); camera.position.set(0, 1.6, 0); look.yaw = a; look.pitch = -0.05; camera.rotation.set(look.pitch, look.yaw, 0, "YXZ"); }
  camera.getWorldPosition(g.head); camera.getWorldDirection(g.gaze);
}

/* ---------------------------------------------------------------- hands */
const marker = (() => {
  const v = new Vox(17, 1, 17);
  for (let x = 0; x < 17; x++) for (let z = 0; z < 17; z++) { const r = Math.hypot(x - 8, z - 8); if ((r > 6.6 && r < 8.4) || r < 1.6) v.set(x, 0, z, 0x2000000 + 0xffd23f); }
  const m = new THREE.Mesh(v.mesh({ s: 0.04 }), voxMat()); m.visible = false; scene.add(m); return (g.marker = m);
})();
let host = null; // runs the games; see modes.js
const playing = () => !!(host && host.cur);
const hands = [0, 1].map((i) => {
  const h = { i, ray: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i), src: null, held: null, hist: [], o: V(), d: V(), p: V(), rq: new THREE.Quaternion(), gq: new THREE.Quaternion(), snap: true, touch: null };
  rig.add(h.ray, h.grip);
  const beam = new Vox(1, 1, 1); beam.set(0, 0, 0, 0x2000000 + 0xfff3c4);
  h.beam = new THREE.Mesh(beam.mesh({ s: 1, oy: 0.5, oz: 1 }), voxMat()); h.beam.visible = false; h.ray.add(h.beam);
  h.dot = new THREE.Mesh(g.dotGeo || (g.dotGeo = (() => { const b = new Vox(3, 3, 3); b.ball(1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 0x2000000 + 0xffd23f); return b.mesh({ s: 0.012, oy: 1.5 }); })()), voxMat()); h.dot.visible = false; scene.add(h.dot);
  h.ray.addEventListener("connected", (e) => {
    h.src = e.data;
    if (h.mitt) h.grip.remove(h.mitt);
    const m = M.mitten(e.data.handedness === "left");
    h.mitt = new THREE.Mesh(m.v.mesh({ s: m.s, oy: 3.5 }), voxMat()); h.mitt.position.set(0, 0, 0.02); h.grip.add(h.mitt);
  });
  h.ray.addEventListener("disconnected", () => { h.src = null; h.beam.visible = h.dot.visible = false; if (h.mitt) h.grip.remove(h.mitt); h.mitt = null; });
  h.ray.addEventListener("selectstart", () => { Sound.unlock(); if (playing()) { host.press(h, "trigger", true); return; } if (h.held) { release(h); return; } const a = h.aim; if (!a) return; if (a.t) { buzz(h, 0.7, 60); a.t.poke("point"); } else if (a.ground) { buzz(h, 0.3, 25); hopTo(a.ground); } });
  h.ray.addEventListener("selectend", () => { if (playing()) host.press(h, "trigger", false); });
  h.ray.addEventListener("squeezestart", () => { Sound.unlock(); if (playing()) host.press(h, "grip", true); else grab(h); });
  h.ray.addEventListener("squeezeend", () => { if (playing()) host.press(h, "grip", false); else release(h); });
  return h;
});
function buzz(h, power, ms) { const a = h.src && h.src.gamepad && h.src.gamepad.hapticActuators && h.src.gamepad.hapticActuators[0]; if (a && a.pulse) a.pulse(power, ms).catch(() => {}); }
function grab(h) {
  if (h.held) return;
  let q = grabbable(h.o, h.d, h.p);
  if (!q) { q = newBall(); Sound.play("scoop", h.p.clone()); g.fx.burst(h.p.x, h.p.y, h.p.z, 6, { speed: 0.5, up: 0.4, size: 0.025, life: 0.5 }); }
  else if (q.mat) { Sound.play("squeak", h.p.clone()); g.meet("shark"); } else Sound.play("tick", h.p.clone());
  q.held = h; q.rest = false; h.held = q; h.hist.length = 0; buzz(h, 0.5, 40);
}
function release(h) {
  const q = h.held;
  if (!q) return;
  h.held = null; q.held = null;
  const a = h.hist[0], b = h.hist[h.hist.length - 1], v = V();
  if (a && b && b.t > a.t) v.copy(b.p).sub(a.p).divideScalar(b.t - a.t);
  const k = q.ball ? 1.75 : 1.35; // a little help, so throws feel strong
  v.multiplyScalar(k); if (v.length() > 17) v.setLength(17);
  if (v.length() > 1.5) Sound.play("throw", h.p.clone());
  if (q.ball) { q.vx = v.x; q.vy = v.y + 0.5; q.vz = v.z; return; }
  q.vx = v.x; q.vy = v.y; q.vz = v.z;
  if (q.mat) { q.x = q.mesh.position.x; q.y = q.mesh.position.y; q.z = q.mesh.position.z; q.air = true; } else q.rest = false;
}
function carry(q, p, yaw) {
  if (q.ball) q.mesh.position.copy(p);
  else if (q.mat) { q.mesh.position.set(p.x, p.y - 0.16, p.z); q.mesh.rotation.set(0, yaw + Math.PI, Math.sin(g.time * 9) * 0.12); q.x = p.x; q.y = p.y - 0.16; q.z = p.z; }
  else { q.x = p.x; q.y = p.y - 0.13; q.z = p.z; q.ry = yaw; drawPresent(q); }
}

// Left stick walks, right stick turns
function sticks(h, dt, speed) {
  const ax = h.src.gamepad ? h.src.gamepad.axes : null;
  if (!ax || ax.length < 4) return;
  const x = Math.abs(ax[2]) > 0.14 ? ax[2] : 0, y = Math.abs(ax[3]) > 0.14 ? ax[3] : 0;
  if (h.src.handedness === "right") {
    if (Math.abs(x) > 0.6 && h.snap) { h.snap = false; turn(-Math.sign(x) * (Math.PI / 6)); } else if (Math.abs(x) < 0.35) h.snap = true;
    if (Math.abs(y) > 0.6 && Math.abs(x) < 0.4) walk(0, y, dt, speed);
  } else if (x || y) walk(x, y, dt, speed);
}
const _q = new THREE.Quaternion();
function track() { // o, d: where a hand points from and to. p: the hand itself. rq, gq: how each is turned
  for (const h of hands) {
    if (!h.src) continue;
    h.ray.getWorldPosition(h.o); h.ray.getWorldQuaternion(h.rq); h.d.set(0, 0, -1).applyQuaternion(h.rq);
    const grip = h.grip.visible ? h.grip : h.ray; grip.getWorldPosition(h.p); grip.getWorldQuaternion(h.gq);
    h.hist.push({ t: g.time, p: h.p.clone().sub(rig.position) }); if (h.hist.length > 6) h.hist.shift();
  }
}
function stepHands(dt) {
  let mark = null;
  for (const t of targets()) t.hover = false;
  track();
  for (const h of hands) {
    if (!h.src) continue;
    const e = new THREE.Euler().setFromQuaternion(h.rq, "YXZ");
    if (h.held) { carry(h.held, h.p.clone().addScaledVector(h.d, 0.07), e.y); h.aim = null; h.beam.visible = h.dot.visible = false; }
    else {
      const a = (h.aim = aim(h.o, h.d));
      if (a.t) { a.t.hover = true; if (h.on !== a.t) buzz(h, 0.2, 12); }
      h.on = a.t;
      h.beam.visible = true; h.beam.scale.set(0.0035, 0.0035, Math.min(a.dist, a.t || a.ground ? 30 : 1.4));
      h.dot.visible = !!a.t; if (a.t) { h.dot.position.copy(h.o).addScaledVector(h.d, a.dist); h.dot.scale.setScalar(Math.max(1, a.dist * 0.7)); }
      if (a.ground) mark = a.ground;
    }
    // boop: reach out and touch someone
    const near = h.held ? null : targets().find((t) => inside(t, h.p, 0.03)) || null;
    if (near && near !== h.touch) { buzz(h, 0.8, 80); near.poke("boop", h.p); }
    h.touch = near;
    sticks(h, dt);
  }
  marker.visible = !!mark;
  if (mark) { marker.position.set(mark.x, 0.03, mark.z); marker.rotation.y = g.time; const s = 1 + Math.sin(g.time * 5) * 0.06; marker.scale.set(s, 1, s); }
}
function walk(x, y, dt, speed = 2.3) {
  const f = Math.hypot(g.gaze.x, g.gaze.z) || 1, fx = g.gaze.x / f, fz = g.gaze.z / f;
  step((-y * fx - x * fz) * speed * dt, (-y * fz + x * fx) * speed * dt);
}

/* ---------------------------------------------------------------- mouse, keys, touch */
const keys = new Set(), look = { yaw: 0, pitch: -0.05 };
let drag = null, flat = false;
const typing = (e) => e.target && /^(INPUT|BUTTON|A)$/.test(e.target.tagName) && (e.key === "Enter" || e.key === " ");
addEventListener("keydown", (e) => {
  if (!flat || typing(e)) return;
  if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (playing()) host.key(e.code, true); else if (e.code === "Space") toss();
});
addEventListener("keyup", (e) => { keys.delete(e.code); if (playing()) host.key(e.code, false); });
addEventListener("blur", () => { if (playing()) for (const c of keys) host.key(c, false); keys.clear(); });
const cv = $("view");
function lock() { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* some browsers don't allow it; the mouse still aims */ } }
document.addEventListener("pointerlockchange", () => { if (flat && playing()) host.pointer("lock", !!document.pointerLockElement); });
cv.addEventListener("pointerdown", (e) => { if (!flat) return; Sound.unlock(); if (playing()) { host.pointer("down", e); return; } drag = { x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (playing()) {
    const q = host.cur;
    if (flat && q.grabs && !q.ownsCamera && !q.over && !host.paused && Math.abs(e.movementX) + Math.abs(e.movementY) < 420) { look.yaw -= e.movementX * 0.0023; look.pitch = Math.max(-1.35, Math.min(1.35, look.pitch - e.movementY * 0.0023)); } // (taking the pointer can send one wild jump)
    host.pointer("move", e); return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
  look.yaw += dx * 0.0042; look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch + dy * 0.0042));
});
cv.addEventListener("pointerup", (e) => { if (playing()) { host.pointer("up", e); return; } if (drag && drag.m < 9) { const a = aimAt(e.clientX, e.clientY); if (a.t) a.t.poke("point"); else if (a.ground) glide = a.ground; } drag = null; });
cv.addEventListener("pointercancel", () => (drag = null));
cv.addEventListener("contextmenu", (e) => { if (playing()) e.preventDefault(); });
cv.addEventListener("wheel", (e) => { if (flat && playing()) { e.preventDefault(); host.pointer("wheel", e); } }, { passive: false });
const mouse = { x: -1, y: -1 };
function aimAt(x, y) { const d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera), o = camera.getWorldPosition(V()); return aim(o, d.sub(o).normalize()); }
function toss() { const b = newBall(), o = camera.getWorldPosition(V()); b.mesh.position.copy(o).addScaledVector(g.gaze, 0.4); b.mesh.position.y -= 0.15; b.vx = g.gaze.x * 10; b.vy = g.gaze.y * 10 + 2.2; b.vz = g.gaze.z * 10; Sound.play("throw"); }

/* ---------------------------------------------------------------- leaving town, and coming back */
const everyone = () => [...g.pals, ...g.glims];
let stay = null; // how you left things
// Whatever anyone was in the middle of, put it away.
function settle() {
  timers = []; g.party = 0; g.banner.visible = false; marker.visible = false; glide = drag = null;
  for (const h of hands) { if (h.held) release(h); h.aim = h.touch = null; h.beam.visible = h.dot.visible = false; }
  for (const b of g.balls) { b.live = false; b.mesh.visible = false; }
  for (const p of everyone()) { p.calm(); g.bubbles.clear(p); }
  for (const d of g.ducks) { d.air = d.hover = false; d.y = 0; d.k = 1; d.mesh.rotation.set(0, d.a, 0); }
  for (const p of g.presents) if (!p.rest) { Object.assign(p, { y: 0, vx: 0, vy: 0, vz: 0, rest: true }); drawPresent(p); }
  mendSnowman();
}
function leaveTown({ crowd = false, elsewhere = false }) {
  settle(); village.visible = !elsewhere;
  stay = { night: g.nightGoal, at: everyone().map((p) => [p, p.x, p.z, p.a]), lights: U.uLP.value.map((v) => v.clone()) };
  for (const p of everyone()) p.root.visible = crowd;
  for (const d of g.ducks) d.mesh.visible = crowd;
  for (const p of g.presents) p.mesh.visible = false;
  for (const m of g.signs) m.visible = false; // they would only block your view
}
// to "town": you step out of the gate. "next": something else starts right away.
function backToTown(to) {
  settle(); village.visible = true;
  for (const [p, x, z, a] of stay.at) { p.x = x; p.z = z; p.a = p.ta = a; p.root.visible = true; p.place(); }
  for (const d of g.ducks) d.mesh.visible = true;
  for (const p of g.presents) p.mesh.visible = true;
  for (const m of g.signs) m.visible = true;
  stay.lights.forEach((v, i) => U.uLP.value[i].copy(v));
  g.snowman.visible = true; g.dusk(stay.night);
  if (to === "next") return;
  Sound.tune("wish"); put(...g.gate.front, PLACES.gate[2] + Math.PI); g.gate.flare(); Sound.play("ripple", g.gate.mid());
}
function stepFlat(dt) {
  const k = (...c) => (c.some((q) => keys.has(q)) ? 1 : 0), game = playing() ? host.cur : null;
  if (game && (game.ownsCamera || host.paused)) return;
  look.yaw += (k("ArrowLeft", "KeyQ") - k("ArrowRight", "KeyE")) * dt * 1.7;
  const x = k("KeyD") - k("KeyA"), y = k("KeyS", "ArrowDown") - k("KeyW", "ArrowUp");
  camera.rotation.set(look.pitch, look.yaw, 0, "YXZ");
  if (game) { game.moving = !!(x || y) && game.speed > 0; if (game.moving) walk(x, y, dt, game.speed); return; }
  if (x || y) { glide = null; walk(x, y, dt, 2.8); }
  if (glide) { const dx = glide.x - g.head.x, dz = glide.z - g.head.z, d = Math.hypot(dx, dz), s = Math.min(d, dt * 3.4); const was = g.head.x + g.head.z; if (d > 0.08) step((dx / d) * s, (dz / d) * s); if (d <= 0.08 || Math.abs(g.head.x + g.head.z - was) < 1e-5) glide = null; }
  for (const t of targets()) t.hover = false;
  marker.visible = false;
  if (!drag && mouse.x >= 0 && matchMedia("(hover: hover)").matches) { const a = aimAt(mouse.x, mouse.y); if (a.t) a.t.hover = true; else if (a.ground) { marker.visible = true; marker.position.set(a.ground.x, 0.03, a.ground.z); } cv.style.cursor = a.t ? "pointer" : "grab"; }
}

/* ---------------------------------------------------------------- every frame */
let autoAt = 14, fwAt = 0, crackleAt = 0;
function tick(dt) {
  g.time += dt; U.uTime.value = g.time; targetList = null;
  camera.getWorldPosition(g.head); camera.getWorldDirection(g.gaze); g.up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(_q));
  const vr = renderer.xr.isPresenting, town = village.visible; let game = host.cur;
  if (vr) { if (!game) stepHands(dt); } else if (flat) stepFlat(dt);
  for (const q of timers.splice(0)) if ((q.t -= dt) > 0) timers.push(q); else q.fn();

  if (g.night !== g.nightGoal) { const d = g.nightGoal - g.night, s = dt / 3.2; g.night = Math.abs(d) <= s ? g.nightGoal : g.night + Math.sign(d) * s; sky(); }
  const n = U.uNight.value, C = U.uLC.value, fl = 0.88 + 0.12 * Math.sin(g.time * 11) * Math.sin(g.time * 7.3);
  const tw = 0.92 + 0.08 * Math.sin(g.time * 2.6);
  C[0].set(1.0, 0.62, 0.34).multiplyScalar(n * 1.25 * tw * (g.done ? 1.35 : 1));
  for (let i = 1; i < 5; i++) C[i].set(1.0, 0.63, 0.25).multiplyScalar(n * 1.3);
  C[2].set(0.3, 0.95, 0.78).multiplyScalar((0.12 + n * 0.5) * (0.9 + 0.1 * Math.sin(g.time * 1.9)) * (1 + g.gate.near * 0.5) + g.gate.open);
  C[5].set(1.0, 0.46, 0.15).multiplyScalar((0.55 + n * 0.95) * fl);
  C[6].set(1.0, 0.6, 0.25).multiplyScalar(n * 0.65);
  if (!game) C[7].set(1.0, 0.66, 0.28).multiplyScalar(g.menorahLit ? (0.25 + n * 0.9) * fl : 0); // a game may need this one for itself

  host.tick(dt); game = host.cur;
  if (town) scenery(dt, game, n, fl);
  if (!game) {
    for (const p of g.pals) p.update(dt, g.head);
    for (const p of g.glims) p.update(dt, g.head);
    g.duckRow.update(dt);
    stepPresents(dt); stepBalls(dt);
    if (g.due > 0 && (g.due -= dt) <= 0) finale();
  }

  if (g.together) g.together.update(dt);
  g.fx.update(dt); g.bubbles.update(dt, g.head);
  const S = g.shadows; S.begin();
  if (game && game.shade) game.shade(S);
  if (!game || game.crowd) {
    for (const p of g.pals) if (!p.gone) S.put(p.x, p.z, p.rad * 0.92, p.y);
    for (const d of g.ducks) S.put(d.x, d.z, 0.16, d.mesh.position.y);
    if (!game) for (const p of g.presents) if (p.y < 4) S.put(p.x, p.z, 0.17, p.y);
  }
  if (g.snowmanUp && g.snowman.visible) S.put(PLACES.snowman[0], PLACES.snowman[1], 0.4);
  for (const q of g.balls) if (q.live) S.put(q.mesh.position.x, q.mesh.position.z, 0.06, q.mesh.position.y);
  S.end();
  Sound.listen(g.head, g.gaze, g.up);
  blinkT = Math.max(0, blinkT - dt * 4.5); const shut = Math.max(blinkT, host.dark); blinkQuad.material.opacity = shut; blinkQuad.visible = shut > 0; blinkQuad.material.color.set(host.dark > blinkT ? host.tint : 0x05070f);
}

// Everything in town that moves by itself, whether or not a game is on
function scenery(dt, game, n, fl) {
  const b = g.bell; b.cool -= dt; b.swing *= Math.exp(-dt * 0.8); b.rotation.x = Math.sin(g.time * 6) * 0.62 * b.swing; b.mat.uniforms.uHi.value = b.hover ? 0.5 : 0;
  const sm = g.snowman; sm.wob *= Math.exp(-dt * 2.2); sm.body.rotation.z = Math.sin(g.time * 13) * 0.12 * sm.wob; sm.mat.uniforms.uHi.value = sm.hover ? 0.28 : 0; sm.pieces.update(dt);
  g.star.rotation.y = g.time * 0.5;
  if (g.gate.update(dt, g.head, !!game)) host.pause(true); // walking into it in the middle of a game: a way to stop without any buttons
  g.flames.scale.y = 1; g.flames.material.uniforms.uGlow.value = fl * 1.25;

  // the fire in the cabin, and chimney smoke
  if (Math.random() < dt * 34) g.fx.add({ x: PLACES.fire[0] - 0.12 + rnd(-0.06, 0.06), y: 0.2, z: PLACES.fire[1] + rnd(-0.3, 0.3), vy: rnd(0.5, 1.1), g: 0.5, drag: 0.5, s: rnd(0.05, 0.12), life: rnd(0.3, 0.6), c: pick([0xffe07a, 0xffa42e, 0xff5a2e]), glow: true, floor: false });
  if (Math.random() < dt * 4.5) { const s = pick(g.world.smoke); g.fx.add({ x: s[0], y: s[1], z: s[2], vx: 0.18, vy: 0.55, g: 0, drag: 0.1, s: rnd(0.16, 0.3), life: rnd(2.4, 4), c: 0xdfe5f0, floor: false }); }
  if ((crackleAt -= dt) < 0) { crackleAt = 0.13; Sound.crackle(Math.hypot(g.head.x - PLACES.fire[0], g.head.z - PLACES.fire[1])); }

  // left alone, the village puts on its own show, like the screensaver
  if (!game && (autoAt -= dt) < 0) {
    autoAt = rnd(13, 22);
    const free = g.pals.filter((p) => !p.busy && ["shark", "cactus", "ember", "sticker", "choccy", "bucket", "robot", "popper", "wallop", "otis", "earl"].includes(p.id) && Math.hypot(p.x - g.head.x, p.z - g.head.z) > 1.4 && !(p.id === "ember" && g.menorahLit));
    if (free.length) { const p = pick(free); p.busy = true; p.run(p.act(p, g, "auto", false)); }
  }
  if (g.party > 0) { g.party -= dt; if ((fwAt -= dt) < 0) { fwAt = rnd(0.7, 1.5); firework(); } if (!game && Math.random() < dt * 1.6) { const p = pick(g.pals); if (!p.busy && !p.script) { p.busy = true; p.run((function* () { yield [0.4, (k) => { p.y = Math.sin(k * 3.1416) * 0.3; }]; p.y = 0; })()); } } g.banner.material.opacity = Math.max(0, Math.min(1, g.party / 3, (48 - g.party) / 2)); if (g.party <= 0) Sound.tune("wish"); } else g.banner.visible = false;
  g.world.update(g.time, g.head);
}

// If the headset can't keep up, quietly thin out the far scenery.
const slow = { n: 0, sum: 0, level: 0 };
function pace(gap) {
  if (!renderer.xr.isPresenting || gap > 0.5) { slow.n = slow.sum = 0; return; }
  slow.sum += gap;
  if (++slow.n < 150) return;
  const fps = slow.n / slow.sum, want = renderer.xr.getSession().frameRate || 72;
  slow.n = slow.sum = 0;
  if (fps < want * 0.86 && slow.level < 3) g.world.thin(++slow.level);
}

// Draw everything once behind the start card, hidden things too, so no enemy or
// effect has to load in the middle of a fight.
function warm() {
  const was = [];
  scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
  renderer.render(scene, camera);
  for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; }
}

/* ---------------------------------------------------------------- starting up */
const status = (t) => ($("status").textContent = t);
function begin(vr, greet) { g.vr = vr; Sound.unlock(); Sound.start({ x: PLACES.tree[0], y: 2.2, z: PLACES.tree[1] }, { x: PLACES.fire[0], y: 0.5, z: PLACES.fire[1] }, g.gate.mid()); if (!g.begun && greet) { g.begun = true; g.later(1.3, () => { g.corn.wave = 2; g.corn.say("Welcome to Gretchen's World!", 3.4); }); g.later(5.6, () => { if (!g.met.size) g.corn.say(g.vr ? "Point at anyone and pull the trigger to say hi." : "Click on anyone to say hi.", 4.6); }); g.later(15, () => { if (g.corn.busy) return; g.corn.show(g.gate.mid()); g.corn.say("Feeling brave? That gate has games in it.", 5); }); } }
async function enterVR(id) {
  begin(true, !id);
  try {
    const s = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking", "layers"] });
    Sound.inXR = true;
    if (s.updateTargetFrameRate && s.supportedFrameRates && Array.from(s.supportedFrameRates).includes(72)) s.updateTargetFrameRate(72).catch(() => {});
    showCard(false); flat = false;
    put(PLACES.spawn[0], PLACES.spawn[1]);
    await renderer.xr.setSession(s);
    if (id) setTimeout(() => renderer.xr.isPresenting && host.enter(id), 500); // once the headset knows where you stand
  } catch (e) { showCard(true); status("VR didn't start: " + (e && e.message ? e.message : e)); }
}
renderer.xr.addEventListener("sessionend", () => { Sound.inXR = false; g.vr = false; host.exit(); put(PLACES.spawn[0], PLACES.spawn[1]); resize(); showCard(true); });
function showCard(on) { $("card").hidden = !on; $("hud").hidden = on; if (on) flat = false; }
function onScreen(id) { begin(false, !id); showCard(false); flat = true; if (id) host.enter(id); }
// The town is the way in. #boxing or #survival on the address adds a short cut.
const asked = GAMES.find((q) => location.hash.includes(q.id)); let headset = false;
$("vr").addEventListener("click", () => (headset ? enterVR() : onScreen()));
$("fight").addEventListener("click", () => (headset ? enterVR(asked.id) : onScreen(asked.id)));
$("look").addEventListener("click", () => onScreen());
$("vr2").addEventListener("click", () => { host.exit(); enterVR(); });
$("resume").addEventListener("click", () => { host.pause(false); if (host.cur && host.cur.grabs) lock(); });
$("leave").addEventListener("click", () => host.leave("town"));
$("sound").addEventListener("click", () => { const on = Sound.toggle(); $("sound").textContent = on ? "Sound: on" : "Sound: off"; });

(async () => {
  try { await Promise.all([document.fonts.load("38px Monocraft"), document.fonts.load("700 76px 'Mountains of Christmas'")]); } catch { /* fall back to system fonts */ }
  await new Promise((r) => setTimeout(r, 30)); // let the card paint first
  build();
  host = new Host({ scene, renderer, g, rig, camera, hands, buzz, turn, hopTo, sticks, walk, look, keys, lock, track, put, leaveTown, backToTown });
  host.hall = new Hall(host.kit, host, GAMES);
  g.gate.enter = () => host.enter();
  g.together = makeTogether({ g, host, scene, village, rig, camera, hands, buzz, Sound, finale }); // for when there is somebody to play with
  let last = 0;
  if (!QA) renderer.setAnimationLoop((t) => { const gap = (t - last) / 1000; last = t; pace(gap); tick(Math.min(0.05, Math.max(0.001, gap))); renderer.render(scene, camera); });
  else setInterval(() => host.beat(), 0); // the tester moves the clock, but loading still needs a heartbeat
  warm();
  document.body.classList.add("ready");
  headset = navigator.xr ? await navigator.xr.isSessionSupported("immersive-vr").catch(() => false) : false;
  $("vr2").hidden = $("screen").hidden = !headset; $("vr").disabled = false;
  if (asked) { $("fight").hidden = $("fight").disabled = false; $("fight").textContent = `Straight to ${asked.name}`; }
  status(headset ? "Stand with some room around you. Hold a controller in each hand." : "To step inside in VR, open this page in the browser on your Meta Quest.");
  window.GW = { g, host, game: (id) => GAMES.find((q) => q.id === id).game, tick, renderer, scene, camera, rig, hands, look, THREE, Sound, finale, begin, setFlat: (v) => (flat = v), aim, hopTo, turn, render: () => renderer.render(scene, camera) };
})().catch((e) => { console.error(e); status("Something went wrong while building the village. Try reloading."); });
