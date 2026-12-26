// The theater around the film: loading, the headset, hands, the card with its Play button, the menu and the way back.
import * as THREE from "three";
import { U, clayMat, loadDetail } from "./clay.js";
import { clamp } from "./actor.js";
import { Film } from "./film.js";
import { PX, Dots, rnd } from "./fx.js";
import { Sound } from "./sound.js";
import { FILM } from "./scenes.js";
import { P, Clump, make, paint, plate, INK } from "./props.js";
import { Toys } from "./toys.js";
import { Subs } from "./subs.js";

const $ = (id) => document.getElementById(id), BASE = "/secretsanta-vr/", V3 = THREE.Vector3, UP = new V3(0, 1, 0), QA = location.hash.includes("qa");

/* ---------------------------------------------------------------- picture */
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: QA });
renderer.setClearColor(0x0a1230); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType("local-floor"); renderer.xr.setFoveation(0.6);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.05, 80), rig = new THREE.Group(); rig.add(camera); scene.add(rig); camera.position.y = 1.6;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 1, depthTest: false, depthWrite: false })); quad.position.z = -0.4; quad.renderOrder = 1000; quad.frustumCulled = false; camera.add(quad);
const film = new Film({ scene, renderer, camera, rig, quad }); film.defs = FILM;
// lean: the start page turns the camera a little, so the card stays clear of the words
const look = { yaw: 0, pitch: -0.06, vy: 0, vp: 0 }; const lean = { y: innerWidth > innerHeight * 1.05 ? 0.3 : 0, p: innerWidth > innerHeight * 1.05 ? 0.02 : -0.3 }; let state = "start", menu = null, inVR = false;
film.onMark = () => { const card = film.def?.id === "card"; look.yaw = 0; look.pitch = card ? -0.09 : -0.1; if (card) rig.position.z += camera.aspect > 1 ? 0.55 : 0.9; };
function resize() { if (renderer.xr.isPresenting) return; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w > h ? 68 : 86; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

/* ---------------------------------------------------------------- fetching scenes, a couple ahead of the film */
const voices = (d) => [].concat(d.lines ?? d.id), tunes = (d) => [d.music, ...(d.tunes || [])].filter(Boolean), got = new Map();
function fetchScene(i) {
  const d = FILM[i]; if (!d) return null; if (got.has(i)) return got.get(i);
  const p = Promise.all([film.loadSet(d.set), film.loadCast(d.cast || []), d.art ? film.book.art(d.art) : null, ...(d.id === "card" ? [] : voices(d).map((v) => Sound.load("v-" + v, `${BASE}voice/${v}.mp3`))), ...tunes(d).map((m) => Sound.load(m, `${BASE}music/${m}.mp3`).catch(() => {}))]).then(() => { d.ok = true; });
  p.catch(() => { setTimeout(() => got.delete(i), 1200); }); got.set(i, p); return p; // a dropped connection: try again in a moment
}
film.ready = (i) => { const d = FILM[i]; if (!d.ok) fetchScene(i); return !!d.ok; };
film.onScene = async (i) => { // keep the next scenes warm and let go of sound that has been played
  const keep = new Set(["sfx", "amb", "cover", "wewish", "title"]); for (const k of [i, i + 1, i + 2]) if (FILM[k]) { for (const v of voices(FILM[k])) keep.add("v-" + v); for (const m of tunes(FILM[k])) keep.add(m); }
  for (const n of Object.keys(Sound.buf)) if (!keep.has(n)) { delete Sound.buf[n]; for (const [k, d] of FILM.entries()) if (voices(d).some((v) => "v-" + v === n) || tunes(d).includes(n)) { d.ok = false; got.delete(k); } }
  for (const k of [i, i + 1, i + 2]) { try { await fetchScene(k); } catch { /* asked for again when it is needed */ } }
};

/* ---------------------------------------------------------------- hands in mittens */
const beamGeo = new Clump().cyl(0.0022, 1, { c: "#ffe9b0", at: [0, 0.5, 0], glow: 0.35, seg: 6 }).done(), dotGeo = new Clump().ball(0.012, { c: "#ffd873", glow: 0.35, seg: 8 }).done(); beamGeo.userData.keep = dotGeo.userData.keep = true;
const buzz = (h, k, ms) => { const a = h?.src?.gamepad?.hapticActuators?.[0]; a?.pulse?.(k, ms)?.catch?.(() => {}); };
const hands = [0, 1].map((i) => {
  const h = { i, ray: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i), joints: renderer.xr.getHand(i), src: null, o: new V3(), d: new V3(), p: new V3(), was: {}, stick: 0, near: false }; rig.add(h.ray, h.grip, h.joints);
  h.mitt = new THREE.Group(); h.mitt.visible = false; scene.add(h.mitt); h.beam = new THREE.Mesh(beamGeo, clayMat({ bump: 0 })); h.beam.visible = false; h.beam.renderOrder = 60; scene.add(h.beam); h.dot = new THREE.Mesh(dotGeo, clayMat({ bump: 0 })); h.dot.visible = false; h.dot.renderOrder = 60; scene.add(h.dot);
  h.ray.addEventListener("connected", (e) => { h.src = e.data; h.mitt.clear(); const m = P.mitt(e.data.handedness === "left" ? -1 : 1); m.traverse((o) => { o.layers?.enable(1); o.renderOrder = 60; }); m.scale.setScalar(0.92); h.mitt.add(m); h.m = m; });
  h.ray.addEventListener("disconnected", () => { h.src = null; h.mitt.visible = h.beam.visible = h.dot.visible = false; });
  // a press on nothing in particular makes a snowball. With bare hands that is the right one; holding the left pinch opens the menu
  h.ray.addEventListener("selectstart", () => { h.down = performance.now(); h.sq = 1; if (!press(h) && !(h.src?.hand && h.src.handedness === "left")) snow(h); }); h.ray.addEventListener("selectend", () => { h.down = 0; toys.letgo(h); });
  h.ray.addEventListener("squeezestart", () => { h.sq = 1; snow(h); }); h.ray.addEventListener("squeezeend", () => toys.letgo(h)); return h;
});
const _q = new THREE.Quaternion(), _a = new V3(), _b = new V3(), _m = new THREE.Matrix4(), X = new V3(), Y = new V3(), Z = new V3();
/** mittens follow the controllers, or the real hands when they are tracked */
function pose(h) {
  const g = h.src.handedness === "left" ? -1 : 1, j = h.src.hand ? h.joints.joints : null, wr = j?.["wrist"], mid = j?.["middle-finger-phalanx-proximal"];
  if (h.src.hand) { if (!wr?.visible || !mid) { h.mitt.visible = false; return; } wr.getWorldPosition(_a); mid.getWorldPosition(_b); wr.getWorldQuaternion(_q); X.set(-g * -1, 0, 0); X.set(g > 0 ? -1 : 1, 0, 0).multiplyScalar(g).applyQuaternion(_q); Y.set(0, 0, -1).applyQuaternion(_q); h.mitt.position.lerpVectors(_a, _b, 0.55); }
  else { h.grip.getWorldPosition(h.mitt.position); h.grip.getWorldQuaternion(_q); X.set(0, 0, -g).applyQuaternion(_q); Y.set(0, -0.8, -0.6).applyQuaternion(_q); X.addScaledVector(Y, -X.dot(Y)).normalize(); }
  Z.crossVectors(X, Y); h.mitt.quaternion.setFromRotationMatrix(_m.makeBasis(X, Y, Z)); h.mitt.visible = true; h.sq = (h.sq || 0) * 0.86; h.mitt.scale.setScalar(1 - 0.16 * h.sq); h.p.copy(h.mitt.position).addScaledVector(Y, 0.08);
}
const sparks = []; // little stars where something was touched
const starDots = new Dots(90, (i, t, o) => { const s = sparks[i]; if (!s) { o.a = 0; return; } const u = (t - s.t) / s.l; if (u < 0 || u > 1) { o.a = 0; return; } o.x = s.x + s.vx * u; o.y = s.y + s.vy * u - 0.25 * u * u; o.z = s.z + s.vz * u; o.s = 0.028 * (1 - u * 0.5); o.r = 1; o.g = 0.84; o.b = 0.45; o.a = 1 - u; }, { add: true }); scene.add(starDots.m); let sk = 0;
function sparkle(p, n = 12) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.random() * 6.28; sparks[sk++ % 90] = { t: clock, l: 0.4 + Math.random() * 0.4, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * 0.25, vy: Math.sin(b) * 0.25 + 0.1, vz: Math.sin(a) * 0.25 }; } }

