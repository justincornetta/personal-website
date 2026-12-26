// Subtitles, for whoever switches them on in the pause menu: a strip of words below the middle of the view that
// follows the head softly. The words come from the same list as the voices (voice/lines.json).
import * as THREE from "three";
import { clamp } from "./actor.js";

const V3 = THREE.Vector3, W = 1520, H = 220, WIDE = 0.90, FAR = 1.3, MAX = 84, KEY = "secret-santa-subtitles";

/** a long line comes in pieces, cut where the sentence takes a breath if it can be: [number of its first word, words] */
export function pieces(text) {
  const words = text.split(/\s+/).filter(Boolean), out = []; let i = 0, left = text.length;
  for (let k = Math.ceil(text.length / MAX); k > 0; k--) {
    let best = words.length, used = left, score = Infinity;
    if (k > 1) for (let j = i, n = 0; j < words.length - 1; j++) { n += words[j].length + 1; const s = Math.abs(n - left / k) - (/[,.;:!?]["”’)]?$/.test(words[j]) ? 14 : 0); if (n <= MAX && s < score) { score = s; best = j + 1; used = n; } }
    out.push([i, words.slice(i, best).join(" ")]); i = best; left -= used;
  }
  return out;
}

export class Subs {
  constructor(scene, camera) {
    this.camera = camera; const c = document.createElement("canvas"); c.width = W; c.height = H; this.x = c.getContext("2d");
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, (WIDE * H) / W), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }));
    this.m.renderOrder = 18; this.m.frustumCulled = false; this.m.visible = false; this.m.rotation.order = "YXZ"; scene.add(this.m);
    this.yaw = this.pitch = 0; this.now = null; this.p = new V3(); this.d = new V3(); this.cut = new Map();
    try { this.on = localStorage.getItem(KEY) === "1"; } catch { this.on = false; }
  }
  flip() { this.on = !this.on; try { localStorage.setItem(KEY, this.on ? "1" : "0"); } catch { /* a private window: it lasts as long as the page does */ } }
  write(text, told) {
    const { x } = this, wide = (q) => x.measureText(q).width, words = text.split(" "); let L = [text]; x.clearRect(0, 0, W, H); x.font = "600 60px Fredoka, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    if (wide(text) > W - 140) { let best = Infinity; for (let i = 1; i < words.length; i++) { const q = [words.slice(0, i).join(" "), words.slice(i).join(" ")], w = Math.max(...q.map(wide)); if (w < best) { best = w; L = q; } } }
    const w = Math.max(...L.map(wide)) + 84, h = L.length * 76 + 36; x.fillStyle = "rgba(20, 13, 8, .64)"; x.beginPath(); x.roundRect((W - w) / 2, (H - h) / 2, w, h, 36); x.fill();
    x.fillStyle = told ? "#fff8ea" : "#ffd874"; L.forEach((q, i) => x.fillText(q, W / 2, H / 2 + (i - (L.length - 1) / 2) * 76 + 4)); this.tex.needsUpdate = true;
  }
  /** the piece that belongs on screen at time t of this shot */
  at(shot, t) {
    let l = null; for (const q of shot.L) if (t >= q.at - 0.05 && t < q.at + q.dur + 0.45) l = q; if (!l) return null;
    let P = this.cut.get(l.text); if (!P) this.cut.set(l.text, (P = pieces(l.text))); let k = 0; while (k + 1 < P.length && t >= l.at + (l.w?.[P[k + 1][0]] ?? (l.dur * (k + 1)) / P.length) - 0.05) k++;
    return { l, text: P[k][1] };
  }
  tick(dt, shot, t, show) {
    const q = this.on && show && shot ? this.at(shot, t) : null; if (!q) { this.m.visible = false; this.now = null; return; }
    if (this.now?.l !== q.l || this.now.text !== q.text) this.write(q.text, q.l.who === "narr"); this.now = q;
    const { p, d, m } = this; this.camera.getWorldPosition(p); this.camera.getWorldDirection(d); let y = Math.atan2(-d.x, -d.z) - this.yaw, u = Math.asin(clamp(d.y, -1, 1)) - this.pitch; y = Math.atan2(Math.sin(y), Math.cos(y));
    if (!m.visible) { this.yaw += y; this.pitch += u; m.visible = true; } else { const k = 1 - Math.exp(-dt * 6); this.yaw += (y - clamp(y, -0.12, 0.12)) * k; this.pitch += (u - clamp(u, -0.14, 0.14)) * k; } // small nods don't move it
    const a = clamp(this.pitch, -0.7, 0.5) - 0.33, c = Math.cos(a) * FAR; m.position.set(p.x - Math.sin(this.yaw) * c, p.y + Math.sin(a) * FAR, p.z - Math.cos(this.yaw) * c); m.rotation.set(a, this.yaw, 0);
  }
}
