// Survival with somebody else. Every player's own game shows the fight and
// decides what hits that player. One of them, the lead, also decides what the
// town does: who comes, who they go for and who drops. The others show what the
// lead tells them, and send it their hits. If the lead takes a break or leaves,
// somebody else carries on from the same moment.
//
// Nobody dies while a friend is still standing. You go down, you can still fire
// the pistol, and your friend gets you up by staying next to you. If nobody
// comes in time you sit out until the next wave. All down at once and it's over.
//
// together.js carries the messages: it calls say() for what to send, and hear()
// with what comes in.
import * as THREE from "three";
import { canvasPlane } from "./fx.js";
import { Sound } from "./sound.js";

// Two can split the town up, cover each other and help each other up, so
// everyone takes more of a beating and hits harder: harder still after each wave
// that neither of you goes down in (heat, at most hot times), and more often while
// only one of you stands (rage). No single hit is raised past most.
// Set with simulated pairs, to win slightly less often than one player does.
export const TEAM = { tough: 2.2, small: 1.3, pace: 1, spite: 1.1, rage: 0.6, heat: 0.7, hot: 3, most: 55, mugs: 3, bleed: 20, help: 3, reach: 1.5, up: 50 };
const LOST = 3, ASK = 0.6; // seconds: until a silent friend no longer counts, and how long to wait for somebody to say that they lead
const V = () => new THREE.Vector3(), r3 = (n) => Math.round(n * 1000) / 1000, num = (...a) => a.every((n) => Number.isFinite(n) && Math.abs(n) < 1e5);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
const BITS = ["head", "blast", "melee", "close", "few"];
const SHOT = ["x", "y", "z", "vx", "vy", "vz", "g", "s", "len", "c", "dmg", "R", "fuse", "life", "trail", "size"], YES = ["snow", "milk", "glow"];

export class Team {
  constructor(b) {
    Object.assign(this, { b, g: b.g, mates: new Map(), lead: true, boss: null, run: 0, asked: 0, ev: [], n: 0, helps: 0, mine: 0, kills: 0, bleed: 0, up: 0, heat: 0, clean: true, at: 0, took: new Set(), echo: false });
  }
  get line() { return this.g.together; }
  get me() { return this.line ? this.line.id : ""; }
  get follows() { return !this.lead; }
  get company() { return this.mates.size > 0; }
  get idle() { return this.b.brief || this.b.paused(); } // looking at a menu: the town leaves you alone
  get list() { return [...this.mates.values()]; }
  tell(...e) { if (this.company && !this.echo && this.ev.length < 240) this.ev.push(e); }
  hush(fn) { const was = this.echo; this.echo = true; try { return fn(); } finally { this.echo = was; } }

