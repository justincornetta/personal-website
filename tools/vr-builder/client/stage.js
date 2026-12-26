// The stage: the one thing that outlives every version of the game. It owns the
// canvas, the WebGL renderer and with it the VR session.
//
// Each version of the game runs in a page of its own, an iframe laid over the
// canvas. It asks three.js for a renderer as always, and gets a stand-in that
// draws on this one. So a new version can be built while the old one plays on,
// take its place between two frames, and if it's broken you never see it. When
// a page is removed, everything in it goes: scripts, listeners, timers, sound.
import * as T from "three";

const canvas = document.getElementById("stage"), holder = document.getElementById("versions");
const versions = new Set();
const mine = new WeakSet(); // builder mode's own things, which outlive every version
let drawing = null; // the version that's using the graphics chip right now
export const ours = (thing) => { mine.add(thing); return thing; };

/* ---------------------------------------------------------------- tidying up after a version */
// three.js listens for "dispose" on whatever it puts on the graphics chip. That
// makes a complete list of what each version still has there.
const { addEventListener: on, removeEventListener: off } = T.EventDispatcher.prototype;
T.EventDispatcher.prototype.addEventListener = function (type, fn) { if (type === "dispose" && drawing && !mine.has(this)) drawing.chip.add(this); return on.call(this, type, fn); };
T.EventDispatcher.prototype.removeEventListener = function (type, fn) { if (type === "dispose") for (const v of versions) v.chip.delete(this); return off.call(this, type, fn); };
function as(v, fn) { const was = drawing; drawing = v; try { return fn(); } finally { drawing = was; } }

/* ---------------------------------------------------------------- where things were made */
const made = new WeakMap();
Error.stackTraceLimit = 14;
const kinds = Object.fromEntries(["Mesh", "InstancedMesh", "SkinnedMesh", "Group", "Points", "Sprite", "Line", "LineSegments", "LineLoop"].map((k) => [k, { [k]: class extends T[k] { constructor(...a) { super(...a); made.set(this, new Error()); } } }[k]]));
// "pals.js:22 < makePals pals.js:345": the lines of the game that led to this object
export function origin(o) {
  const out = [], e = made.get(o);
  if (e) for (const m of String(e.stack).matchAll(/at (?:new )?(?:([\w$.]+) \()?[^\s()]*\/v\/[0-9a-f]{40}\/[^/]+\/([^:)\s]+\.js:\d+)/g)) { const s = `${m[1] && m[1].length > 2 ? `${m[1]} ` : ""}${m[2]}`; if (!out.includes(s)) out.push(s); }
  return out.slice(0, 4);
}

/* ---------------------------------------------------------------- the renderer */
const real = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
real.xr.enabled = true;
real.xr.setReferenceSpaceType("local-floor");
real.autoClear = true;
const draw = real.render.bind(real);
const fit = () => { if (!real.xr.isPresenting) real.setSize(innerWidth, innerHeight, false); };
addEventListener("resize", fit);
const speck = new T.WebGLRenderTarget(16, 16, { colorSpace: T.SRGBColorSpace }), film = new T.WebGLRenderTarget(800, 640, { samples: 4, colorSpace: T.SRGBColorSpace });
speck.isXRRenderTarget = film.isXRRenderTarget = true; // so they get the same colours and shaders as the screen does
film.texture.internalFormat = "RGBA8"; // (smooth edges need both of its halves to be the same kind)