/* ---------------------------------------------------------------- what a hand, a mouse or a finger is pointing at */
const miss = (o, d, c) => { const k = Math.max(0, _a.copy(c).sub(o).dot(d)); return [_b.copy(o).addScaledVector(d, k).distanceTo(c), k]; };
function pick(o, d, p) {
  if (menu) return menu.pick(o, d);
  const S = film.shot; if (!S) return null; let best = null; const put = (c, r, reach, kind, extra) => { const [m, k] = miss(o, d, c), touch = p && p.distanceTo(c) < r + reach; if (m > r && !touch) return; const s = touch ? -1 : k; if (!best || s < best.s) best = { s, k: touch ? 0 : Math.max(0.05, k - r * 0.6), at: c.clone(), touch, kind, ...extra }; };
  if (state === "card") { for (const q of S.hot) put(q.at(), 0.2, 0.02, "play"); return best || (S.bot && (put(S.bot.head, 0.26, 0, "poke", { a: S.bot }), best)); }
  const H = film.held; if (H?.at) { put(new V3(...H.at()), H.r || 0.25, 0.02, "hold"); if (best) return best; }
  if (state === "film" && toys.target) { put(toys.target, 0.13, 0.04, "bell"); if (best) return best; }
  if (state === "film") for (const a of S.actors) if (a.root.visible && a.head) { const z = a.root.scale.x; put(a.head, 0.19 * z, -0.04, "poke", { a }); }
  return best;
}
function press(h) {
  if (!Sound.ctx) Sound.start(); const t = pick(h.o, h.d, h.src ? h.p : null);
  if (menu) { if (t) { buzz(h, 0.5, 40); menu.go(t); } return true; }
  if (state === "card") { if (t?.kind === "poke") { poke(t, h); return true; } if (t || near(h)) { play(h); return true; } return false; }
  if (t?.kind === "bell") { toys.ringIt(h); return true; }
  if (film.held) { buzz(h, 0.8, 70); sparkle(new V3(...(film.held.at?.() || [0, 1, -0.5])), 26); film.release(); return true; }
  if (t?.kind === "poke") { poke(t, h); return true; } return false;
}
const snow = (h) => { if (!menu && (state === "film" || state === "card")) toys.grab(h); };
const near = (h) => miss(h.o, h.d, new V3(0, 1.2, -2.2))[0] < 0.95; // anywhere on the card counts as pressing Play
function poke(t, h) { if ((t.a.busy || 0) > clock) return; t.a.busy = clock + 0.7; t.a.poke(); if (h) { sparkle(t.at, 10); buzz(h, 0.4, 40); } Sound.play(t.a.k && t.a.b.jaw && t.a.b.earL ? "woof" : t.a.b.legL && t.a.b.neck ? "hmp" : "squeak", t.a, 0.7, { rate: 0.9 + Math.random() * 0.3 }); }

