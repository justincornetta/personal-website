// The other player, as you see them: a small figure in a bobble hat whose head
// and mittens go where theirs do. Their name is on the tag above, and nowhere
// else, because whatever else has a name here ends up in builder mode's notes.
import * as THREE from "three";
import { Vox, voxMat, jit } from "./voxel.js";
import * as M from "./models.js";
import { canvasPlane } from "./fx.js";

const COATS = [[0x2f8f8a, 0xf5c542], [0xb8437a, 0x5ad1ff], [0xe08a2e, 0x3a5fb0], [0x6a4fb8, 0x9dff7a]]; // coat, and hat
const SKIN = 0xf0c39a, INK = 0x1b1b22, WHITE = 0xf4f8ff, S = 0.031;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)), V = () => new THREE.Vector3();
const EYES = 6.5, NECK = 0.19; // how high the eyes are in the head, in cubes, and how far down the coat starts
const AT_REST = [[0.3, -0.68, 0.08], [-0.3, -0.68, 0.08]]; // where hands hang if they're only on a mouse

function head(hat) {
  const v = new Vox(12, 18, 12), H = jit(hat, 0.06), F = jit(SKIN, 0.02);
  v.ball(6, 6, 6, 5.4, 5.6, 5.2, F);
  for (const x of [3, 8]) v.box(x, 5, 10, x, 6, 11, INK);
  v.box(5, 4, 11, 6, 4, 11, 0xe2a37c).box(5, 2, 10, 6, 2, 10, 0x9a4238).box(2, 3, 10, 2, 4, 10, 0xf09a8a).box(9, 3, 10, 9, 4, 10, 0xf09a8a);
  for (let y = 9; y < 14; y++) v.cyl(6, 6, y, y, 5.9 - (y - 9) * 0.75, 5.9 - (y - 9) * 0.75, y < 10 ? WHITE : H);
  return v.ball(6, 15, 6, 2, 2, 2, WHITE);
}
function coat(color, hat) { // hangs from the neck
  const v = new Vox(14, 24, 10), C = jit(color, 0.05);
  for (let y = 0; y < 21; y++) { const w = 5.2 + (20 - y) * 0.07; v.box(Math.round(7 - w), y, 2, Math.round(6 + w), y, 7, C); }
  v.box(3, 21, 3, 10, 21, 6, C).box(2, 0, 1, 11, 1, 8, WHITE).box(6, 2, 8, 7, 20, 8, WHITE).box(2, 21, 2, 11, 23, 7, hat).box(8, 13, 8, 10, 21, 8, hat);
  for (const y of [6, 11, 16]) v.set(5, y, 8, INK);
  return v;
}