// A version may change settings of the renderer. They're only its own: first
// remembers how each one was before anybody touched it.
const first = new Map(), CALLS = { setPixelRatio: [Math.min(devicePixelRatio || 1, 2)], setClearColor: [0x000000, 0], setOpaqueSort: [null], setTransparentSort: [null] };
function apply(v) {
  for (const [key, [thing, k, was]] of first) thing[k] = v && v.wishes.has(key) ? v.wishes.get(key) : was;
  for (const [k, args] of Object.entries(CALLS)) if (k !== "setPixelRatio" || !real.xr.isPresenting) real[k](...((v && v.wishes.get(k)) || args));
}
function standIn(v, thing, path, own) {
  const bound = new Map();
  return new Proxy(thing, {
    get(_, k) {
      if (Object.hasOwn(own, k)) return own[k];
      if (v.wishes.has(path + String(k))) return v.wishes.get(path + String(k));
      const q = thing[k];
      if (typeof q !== "function") return q;
      if (!bound.has(q)) bound.set(q, (...a) => as(v, () => q.apply(thing, a)));
      return bound.get(q);
    },
    set(_, k, value) {
      if (Object.hasOwn(own, k)) { own[k] = value; return true; }
      const key = path + String(k);
      if (!first.has(key)) first.set(key, [thing, k, thing[k]]);
      v.wishes.set(key, value);
      if (v === stage.now) thing[k] = value;
      return true;
    },
  });
}
function rendererFor(v, opt = {}) {
  if (v.renderer) return v.renderer;
  const own = {
    domElement: opt.canvas || v.win.document.createElement("canvas"), xr: xrFor(v), shadowMap: standIn(v, real.shadowMap, "shadowMap.", {}),
    render: (scene, camera) => as(v, () => render(v, scene, camera)),
    setAnimationLoop: (fn) => { v.loop = fn; },
    setSize() {}, dispose() {}, forceContextLoss() {}, forceContextRestore() {},
  };
  for (const k of Object.keys(CALLS)) own[k] = (...a) => { v.wishes.set(k, a.map((q) => (q && q.isColor ? q.clone() : q))); if (v === stage.now && !(k === "setPixelRatio" && real.xr.isPresenting)) real[k](...a); };
  return (v.renderer = standIn(v, real, "", own));
}

const standInFor = (v) => function WebGLRenderer(opt) { return rendererFor(v, opt); };

/* ---------------------------------------------------------------- hands */
// Each version has its own copies of the controllers to hang things on. They
// follow the real ones, and pass on their events while the version is playing.
const live = [null, null], muted = new Set(), wrapped = new WeakMap(), OPEN = { pressed: false, touched: false, value: 0 };
const copy = (from, to) => { to.visible = from.visible; to.matrix.copy(from.matrix); to.position.copy(from.position); to.quaternion.copy(from.quaternion); to.scale.copy(from.scale); to.matrixWorldNeedsUpdate = true; for (const k of ["LinearVelocity", "AngularVelocity"]) if (from[`has${k}`] !== undefined) { const q = k[0].toLowerCase() + k.slice(1); to[`has${k}`] = from[`has${k}`]; to[q].copy(from[q]); } };
function blank() { const g = new T.Group(); g.matrixAutoUpdate = false; g.visible = false; g.hasLinearVelocity = g.hasAngularVelocity = false; g.linearVelocity = new T.Vector3(); g.angularVelocity = new T.Vector3(); return g; }
// The Y button is builder mode's. The game never sees it pressed.
function wrap(src) {
  if (!src || src.handedness !== "left" || !src.gamepad) return src;
  if (!wrapped.has(src)) {
    const pad = new Proxy(src.gamepad, { get: (p, k) => { if (k !== "buttons") { const q = p[k]; return typeof q === "function" ? q.bind(p) : q; } const b = Array.from(p.buttons); if (b[5]) b[5] = OPEN; return b; } });
    wrapped.set(src, new Proxy(src, { get: (s, k) => { if (k === "gamepad") return s.gamepad && pad; const q = s[k]; return typeof q === "function" ? q.bind(s) : q; } }));
  }
  return wrapped.get(src);
}
function xrFor(v) {
  const bus = (v.bus = new T.EventDispatcher()), copies = (v.copies = []);
  const pair = (i) => (copies[i] ||= { ray: blank(), grip: blank(), hand: null });
  const own = {
    getController: (i) => pair(i).ray, getControllerGrip: (i) => pair(i).grip,
    getHand(i) { const p = pair(i); real.xr.getHand(i); if (!p.hand) { p.hand = blank(); p.hand.joints = {}; p.hand.inputState = { pinching: false }; } return p.hand; },
    addEventListener: (...a) => bus.addEventListener(...a), removeEventListener: (...a) => bus.removeEventListener(...a), hasEventListener: (...a) => bus.hasEventListener(...a), dispatchEvent: (e) => bus.dispatchEvent(e),
  };
  return standIn(v, real.xr, "xr.", own);
}
function pass(v, i, type, data) { const p = v && v.copies && v.copies[i]; if (p) for (const g of [p.ray, p.grip, p.hand]) if (g) g.dispatchEvent({ type, data: wrap(data) }); }
for (const i of [0, 1]) {
  const ray = real.xr.getController(i);
  real.xr.getControllerGrip(i);
  ray.addEventListener("connected", (e) => { live[i] = e.data; pass(stage.now, i, "connected", e.data); });
  ray.addEventListener("disconnected", (e) => { live[i] = null; pass(stage.now, i, "disconnected", e.data); });
  for (const [start, mid, end] of [["selectstart", "select", "selectend"], ["squeezestart", "squeeze", "squeezeend"], ["pinchstart", null, "pinchend"]]) {
    // A press that began while builder mode had your hands stays out of the game
    ray.addEventListener(start, (e) => { stage.press(i, start); if (stage.frozen || stage.held) muted.add(i + start); else pass(stage.now, i, start, e.data); });
    if (mid) ray.addEventListener(mid, (e) => { stage.press(i, mid); if (!muted.has(i + start)) pass(stage.now, i, mid, e.data); });
    ray.addEventListener(end, (e) => { if (!muted.delete(i + start)) pass(stage.now, i, end, e.data); });
  }
}
function follow(v) {
  if (v.copies) v.copies.forEach((p, i) => {
    copy(real.xr.getController(i), p.ray); copy(real.xr.getControllerGrip(i), p.grip);
    if (!p.hand) return;
    const h = real.xr.getHand(i); copy(h, p.hand); p.hand.inputState.pinching = h.inputState.pinching;
    for (const [name, j] of Object.entries(h.joints)) { if (!p.hand.joints[name]) p.hand.add((p.hand.joints[name] = blank())); copy(j, p.hand.joints[name]); p.hand.joints[name].jointRadius = j.jointRadius; }
  });
}
for (const type of ["sessionstart", "sessionend"]) real.xr.addEventListener(type, () => { stage.session(type === "sessionstart"); if (stage.now && stage.now.bus) stage.now.bus.dispatchEvent({ type }); if (type === "sessionend") fit(); });