  /* ------------------------------------------------------------ who's here, and who leads */
  begin(how) {
    const again = this.b.over || how === "again", runs = this.list.map((q) => q.run);
    Object.assign(this, { helps: 0, mine: 0, bleed: 0, up: 0, heat: 0, clean: true, at: 0, ev: [] }); this.took.clear();
    for (const q of this.list) { q.ko = 0; q.hp = 100; }
    if (how === "follow") return;
    this.sync(true);
    if (this.company && !again) { this.lead = false; this.run = 0; this.boss = null; this.asked = this.g.time; } // somebody may have started already
    else { this.lead = true; this.boss = null; this.run = Math.max(this.run, 0, ...runs) + 1; }
  }
  end() { for (const q of this.list) this.lose(q); this.lead = true; this.boss = null; }
  sync(quiet) { // who's in this with you?
    const here = this.line ? this.line.mates(LOST) : [];
    for (const q of here) if (!this.mates.has(q.id)) this.meet(q, quiet);
    for (const q of this.list) if (!here.includes(q.q)) { this.lose(q); if (!this.b.over) { this.b.announce("You're on your own", "Your friend has left the fight.", 2.6, "#ffe07a"); if (this.b.ko) this.stand(40); } }
  }
  meet(q, quiet) {
    const b = this.b, guns = b.arms.guns.map((w) => { const k = new THREE.Group(); k.add(w.mesh.clone()); k.visible = false; b.scene.add(k); return k; }), shield = b.arms.shield.children[0].clone(); shield.visible = false; b.scene.add(shield);
    const tag = canvasPlane(512, 150, 0.0013); tag.m.renderOrder = 31; tag.m.material.depthTest = false; tag.m.visible = false; b.scene.add(tag.m);
    const ring = (r0, r1, o) => { const e = new THREE.RingGeometry(r0, r1, 40); e.rotateX(-Math.PI / 2); const m = new THREE.Mesh(e, new THREE.MeshBasicMaterial({ color: 0x9dff7a, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 8; m.visible = false; b.scene.add(m); return m; };
    this.mates.set(q.id, { id: q.id, q, f: q.f, owner: q.owner, hp: 100, ko: 0, bleed: 0, up: 0, idle: false, lead: false, run: 0, over: null, heard: false, gun: -1, guns, shield, tag, rings: [ring(0.95, 1, 0.9), ring(0, 0.95, 0.3)], at: { p: V(), q: new THREE.Quaternion() }, sat: { p: V(), q: new THREE.Quaternion() }, flash: 0, nav: null, navAt: 0, pal: { you: true, id: q.id, name: "your friend's bomb" } });
    if (!quiet && !this.b.over) { this.b.announce("Your friend is here!", "The town will fight harder.", 2.6, "#9dff7a"); Sound.play("found"); }
    this.b.hud();
  }
  lose(q) { this.mates.delete(q.id); const s = this.b.scene; for (const o of [...q.guns, q.shield, q.tag.m, ...q.rings]) s.remove(o); q.tag.m.geometry.dispose(); q.tag.m.material.dispose(); q.tag.tex.dispose(); for (const r of q.rings) { r.geometry.dispose(); r.material.dispose(); } this.b.hud(); }
  above(q) { return q.owner === this.line.owner ? q.id < this.me : q.owner; }
  elect() {
    const all = this.list.filter((q) => q.heard), up = all.filter((q) => !q.idle), t = this.g.time;
    if (!this.company) { if (!this.lead) this.take(); return; }
    const boss = up.filter((q) => q.lead).sort((x, y) => y.run - x.run)[0];
    if (this.lead) { if ((this.idle && up.length) || (boss && (boss.run > this.run || (boss.run === this.run && this.above(boss))))) this.give(); return; }
    if (boss) {
      this.asked = 0;
      if (boss.over && !this.run && !this.idle) { this.run = boss.run + 1; this.take(); } // theirs is over. Start a new one, and they come along
      else this.boss = boss.id;
      return;
    }
    this.boss = null; this.asked ||= t;
    if ((this.idle && up.length) || (up.some((q) => this.above(q)) && t - this.asked < ASK * 3)) return;
    if (t - this.asked > ASK) { this.run ||= Math.max(0, ...all.map((q) => q.run)) + 1; this.take(); }
  }
  give() { this.lead = false; this.boss = null; this.asked = this.g.time; for (const f of this.b.foes) f.to = null; }
  take() { // carry on from here
    const b = this.b; this.lead = true; this.boss = null; this.asked = 0; this.run ||= 1;
    for (const f of b.foes) { f.to = null; if (f.live) { const { y } = f; f.calm(); if (f.fly) f.y = y; f.ta = f.a; } }
    b.resume();
  }

  /* ------------------------------------------------------------ who the town goes for */
  get standing() { const b = this.b, l = this.list.filter((q) => q.heard && !q.ko && !q.idle); return b.ko || this.idle ? l : [null, ...l]; } // null is you
  headOf(q) { return q ? q.f.head : this.b.own; }
  someone() { const l = this.standing; return l.length ? l[(Math.random() * l.length) | 0] : null; }
  // Everyone nobody may run through
  get heads() { return this.company ? [this.b.own, ...this.list.filter((q) => q.ko !== 2).map((q) => q.f.head)] : [this.b.own]; }
  aim(f) {
    const l = this.standing, b = this.b, busy = f.fn && !f.moving;
    if (!l.length) return null;
    if (l.includes(f.who) && (busy || b.time < f.whoTill)) return f.who;
    f.whoTill = b.time + rnd(2, 4);
    let best = l[0], d = 1e9;
    for (const q of l) { const h = this.headOf(q), n = b.foes.filter((e) => e !== f && e.live && e.who === q).length, k = Math.hypot(h.x - f.x, h.z - f.z) + n * 1.3 + (f.hitBy === (q ? q.id : "") ? -1.5 : 0); if (k < d) { d = k; best = q; } }
    return (f.who = best);
  }
  drive(f, dt) {
    if (!this.company) { f.who = null; f.update(dt); return; }
    const q = f.dead ? null : this.aim(f);
    if (q && (!q.nav || q.navAt < this.b.time)) { q.navAt = this.b.time + 0.3; q.nav ||= this.b.nav.twin(); q.nav.flood(q.f.head.x, q.f.head.z); }
    this.b.as(q, () => f.update(dt));
  }

  /* ------------------------------------------------------------ down, but not out */
  fall(from) { // true: somebody can still help you
    if (!this.company || (this.lead && !this.list.some((q) => q.heard && !q.ko))) return false;
    const b = this.b; b.ko = 1; b.hp = 0; this.bleed = TEAM.bleed; this.up = 0; this.shown = -1;
    b.arms.down = false; b.arms.pickGun(0); b.dropBomb(); Sound.play("dead"); this.why = from ? `${from.you ? "A bomb" : from.name} got you.` : "";
    b.hud(); return true;
  }
  stand(hp) { const b = this.b; b.ko = 0; b.hp = hp; b.last = b.time; b.grace = b.time + 2; b.red = 0; this.up = 0; b.sign.m.visible = false; b.signT = 0; Sound.play("slurp"); Sound.play("found"); for (const o of [false, true]) b.shake(0.8, 160, o); b.hud(); }
  wave() { if (this.b.ko) { this.stand(TEAM.up); this.b.announce("Back on your feet!", "Cocoa heals you. +2 bombs.", 3, "#9dff7a"); } } // everybody's back for the next one
  warm() { // a wave with nobody down: the next ones hit harder. Somebody down: they ease off again
    const b = this.b; if (b.ko || this.list.some((q) => q.ko)) { this.clean = false; }
    if (b.wave > this.at) { this.heat = this.clean ? Math.min(TEAM.hot, this.heat + 1) : 0; this.at = b.wave; this.clean = true; }
  }
  get spite() { return this.company ? TEAM.spite * (1 + TEAM.heat * this.heat) : 1; } // how much harder they hit the two of you
  step(dt) {
    const b = this.b;
    this.sync(); this.elect(); if (this.company) this.warm();
    if (b.ko === 1 && !b.over) {
      const near = this.list.some((q) => q.heard && !q.ko && !q.idle && Math.hypot(q.f.head.x - b.own.x, q.f.head.z - b.own.z) < TEAM.reach), any = this.list.some((q) => !q.idle);
      this.up = Math.max(0, this.up + (near ? dt / TEAM.help : -dt / 2));
      if (!near && any) this.bleed -= dt;
      const n = Math.ceil(this.bleed);
      if (this.up >= 1) { this.stand(TEAM.up); b.announce("You're up!", "", 1.6, "#9dff7a"); }
      else if (this.bleed <= 0) { b.ko = 2; b.arms.show(false); b.hud(); b.announce("You're out", b.wave < b.waves - 1 ? "You're back for the next wave." : "It's up to your friend now.", 5, "#ff6b5a"); }
      else if (n !== this.shown || near !== this.nearby) { const first = this.shown === -1; this.shown = n; this.nearby = near; b.announce(near ? "Hold on!" : "You're down!", near ? "Your friend is helping you up." : first && this.why ? `${this.why} Your friend can help you up.` : `Your friend can help you up. ${n}`, 1.6, near ? "#9dff7a" : "#ff6b5a", !first); }
    }
    if (this.lead && this.company && !b.over && b.ko && this.list.every((q) => q.heard && q.ko)) b.lose(null);
    for (const q of this.list) this.draw(q, dt);
  }
  draw(q, dt) {
    const b = this.b, show = q.f.shown && q.heard, k = 1 - Math.exp(-dt * 20), eye = b.own, clear = (p) => p.distanceTo(eye) > 0.32;
    q.flash = Math.max(0, q.flash - dt);
    q.guns.forEach((m, i) => { const on = show && i === q.gun && clear(q.at.p); if (on) { const j = m.visible ? k : 1; m.position.lerp(q.at.p, j); m.quaternion.slerp(q.at.q, j); } m.visible = on; });
    const s = q.shield, on = show && q.shielded && clear(q.sat.p); if (on) { const j = s.visible ? k : 1; s.position.lerp(q.sat.p, j); s.quaternion.slerp(q.sat.q, j); } s.visible = on;
    const down = show && q.ko === 1 && !b.over, h = q.f.head, t = q.tag, n = q.up > 0.02 ? `Helping ${Math.round(q.up * 100)}%` : `Help! ${Math.ceil(q.bleed)}`;
    for (const r of q.rings) { r.visible = down; r.position.set(h.x, 0.024, h.z); }
    q.rings[0].scale.setScalar(TEAM.reach); q.rings[1].scale.setScalar(Math.max(0.01, TEAM.reach * q.up));
    t.m.visible = down;
    if (!down) return;
    if (t.said !== n) { t.said = n; const { g, c } = t; g.clearRect(0, 0, c.width, c.height); g.fillStyle = "#1a1a1a"; g.fillRect(0, 0, 512, 150); g.fillStyle = q.up > 0.02 ? "#3e8f3a" : "#b3202a"; g.fillRect(8, 8, 496, 134); g.fillStyle = "#fff"; g.font = "58px Monocraft, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(n, 256, 78, 470); t.tex.needsUpdate = true; }
    const d = Math.max(1, Math.min(6, h.distanceTo(eye) / 2.2)); t.m.position.set(h.x, h.y + 0.75 + 0.16 * d, h.z); t.m.scale.setScalar(d); t.m.lookAt(eye.x, t.m.position.y, eye.z);
  }
  shows(q) { const m = this.mates.get(q.id); return !!m && m.ko !== 2; }

  /* ------------------------------------------------------------ what gets sent */
  // Your head and hands, as together.js sends them. At a screen your hands hold what you hold
  pose(m) {
    const b = this.b, a = b.arms, w = a.cur;
    if (!b.vr && a.shown) { const put = (o, p, q) => { m[o] = 1; m[o + 1] = 0; m[o + 2] = r3(p.x); m[o + 3] = r3(p.y); m[o + 4] = r3(p.z); m[o + 5] = r3(q.x); m[o + 6] = r3(q.y); m[o + 7] = r3(q.z); m[o + 8] = r3(q.w); }; put(19, w.root.position, w.root.quaternion); if (!b.ko) put(10, a.shield.position, w.root.quaternion); }
    this.low = b.ko === 1 ? (m[1] - m[7]) * 0.5 : 0;
    if (this.low) { m[1] = r3(m[1] - this.low); for (const o of [10, 19]) if (m[o]) m[o + 3] = r3(Math.max(m[7] + 0.1, m[o + 3] - this.low)); }
    return m;
  }
  say() {
    const b = this.b, a = b.arms, out = { r: this.run, h: Math.ceil(b.hp), k: b.ko };
    if (this.idle) { out.p = 1; if (this.lead && this.list.some((q) => q.heard && !q.idle)) this.give(); }
    if (b.ko === 1) { out.t = r3(this.bleed); out.u = r3(Math.min(1, this.up)); }
    if (a.shown) {
      const put = (o) => { o.matrixWorld.decompose(_p, _q, _s); return [r3(_p.x), r3(_p.y - this.low), r3(_p.z), r3(_q.x), r3(_q.y), r3(_q.z), r3(_q.w)]; };
      out.g = [a.i, ...put(a.cur.tilt)]; if (a.shield.visible) { a.shield.updateMatrixWorld(true); out.s = put(a.shield); }
    }
    if (this.lead) {
      const f = [], d = [];
      b.foes.forEach((e, i) => {
        if (e.out || e.dead) { if (b.used.has(e)) d.push(i); return; }
        const prop = e.axe || e.cork;
        f.push([i, Math.ceil(e.hp), Math.round(e.max), (e.moving ? 1 : 0) + (e.shut ? 2 : 0) + (e.held ? 4 : 0) + (prop && !prop.visible ? 8 : 0) + (e.stun > 0 ? 16 : 0), r3(e.x), r3(e.y), r3(e.z), r3(e.a), r3(e.up), r3(e.spin), r3(e.roll), r3(e.lean), r3(e.squash), r3(e.arm), r3(e.blink || 0)]);
      });
      out.l = { t: r3(b.time), w: b.wave, wt: r3(b.waveT), re: r3(b.rest), n: b.left, k: b.kills, su: b.supplies, o: b.over || 0, f, d, m: b.mugs.map((m) => [m.id, r3(m.x), r3(m.z)]) };
    }
    if (this.ev.length) out.e = this.ev;
    this.ev = [];
    return out;
  }
  hit(f, n, p, d, c, o) { this.tell("h", f.n, r3(n), r3(p.x), r3(p.y), r3(p.z), r3(d.x), r3(d.y), r3(d.z), c.x, c.y, c.z, BITS.reduce((k, w, i) => k + (o[w] ? 1 << i : 0), 0), o.bite || 1.6, o.push || 1); }
  died(f, how, d) { if (this.lead) this.tell("x", f.n, how, r3(f.x), r3(f.y), r3(f.z), r3(d.x), r3(d.z), f.hitBy || this.me); }
  shot(q) { if (!this.lead || !this.company) return; q.id = `${this.me}:${++this.n}`; const o = { i: q.id, by: q.by ? q.by.n : -1 }; if (q.kind) o.kind = q.kind; for (const k of SHOT) if (Number.isFinite(q[k])) o[k] = r3(q[k]); for (const k of YES) if (q[k]) o[k] = 1; if (q.spin) o.spin = q.spin; this.tell("s", o); }

  /* ------------------------------------------------------------ what comes in */
  hear(q, m) {
    const p = this.mates.get(q.id), b = this.b;
    if (!p || !m || typeof m !== "object" || !num(m.r, m.h, m.k)) return;
    const was = p.ko, hp = p.hp;
    Object.assign(p, { heard: true, run: m.r, hp: Math.max(0, Math.min(100, m.h)), ko: m.k, idle: !!m.p, bleed: Number(m.t) || 0, up: Number(m.u) || 0, lead: !!m.l, over: (m.l && m.l.o) || null, shielded: false, gun: -1 });
    if (Array.isArray(m.g) && num(...m.g) && m.g.length === 8) { p.gun = m.g[0]; p.at.p.set(m.g[1], m.g[2], m.g[3]); p.at.q.set(m.g[4], m.g[5], m.g[6], m.g[7]).normalize(); }
    if (Array.isArray(m.s) && num(...m.s) && m.s.length === 7) { p.shielded = true; p.sat.p.set(m.s[0], m.s[1], m.s[2]); p.sat.q.set(m.s[3], m.s[4], m.s[5], m.s[6]).normalize(); }
    if (was !== p.ko || hp !== p.hp) b.hud();
    if (was === 1 && !p.ko && !b.ko && m.r === this.run && Math.hypot(p.f.head.x - b.own.x, p.f.head.z - b.own.z) < TEAM.reach + 0.6) { this.helps++; Sound.play("found"); b.shake(0.6, 120); }
    if (!was && p.ko === 1) { Sound.play("nope"); if (!b.ko && !b.over) b.announce("Your friend is down!", "Stay next to them to help them up.", 2.6, "#ff6b5a"); }
    const boss = m.l && !this.lead && this.boss === q.id;
    if (boss && m.r !== this.run) { this.run = m.r; if (b.wave >= 0 || b.over) b.restart(); }
    if (m.r !== this.run) return;
    this.hush(() => {
      for (const e of (Array.isArray(m.e) ? m.e : []).slice(0, 260)) if (Array.isArray(e) && Object.hasOwn(HEAR, e[0]) && (!b.paused() || e[0] === "x")) try { HEAR[e[0]](this, p, ...e.slice(1)); } catch (err) { console.warn("Survival together:", err); }
      if (boss) this.state(m.l);
    });
  }
  state(s) {
    const b = this.b;
    if (!num(s.t, s.w, s.wt, s.re, s.n, s.k, s.su) || !Array.isArray(s.f) || !Array.isArray(s.d) || !Array.isArray(s.m)) return;
    b.time = Math.abs(b.time - s.t) > 0.5 ? s.t : b.time; b.waveT = s.wt; b.rest = s.re;
    if (s.w !== b.wave && s.w >= 0 && s.w < b.waves) b.herald(s.w);
    if (s.su !== b.supplies) { if (s.su === b.supplies + 1) b.bonus(); b.supplies = s.su; }
    if (s.n !== b.left) b.hud();
    b.left = s.n; b.kills = s.k;
    for (const i of s.d) { const f = b.foes[i]; if (!f) continue; b.used.add(f); if (!f.out && !f.dead) f.die("blast", { x: 0, z: 0 }); }
    for (const r of s.f) {
      const f = Array.isArray(r) && r.length === 15 && num(...r) && b.foes[r[0]];
      if (!f || f.dead) continue;
      f.max = r[2];
      if (f.out) { b.used.add(f); f.spawn(r[4], r[6]); f.a = r[7]; if (f.home) this.g.snowman.visible = false; }
      f.hp = r[1]; f.to = r;
    }
    for (const r of s.m) if (Array.isArray(r) && num(r[1], r[2]) && !this.took.has(r[0]) && !b.mugs.some((m) => m.id === r[0])) b.mug(r[1], r[2], r[0]);
    for (const m of b.mugs) if (!s.m.some((r) => r[0] === m.id)) { m.gone = true; b.scene.remove(m.mesh); }
    if (s.o && !b.over) { if (s.o === "won") b.win(); else b.lose(null); }
  }
  // One of them, the way the lead has it
  mirror(f, dt) {
    const b = this.b, r = f.to;
    if (f.out) return;
    f.phase += dt * (f.moving ? 6 + f.sp * 3.4 : 4); f.flash = Math.max(0, f.flash - dt * 5); f.mat.uniforms.uHi.value = f.flash * 0.75 + (f.blink || 0);
    if (f.dirty && b.time > f.meshAt && b.meshed < 2) { b.meshed++; f.remesh(); }
    if (f.dead) { f.corpse(dt); return; }
    if (!r) return;
    const k = 1 - Math.exp(-dt * 15), far = Math.hypot(r[4] - f.x, r[6] - f.z) > 3, j = far ? 1 : k, to = (n, v, big = 2) => (Math.abs(v - n) > big ? v : n + (v - n) * k);
    f.moving = !!(r[3] & 1); f.shut = !!(r[3] & 2); f.held = !!(r[3] & 4); f.stun = r[3] & 16 ? 0.1 : 0;
    const prop = f.axe || f.cork; if (prop) prop.visible = !(r[3] & 8);
    f.x += (r[4] - f.x) * j; f.y += (r[5] - f.y) * j; f.z += (r[6] - f.z) * j; f.a = f.ta = f.a + wrapA(r[7] - f.a) * k; f.up = r[8] < 1 ? Math.max(f.up > r[8] + 0.2 ? 0 : f.up, r[8]) : Math.min(1, f.up + dt * 4);
    f.spin = to(f.spin, r[9]); f.roll = to(f.roll, r[10]); f.lean = to(f.lean, r[11]); f.squash = to(f.squash, r[12]); f.arm = to(f.arm, r[13]); f.blink = r[14];
    const dx = f.x - b.own.x, dz = f.z - b.own.z, d = Math.hypot(dx, dz); // nobody in your face, wherever the lead thinks you are
    if (d < f.room) { const e = d || 1; f.x = b.own.x + ((d ? dx : 1) / e) * f.room; f.z = b.own.z + (dz / e) * f.room; }
    if (f.kind === "robot") f.lid.rotation.x = -1.15 * Math.max(0, f.arm);
    const { x, y, z } = f; if (f.tick) f.tick(f, b, dt); Object.assign(f, { x, y, z });
    f.place();
  }
}
const _p = V(), _s = V(), _q = new THREE.Quaternion();

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const HEAR = {
  h(t, q, i, n, px, py, pz, dx, dy, dz, cx, cy, cz, bits, bite, push) { // they hit somebody
    const f = t.b.foes[i]; if (!f || f.out || !num(n, px, py, pz, dx, dy, dz, cx, cy, cz, bits, bite, push)) return;
    const o = { cube: { x: cx | 0, y: cy | 0, z: cz | 0 }, bite: Math.min(4, bite), push: Math.min(6, push), by: q.id }, p = vec(px, py, pz), d = vec(dx, dy, dz); BITS.forEach((w, k) => { o[w] = !!(bits & (1 << k)); });
    if (!o.blast) Sound.play(o.melee ? "chop" : o.head ? "crack" : "thud", p);
    if (t.lead) f.hit(Math.max(0, Math.min(200, n)), p, d, o); else f.mark(p, d, o, o.cube);
  },
  x(t, q, i, how, x, y, z, dx, dz, by) { const f = t.b.foes[i]; if (t.lead || !f || f.out || f.dead || !num(x, y, z, dx, dz)) return; if (Math.hypot(x - t.b.own.x, z - t.b.own.z) > f.room) Object.assign(f, { x, z }); f.y = y; f.hitBy = by === t.me ? "" : by; f.die(["blast", "head", "shot"].includes(how) ? how : "blast", { x: dx, z: dz }); },
  s(t, q, o) {
    if (t.lead || !o || !num(o.x, o.y, o.z, o.vx, o.vy, o.vz)) return;
    const k = { id: String(o.i), by: t.b.foes[o.by] || null }; if (Object.hasOwn(t.b.shapes, String(o.kind))) k.kind = o.kind;
    for (const n of SHOT) if (Number.isFinite(o[n])) k[n] = o[n]; for (const n of YES) k[n] = !!o[n]; if (Array.isArray(o.spin) && num(...o.spin)) k.spin = o.spin; t.b.shots.fire(k);
  },
  q(t, q, id, x, y, z, hit, mine) { const s = t.b.shots.list.find((e) => e.id === id && !e.dead); if (!s || !num(x, y, z)) return; Object.assign(s, { x, y, z }); if (mine) { s.mine = true; s.ghost = q; } if (s.mesh) t.b.shots.burst(s, !!hit); else s.dead = true; },
  r(t, q, id, ...n) { const s = t.b.shots.list.find((e) => e.id === id && !e.dead); if (!s || n.length !== 7 || !num(...n)) return; Object.assign(s, { x: n[0], y: n[1], z: n[2], vx: n[3], vy: n[4], vz: n[5], g: n[6], mine: true, ghost: q, rest: false }); Sound.play("clank", vec(...n)); },
  bt(t, q, id, ...n) { if (n.length !== 6 || !num(...n) || t.b.live.length > 24) return; const e = t.b.newBomb(n[0], n[1], n[2]); e.id = id; e.ghost = q; t.b.toss(e, vec(n[3], n[4], n[5])); },
  bx(t, q, id, x, y, z) { if (!num(x, y, z)) return; const e = t.b.live.find((o) => o.id === id && o.ghost); if (e) { e.gone = true; e.mesh.visible = false; t.b.scene.remove(e.mesh); } t.b.boom(x, y, z, 3, 125, q.pal, true); },
  bz(t, q, id) { const e = t.b.live.find((o) => o.id === id && !o.ghost && !o.held); if (e) e.t = 0; },
  f(t, q, i, x, y, z) { // they fired
    const b = t.b, w = b.arms.guns[i]; if (!w || w.melee || !num(x, y, z)) return;
    const m = w.muz.clone().applyQuaternion(q.at.q).add(q.at.p); b.streak(m, vec(x, y, z), w); b.light(m, 0.5, 4); Sound.play(w.sound, m.clone());
    b.fx.burst(m.x, m.y, m.z, 5, { speed: 0.7, up: 0.1, colors: [0xfff3c4, 0xffa42e], size: w.pump ? 0.09 : 0.055, life: 0.09, g: 0, glow: true, floor: false });
  },
  o(t, q, id, n, i, melee, lunge) { const f = t.b.foes[i]; if (id !== t.me || !f || !num(n)) return; if (t.b.wound(Math.max(0, Math.min(60, n)), f, !!melee) && lunge) { t.echo = false; t.tell("k", i); t.echo = true; } },
  k(t, q, i) { const f = t.b.foes[i]; if (!t.lead || !f || !f.live) return; const x = f.x - q.f.head.x, z = f.z - q.f.head.z, d = Math.hypot(x, z) || 1; f.stun = 1.1; f.push((x / d) * 4, (z / d) * 4); },
  l(t, q, x, z, R, dmg, i) { if (num(x, z, R, dmg)) t.b.slam(x, z, R, Math.min(60, dmg), t.b.foes[i]); },
  a(t, q, i, R, dmg) { const f = t.b.foes[i]; if (f && num(R, dmg)) t.b.scald(f, R, Math.min(60, dmg)); },
  w(t, q, x, z, R, secs) { if (num(x, z, R, secs)) t.b.warn(x, z, R, secs); },
  v(t, q, i, text, secs) { const f = t.b.foes[i]; if (f && !f.out) t.b.voice(f, String(text).slice(0, 80), Math.min(6, Number(secs) || 2)); },
  m(t, q, id) { if (t.lead) for (const m of t.b.mugs) if (m.id === id) { m.gone = true; t.b.scene.remove(m.mesh); } },
  sn(t) { if (t.lead) t.b.rouse(); },
};

/* ---------------------------------------------------------------- come along */
// A sign that appears in town when your friend is in there without you.
export function makeInvite(g, host, scene) {
  const { c, g: x, tex, m } = canvasPlane(760, 250, 0.0016), draw = (hot) => {
    x.clearRect(0, 0, c.width, c.height); x.fillStyle = "#1a1a1a"; x.fillRect(0, 0, 760, 250); x.fillStyle = hot ? "#d8343e" : "#b3202a"; x.fillRect(8, 8, 744, 234); x.textAlign = "center"; x.textBaseline = "middle";
    x.fillStyle = "#fff"; x.font = "700 82px 'Mountains of Christmas', serif"; x.fillText("Your friend needs help!", 380, 92, 700); x.fillStyle = "#ffe07a"; x.font = "36px Monocraft, monospace"; x.fillText("Join them in Survival", 380, 184, 700); tex.needsUpdate = true;
  };
  m.renderOrder = 18; m.visible = false; scene.add(m);
  const at = V(), it = { id: "invite", h: 0.42, rad: 0.62, hover: false, flash: 0, on: false, t: 0, was: null, mid: () => at, top: () => at, poke(how) { if (how !== "snowball" && it.on) host.enter("survival"); } };
  // where: in front of you at first, and by the gate if you leave it there
  it.update = (dt, wanted) => {
    if (wanted && !it.on) { const f = Math.hypot(g.gaze.x, g.gaze.z) || 1; it.t = 0; at.set(g.head.x + (g.gaze.x / f) * 2.3, g.head.y - 0.05, g.head.z + (g.gaze.z / f) * 2.3); it.was = null; Sound.play("bell3", at.clone()); }
    it.on = wanted; m.visible = wanted;
    if (!wanted) return;
    it.t += dt;
    if (it.t > 25) { const p = g.gate.mid(); at.set(p.x, 2.9, p.z); }
    if (it.hover !== it.was) draw((it.was = it.hover));
    m.position.copy(at); m.position.y += Math.sin(it.t * 2) * 0.02; m.scale.setScalar(it.t > 25 ? 1.6 : Math.min(1, it.t * 4)); m.lookAt(g.head.x, m.position.y, g.head.z);
  };
  return it;
}
