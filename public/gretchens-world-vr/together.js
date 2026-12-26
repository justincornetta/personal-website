// Playing together. Everyone's own headset or computer runs the town, but only
// one of them, the lead, decides what the townsfolk do. The rest show what the
// lead tells them, and ask it when they poke somebody. Whoever is holding,
// carrying or riding something decides about that one thing.
//
// This knows nothing about how messages travel. Builder mode (or whatever else
// connects the players) calls join() with a way to send, and heard() with what
// comes in. Without that, none of this does anything.
//
// What's shared by itself: everybody in g.pals and g.glims, everything else in
// the village that moves, turns, or comes and goes, sounds, speech bubbles,
// sparks, presents, ducklings, snowballs, doors, day and night. Put
// `userData.mine = true` on an object that belongs to one player, such as
// something they ride: it stays yours, and the others see a copy.
import * as THREE from "three";
import { setNight } from "./world.js";
import { Pieces } from "./fx.js";
import { makeFriend } from "./friend.js";
import { makeInvite } from "./team.js";

const RATE = 1 / 15, QUIET = 1.6, GONE = 12, NEARBY = 12; // seconds: between messages, until somebody no longer counts, until you stop seeing them, and how long someone minds who poked them
const MUTE = new Set(["blink", "ripple", "gate", "ding", "nope", "heart"]); // sounds that are only for whoever makes them
const V = () => new THREE.Vector3(), r3 = (n) => Math.round(n * 1000) / 1000, num = (...a) => a.every(Number.isFinite), pick = (a) => a[(Math.random() * a.length) | 0];
const spot = (p) => [r3(p.x), r3(p.y), r3(p.z)];
const now = () => performance.now() / 1000;