const toys = new Toys({ scene, film, buzz, sparkle, poke: (a, at) => { poke({ a, at }); for (const h of hands) buzz(h, 0.3, 40); } });

const subs = new Subs(scene, camera);

/* ---------------------------------------------------------------- the board with choices */
const W = 1600, H = 1000, chapters = FILM.slice(1), names = { s1: "The plan", s2: "Gift experts", s3: "No tea", s4: "No soup", s5: "So sad", s6: "Ding!", s7: "December 23", s8: "Bargains", s9: "Too late", s10a: "Stowaway", s10b: "Lasers", s11: "The decoy", s12: "So much tape", s13: "Christmas Eve", bow: "Curtain call" };
const rects = [["Keep watching", "resume", "#1f4d3a"], ["Next scene", "next", "#b23a3a"], ["Start over", "over", "#b23a3a"], ["Subtitles", "subs", "#2c5d74"], ["Leave", "leave", "#5a5048"]].map(([t, act, c], i) => ({ t, act, c, x: 70, y: 172 + i * 146, w: 430, h: 122 }));
chapters.forEach((d, i) => rects.push({ act: "scene", i: i + 1, t: names[d.id], d, x: 570 + (i % 4) * 246, y: 150 + ((i / 4) | 0) * 206, w: 228, h: 188 }));
const board = (() => {
  const g = new THREE.Group(), w = 1.10, h = (w * H) / W; g.visible = false; scene.add(g); let tex = null, pic = null;
  // always drawn over the scene, so nobody can stand in front of it; hands and their rays come after it. It needs clay of its own, because everything else shares one
  const top = (o, n) => { o.traverse((m) => { m.renderOrder = n; if (!m.material) return; if (!m.material.defines.MAP) m.material = clayMat(); m.material.depthFunc = THREE.AlwaysDepth; m.material.uniforms.uShadow = { value: 0 }; }); g.add(o); return o; }; top(make((c) => c.box(w + 0.045, h + 0.045, 0.03, { c: "#7a4a28", at: [0, 0, -0.02], e: 0.012 })), 20);
  const ring = (q) => { const a = (q.w / W) * w + 0.012, b = (q.h / H) * h + 0.012, o = top(make((c) => { for (const k of [-1, 1]) c.box(a + 0.010, 0.010, 0.006, { c: "#f2b01e", at: [0, (k * b) / 2, 0.004], glow: 0.35, e: 0.002 }).box(0.010, b + 0.010, 0.006, { c: "#f2b01e", at: [(k * a) / 2, 0, 0.004], glow: 0.35, e: 0.002 }); }), 22); o.visible = false; return o; }, rings = { scene: ring(rects.find((q) => q.act === "scene")), other: ring(rects[0]) };
  const rr = (x, q, r) => { x.beginPath(); x.roundRect(q.x, q.y, q.w, q.h, r); };
  const draw = () => paint(W, H, (x) => {
    x.fillStyle = "#fbf6ec"; x.fillRect(0, 0, W, H); x.strokeStyle = "#d9b45c"; x.lineWidth = 5; x.strokeRect(24, 24, W - 48, H - 48); x.fillStyle = INK; x.font = "700 92px Fraunces, serif"; x.textAlign = "left"; x.fillText("Paused", 70, 122); x.textAlign = "center"; x.font = "600 34px Fredoka, sans-serif"; x.fillStyle = "#6b5f52"; x.fillText("Or jump to a scene", 1052, 98); if (film.bells.n) { x.fillStyle = "#a8741a"; x.font = "600 40px Fredoka, sans-serif"; x.fillText(`Golden bells: ${film.bells.n} of ${film.bells.of}`, 285, 950); }
    for (const q of rects) if (q.act !== "scene") { x.fillStyle = q.c; rr(x, q, 40); x.fill(); x.fillStyle = "#fff"; x.font = "600 54px Fredoka, sans-serif"; x.fillText(q.act === "leave" && !inVR ? "Back to start" : q.act === "subs" ? `Subtitles: ${subs.on ? "on" : "off"}` : q.t, q.x + q.w / 2, q.y + q.h / 2 + 3); } else { const im = film.book.cache[q.d.art]; x.save(); x.beginPath(); x.roundRect(q.x, q.y, q.w, 146, 14); x.fillStyle = "#cdbf9f"; x.fill(); x.clip(); if (im) x.drawImage(im, q.x, q.y - 3, q.w, 152); x.restore(); if (film.i === q.i) { x.strokeStyle = "#b23a3a"; x.lineWidth = 8; rr(x, { x: q.x, y: q.y, w: q.w, h: 146 }, 14); x.stroke(); } x.fillStyle = INK; x.font = "500 26px Fredoka, sans-serif"; x.fillText(q.t, q.x + q.w / 2, q.y + 168); }
  });
  const redraw = () => { tex?.dispose(); tex = draw(); if (!pic) { pic = top(plate(tex, w, h, { glow: 0.5 }), 21); } else pic.material.uniforms.uMap.value = tex; pic.material.uniforms.uGlow.value = 0.25; };
  const n = new V3(), inv = new THREE.Matrix4(), o2 = new V3(), d2 = new V3();
  return {
    g, redraw, async open() { redraw(); const hd = film.head, yaw = Math.atan2(-dir.x, -dir.z), far = inVR ? 1.04 : Math.max(1.04, 0.6 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)); g.position.set(hd.x - Math.sin(yaw) * far, hd.y - 0.05, hd.z - Math.cos(yaw) * far); g.rotation.set(0, yaw, 0); g.visible = true; g.updateMatrixWorld(true); this.hot = null; await Promise.all(chapters.map((d) => film.book.art(d.art).catch(() => {}))); if (g.visible) redraw(); },
    pick(o, d) { inv.copy(g.matrixWorld).invert(); o2.copy(o).applyMatrix4(inv); d2.copy(d).transformDirection(inv); if (d2.z > -1e-3) return null; const k = (0.006 - o2.z) / d2.z; if (k < 0) return null; n.copy(o2).addScaledVector(d2, k); const x = (n.x / w + 0.5) * W, y = (0.5 - n.y / h) * H, q = rects.find((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h); return q ? { q, k, at: n.clone().applyMatrix4(g.matrixWorld), kind: "menu" } : Math.abs(n.x) < w / 2 && Math.abs(n.y) < h / 2 ? { k, at: n.clone().applyMatrix4(g.matrixWorld), kind: "menu" } : null; },
    hover(q) { rings.scene.visible = q?.act === "scene"; rings.other.visible = !!q && q.act !== "scene"; if (q) (q.act === "scene" ? rings.scene : rings.other).position.set(((q.x + q.w / 2) / W - 0.5) * w, (0.5 - (q.y + q.h / 2) / H) * h, 0); },
    go(t) { if (!t.q) return; const a = t.q.act; if (a === "subs") { subs.flip(); redraw(); return; } close(); if (a === "next") skip(1); else if (a === "over") toCard(false); else if (a === "scene") { state = "film"; film.go(t.q.i); } else if (a === "leave") leave(); },
  };
})();
function open() { if (menu || state === "start" || state === "open") return; menu = board; board.open(); Sound.pause(true); hud(); }
function close() { if (!menu) return; menu = null; board.g.visible = false; Sound.pause(false); hud(); }
function toggle() { if (menu) close(); else open(); }
function skip(n) { if (state !== "film" || film.mode === "turn") return; const i = film.i + n; if (i < 1) return toCard(false); film.go(i); }