/* ---------------------------------------------------------------- every frame */
const limbo = { scene: new T.Scene(), rig: new T.Group(), camera: new T.PerspectiveCamera(68, 1, 0.05, 50) }; // nowhere: what you see with no game to look at
limbo.rig.add(limbo.camera); limbo.scene.add(limbo.rig); limbo.camera.position.y = 1.6;
let inFrame = false, drew = false, screen = null, lost = 0, before = 0, frames = 0, waiting = [];

export const stage = {
  // now: the version on stage. frozen: it stands still. dark: it runs, but you
  // don't see it yet. ui: builder mode's own things, drawn on top of everything
  // held: builder mode has your hands, but the game goes on, for whoever else is in it
  real, canvas, now: null, frozen: false, held: false, dark: false, ui: new T.Group(),
  each() {}, press() {}, session() {}, crashed() {},
  get vr() { return real.xr.isPresenting; },
  get xr() { return real.xr.getSession(); },
  // What you're looking at: the scene, the camera, and the play space you stand in
  get view() { return stage.now && stage.now.last && !stage.dark ? stage.now.last : [limbo.scene, limbo.camera]; },
  // Resolves after n more frames have been drawn
  settle: (n) => new Promise((ok, no) => waiting.push({ at: frames + n, ok, no })),
  freeze(on) { stage.frozen = on; if (stage.now) stage.now.hush(on); },
  hold(on) {
    if (on === stage.held) return;
    stage.held = on;
    const v = stage.now;
    if (v) { if (on) v.win.dispatchEvent(new v.win.Event("blur")); v.mute(on); } // (blur: it lets go of any keys that were down)
  },
  source: (hand) => live.find((s) => s && s.handedness === hand) || null,
  hand: (i) => (live[i] ? live[i].handedness : null),
  // What the game hangs things on that are in your hands
  get hands() { const v = stage.now; return ((v && v.copies) || []).flatMap((p) => (p ? [p.ray, p.grip, p.hand] : [])).filter(Boolean); },
  buzz(hand, strength, ms) { const p = stage.source(hand), a = p && p.gamepad && (p.gamepad.vibrationActuator || (p.gamepad.hapticActuators && p.gamepad.hapticActuators[0])); if (a && a.pulse) Promise.resolve(a.pulse(strength, ms)).catch(() => {}); },
  // Where a controller is and where it points, in the world
  aim(hand, o, d, q) {
    const i = live.findIndex((s) => s && s.handedness === hand);
    if (i < 0) return false;
    const c = real.xr.getController(i), rig = stage.view[1].parent;
    if (!c.visible) return false;
    m4.copy(c.matrix); if (rig) m4.premultiply(rig.matrixWorld);
    m4.decompose(o, q, v3); d.set(0, 0, -1).applyQuaternion(q);
    return true;
  },
};
const m4 = new T.Matrix4(), v3 = new T.Vector3();
stage.ui.name = "builder mode";