export function makeTogether({ g, host, scene, village, rig, camera, hands, buzz, Sound, finale }) {
  const $hud = document.getElementById("hud"), friends = new Map(); // id → { f: what you see, … }
  const people = [...g.pals, ...g.glims], where = () => (!host.cur ? "town" : host.cur === host.hall ? "hall" : host.cur.team ? "survival" : host.cur.id || "game");
  const team = () => (host.cur && host.cur.team) || null; // survival has its own way of sharing (team.js), and uses the same line
  const invite = makeInvite(g, host, scene);
  const red = g.doom && g.doom.sky; // how far a red sky has come up, in versions that have one
  const HELD = { friend: true }; // in the hands of somebody else
  let net = null, lead = false, claim = 0, synced = false, due = 0, last = now(), was = "", quiet = 0, ambient = false, full = true, throws = 0, said = "", sky = -1, joined = 0;
  let events = [], specks = [];
  const alone = () => friends.size === 0;
  const following = () => !!net && !lead && synced && !alone();
  const hush = (fn) => { quiet++; try { return fn(); } finally { quiet--; } };
  const tell = (...e) => { if (net && !quiet && !alone() && events.length < 160) events.push(e); };

  /* ------------------------------------------------------------ everything that moves */
  // Both sides build the same town, so the same place in this list is the same thing.
  const skip = new Set([...g.fixed, g.star, g.gate && g.gate.root, ...g.presents.map((p) => p.mesh), ...g.balls.map((b) => b.mesh)]), nodes = [], mine = [];
  const owner = new Map(people.map((p, i) => [p.root, i]));
  (function gather(o, who) {
    for (const c of o.children) {
      if (skip.has(c)) continue;
      if (c.userData.mine) { mine.push(c); continue; }
      const i = owner.has(c) ? owner.get(c) : who;
      if (!c.isInstancedMesh) nodes.push({ o: c, who: i, sent: null, to: null, p: V(), q: new THREE.Quaternion(), s: V() });
      gather(c, i);
    }
  })(village, -1);
  const read = (o) => [o.visible ? 1 : 0, r3(o.position.x), r3(o.position.y), r3(o.position.z), r3(o.quaternion.x), r3(o.quaternion.y), r3(o.quaternion.z), r3(o.quaternion.w), r3(o.scale.x), r3(o.scale.y), r3(o.scale.z)];
  const alike = (a, b, k = 0.0015) => { if (a[0] !== b[0]) return false; for (let i = 1; i < 11; i++) if (Math.abs(a[i] - b[i]) > k) return false; return true; };
  for (const n of nodes) n.sent = n.base = read(n.o);
  // Only what changed: [which, seen or not, place, turn, and size unless it's 1]
  function moved(all) {
    const out = [];
    nodes.forEach((n, i) => {
      const v = read(n.o);
      if (all ? n.who < 0 && alike(v, n.base) : alike(v, n.sent)) return;
      n.sent = v; out.push(v[8] === 1 && v[9] === 1 && v[10] === 1 ? [i, ...v.slice(0, 8)] : [i, ...v]);
    });
    return out;
  }
  function hear(rows) {
    for (const r of rows) {
      const n = nodes[r[0]];
      if (!n || !num(...r)) continue;
      const first = !n.to; n.to = r;
      if (first) { n.p.copy(n.o.position); n.q.copy(n.o.quaternion); n.s.copy(n.o.scale); }
    }
  }
  for (const n of nodes) n.duck = g.ducks.find((d) => d.mesh === n.o);
  const _p = V(), _q = new THREE.Quaternion(), _s = V();
  function follow(dt) {
    const k = 1 - Math.exp(-dt * 13);
    for (const n of nodes) {
      const r = n.to;
      if (!r || (n.who >= 0 && holding(people[n.who])) || (n.duck && ((n.duck.held && n.duck.held !== HELD) || g.time < (n.duck.loose || 0)))) continue;
      const { o } = n; _p.set(r[2], r[3], r[4]); _q.set(r[5], r[6], r[7], r[8]).normalize(); if (r.length > 9) _s.set(r[9], r[10], r[11]); else _s.set(1, 1, 1);
      const j = !o.visible || n.p.distanceToSquared(_p) > 4 ? 1 : k;
      o.visible = !!r[1]; n.p.lerp(_p, j); n.q.slerp(_q, j); n.s.lerp(_s, j);
      o.position.copy(n.p); o.quaternion.copy(n.q); o.scale.copy(n.s);
    }
    for (const p of people) {
      p.flash = Math.max(0, (p.flash || 0) - dt * 2.4); p.mat.uniforms.uHi.value += ((p.hover ? 0.5 : 0) + p.flash * 0.7 - p.mat.uniforms.uHi.value) * Math.min(1, dt * 14);
      if (holding(p)) continue;
      const { position: q, scale } = p.root, size = scale.x || 1;
      // nobody walks into your face, wherever the lead thinks you are
      if (!p.gone && g.head.y > q.y - 0.2 && g.head.y < q.y + p.h + 0.4) { const x = q.x - g.head.x, z = q.z - g.head.z, d = Math.hypot(x, z), min = p.rad + 0.35; if (d < min) { const e = d || 1; q.x = g.head.x + ((d ? x : 1) / e) * min; q.z = g.head.z + (z / e) * min; } }
      p.x = q.x; p.y = q.y; p.z = q.z; p.a = p.ta = p.root.rotation.y; p.spin = 0;
      if (p.shape && size !== p.shape.now) { p.shape.now = size; if ("size" in p) p.size = size; p.h = p.shape.h * size; p.rad = p.shape.rad * size; }
    }
    for (const d of g.ducks) if (!d.held) { d.x = d.mesh.position.x; d.y = d.mesh.position.y; d.z = d.mesh.position.z; d.flash = Math.max(0, d.flash - dt * 2.5); d.mat.uniforms.uHi.value += ((d.hover ? 0.5 : 0) + d.flash - d.mat.uniforms.uHi.value) * Math.min(1, dt * 14); }
    for (const c of shards.values()) c.update(dt);
  }
  for (const p of people) { const k = p.root.scale.x || 1; p.shape = { h: p.h / k, rad: p.rad / k, now: k }; }

  /* ------------------------------------------------------------ who decides about what */
  // Things of the game change what they do when somebody else has the lead. Not
  // every version of the game has all of them.
  function wrap(o, name, make) { if (o && typeof o[name] === "function") o[name] = make(o[name].bind(o)); }
  const holding = (p) => !!p.carried && p.carried !== "friend"; // in your hands, on your back, or behind you on whatever you ride
  const things = { p: people, d: g.ducks, b: [g.bell], s: [g.snowman], h: (g.house && g.house.things) || [], o: [g.doom, g.coke].filter(Boolean) };
  for (const [kind, list] of Object.entries(things)) list.forEach((t, i) => wrap(t, "poke", (poke) => (how, p) => {
    // (the lead has every snowball too, and sees what it hits, unless it hit before anybody heard of it)
    if (following()) { const b = how === "snowball" && g.balls.find((q) => q.mesh.position === p); if (b ? !b.flew && !b.from : how !== "snowball") { t.flash = 1; tell("k", kind, i, how, ...(p ? spot(p) : [])); } return; }
    if (how === "snowball" && p) { const b = g.balls.find((q) => q.mesh.position === p); if (b && b.from) t.mind = { who: b.from, until: g.time + NEARBY }; }
    poke(how, p);
  }));
  // Everyone minds whoever is closest, or whoever poked them last
  const minds = (p) => {
    if (alone()) return null;
    const m = p.mind && g.time < p.mind.until && friends.get(p.mind.who);
    if (m && m.here) return m.f;
    if (p.mind && g.time < p.mind.until && p.mind.who === "me") return null;
    let best = null, d = Math.hypot(p.x - g.head.x, p.z - g.head.z);
    for (const q of friends.values()) if (q.here) { const e = Math.hypot(p.x - q.f.head.x, p.z - q.f.head.z); if (e < d) { d = e; best = q.f; } }
    return best;
  };
  function as(f, fn) { if (!f) return fn(); const { head, gaze } = g; g.head = f.head; g.gaze = f.gaze; try { return fn(); } finally { g.head = head; g.gaze = gaze; } }
  for (const p of people) wrap(p, "update", (update) => (dt, head) => { if (following()) return; const f = minds(p); as(f, () => update(dt, f ? f.head : head)); });
  for (const [o, name] of [[g.duckRow, "update"], [g.doom, "update"], [g.coke, "update"]]) wrap(o, name, (fn) => (...a) => (following() ? undefined : fn(...a)));
  wrap(g.slope, "update", (fn) => (dt) => { if (!following() || g.slope.on) fn(dt); });
  wrap(g.catch, "take", (take) => (b) => {
    if (following()) return false;
    const f = b.from && friends.get(b.from);
    if (!as(f && f.f, () => take(b))) return false;
    const p = people.find((q) => q.catching === b);
    if (p) p.mind = { who: b.from || "me", until: g.time + NEARBY };
    if (b.nid) tell("x", b.nid);
    return true;
  });
  wrap(g.ride, "grow", (grow) => () => { if (following()) tell("g"); else grow(); });
  wrap(g, "blowSnowman", (blow) => () => { tell("bs"); if (!following()) blow(); });
  wrap(g.shadows, "end", (end) => () => { for (const q of friends.values()) if (q.f.shown) g.shadows.put(q.f.head.x, q.f.head.z, 0.26, q.f.feet); end(); });

  /* ------------------------------------------------------------ what you see and hear */
  const party = (y) => g.party > 0 && y > 6; // everybody has fireworks of their own
  const open = () => !quiet && net && !alone() && (team() ? host.cur.acting && team().lead : !ambient && where() === "town");
  wrap(g.gate, "update", (fn) => (...a) => { const r = fn(...a); ambient = true; return r; }); // from here on the scenery moves by itself, on every side
  wrap(g.world, "update", (fn) => (...a) => { ambient = false; return fn(...a); });
  wrap(Sound, "play", (play) => (name, p) => { if (open() && !MUTE.has(name) && !(g.party > 0 && (name === "whistle" || name === "burst"))) tell("s", name, ...spot(p || g.head)); play(name, p); });
  wrap(Sound, "talk", (talk) => (pitch, n, p) => { if (open() && p) tell("t", r3(pitch), n, ...spot(p)); talk(pitch, n, p); });
  const hints = new Set([g.gate, g.bike, g.beers, g.coke, g.slope, g.igloo]);
  wrap(g.bubbles, "say", (say) => (who, text, secs, sub) => { if (open() && !hints.has(who) && who.top) { const i = people.indexOf(who); tell("b", i, ...(i < 0 ? spot(who.top()) : [0, 0, 0]), String(text).slice(0, 120), r3(secs || 2.6), String(sub || "").slice(0, 40)); } say(who, text, secs, sub); });
  wrap(g.fx, "burst", (burst) => (x, y, z, n, o = {}) => { if (open() && !party(y)) tell("f", r3(x), r3(y), r3(z), n, o); hush(() => burst(x, y, z, n, o)); });
  wrap(g.fx, "add", (add) => (p) => { if (open() && !party(p.y) && specks.length < 24) specks.push(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "number" ? r3(v) : v]))); add(p); });
  // Characters that fall to pieces do it everywhere
  const shards = new Map();
  const piecesOf = (i) => { const p = people[i]; if (!p) return g.snowman.pieces; if (p.pieces) return p.pieces; if (!shards.has(p)) { const s = new Pieces(p.root, p.model, 3); s.m.frustumCulled = false; shards.set(p, s); } return shards.get(p); };
  if (!Pieces.prototype.shared) {
    Pieces.prototype.shared = true;
    for (const name of ["blow", "mend", "hide"]) { const fn = Pieces.prototype[name]; Pieces.prototype[name] = function (arg) { if (Pieces.tell && (name !== "hide" || this.mode)) Pieces.tell(this, name, arg); return fn.call(this, arg); }; }
  }
  Pieces.tell = (q, name, arg) => { if (!open() || !lead) return; const i = people.findIndex((p) => p.pieces === q || q.m.parent === p.root); if (i >= 0) tell("pc", i, name, arg || 0); };
  // The same sparks and sounds, from the other side. Numbers only, and not too many
  const NUM = ["vx", "vy", "vz", "s", "life", "g", "drag", "c", "speed", "up", "size"];
  const tame = (o) => { const out = {}; for (const k of NUM) if (Number.isFinite(o[k])) out[k] = o[k]; for (const k of ["glow", "floor"]) if (k in o) out[k] = !!o[k]; if (Array.isArray(o.colors)) out.colors = o.colors.filter(Number.isFinite).slice(0, 8); if (!out.colors || !out.colors.length) delete out.colors; if (out.life > 6) out.life = 6; return out; };
  const sparks = (l) => { for (const a of (Array.isArray(l) ? l : []).slice(0, 24)) if (a && num(a.x, a.y, a.z)) g.fx.add({ x: a.x, y: a.y, z: a.z, ...tame(a) }); };
  const speakers = new Map();

  /* ------------------------------------------------------------ taking and giving the lead */
  function clean() { // whatever the lead's things were in the middle of
    hush(() => { for (const o of [g.doom, g.coke]) if (o && o.reset) o.reset(); if (g.slope && !g.slope.on) g.slope.reset(); if (g.catch) g.catch.reset(); });
  }
  function take() {
    lead = true; full = true;
    if (!synced) return;
    clean();
    hush(() => { for (const p of people) { p.mind = null; if (holding(p) || p.carried) continue; const { x, z, a } = p; p.calm(); if (!p.gone) { p.x = x; p.z = z; } p.a = p.ta = a; p.place(); } });
    for (const s of shards.values()) s.hide();
    for (const p of g.presents) if (p.held !== HELD) p.rest = p.rest && p.y < 0.02;
    if (red && red.value) { red.value = 0; dusk(); if (Sound.dread) Sound.dread(false); }
    if (!g.snowmanUp) g.later(8, () => { g.snowman.pieces.hide(); g.snowman.body.visible = true; g.snowmanUp = true; });
    for (const n of nodes) { n.to = null; n.sent = read(n.o); }
  }
  function give() { lead = false; synced = false; for (const n of nodes) n.to = null; clean(); for (const p of people) if (!holding(p)) { p.script = p.tw = null; p.busy = p.moving = false; } }
  const dusk = () => setNight(g.night * g.night * (3 - 2 * g.night));
  // The lead stays with whoever has it, and goes to the server's owner when things are calm
  function elect(t, here) {
    if (!here) { if (lead) give(); claim = 0; joined = t; return; }
    const rivals = [...friends.values()].filter((q) => q.here && q.v === net.v), above = (q) => (q.owner === net.owner ? q.id < net.id : q.owner);
    if (lead) { if (rivals.some((q) => q.lead && above(q))) give(); return; }
    const boss = rivals.find((q) => q.lead);
    if (boss) { claim = net.owner && !boss.owner && synced && t - joined > 4 && !(red && red.value > 0) ? claim || t : 0; if (claim && t - claim > 0.5) take(); return; }
    if (rivals.some(above)) { claim = 0; return; }
    claim ||= t; if (t - claim > 0.35 || !rivals.length) take();
  }

  /* ------------------------------------------------------------ sending */
  const inHand = (h) => (h.held && h.held.ball) || (h.beer ? 2 : 0);
  const mount = () => !!((g.bike && g.bike.on) || (g.ride && g.ride.on) || (g.slope && g.slope.on));
  function me() {
    const q = camera.getWorldQuaternion(_q), out = [...spot(g.head), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r3(rig.position.y), g.vr ? 1 : 0, mount() ? 1 : 0];
    for (const side of ["left", "right"]) { const h = g.vr && hands.find((k) => k.src && k.src.handedness === side); out.push(...(h ? [1, inHand(h) === true ? 1 : 0, ...spot(h.p), r3(h.gq.x), r3(h.gq.y), r3(h.gq.z), r3(h.gq.w)] : [0, 0, 0, 0, 0, 0, 0, 0, 0])); }
    return team() ? team().pose(out) : out;
  }
  const flags = () => people.map((p) => (p.gone ? 1 : 0) + (p.carried ? 2 : 0) + (p.flat ? 4 : 0) + (p.away ? 8 : 0)).join("");
  const state = () => ({ n: g.nightGoal, d: !!g.done, m: !!g.menorahLit, s: !!g.snowmanUp, h: things.h.map((t) => (t.open ? 1 : 0)).join(""), u: red ? Math.round(red.value * 20) / 20 : 0, f: flags(), k: g.ducks.map((d) => (d.held ? 1 : 0)).join("") });
  let nids = 0;
  const parcel = (p) => [p.nid, Math.max(0, g.presentGeo.indexOf(p.mesh.geometry)), r3(p.x), r3(p.y), r3(p.z), r3(p.ry), p.held ? 1 : 0, p.rest ? 1 : 0];
  function presents(all) { return g.presents.map((p) => { p.nid ||= ++nids; const r = parcel(p), k = r.join(); if (!all && p.sent === k) return null; p.sent = k; return r; }).filter(Boolean); }
  function holds() { // what's in your hands that the lead has to know about
    const out = [];
    for (const h of hands) { const q = h.held; if (q && !q.ball) { const d = g.ducks.indexOf(q); out.push(d >= 0 ? ["d", d, ...spot(q.mesh.position), r3(q.mesh.rotation.y)] : ["g", q.nid || 0, r3(q.x), r3(q.y), r3(q.z), r3(q.ry)]); } }
    return out;
  }
  let held = [];
  function letGo() { // presents and ducklings that just left your hands
    const t = hands.map((h) => (h.held && !h.held.ball ? h.held : null));
    for (const q of held) if (q && !t.includes(q)) { const d = g.ducks.indexOf(q); tell("d", d >= 0 ? "d" : "g", d >= 0 ? d : q.nid || 0, ...spot(q), r3(q.vx || 0), r3(q.vy || 0), r3(q.vz || 0)); q.loose = g.time + 0.5; q.to = null; }
    held = t;
  }
  function thrown() { // snowballs on their way: yours, and those the lead's townsfolk throw back
    for (const b of g.balls) {
      const fly = b.live && !b.held;
      if (fly && !b.flew && !b.from) { b.nid = `${net.id}:${++throws}`; tell("w", b.nid, ...spot(b.mesh.position), r3(b.vx), r3(b.vy), r3(b.vz), b.back ? 1 : 0); }
      if (!fly && b.flew) b.from = null;
      b.flew = fly;
    }
  }
  const carried = () => people.flatMap((p, i) => (holding(p) ? [[i, r3(p.x), r3(p.y), r3(p.z), r3(p.a + p.spin), r3(p.body.rotation.x), r3(p.body.rotation.z), p.carried === "air" ? 1 : 0]] : []));
  const rides = () => mine.flatMap((o, i) => { let q = o; while (q && q !== village && q.visible) q = q.parent; if (q !== village) return []; const v = read(o); return [[i, ...v.slice(1, 8)]]; });
  function send(t, at) {
    const p = { v: net.v, w: at, me: me() };
    if (lead) p.l = 1;
    if (!synced && !lead) p.y = 1; // please, everything
    if (at === "town") {
      const m = rides(), o = carried(), h = holds();
      if (m.length) p.m = m; if (o.length) p.o = o; if (h.length) p.h = h;
      if (specks.length) p.a = specks;
      p.c = [...g.met];
      if (lead) {
        const n = moved(full), g2 = presents(full), s = state(), k = JSON.stringify(s);
        if (n.length) p.n = n; if (g2.length) p.g = g2; if (full) { p.full = 1; p.ids = g.presents.map((q) => q.nid); } if (full || k !== said) { p.s = s; said = k; }
        full = false;
      }
    }
    if (team()) { p.b = team().say(); if (specks.length) p.a = specks; }
    if (at === "hall" && host.hall.sel) p.go = host.hall.sel.id;
    if (events.length) p.e = events;
    events = []; specks = [];
    if (!net.send(JSON.stringify(p))) full = true; // it's behind. Leave this one out, and catch up with everything at once
  }

  /* ------------------------------------------------------------ hearing */
  function splat(b) { b.live = false; b.mesh.visible = false; const p = b.mesh.position; hush(() => { g.fx.burst(p.x, p.y, p.z, 20, { speed: 1.9, up: 1, size: 0.042, life: 0.7 }); Sound.play("splat", p.clone()); }); }
  function hatch(from, [nid, x, y, z, vx, vy, vz, back]) {
    let b = g.balls.find((q) => !q.live);
    if (!b) { if (g.balls.length > 13) return; b = { mesh: new THREE.Mesh(g.ballGeo, (g.ballMat ||= g.presentMat)) }; village.add(b.mesh); g.balls.push(b); }
    Object.assign(b, { live: true, held: null, ball: true, vx, vy, vz, t: 0, mine: !back, back: !!back, from, nid, sx: x, sz: z, flew: true });
    b.mesh.position.set(x, y, z); b.mesh.visible = true;
  }
  const point = (q, at) => [...q.f.arms].filter((a) => a.on).sort((a, b) => a.p.distanceTo(at) - b.p.distanceTo(at)).map((a) => a.p)[0] || at;
  const does = {
    s: (q, name, x, y, z) => { if (num(x, y, z)) Sound.play(String(name), new THREE.Vector3(x, y, z)); },
    t: (q, pitch, n, x, y, z) => { if (num(pitch, n, x, y, z)) Sound.talk(pitch, Math.min(12, n), new THREE.Vector3(x, y, z)); },
    b: (q, i, x, y, z, text, secs, sub) => {
      let who = people[i];
      if (!who) { if (!num(x, y, z)) return; const k = `${Math.round(x)},${Math.round(z)}`; if (!speakers.has(k)) { if (speakers.size > 30) speakers.clear(); speakers.set(k, { at: V(), top() { return this.at; } }); } who = speakers.get(k); who.at.set(x, y, z); }
      g.bubbles.say(who, String(text).slice(0, 120), Math.min(8, Number(secs) || 2), String(sub || "").slice(0, 40));
    },
    f: (q, x, y, z, n, o) => { if (num(x, y, z, n) && o && typeof o === "object") g.fx.burst(x, y, z, Math.min(90, n), tame(o)); },
    pc: (q, i, name, arg) => { if (q.lead && people[i] && ["blow", "mend", "hide"].includes(name)) piecesOf(i)[name](Number(arg) || undefined); },
    bs: () => { if (lead) { quiet--; try { g.blowSnowman(); } finally { quiet++; } } else if (g.snowmanUp) { g.snowmanUp = false; g.snowman.body.visible = false; g.snowman.pieces.blow(4.2); } },
    w: (q, nid, ...n) => { if (num(...n) && n.length === 7) { hatch(q.id, [String(nid).slice(0, 60), ...n]); q.f.swing(); } },
    x: (q, nid) => { const b = g.balls.find((o) => o.live && !o.held && o.nid === nid); if (b) { b.live = false; b.mesh.visible = false; } },
    hi: (q) => { q.f.wave(); g.bubbles.say(q.f, "Hi!", 1.8); },
    // for the lead
    k: (q, kind, i, how, x, y, z) => {
      const t = lead && Object.hasOwn(things, kind) && things[kind][i];
      if (!t || !["point", "boop", "snowball"].includes(how) || t.carried || t.held) return;
      t.mind = { who: q.id, until: g.time + NEARBY };
      const at = num(x, y, z) ? new THREE.Vector3(x, y, z) : q.f.head;
      quiet--; try { as(q.f, () => t.poke(kind === "o" && t === g.coke ? "boop" : how, how === "boop" ? point(q, at) : at)); } finally { quiet++; }
    },
    g: (q) => { if (lead && g.ride) { quiet--; try { as(q.f, () => g.ride.grow()); } finally { quiet++; } } },
    d: (q, kind, i, x, y, z, vx, vy, vz) => {
      const o = lead && num(x, y, z, vx, vy, vz) && (kind === "d" ? g.ducks[i] : g.presents.find((p) => p.nid === i));
      if (!o || (o.held && o.held !== HELD)) return;
      Object.assign(o, { held: null, x, y, z, vx, vy, vz, rest: false }); if (kind === "d") o.air = true; q.holds.delete(o);
    },
    n: (q, goal) => { if (lead) g.nightGoal = goal ? 1 : 0; },
    no: (q, who, i) => { if (q.lead && who === net.id && people[i] && holding(people[i])) { if (g.carry) g.carry.reset(); people[i].carried = null; } },
  };
  // Somebody else has hold of these
  function grips(q, m) {
    const had = q.carries; q.carries = new Map();
    for (const r of m.o || []) {
      const p = people[r[0]];
      if (!p || !num(...r)) continue;
      if (holding(p) || [...friends.values()].some((o) => o !== q && o.carries.has(p))) { if (lead) events.push(["no", q.id, r[0]]); continue; }
      q.carries.set(p, r);
      if (!had.has(p)) { if (lead) hush(() => { p.calm(); p.busy = true; }); p.y = r[2]; }
      p.carried = "friend";
    }
    for (const p of had.keys()) if (!q.carries.has(p)) { p.carried = null; if (lead) { p.body.rotation.set(0, 0, 0); p.busy = true; p.run(home(p)); } }
    if (!lead) return;
    for (const r of m.h || []) {
      const o = r[0] === "d" ? g.ducks[r[1]] : g.presents.find((p) => p.nid === r[1]);
      if (!o || !num(...r.slice(2)) || (o.held && o.held !== HELD) || (!o.held && g.time < (o.freed || 0))) continue;
      o.held = HELD; o.x = r[2]; o.y = r[3]; o.z = r[4]; o.ry = r[5]; q.holds.set(o, g.time); if (r[0] === "d") g.meet("shark");
      if (r[0] === "d") { o.mesh.position.set(o.x, o.y, o.z); o.mesh.rotation.set(0, r[5], 0); } else { o.rest = false; o.mesh.position.set(o.x, o.y, o.z); o.mesh.rotation.set(0, o.ry, 0); }
    }
    for (const [o, t] of q.holds) if (g.time - t > 1) drop(q, o);
  }
  const drop = (q, o) => { q.holds.delete(o); if (o.held === HELD) Object.assign(o, { held: null, vx: 0, vy: 0, vz: 0, rest: false, air: true, freed: g.time + 0.5 }); };
  // Set down somewhere by somebody else: shake it off, then go home
  function* home(p) {
    p.squash = -0.2; yield [0.4, (k) => { p.squash = -0.2 * (1 - k); }];
    p.squash = 0; if (Math.random() < 0.6) p.say(pick(["Again! Again!", "Ten out of ten.", "I saw my whole house."]), 2);
    yield 3.5;
    const [x, z] = p.home;
    if (Math.hypot(x - p.x, z - p.z) < 0.5 && Math.abs(p.y - (p.y0 || 0)) < 0.05) return;
    g.fx.burst(p.x, p.y + p.h * 0.5, p.z, 20, { speed: 1.2, up: 1, size: 0.05, life: 0.7 });
    p.x = x; p.z = z; p.y = p.y0 || 0;
    g.fx.burst(p.x, p.y + p.h * 0.5, p.z, 20, { speed: 1.2, up: 1, size: 0.05, life: 0.7 }); Sound.play("sparkle", p.mid());
  }
  function unwrap(rows, ids) { // presents, as the lead has them
    for (const r of rows) {
      if (!num(...r)) continue;
      let p = g.presents.find((q) => q.nid === r[0]) || g.presents.find((q) => !q.nid && !q.held);
      if (!p) { p = { mesh: new THREE.Mesh(g.presentGeo[0], g.presentMat), vx: 0, vy: 0, vz: 0, wy: 0, held: null, r: 0.22, s: 1, x: r[2], y: r[3], z: r[4], ry: r[5] }; p.mid = () => new THREE.Vector3(p.x, p.y + 0.12, p.z); village.add(p.mesh); g.presents.push(p); }
      p.nid = r[0]; p.mesh.geometry = g.presentGeo[r[1]] || g.presentGeo[0];
      if ((p.held && p.held !== HELD) || held.includes(p)) continue;
      if (g.time < (p.loose || 0)) { p.to = r; continue; }
      p.to = r; p.held = r[6] ? HELD : null;
    }
    if (ids) for (let i = g.presents.length - 1; i >= 0; i--) { const p = g.presents[i]; if (!ids.includes(p.nid) && !(p.held && p.held !== HELD)) { village.remove(p.mesh); g.presents.splice(i, 1); } }
  }
  function parcels(dt) {
    const k = 1 - Math.exp(-dt * 13);
    for (const p of g.presents) {
      const r = p.to;
      if (!r || (p.held && p.held !== HELD) || g.time < (p.loose || 0)) continue;
      const j = Math.hypot(p.x - r[2], p.z - r[4]) > 3 ? 1 : k;
      p.held = r[6] ? HELD : null; p.rest = true; // it's not for you to say where it falls
      p.x += (r[2] - p.x) * j; p.y += (r[3] - p.y) * j; p.z += (r[4] - p.z) * j; p.ry += (r[5] - p.ry) * j;
      p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.set(0, p.ry, 0);
    }
  }
  function settle(s) { // the state of the town
    if (s.n === 0 || s.n === 1) g.nightGoal = sky = s.n;
    if (s.m && !g.menorahLit) g.lightMenorah();
    if (s.d && !g.done) hush(finale);
    if (s.s && !g.snowmanUp) { g.snowman.pieces.hide(); g.snowman.body.visible = true; } g.snowmanUp = !!s.s;
    things.h.forEach((t, i) => { if (String(s.h)[i]) t.open = String(s.h)[i] === "1"; });
    people.forEach((p, i) => { const b = Number(String(s.f)[i]) || 0; p.gone = !!(b & 1); if (!holding(p)) p.carried = b & 2 ? "friend" : null; p.flat = !!(b & 4); });
    g.ducks.forEach((d, i) => { if (!d.held || d.held === HELD) d.held = String(s.k)[i] === "1" ? HELD : null; });
    if (red && Number.isFinite(s.u) && Math.abs(s.u - red.value) > 0.001) { const on = s.u > 0; if (Sound.dread) Sound.dread(on); red.value = Math.min(1, Math.max(0, s.u)); dusk(); }
  }
  const mingle = (ids) => { let more = false; for (const id of ids) if (typeof id === "string" && people.some((p) => p.id === id || id === "glims") && !g.met.has(id)) { if (lead) hush(() => g.meet(id)); else { g.met.add(id); more = true; } } if (more) g.board.paint(); };

  /* ------------------------------------------------------------ the door in */
  const api = {
    targets: [], get lead() { return lead; }, get following() { return following(); }, get id() { return net ? net.id : ""; }, get owner() { return !!(net && net.owner); },
    // Who's in the same game as you
    mates: (secs) => (net ? [...friends.values()].filter((q) => now() - q.seen < secs && q.w === where() && q.v === net.v) : []),
    // Could somebody join this game? 2: they're on their way in
    near: (id) => (net ? [...friends.values()] : []).reduce((n, q) => (now() - q.seen > QUIET || q.v !== net.v ? n : Math.max(n, q.w === "hall" && q.go === id ? 2 : q.w === "town" || q.w === "hall" ? 1 : 0)), 0), get friends() { return [...friends.values()].filter((q) => q.here).map((q) => q.f); },
    // send(text) returns false if the line is too busy. v: which version of the game this is
    join({ id, owner = false, v = "", send: out }) { net = { id, owner, v, send: out }; lead = synced = false; full = true; joined = now(); last = now(); events = []; },
    leave() { for (const id of [...friends.keys()]) api.part(id); net = null; lead = synced = false; },
    refresh() { full = true; }, // somebody missed a part
    // Someone's at the other end. What they call themselves is only for the tag above their head
    meet(id, { owner = false, slot = 0, name = "Friend" } = {}) {
      if (friends.has(id)) return;
      const f = makeFriend(g, scene, { slot, name: String(name).slice(0, 16), extras: mine });
      f.poke = (how) => { f.flash = 1; if (how === "snowball") return; f.wave(); tell("hi"); };
      friends.set(id, { id, owner: !!owner, f, seen: -99, here: false, lead: false, v: "", w: "", carries: new Map(), holds: new Map() });
      full = true;
    },
    part(id) {
      const q = friends.get(id);
      if (!q) return;
      for (const o of [...q.holds.keys()]) drop(q, o);
      grips(q, {}); friends.delete(id); q.f.remove(); if (alone()) { synced = false; if (net && !lead && where() === "town") { lead = false; claim = 0; } }
    },
    heard(id, text) {
      const q = friends.get(id);
      let m; try { m = JSON.parse(text); } catch { return; }
      if (!q || !m || !net || !Array.isArray(m.me) || m.me.length !== 28 || !num(...m.me)) return;
      const t = now(), town = m.w === "town" && where() === "town", same = m.v === net.v;
      Object.assign(q, { seen: t, v: m.v, w: m.w, go: m.go, lead: !!m.l && m.w === "town", here: m.w === "town" });
      q.f.pose(m.me); q.f.own(Array.isArray(m.m) ? m.m.filter((r) => num(...r)) : []);
      if (m.y && lead) full = true;
      if (same && team() && m.w === where()) { hush(() => { team().hear(q, m.b); for (const e of Array.isArray(m.e) ? m.e.slice(0, 160) : []) if (Array.isArray(e) && ["s", "t", "f"].includes(e[0])) does[e[0]](q, ...e.slice(1)); sparks(m.a); }); return; }
      if (!town || !same) { if (q.carries.size) grips(q, {}); return; }
      hush(() => {
        if (q.lead && lead) elect(t, true);
        if (q.lead && !lead) {
          if (m.full) { if (!synced) { synced = true; clean(); } }
          if (synced) { if (m.n) hear(m.n); if (m.g || m.ids) unwrap(m.g || [], m.ids); if (m.s) settle(m.s); }
        }
        if (Array.isArray(m.c)) mingle(m.c);
        for (const e of (Array.isArray(m.e) ? m.e : []).slice(0, 200)) if (Array.isArray(e) && Object.hasOwn(does, e[0])) try { does[e[0]](q, ...e.slice(1)); } catch (err) { console.warn("Together:", err); }
        grips(q, m);
        sparks(m.a);
      });
    },
    // While builder mode takes a picture: names and speech are nobody's business there
    hide(on) { for (const q of friends.values()) { q.f.hidden = on; } for (const b of g.bubbles.list) b.m.material.visible = !on; for (const m of scene.children) if (m.material && m.renderOrder === 19) m.material.visible = !on; },
    // Every frame, after the town has had its turn
    update(dt) {
      invite.update(dt, !!net && !host.busy && where() === "town" && !$hud.hidden && [...friends.values()].some((q) => q.w === "survival" && q.v === net.v && now() - q.seen < QUIET));
      api.targets = where() === "town" ? [...friends.values()].filter((q) => q.f.shown && !q.f.rides).map((q) => q.f) : [];
      if (invite.on) api.targets.push(invite);
      if (!net) return;
      const t = now(), at = where(), here = at === "town" && !$hud.hidden;
      if (t - last > 1 && !alone()) { if (lead) give(); synced = false; joined = t; } // you were away for a moment, and the town went on without you
      last = t;
      if (at !== was) { was = at; joined = t; if (at !== "town") { if (lead) give(); synced = false; } events = []; }
      for (const q of friends.values()) if (t - q.seen > QUIET) { if (q.here) { q.here = q.lead = false; grips(q, {}); } }
      if (alone()) { if (here) lead = true; else lead = false; synced = false; return; }
      elect(t, here);
      if (here) letGo();
      if (following() && here) { follow(dt); parcels(dt); if (sky >= 0 && g.nightGoal !== sky) { tell("n", (sky = g.nightGoal)); } } else sky = g.nightGoal;
      for (const q of friends.values()) {
        q.f.update(dt, g.head, !$hud.hidden && t - q.seen < GONE && q.w === at && (at === "town" || at === "hall" || (team() && team().shows(q))));
        const k = 1 - Math.exp(-dt * 13);
        for (const [p, r] of q.carries) if (lead || !following()) { p.x += (r[1] - p.x) * k; p.y += (r[2] - p.y) * k; p.z += (r[3] - p.z) * k; p.a = p.ta = r[4]; p.spin = 0; p.place(); p.body.rotation.x = r[5]; p.body.rotation.z = r[6]; }
        five(q);
      }
      if (here) { thrown(); hit(); }
      if ((due -= dt) <= 0) { due = Math.max(due + RATE, 0); if (!$hud.hidden) send(t, at); else { events = []; specks = []; } }
    },
  };
  // A snowball for you bursts on your coat, well before your eyes
  function hit() { for (const b of g.balls) if (b.live && b.from && !b.back) { const p = b.mesh.position; if (p.y > rig.position.y && p.y < g.head.y + 0.25 && Math.hypot(p.x - g.head.x, p.z - g.head.z) < 0.55) { splat(b); for (const h of hands) buzz(h, 0.8, 90); } } }
  // Two mittens meeting in the air
  let clap = 0;
  function five(q) {
    if (!g.vr || !q.f.shown || !q.f.vr || g.time < clap) return;
    for (const h of hands) if (h.src && !h.held) for (const a of q.f.arms) if (a.on && a.p.distanceTo(h.p) < 0.13 && h.p.y > rig.position.y + 0.8) { clap = g.time + 1.2; buzz(h, 1, 90); hush(() => { Sound.play("slap", h.p.clone()); g.fx.burst(h.p.x, h.p.y, h.p.z, 26, { speed: 1.6, up: 1, colors: [0xffd23f, 0xffffff, 0xff8bd0, 0x5ad1ff], size: 0.03, life: 0.8, glow: true }); }); return; }
  }
  return api;
}