// g: the game. slot: which colours. name: what the tag says. extras: things of
// theirs to show as well, such as whatever they ride
export function makeFriend(g, scene, { slot, name, extras }) {
  const root = new THREE.Group(), mat = voxMat(), [c, h] = COATS[slot % COATS.length];
  const face = new THREE.Group(), hm = new THREE.Mesh(head(h).mesh({ s: S, oy: EYES }), mat); hm.rotation.y = Math.PI; hm.position.z = 0.09; face.add(hm);
  const torso = new THREE.Mesh(coat(c, h).mesh({ s: S, oy: 24 }), mat);
  const lv = new Vox(4, 16, 6); lv.box(0, 3, 0, 3, 15, 4, 0x3a4260).box(0, 0, 0, 3, 3, 5, 0x5a3517);
  const legGeo = lv.mesh({ s: S, oy: 16 }), legs = [-1, 1].map((s) => { const m = new THREE.Mesh(legGeo, mat); m.position.set(s * 0.09, 0, 0); return m; });
  const body = new THREE.Group(); body.add(torso, ...legs);
  const sv = new Vox(3, 3, 1); sv.box(0, 0, 0, 2, 2, 0, jit(c, 0.05));
  const sleeve = sv.mesh({ s: 1 / 3, oy: 1.5, oz: 0 }); sleeve.scale(1, 1, 3); // one long, so it can be stretched to fit
  const arms = [0, 1].map((i) => {
    const m = M.mitten(i === 0), mitt = new THREE.Mesh(m.v.mesh({ s: m.s, oy: 3.5 }), mat), arm = new THREE.Mesh(sleeve, mat), ball = new THREE.Mesh(g.ballGeo, mat);
    ball.visible = false; root.add(mitt, arm, ball);
    return { mitt, arm, ball, p: V(), q: new THREE.Quaternion(), to: V(), tq: new THREE.Quaternion(), on: false, up: i === 0 ? 1 : -1 };
  });
  root.add(face, body); root.visible = false; scene.add(root);
  const tag = canvasPlane(512, 112, 0.0011), T = tag.g;
  T.font = "44px Monocraft, monospace"; T.textAlign = "center"; T.textBaseline = "middle";
  const w = Math.min(500, T.measureText(name).width + 56);
  T.fillStyle = "#1a1a1a"; T.fillRect(256 - w / 2, 14, w, 84); T.fillStyle = "#fff"; T.fillRect(262 - w / 2, 20, w - 12, 72); T.fillStyle = "#1a1a1a"; T.fillText(name, 256, 58, 440);
  tag.tex.needsUpdate = true; tag.m.renderOrder = 19; tag.m.visible = false; scene.add(tag.m);
  // things of theirs, copied from your own
  const things = extras.map((o) => { const k = o.clone(); k.visible = false; scene.add(k); return { m: k, seen: 0, to: V(), tq: new THREE.Quaternion() }; });

  const at = V(), gaze = new THREE.Vector3(0, 0, -1), at2 = V(), q2 = new THREE.Quaternion(), fwd = V(), _mid = V(), _top = V(), side = V(), eul = new THREE.Euler();
  const to = { p: V(), q: new THREE.Quaternion(), feet: 0 };
  let fresh = true, yaw = 0, step = 0, wave = 0, swing = 0, feet = 0, tall = 1.6;

  const f = {
    id: "friend", h: 1.5, rad: 0.26, hover: false, flash: 0, shown: false, hidden: false, vr: false, rides: false,
    head: at, gaze, arms, get feet() { return feet; },
    mid: () => _mid.set(at.x, (at.y + feet) / 2, at.z), top: () => _top.set(at.x, at.y + 0.42, at.z),
    poke() {},
    // me: numbers as together.js sends them
    pose(m) {
      to.p.set(m[0], m[1], m[2]); to.q.set(m[3], m[4], m[5], m[6]).normalize(); to.feet = m[7]; f.vr = !!m[8]; f.rides = !!m[9];
      for (const i of [0, 1]) { const o = 10 + i * 9, a = arms[i]; a.on = !!m[o]; a.ball.visible = m[o + 1] === 1; if (a.on) { a.to.set(m[o + 2], m[o + 3], m[o + 4]); a.tq.set(m[o + 5], m[o + 6], m[o + 7], m[o + 8]).normalize(); } }
      if (at.distanceTo(to.p) > 1.8) fresh = true; // hopped somewhere
    },
    own(rows) { things.forEach((t, i) => { const r = rows.find((q) => q[0] === i); t.on = !!r; if (r) { t.to.set(r[1], r[2], r[3]); t.tq.set(r[4], r[5], r[6], r[7]).normalize(); } }); },
    wave() { wave = 1.6; }, swing() { swing = 0.45; },
    update(dt, eye, show) {
      f.shown = show;
      const k = fresh ? 1 : 1 - Math.exp(-dt * 16), x = at.x, z = at.z;
      at.lerp(to.p, k); face.quaternion.slerp(to.q, k); feet += (to.feet - feet) * k;
      face.position.copy(at); gaze.set(0, 0, -1).applyQuaternion(face.quaternion);
      const v = fresh ? 0 : Math.min(4, Math.hypot(at.x - x, at.z - z) / Math.max(dt, 0.001)), flat = Math.hypot(gaze.x, gaze.z);
      if (flat > 0.2) { const want = Math.atan2(gaze.x, gaze.z), off = wrapA(want - yaw); if (fresh) yaw = want; else if (Math.abs(off) > 0.5 || v > 0.3) yaw += off * Math.min(1, dt * 6); }
      // the coat and legs fill whatever is left between head and feet, so crouching looks like crouching
      tall = Math.max(0.35, at.y - NECK - feet);
      const long = 24 * S, squat = Math.min(1.15, tall / (long + 16 * S));
      body.position.set(at.x - Math.sin(yaw) * 0.09, at.y - NECK, at.z - Math.cos(yaw) * 0.09); body.rotation.y = yaw;
      torso.scale.y = squat; step += v * dt * 5.5;
      const going = f.rides ? 0 : Math.min(1, v / 0.8);
      legs.forEach((l, i) => { l.position.y = -long * squat + 0.02; l.scale.y = Math.max(0.2, (tall - long * squat) / (16 * S)); l.rotation.x = f.rides ? -1.2 : Math.sin(step + i * Math.PI) * 0.55 * going; });
      wave = Math.max(0, wave - dt); swing = Math.max(0, swing - dt);
      // comfort: nothing of theirs right in front of your eyes
      const near = Math.hypot(eye.x - at.x, eye.z - at.z) < 0.5 && Math.abs(eye.y - at.y) < 1.4;
      root.visible = show; face.visible = body.visible = !near;
      side.set(Math.cos(yaw), 0, -Math.sin(yaw)); fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
      arms.forEach((a, i) => {
        if (!a.on) {
          const [sx, sy, sz] = AT_REST[i], up = i === 1 ? (wave > 0 ? 1 : swing > 0 ? Math.sin((swing / 0.45) * Math.PI) : 0) : 0, sway = Math.sin(step + i * Math.PI) * 0.16 * going;
          a.to.copy(at).addScaledVector(side, sx * (1 + 0.5 * up) + (wave > 0 && i ? Math.sin(wave * 13) * 0.1 : 0)).addScaledVector(fwd, sz + sway + up * (swing > 0 ? 0.45 : 0.12)); a.to.y += sy * Math.min(1, squat + 0.1) + up * 0.72;
          a.tq.setFromEuler(eul.set(-1.2 + up * 2.2, yaw + Math.PI, 0, "YXZ"));
        }
        const j = fresh ? 1 : 1 - Math.exp(-dt * 20);
        a.p.lerp(a.to, j); a.q.slerp(a.tq, j);
        a.mitt.position.copy(a.p); a.mitt.quaternion.copy(a.q);
        a.ball.position.copy(at2.set(0, 0, -0.07).applyQuaternion(a.q).add(a.p));
        // a sleeve from shoulder to mitten
        at2.copy(at).addScaledVector(side, a.up * 0.19).addScaledVector(fwd, -0.09); at2.y -= NECK + 0.07;
        const far = at2.distanceTo(a.p), clear = eye.distanceTo(a.p) > 0.25;
        a.arm.position.copy(at2); a.arm.quaternion.copy(q2.setFromUnitVectors(_top.set(0, 0, 1), _mid.copy(a.p).sub(at2).normalize())); a.arm.scale.set(0.115, 0.115, Math.max(0.05, far - 0.04));
        a.mitt.visible = clear; a.arm.visible = clear && !near && far < 1.3;
      });
      f.flash = Math.max(0, f.flash - dt * 2.4); mat.uniforms.uHi.value += ((f.hover ? 0.4 : 0) + f.flash * 0.6 - mat.uniforms.uHi.value) * Math.min(1, dt * 14);
      tag.m.visible = show && !f.hidden;
      if (tag.m.visible) { const k = Math.max(1, Math.min(6, at.distanceTo(eye) / 1.8)); tag.m.position.set(at.x, at.y + 0.4 + 0.07 * k, at.z); tag.m.scale.setScalar(k); tag.m.lookAt(eye.x, tag.m.position.y, eye.z); }
      for (const t of things) { const was = t.m.visible; t.m.visible = show && !!t.on && !(near && !f.rides); if (t.on) { const j = was ? k : 1; t.m.position.lerp(t.to, j); t.m.quaternion.slerp(t.tq, j); } }
      fresh = false;
    },
    remove() {
      for (const o of [root, tag.m, ...things.map((t) => t.m)]) scene.remove(o);
      for (const m of [hm, torso, legs[0], arms[0].mitt, arms[1].mitt, arms[0].arm]) m.geometry.dispose();
      tag.m.geometry.dispose(); tag.m.material.dispose(); tag.tex.dispose(); mat.dispose();
    },
  };
  return f;
}