function frame(t, xr) {
  const v = stage.now, dt = Math.min(0.1, Math.max(0.001, (t - before) / 1000));
  if (stage.frozen) lost += t - before; // so the game never notices that time stood still
  before = t; inFrame = true; drew = false; screen = real.getRenderTarget();
  try {
    if (v) follow(v);
    const [, camera] = stage.view;
    if (camera.parent) camera.parent.updateMatrixWorld();
    if (stage.vr) real.xr.updateCamera(camera);
    if (stage.dark && v && v.last && v.last[1].parent) { v.last[1].parent.matrixWorld.decompose(limbo.rig.position, limbo.rig.quaternion, limbo.rig.scale); }
    stage.each(dt, t);
    const now = stage.now;
    if (now && now.loop && !stage.frozen) {
      try { as(now, () => now.loop(t - lost, xr)); now.falls = 0; } catch (e) { now.falls++; if (stage.dark) for (const w of waiting.splice(0)) w.no(e); else stage.crashed(now, e); }
    }
    if (!drew) { const [scene, camera] = stage.view; show(stage.dark ? null : stage.now, scene, camera); }
    frames++; waiting = waiting.filter((w) => frames < w.at || w.ok());
  } finally { inFrame = false; }
}
function show(v, scene, camera) {
  // Builder mode's own things are only in the scene while it's being drawn
  scene.children.push(stage.ui); stage.ui.parent = scene;
  const back = v && stage.held ? v.tidy(false) : null;
  try { as(v, () => draw(scene, camera)); } finally { if (back) back(); scene.children.splice(scene.children.indexOf(stage.ui), 1); stage.ui.parent = null; }
  drew = true;
}
function render(v, scene, camera) {
  if (v !== stage.now) { apply(v); try { aside(speck, scene, camera); } finally { apply(stage.now); } return; } // getting ready, out of sight
  if (inFrame ? real.getRenderTarget() !== screen : real.getRenderTarget()) { draw(scene, camera); return; } // a picture of its own
  if (stage.dark || (!inFrame && stage.vr)) { v.last = [scene, camera]; aside(speck, scene, camera); return; }
  v.last = [scene, camera];
  show(v, scene, camera);
}
function aside(target, scene, camera) {
  const was = real.getRenderTarget(), xr = real.xr.enabled, own = was && was !== screen ? was : target;
  real.xr.enabled = false; real.setRenderTarget(own);
  try { draw(scene, camera); } finally { real.xr.enabled = xr; real.setRenderTarget(was); }
}
// A picture of the scene through any camera, as pixels, bottom row first
export async function photograph(scene, camera) {
  const px = new Uint8Array(film.width * film.height * 4);
  const back = stage.now ? stage.now.tidy(true) : null;
  try { as(stage.now, () => aside(film, scene, camera)); } finally { if (back) back(); }
  await real.readRenderTargetPixelsAsync(film, 0, 0, film.width, film.height, px);
  return px;
}

