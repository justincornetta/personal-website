// The games you can play in Gretchen's World. One runs at a time and the town
// waits while it does. This file loads them, starts them, pauses them and
// brings you back. You choose between them in the hall beyond the gate, which
// runs like a game itself (hall.js).
//
// A game is a class in a file of its own. `new Game(kit)` has to be quick. Then:
//   async load(progress)  builds everything in small steps, so the loading
//                    screen stays smooth: progress(0 to 1, "what's going on"),
//                    then `await kit.breathe()` after each step. It ends with
//                    `await kit.warm(...groups)`, so nothing loads mid-game.
//   start(vr)        puts the player in place and sets `on`
//   tick(dt, { vr }) every frame, but never while paused
//   stop()           tidies up, clears `on` and calls kit.exit()
// To end a game from its own menu, call kit.leave("town"), or kit.leave("hall")
// to choose another: that closes the player's eyes first, and then calls stop().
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
//   elsewhere        it isn't set in the town, so the town is out of sight
import * as THREE from "three";
import { Board } from "./fx.js";
import { Sound } from "./sound.js";

// What the globes in the hall say. needs(vr): can it be played here at all?
const aims = (vr) => vr || matchMedia("(any-pointer: fine)").matches;
export const GAMES = [
  {
    id: "survival", name: "Survival", line: "The whole town against you", col: 0xff6a4d, needs: aims, file: () => import("./survival.js"),
    tips: (vr) => (vr ? ["Right trigger fires. Right grip reloads.", "Raise your left hand and you have a shield.", "Squeeze the left grip for a bomb. Let go to throw it.", "A or B changes weapon.", "Bullets bounce off Earl while his lid is on.", "Otis can't steer. Stand in front of something solid.", "Press X on the left to take a break."] : ["Click to fire, R to reload.", "Hold Shift or right click for the shield.", "Space throws a bomb. 1 to 4 change weapon.", "Bullets bounce off Earl while his lid is on.", "Otis can't steer. Stand in front of something solid.", "Press Escape to take a break."]),
  },
  {
    id: "boxing", name: "Boxing", line: "Three rounds in the cage", col: 0xffc94d, file: () => import("./boxing.js"),
    tips: (vr) => ["Everyone has a habit. Find it.", "Tired punches are weak punches. Take a breath.", "Not in the mood? You can just watch.", ...(vr ? ["Really punch. Faster hits harder.", "Gloves up in front of your face to block.", "Lean, duck, or step out of the way."] : ["Left and right click punch. The right hits harder.", "Hold Shift to block. Q and E slip, C ducks."])],
  },
];

const $ = (id) => document.getElementById(id);
const DUSK = 0x05070f, SEA = 0x06202c; // what you see with your eyes shut: ordinary dark, and the dark between here and the hall

export class Host {
  constructor(kit) {
    this.kit = Object.assign(kit, { breathe: () => new Promise((r) => this.waiting.push(r)), warm: (...q) => this.warm(...q), exit: (to) => this.exit(to), paused: () => this.paused, leave: (to) => this.leave(to) });
    Object.assign(this, { cur: null, paused: false, busy: false, waiting: [], dark: 0, tint: DUSK, veil: null, hall: null, told: new Map(), real: new Map(), menuWas: false });
    this.board = new Board(kit.scene, 900, 620, 0.0014, [{ id: "on", text: "Keep playing", x: 90, y: 230, w: 720, h: 140, col: "#3e8f3a" }, { id: "out", text: "Back to town", x: 90, y: 410, w: 720, h: 140, col: "#7f1219" }], "Paused");
  }
  get vr() { return this.kit.renderer.xr.isPresenting; }

  /* ------------------------------------------------------------ getting ready */
  load(id, progress = () => {}) {
    const e = GAMES.find((q) => q.id === id);
    e.progress = progress; // (you may have wandered off and come back since it started)
    if (!e.loading) {
      e.loading = (async () => {
        const { default: Game } = await e.file(), game = new Game(this.kit);
        await game.load((k, text) => e.progress(k, text));
        return (e.game = game);
      })();
      e.loading.catch(() => { e.loading = null; }); // so you can try again
    }
    return e.loading;
  }
  // Hand everything in these groups to the graphics chip ahead of time, a few
  // things per frame, drawn as specks too small to see.
  async warm(...groups) {
    const all = [], root = new THREE.Group();
    for (const q of groups) q.traverse((o) => o.geometry && o.material && all.push(o));
    root.scale.setScalar(1e-4); this.kit.scene.add(root);
    for (let i = 0; i < all.length; i += 5) {
      const specks = all.slice(i, i + 5).map((o) => {
        if (!o.isInstancedMesh) return new THREE.Mesh(o.geometry, o.material);
        const m = new THREE.InstancedMesh(o.geometry, o.material, 1);
        if (o.instanceColor) m.setColorAt(0, new THREE.Color()); // tinted copies have a shader of their own
        return m;
      });
      for (const m of specks) { m.frustumCulled = false; root.add(m); }
      await this.kit.breathe();
      for (const m of specks) if (m.isInstancedMesh) m.dispose();
      root.clear();
    }
    this.kit.scene.remove(root);
  }
  // Close your eyes (1) or open them (0)
  fade(to, secs = 0.3, tint) {
    if (this.veil) this.veil.done();
    if (tint) this.tint = tint; else if (to) this.tint = DUSK;
    return new Promise((done) => { this.veil = { from: this.dark, to, secs, t: 0, done }; });
  }

  /* ------------------------------------------------------------ in and out */
  // Through the gate, and straight on into a game if you already know which
  async enter(id) {
    if (this.busy || this.cur) return;
    this.busy = true;
    const vr = this.kit.g.vr;
    Sound.play("gate");
    for (const h of this.kit.hands) this.kit.buzz(h, 0.6, 300);
    await this.fade(1, 0.5, SEA);
    this.busy = false;
    if (vr === this.kit.g.vr && !$("hud").hidden) { this.run(this.hall); if (id) this.hall.pick(this.hall.globes.find((q) => q.id === id)); }
    this.fade(0, 0.9);
  }
  // Out of the hall: the globe has closed over you
  async swap(id) {
    if (this.busy) return;
    this.busy = true;
    await this.fade(1, 0.3, SEA);
    if (this.cur === this.hall) { if (id === "town") this.exit(); else this.run(GAMES.find((q) => q.id === id).game); }
    this.busy = false; this.fade(0, 0.7);
  }
  run(game) {
    if (this.cur) this.exit("next");
    this.cur = game; this.paused = false; this.told.clear(); this.real.clear();
    this.kit.leaveTown(game); document.body.classList.add("busy");
    game.start(this.kit.g.vr);
  }
  exit(to = "town") {
    const game = this.cur;
    if (!game) return; // (a game's stop() ends up here again, and that's fine)
    if (this.paused) this.pause(false);
    this.cur = null; document.body.classList.remove("busy");
    if (game.on) game.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    this.kit.backToTown(to);
  }
  async leave(to = "town") { // the same, but with your eyes closed
    if (this.busy) return;
    this.busy = true;
    await this.fade(1, 0.2);
    if (to === "hall") this.run(this.hall); else this.exit(to);
    this.busy = false; this.fade(0, 0.5);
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
    if (code === "Escape" && down && !this.paused && !this.cur.over) { this.pause(true); return; }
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
        if (now && !this.menuWas) { if (game === this.hall) this.leave("town"); else this.pause(!this.paused); }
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