/* ---------------------------------------------------------------- the card, and pressing Play */
let opened = 0, opening; // seconds since Play, and the same moment on the audio clock
const COVER = [[0.45, 0.06, 1.10], [5.55, 1.42, 1.95], [7.60, 3.42, 2.29]]; // "For Ashley." "A Secret Santa story." "How Cornbot saved Christmas."
film.thump = (k, ms) => { for (const h of hands) buzz(h, k, ms); };
function toCard(again) { state = "card"; film.front = false; film.again = again; film.quad.material.color.set(0); film.roll(0); film.shot.dur = 1e9; Sound.tune("wewish", { vol: 0.95, fade: 1 }); hud(); }
function play(h) { if (state !== "card") return; state = "open"; opened = 0; film.shot.open = 0; const b = film.shot.button.getWorldPosition(new V3()); sparkle(b, 40); buzz(h, 1, 120); Sound.play("boing", b, 0.6); Sound.play("shimmer", null, 0.7); Sound.tune("title", { vol: 0.85, fade: 0.1 }); const c0 = (opening = Sound.ctx?.currentTime); if (c0 !== undefined) for (const [at, off, dur] of COVER) Sound.shot(Sound.buf.cover, { at: c0 + at, off, dur, bus: Sound.voice, vol: 1.15 }); fetchScene(1); hud(); }
film.onEnd = () => { if (state === "film") toCard(true); };
function leave() { if (renderer.xr.isPresenting) renderer.xr.getSession().end(); else front(); }
function front() { state = "start"; film.front = true; film.again = false; if (film.def?.id !== "card") { film.roll(0); film.shot.dur = 1e9; } Sound.tune(null, { fade: 0.5 }); Sound.hush(); $("start").hidden = false; hud(); }