/* ---------------------------------------------------------------- versions */
const later = (ms, why) => new Promise((_, no) => setTimeout(() => no(new Error(why)), ms));
export class Version {
  // on: { error(version, error), key(event), touch(), move(event) }
  constructor(id, adapter, on) {
    Object.assign(this, { id, adapter, on, chip: new Set(), wishes: new Map(), sounds: [], quiet: null, loop: null, last: null, renderer: null, copies: null, bus: null, gone: false, falls: 0 }); // falls: how many frames in a row went wrong
    versions.add(this);
    const f = (this.frame = document.createElement("iframe"));
    f.className = "waiting"; f.title = "The game";
    this.fetched = new Promise((ok, no) => { this.ok = ok; this.no = no; });
    this.fetched.catch(() => {});
    f.addEventListener("load", () => { if (!this.main) this.no(new Error("Its page didn't load.")); });
    f.src = `/v/${id}/${location.hash}`;
    holder.append(f);
    this.win = f.contentWindow;
  }
  // The first thing that runs in the page, before anything of the game
  boot(win, { main, scripts }, load) {
    this.main = () => load(main);
    for (const k of ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array"]) if (window[k]) win[k] = window[k]; // three.js only knows its own page's kinds
    try { Object.defineProperty(win.navigator, "xr", { value: navigator.xr, configurable: true }); } catch { /* it has the real one already */ }
    const AC = win.AudioContext, sounds = this.sounds;
    // (everything it plays goes through one knob, so that it can be turned down while it runs on)
    if (AC) win.AudioContext = class extends AC { constructor(...a) { super(...a); this.knob = super.createGain(); this.knob.connect(super.destination); sounds.push(this); } get destination() { return this.knob || super.destination; } };
    const oops = (e) => { if (!this.gone) this.on.error(this, e); };
    win.addEventListener("error", (e) => { if (e.error || e.message) oops(e.error || new Error(`${e.message} (${e.filename}:${e.lineno})`)); });
    win.addEventListener("unhandledrejection", (e) => oops(e.reason instanceof win.Error || e.reason instanceof Error ? e.reason : new Error(String(e.reason))));
    const say = win.console.error;
    win.console.error = (...a) => { say.apply(win.console, a); const e = a.find((q) => q instanceof win.Error || q instanceof Error); if (e) oops(e); };
    for (const k of ["keydown", "keyup"]) win.addEventListener(k, (e) => this.on.key(e), true);
    win.addEventListener("pointerdown", () => this.on.touch(), true); win.addEventListener("pointermove", (e) => this.on.move(e), true);
    // Fetch and compile everything ahead of time
    Promise.all(scripts.map((src) => new Promise((ok, no) => { const l = win.document.createElement("link"); l.rel = "modulepreload"; l.href = src; l.onload = ok; l.onerror = () => no(new Error(`${src} didn't load`)); win.document.head.append(l); }))).then(() => this.ok(), this.no);
  }
  // What the page gets when it imports three.js
  three() { return { ...T, ...kinds, WebGLRenderer: standInFor(this) }; }
  // Build the world, out of sight. Rejects if it can't be done.
  async start() {
    await this.fetched;
    let fail; const failed = new Promise((_, no) => { fail = no; });
    failed.catch(() => {});
    const tell = this.on.error;
    this.on = { ...this.on, error: (_, e) => fail(e) };
    try { await Promise.race([this.main().then(() => this.adapter.ready(this.win)), failed, later(60000, "It didn't finish starting up.")]); } finally { this.on = { ...this.on, error: tell }; }
  }
  // Put this version on the stage. The one that was there stays as it was.
  enter() {
    const was = stage.now;
    if (was === this) return;
    if (was) was.leave();
    stage.now = this; apply(this);
    this.frame.className = ""; this.frame.contentWindow.focus();
    if (this.copies) { follow(this); live.forEach((s, i) => { if (s) pass(this, i, "connected", s); }); }
  }
  leave() { this.frame.className = "waiting"; live.forEach((s, i) => { if (s) pass(this, i, "disconnected", s); }); stage.now = null; }
  // Silence, for as long as builder mode has your attention
  hush(on) {
    if (on === !!this.quiet) return;
    if (on) this.quiet = this.sounds.filter((a) => a.state === "running");
    for (const a of this.quiet) if (a.state !== "closed") (on ? a.suspend() : a.resume()).catch(() => {});
    if (!on) this.quiet = null;
    if (this.adapter.hush) this.adapter.hush(this.win, on);
  }
  mute(on) { for (const a of this.sounds) if (a.knob) a.knob.gain.setTargetAtTime(on ? 0 : 1, a.currentTime, 0.03); }
  // Put away what shouldn't be seen for one drawing: the game's own pointers,
  // and in a picture for Claude also names and speech. Returns how to undo it
  tidy(picture) {
    const { adapter, win } = this, pointers = stage.held && adapter.hush, t = picture && adapter.together && adapter.together(win);
    if (pointers) adapter.hush(win, true); if (t) t.hide(true);
    return () => { if (t) t.hide(false); if (pointers) adapter.hush(win, false); };
  }
  remove() {
    if (this.gone) return;
    if (stage.now === this) this.leave();
    this.gone = true;
    for (const a of this.sounds) if (a.state !== "closed") a.close().catch(() => {});
    for (const o of [...this.chip]) o.dispose();
    this.chip.clear(); versions.delete(this);
    this.loop = this.last = this.renderer = this.copies = this.bus = null;
    this.frame.remove();
    real.renderLists.dispose();
  }
}
const whose = (win) => [...versions].find((v) => v.frame.contentWindow === win);
window.vrb = { boot: (win, what, load) => whose(win).boot(win, what, load), three: (win) => whose(win).three() };

fit(); real.setPixelRatio(CALLS.setPixelRatio[0]);
real.setAnimationLoop(frame);
