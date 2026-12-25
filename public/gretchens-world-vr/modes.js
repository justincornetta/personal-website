// The games you can play in Gretchen's World. One runs at a time and the town
// waits while it does. This file loads them, starts them, pauses them and
// brings you back.
//
// A game is a class in a file of its own. `new Game(kit)` has to be quick. Then:
//   async load(progress)  builds everything in small steps, so the loading
//                    screen stays smooth: progress(0 to 1, "what's going on"),
//                    then `await kit.breathe()` after each step. It ends with
//                    `await kit.warm(...groups)`, so nothing loads mid-game.
//   start(vr)        puts the player in place and sets `on`
//   tick(dt, { vr }) every frame, but never while paused
//   stop()           tidies up, clears `on` and calls kit.exit()
// To end a game from its own menu, call kit.leave("town"): that closes the
// player's eyes first, and then calls stop().
// And only if the game needs them:
//   press(hand, "trigger" | "grip", down)    key(code, down)
//   pointer("down" | "up" | "move" | "wheel" | "lock", event or lock state)
//   shade(shadows)   shadows.put(x, z, radius, height) for whatever moves
//   hold(on)         just paused (true) or carrying on (false)
//   over             true once it has ended, so there is nothing left to pause
//   crowd            the townspeople stay in sight, and the game places them
//   grabs            on a screen: the game has the mouse, and losing it pauses
//   speed            on a screen: how fast the keys walk (it sets `moving`)
//   ownsCamera       on a screen: the game does its own looking and walking
import * as THREE from "three";
import { Board } from "./fx.js";
import { Sound } from "./sound.js";

export const GAMES = [
  { id: "survival", name: "Survival", file: () => import("./survival.js") },
  { id: "boxing", name: "Boxing", file: () => import("./boxing.js") },
];

const $ = (id) => document.getElementById(id);

export class Host {
  constructor(kit) {
    this.kit = Object.assign(kit, { breathe: () => new Promise((r) => this.waiting.push(r)), warm: (...q) => this.warm(...q), exit: (to) => this.exit(to), leave: (to) => this.leave(to) });
    Object.assign(this, { cur: null, paused: false, busy: false, waiting: [], dark: 0, veil: null, told: new Map(), real: new Map(), menuWas: false });
    this.board = new Board(kit.scene, 900, 620, 0.0014, [{ id: "on", text: "Keep playing", x: 90, y: 230, w: 720, h: 140, col: "#3e8f3a" }, { id: "out", text: "Back to town", x: 90, y: 410, w: 720, h: 140, col: "#7f1219" }], "Paused");
  }
  get vr() { return this.kit.renderer.xr.isPresenting; }