/* ---------------------------------------------------------------- every frame */
let clock = 0, last = 0, talk = null, heldHint = 0; const dir = new V3(0, 0, -1), mouse = { h: { o: new V3(), d: new V3() }, x: 0, y: 0, on: false };
const arrow = make((c) => { c.box(0.035, 0.09, 0.03, { c: "#e9b949", at: [0, 0.085, 0], gloss: 0.6, glow: 0.05 }); const s = new THREE.Shape(); s.moveTo(-0.055, 0.045); s.lineTo(0.055, 0.045); s.lineTo(0, -0.02); s.closePath(); c.flat(s, 0.03, { c: "#e9b949", at: [0, 0, -0.015], gloss: 0.6, glow: 0.05, bev: 0.006 }); }); arrow.visible = false; scene.add(arrow);
function touches(dt) {
  for (const h of hands) {
    if (!h.src || !renderer.xr.isPresenting) { h.beam.visible = h.dot.visible = false; continue; }
    h.ray.getWorldPosition(h.o); h.ray.getWorldQuaternion(_q); h.d.set(0, 0, -1).applyQuaternion(_q); pose(h); toys.track(h);
    const t = pick(h.o, h.d, h.p), show = (!!menu || state === "card" || !!film.held || t?.kind === "bell") && !h.ball; h.dot.visible = !!t && !t.touch; if (h.dot.visible) h.dot.position.copy(h.o).addScaledVector(h.d, t.k); h.beam.visible = show && h.src.targetRayMode !== "gaze"; if (h.beam.visible) { const L = t ? Math.max(0.05, t.k - 0.02) : 1.6; h.beam.position.copy(h.o).addScaledVector(h.d, 0.06); h.beam.quaternion.setFromUnitVectors(UP, h.d); h.beam.scale.set(1, Math.max(0.02, L - 0.06), 1); }
    h.t = t; if (t && t.kind !== h.kind && (t.kind === "play" || t.q)) buzz(h, 0.15, 12); h.kind = t?.kind;
    if (t?.touch && !h.near && (t.kind === "play" || t.kind === "hold" || t.kind === "poke" || t.kind === "bell")) { h.near = true; h.sq = 1; press(h); } else if (!t?.touch) h.near = false; // reaching out and touching works too
    const gp = h.src.gamepad; if (gp && !h.src.hand) {
      const b = (n) => { const on = !!gp.buttons[n]?.pressed, hit = on && !h.was[n]; h.was[n] = on; return hit; };
      if (b(4)) { if (menu) close(); else if (state === "card") play(h); else if (film.held) press(h); else open(); } if (b(5)) toggle();
      const x = gp.axes[2] ?? 0; h.stick = Math.abs(x) > 0.85 && !menu ? h.stick + dt : x && Math.abs(x) > 0.4 ? h.stick : 0; if (h.stick > 0.45 && h.stick < 90) { h.stick = 99; buzz(h, 0.5, 50); skip(Math.sign(x)); }
    } else if (h.src.hand && h.down && !h.ball && !menu && state === "film" && !film.held && performance.now() - h.down > 1100) { h.down = 0; open(); } // a long pinch with nothing in it opens the menu
  }
  const F = mouse.on ? pick(mouse.h.o, mouse.h.d, null) : null; $("view").style.cursor = F && (F.kind !== "menu" || F.q) ? "pointer" : ""; const hot = hands.map((h) => (h.src && renderer.xr.isPresenting ? h.t : null)).find((t) => t?.q) || (F?.q ? F : null);
  if (menu) board.hover(hot?.q); const S = film.shot; if (state === "card") for (const q of S.hot) q.hover?.(!!(hands.some((h) => h.src && h.t?.kind === "play") || F?.kind === "play"));
}
/** if the headset can't keep up, give up a little quality at a time, the least visible things first. One long hitch doesn't count, a run of late frames does */
const slow = { n: 0, late: 0, level: 0, zoom: 1 }, GIVE = [() => { film.lite = 1; renderer.xr.setFoveation(1); }, () => (slow.zoom = 0.86), () => (U.uFine.value = 0), () => (slow.zoom = 0.74), () => { film.lite = 2; film.shadow.on = false; U.uShadow.value = 0; }];
function pace(gap) {
  if (!renderer.xr.isPresenting || gap > 0.4 || film.dark > 0.5 || film.mode === "turn") { slow.n = slow.late = 0; return; }
  slow.late += gap > 1.45 / (renderer.xr.getSession()?.frameRate || 72) ? 1 : 0; if (++slow.n < 150) return; if (slow.late > 40) GIVE[slow.level++]?.(); slow.n = slow.late = 0;
}
/** ask the headset for a slightly smaller picture; it stretches it back to full size */
function shrink(xf) { if (slow.zoom < 1 && xf) try { for (const v of xf.getViewerPose(renderer.xr.getReferenceSpace())?.views || []) v.requestViewportScale?.(slow.zoom); } catch { slow.zoom = 1; } }
const thumps = { quake: [0.8, 500], blast: [1, 260], thunder: [0.7, 420], crash: [0.7, 160], smash: [1, 260], launch: [0.8, 260], treehit: [0.8, 220], bodythud: [0.6, 140], thud: [0.3, 60], jet: [0.4, 900], dun: [0.5, 120], alarm: [0.25, 90], popper: [0.5, 80], stamp: [0.5, 70], pop: [0.12, 20] };
function tick(dt) {
  clock += dt; if (!renderer.xr.isPresenting) { look.yaw += look.vy * dt; look.pitch = clamp(look.pitch + look.vp * dt, -1.1, 0.9); look.vy *= 0.9; look.vp *= 0.9; camera.position.set(0, 1.6, 0); const wide = camera.aspect > 1.05, k = 1 - Math.exp(-dt * 2.2); lean.y += ((state === "start" ? (wide ? 0.3 : 0) : 0) - lean.y) * k; lean.p += ((state === "start" ? (wide ? 0.02 : -0.3) : 0) - lean.p) * k; camera.rotation.set(look.pitch + lean.p, look.yaw + lean.y, 0, "YXZ"); PX.value = renderer.domElement.height / 2; } else { const c = renderer.xr.getCamera().cameras[0]; if (c?.viewport?.w) PX.value = c.viewport.w / 2; }
  rig.updateMatrixWorld(true); camera.getWorldPosition(film.head); camera.getWorldDirection(dir); if (mouse.on) aimMouse();
  if (state === "open") { opened += dt; if (opening !== undefined && Sound.ctx.state === "running") { const e = Sound.ctx.currentTime - opening - opened; opened += Math.abs(e) > 0.2 ? e : e * 0.06; } film.shot.open = opened; if (opened > film.shot.openFor) { film.goal = 1; film.fadeK = 1.7; if (film.dark >= 0.999) { state = "film"; if (FILM[1].ok) film.roll(1); else film.turn(1); hud(); } } }
  if (menu) { film.T += dt; U.uTime.value = film.T % 3600; film.shot?.update(film.t, film.head, film.T); } else { const t0 = film.t, S0 = film.shot; film.step(dt); if (renderer.xr.isPresenting && film.shot === S0 && S0 && film.mode === "play") for (const e of S0.snd) if (e.t > t0 && e.t <= film.t && thumps[e.name]) for (const h of hands) buzz(h, thumps[e.name][0] * Math.min(1, e.vol), thumps[e.name][1]); }
  const line = state === "open" ? COVER.find(([at, , dur]) => at > 2 && opened > at - 0.12 && opened < at + dur + 0.12) : film.mode === "play" ? film.shot?.L.find((l) => film.t > l.at - 0.16 && film.t < l.at + l.dur + 0.12) : null; if (line !== talk) { talk = line; if (line) Sound.duckTo(line.mus ?? 0.25, line.fx ?? 0.85, 0.12); else Sound.duckTo(1, 1, 0.4); }
  const held = !menu && film.held; if (held?.at) { const p = held.at(); heldHint += dt; arrow.visible = true; arrow.position.set(p[0], p[1] + 0.34 + 0.03 * Math.sin(clock * 5), p[2]); arrow.rotation.y = clock * 1.6; arrow.scale.setScalar(Math.min(1, heldHint * 3)); } else { heldHint = 0; arrow.visible = false; }
  subs.tick(dt, film.shot, film.t, state === "film" && film.mode === "play" && !menu && film.dark < 0.5);
  touches(dt); toys.update(dt, clock, hands, !!menu || state === "start"); starDots.update(clock); Sound.tick(camera);
}
/** the headset's own menu is open, or the page is out of sight: the film waits, like its sound */
const away = () => { const s = renderer.xr.isPresenting && renderer.xr.getSession(); return s ? s.visibilityState !== "visible" : document.hidden; };
function frame(t, xf) { const gap = (t - last) / 1000; last = t; pace(gap); shrink(xf); if (!away()) tick(Math.min(0.1, Math.max(0.001, gap))); else for (const h of hands) h.mitt.visible = h.beam.visible = h.dot.visible = false; film.draw(); }

