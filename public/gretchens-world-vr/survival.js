// Survival: the whole town against you. battle.js is the fight itself. This adds
// what it needs on an ordinary screen: the mouse, the keys, the numbers in the
// corners and the panel at the end.
import { Battle } from "./battle.js";

const $ = (id) => document.getElementById(id);

export default class Survival extends Battle {
  constructor(kit) {
    super(kit);
    this.raise = false; // the shield, on a screen
    $("again").addEventListener("click", () => { this.start(false, "again"); });
    $("leave2").addEventListener("click", () => this.leave("town"));
  }
  get grabs() { return this.on && !this.over; }
  get speed() { return this.over || this.ko === 1 ? 0 : this.raise ? 1.9 : 3; }

  start(vr, how) {
    this.raise = false; $("end").hidden = true; document.body.classList.add("fighting");
    super.start(vr, how);
    if (!vr) this.lock();
  }
  stop() { $("end").hidden = true; document.body.classList.remove("fighting"); super.stop(); }
  hold(on) { this.arms.show(!on && !this.over); if (on) this.arms.down = this.raise = false; }
  tick(dt, { vr }) { super.tick(dt, { vr, raise: this.raise }); }

  key(code, down) {
    if (code === "ShiftLeft") { this.raise = down; return; }
    if (!down || this.over) return;
    if (code === "KeyR") this.arms.reload();
    else if (code === "KeyG" || code === "Space") this.lobFlat();
    else if (/^Digit[1-4]$/.test(code)) this.arms.pickGun(Number(code[5]) - 1);
  }
  pointer(kind, e) {
    if (kind === "down" || kind === "up") { if (e.button === 2) this.raise = kind === "down"; else this.arms.down = kind === "down" && !this.over; }
    if (kind === "wheel" && !this.over && Math.abs(e.deltaY) > 4 && this.g.time > (this.wheelAt || 0)) { this.wheelAt = this.g.time + 0.14; this.arms.pickGun(this.arms.i + Math.sign(e.deltaY)); }
  }
  // Everything that moves gets a soft shadow
  shade(S) {
    for (const f of this.foes) if (!f.out) S.put(f.x, f.z, f.rad * 0.95 * f.up, f.y);
    for (const q of this.live) S.put(q.x, q.z, 0.12, q.y);
    for (const q of this.heads) S.put(q.x, q.z, q.r, q.y);
    for (const q of this.shots.list) if (!q.dead && q.mesh) S.put(q.x, q.z, 0.12, q.y);
  }

  // The numbers on screen (in the headset they are on the back of your shield)
  page(s) {
    if (this.vr) return;
    $("hp").style.width = `${(100 * s.hp) / s.max}%`; $("hp").style.background = s.col; $("hpn").textContent = s.hp;
    $("left").textContent = s.left; $("mate").textContent = s.mate; $("mates").hidden = !s.mate; $("bombs").textContent = s.bombs; $("gun").textContent = s.gun; $("ammo").textContent = s.ammo;
    [...$("slots").children].forEach((e, i) => e.classList.toggle("on", i === s.i));
  }
  done(over, stats) {
    if (this.vr) return;
    if (document.pointerLockElement) document.exitPointerLock();
    $("endt").textContent = over === "won" ? "The town is yours." : this.team.company ? "They got you both." : "You died."; $("end").classList.toggle("won", over === "won");
    $("stats").replaceChildren(...stats.flatMap(([k, v]) => { const a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; return [a, b]; }));
    $("end").hidden = false; $("again").focus();
  }
}