  /* ------------------------------------------------------------ getting ready */
  async load(id, progress = () => {}) {
    const e = GAMES.find((q) => q.id === id);
    if (!e.game) {
      const { default: Game } = await e.file(), game = new Game(this.kit);
      await game.load(progress);
      e.game = game;
    }
    return e.game;
  }
  // Hand everything in these groups to the graphics chip ahead of time, a few
  // things per frame, drawn as specks too small to see.
  async warm(...groups) {
    const all = [], root = new THREE.Group();
    for (const q of groups) q.traverse((o) => o.geometry && o.material && all.push(o));
    root.scale.setScalar(1e-4); this.kit.scene.add(root);
    for (let i = 0; i < all.length; i += 5) {
      const specks = all.slice(i, i + 5).map((o) => (o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, o.material, 1) : new THREE.Mesh(o.geometry, o.material)));
      for (const m of specks) { m.frustumCulled = false; root.add(m); }
      await this.kit.breathe();
      for (const m of specks) if (m.isInstancedMesh) m.dispose();
      root.clear();
    }
    this.kit.scene.remove(root);
  }
  // Close your eyes (1) or open them (0)
  fade(to, secs = 0.3) {
    if (this.veil) this.veil.done();
    return new Promise((done) => { this.veil = { from: this.dark, to, secs, t: 0, done }; });
  }

  /* ------------------------------------------------------------ in and out */
  async open(id) {
    if (this.busy) return;
    this.busy = true;
    const vr = this.kit.g.vr;
    try {
      await this.fade(1);
      const game = await this.load(id);
      if (vr === this.kit.g.vr) this.run(game);
    } finally { this.busy = false; this.fade(0); }
  }
  run(game) {
    if (this.cur) this.exit();
    this.cur = game; this.paused = false; this.told.clear(); this.real.clear();
    this.kit.leaveTown(!!game.crowd);
    game.start(this.kit.g.vr);
  }
  exit(to = "town") {
    const game = this.cur;
    if (!game) return; // (a game's stop() ends up here again, and that's fine)
    if (this.paused) this.pause(false);
    this.cur = null;
    if (game.on) game.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    this.kit.backToTown(to);
  }
  async leave(to) { // the same, but with your eyes closed
    if (this.busy) return;
    this.busy = true;
    await this.fade(1, 0.2); this.exit(to); this.fade(0); this.busy = false;
  }

  /* ------------------------------------------------------------ taking a break */
  pause(on) {
    const game = this.cur;
    if (!game || on === this.paused || (on && (game.over || this.busy))) return;
    this.paused = on;
    if (game.hold) game.hold(on);
    for (const h of this.kit.hands) h.beam.visible = h.dot.visible = false;
    if (this.vr) { if (on) this.board.hang(this.kit.g.head, this.kit.g.gaze, 1.5, -0.12); else this.board.hide(); }
    $("pause").hidden = !on || this.vr;
    if (on) return;
    this.board.hide();
    // whatever you let go of while it was paused, the game still thinks you hold
    for (const [k, f] of this.told) if (!this.real.get(k)) { f(); this.told.delete(k); }
  }
  // Pass a press on, and remember it in case you pause before letting go.
  send(k, down, tell) {
    this.real.set(k, down);
    if (this.paused || !this.cur) return;
    if (down) this.told.set(k, () => tell(false)); else this.told.delete(k);
    tell(down);
  }
  press(h, what, down) {
    if (this.paused) { if (what === "trigger" && down) this.choose(this.board.aim(h.o, h.d)); }
    this.send(h.i + what, down, (d) => this.cur.press && this.cur.press(h, what, d));
  }
  key(code, down) {
    if (code === "Escape" && down && !this.paused) { this.pause(true); return; }
    this.send(code, down, (d) => this.cur.key && this.cur.key(code, d));
  }
  pointer(kind, e) {
    const game = this.cur, tell = (k, q) => game.pointer && game.pointer(k, q);
    if (kind === "down" || kind === "up") {
      if (kind === "down" && game.grabs && !this.paused && !document.pointerLockElement) this.kit.lock();
      const { button } = e;
      this.send("mouse" + button, kind === "down", (d) => tell(d ? "down" : "up", d === (kind === "down") ? e : { button }));
    } else if (kind === "lock") { tell(kind, e); if (!e && game.grabs && !game.over) this.pause(true); } else if (!this.paused) tell(kind, e);
  }
  choose(b) { if (!b) return; Sound.play("ding"); if (b.id === "on") this.pause(false); else this.leave("town"); }

  /* ------------------------------------------------------------ every frame */
  tick(dt) {
    const v = this.veil, game = this.cur, { hands, g } = this.kit;
    if (v) { v.t += dt; const k = Math.min(1, v.t / v.secs); this.dark = v.from + (v.to - v.from) * k; if (k >= 1) { this.veil = null; v.done(); } }
    if (game) {
      if (this.vr) { // X on the left controller, or its menu button
        const h = hands.find((q) => q.src && q.src.handedness === "left"), b = h && h.src.gamepad ? h.src.gamepad.buttons : [], now = [4, 12].some((i) => b[i] && b[i].pressed);
        if (now && !this.menuWas) this.pause(!this.paused);
        this.menuWas = now;
      }
      if (this.paused) {
        if (this.vr) {
          this.kit.track();
          this.board.clear();
          for (const h of hands) { if (!h.src) continue; const at = this.board.aim(h.o, h.d); h.beam.visible = true; h.beam.scale.set(0.0035, 0.0035, at ? this.board.dist : 1.4); }
          this.board.paint();
        }
      } else if (!this.vr || this.kit.renderer.xr.getSession().visibilityState === "visible") game.tick(dt, { vr: g.vr });
    }
    this.beat();
  }
  beat() { for (const r of this.waiting.splice(0)) r(); }
}