/* ---------------------------------------------------------------- mouse, finger and keys */
const aimMouse = () => { mouse.h.o.copy(film.head); mouse.h.d.set((mouse.x / innerWidth) * 2 - 1, 1 - (mouse.y / innerHeight) * 2, 0.5).unproject(camera).sub(mouse.h.o).normalize(); };
{ const v = $("view"); let drag = null; v.addEventListener("pointerdown", (e) => { v.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, m: 0 }; look.vy = look.vp = 0; mouse.x = e.clientX; mouse.y = e.clientY; });
  v.addEventListener("pointermove", (e) => { mouse.on = e.pointerType === "mouse" && state !== "start"; mouse.x = e.clientX; mouse.y = e.clientY; if (!drag || state === "start") return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, k = 0.0034; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; if (menu) return; look.yaw += dx * k; look.pitch = clamp(look.pitch + dy * k, -1.1, 0.9); look.vy = dx * k * 12; look.vp = dy * k * 12; });
  v.addEventListener("pointerup", () => { if (drag && drag.m < 9 && state !== "start") { aimMouse(); if (!press(mouse.h) && !menu) toys.toss(mouse.h.o, mouse.h.d); } drag = null; }); v.addEventListener("pointercancel", () => { drag = null; }); v.addEventListener("pointerleave", () => { mouse.on = false; });
  addEventListener("keydown", (e) => { if (state === "start" || e.repeat) return; const k = e.key; if (k === " " || k === "Enter") { if (e.target.tagName === "BUTTON") return; e.preventDefault(); if (state === "card") play(); else if (menu) close(); else if (film.held) film.release(); else open(); } else if (k === "Escape" || k === "m") toggle(); else if (k === "c") { subs.flip(); if (menu) board.redraw(); } else if (k === "ArrowRight") skip(1); else if (k === "ArrowLeft") skip(-1); }); }
function hud() { const on = state !== "start" && !inVR, touch = matchMedia("(pointer: coarse)").matches; $("hud").hidden = !on; $("menu").textContent = menu ? "Keep watching" : "Pause"; $("menu").hidden = $("next").hidden = state !== "film"; $("next").hidden ||= !!menu; $("hint").style.opacity = state === "card" ? 1 : 0; $("hint").hidden = state === "film"; $("hint").textContent = `${touch && innerWidth < innerHeight ? "Turn your phone sideways to see more." : "Drag to look around."} ${touch ? "Tap" : "Click"} the golden button to start.`; $("full").hidden = !document.documentElement.requestFullscreen; }
addEventListener("resize", hud);
$("menu").addEventListener("click", toggle); $("next").addEventListener("click", () => skip(1)); $("full").addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})));
/** a phone or laptop would go dark halfway through the film */
const awake = () => { if (!document.hidden) navigator.wakeLock?.request("screen").catch(() => {}); };
document.addEventListener("visibilitychange", () => { if (inVR || state === "start") return; awake(); if (!menu) Sound.pause(document.hidden); });

/* ---------------------------------------------------------------- starting up */
const say = (t) => { $("status").textContent = t; };
async function enter() {
  Sound.start(); say("Putting you in the snow...");
  try {
    const s = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking", "layers"] });
    inVR = true; s.addEventListener("end", () => { inVR = false; if (menu) close(); Sound.pause(false); resize(); front(); say(""); }); s.addEventListener("visibilitychange", () => { if (!menu) Sound.pause(s.visibilityState !== "visible"); });
    if (s.updateTargetFrameRate && s.supportedFrameRates && Array.from(s.supportedFrameRates).includes(72)) s.updateTargetFrameRate(72).catch(() => {});
    $("start").hidden = true; quad.material.opacity = 1; film.dark = 1; await renderer.xr.setSession(s); setTimeout(() => toCard(false), 350); // once the headset knows where you stand
    renderer.xr.getReferenceSpace()?.addEventListener("reset", () => setTimeout(() => film.mark(film.mode === "turn" ? undefined : film.def?.you), 80)); // a long press on the Meta button: put the stage in front of you again
  } catch (e) { inVR = false; $("start").hidden = false; say("VR didn't start: " + (e?.message || e)); }
}
function screen() { Sound.start(); awake(); $("start").hidden = true; toCard(false); }
$("go").addEventListener("click", () => ($("go").dataset.vr ? enter() : screen())); $("flat").addEventListener("click", screen);
/** compile every look and upload the first scene while the start page is up, so nothing stutters later */
function warm() {
  const g = new THREE.Group(), t = paint(4, 4, (x) => { x.fillStyle = "#fff"; x.fillRect(0, 0, 4, 4); }), geo = new Clump().ball(0.01, { c: "#fff" }).done(); for (const o of [{ map: t }, { map: t, clear: true }, { map: t, side: THREE.DoubleSide }, { side: THREE.DoubleSide }, { inst: true }, { clear: true }]) { const m = o.inst ? new THREE.InstancedMesh(geo.clone(), clayMat(o), 1) : new THREE.Mesh(geo, clayMat(o)); if (o.inst) m.geometry.setAttribute("icol", new THREE.InstancedBufferAttribute(new Float32Array(3), 3)); m.frustumCulled = false; g.add(m); }
  g.position.set(0, 0, -3); scene.add(g); film.draw(); g.removeFromParent();
}
(async () => {
  let done = 0; const step = (p, n) => p.then((v) => { done += n; $("bar").firstElementChild.style.width = done + "%"; return v; }), json = (u) => fetch(BASE + u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  try {
    await Promise.all([step(Promise.all(["700 40px Fraunces", "400 40px Fraunces", "italic 400 40px Fraunces", "600 40px Fredoka", "40px 'Patrick Hand'"].map((f) => document.fonts.load(f))).catch(() => {}), 10), step(loadDetail(BASE + "tex/detail.png"), 15), step(film.loadSet("hill"), 30), step(film.loadCast(["cornbot"]), 15), step(json("voice/lines.json").then((l) => { film.lines = l; }), 5), step(json("sfx/sfx.json").then((j) => { Sound.sfx = j?.sfx || {}; Sound.beds = j?.amb || {}; }), 5), step(json("music/loops.json").then((j) => { Sound.loops = j || {}; }), 5), step(new Promise((r) => { film.ash = new Image(); film.ash.onload = film.ash.onerror = r; film.ash.src = "/secretsanta/art/page-01.jpg"; }), 5)]);
    const soft = (n, u) => Sound.load(n, u).catch(() => {}); await step(Promise.all([soft("wewish", BASE + "music/wewish.mp3"), soft("cover", "/secretsanta/narration/audio/cover.mp3"), soft("title", BASE + "music/title.mp3"), soft("sfx", BASE + "sfx/sfx.mp3"), soft("amb", BASE + "sfx/amb.mp3")]), 10);
  } catch (e) { say("The stage didn't load. Check the connection and reload the page. (" + (e?.message || e) + ")"); return; }
  film.extras(); FILM[0].ok = true; film.front = true; film.roll(0); film.shot.dur = 1e9; film.dark = film.goal = 0; warm(); if (!QA) renderer.setAnimationLoop(frame); document.body.classList.add("ready"); $("bar").hidden = true;
  const vr = navigator.xr ? await navigator.xr.isSessionSupported("immersive-vr").catch(() => false) : false; $("go").disabled = false; $("go").dataset.vr = vr ? "1" : ""; $("go").textContent = vr ? "Step inside" : "Watch on this screen"; $("flat").hidden = !vr; say(vr ? "Stand or sit with a little space around you. Sound on." : "To step inside the story, open this page in the browser on your Meta Quest. Sound on.");
  fetchScene(1)?.then(() => fetchScene(2)).catch(() => {});
  window.SS = { film, FILM, toys, subs, Sound, scene, camera, rig, renderer, hands, look, tick, frame, play, press, open, close, skip, toCard, enter, screen, pick, U, THREE, slow, pace, get state() { return state; }, get menu() { return menu; } };
})();
void rnd;
