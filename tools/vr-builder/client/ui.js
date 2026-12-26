// What builder mode shows inside the headset: the pointer and its marks, a
// caption, a tag on your left hand and a panel with buttons. Everything with
// words on it is a board: a canvas on a flat piece of nothing.
import * as T from "three";
import { ours, stage } from "./stage.js";

const INK = "#f7f0e8", DIM = "#b9b0c4", CARD = "#17141ff2", EDGE = "#ffffff2b", CORAL = "#d97757", KEY = "#2a2536", FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0), FWD = V(0, 0, 1);
const paint = (color, more = {}) => ours(new T.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...more }));
const put = (m, order) => { m.renderOrder = 9000 + order; m.frustumCulled = false; m.visible = false; stage.ui.add(m); return m; };

/* ---------------------------------------------------------------- your head */
export const eyes = V(), gaze = V(), level = V(); // where you are, where you look, and the same without up and down
export function look() {
  const m = stage.view[1].matrixWorld;
  eyes.setFromMatrixPosition(m); gaze.set(0, 0, -1).transformDirection(m);
  if (Math.hypot(gaze.x, gaze.z) > 0.15) level.set(gaze.x, 0, gaze.z).normalize();
}

/* ---------------------------------------------------------------- boards */
function wrap(g, text, width, most) {
  const out = [];
  let line = "";
  for (const w of String(text).split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (line && g.measureText(t).width > width) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  if (out.length > most) { out.length = most; while (g.measureText(`${out[most - 1]}…`).width > width) out[most - 1] = out[most - 1].slice(0, -1); out[most - 1] += "…"; }
  return out;
}
class Board {
  constructor(w, h, px, order) {
    const c = document.createElement("canvas");
    Object.assign(this, { w, h, px, c, g: c.getContext("2d") });
    c.width = Math.round(w * px); c.height = Math.round(h * px);
    this.tex = ours(new T.CanvasTexture(c)); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
    this.m = put(new T.Mesh(ours(new T.PlaneGeometry(w, h)), paint(0xffffff, { map: this.tex })), order);
  }
  draw(fn) { const { g, c } = this; g.clearRect(0, 0, c.width, c.height); g.textBaseline = "middle"; g.textAlign = "left"; fn(g, c.width, c.height); this.tex.needsUpdate = true; }
  card(x, y, w, h, r, fill = CARD, edge = EDGE, line = 3) { const { g } = this; g.beginPath(); g.roundRect(x + line, y + line, w - 2 * line, h - 2 * line, r); g.fillStyle = fill; g.fill(); if (edge) { g.lineWidth = line; g.strokeStyle = edge; g.stroke(); } }
  words(s, x, y, size, color = INK, weight = 500, align = "left") { const { g } = this; g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); }
  lines(s, size, width, most, weight = 500) { this.g.font = `${weight} ${size}px ${FONT}`; return wrap(this.g, s, width, most); }
  at(p, scale = 1) { this.m.position.copy(p); this.m.scale.setScalar(scale); this.m.up.copy(UP); this.m.lookAt(eyes); this.m.updateMatrixWorld(); }
  // Where a ray meets it, in pixels, and how far away that is
  hit(o, d) {
    const n = FWD.clone().applyQuaternion(this.m.quaternion), k = this.m.position.clone().sub(o).dot(n) / d.dot(n);
    if (!(k > 0)) return null;
    const p = o.clone().addScaledVector(d, k), q = p.clone().sub(this.m.position).applyQuaternion(this.m.quaternion.clone().invert());
    return { k, p, x: (q.x / this.w + 0.5) * this.c.width, y: (0.5 - q.y / this.h) * this.c.height, in: Math.abs(q.x) < this.w / 2 && Math.abs(q.y) < this.h / 2 };
  }
}

/* ---------------------------------------------------------------- the pointer */
const beam = put(new T.Mesh(ours(new T.BoxGeometry(1, 1, 1).translate(0, 0, -0.5)), paint(CORAL, { opacity: 0.8 })), 10);
const dot = put(new T.Mesh(ours(new T.CircleGeometry(1, 24)), paint(INK)), 30), ring = put(new T.Mesh(ours(new T.RingGeometry(0.82, 1, 40)), paint(CORAL, { side: T.DoubleSide })), 11);
const corners = put(new T.InstancedMesh(ours(new T.BoxGeometry(1, 1, 1)), paint(CORAL), 24), 11);
const label = new Board(0.6, 0.085, 1000, 20), pins = [1, 2, 3].map(() => new Board(0.1, 0.1, 900, 21));
const bar = new T.Object3D(), Z = V(0, 0, -1);
export const pointer = {
  hide() { for (const m of [beam, dot, ring, corners, label.m, ...pins.map((p) => p.m)]) m.visible = false; this.named = null; },
  // From a hand to p. In flat mode there's no hand, so there's no beam.
  ray(o, d, p, far = 6) {
    const k = p ? p.distanceTo(o) : far;
    beam.visible = stage.vr; beam.position.copy(o); beam.quaternion.setFromUnitVectors(Z, d); beam.scale.set(0.004, 0.004, Math.max(0.01, k));
    dot.visible = !!p; if (p) { dot.position.copy(p); dot.lookAt(eyes); dot.scale.setScalar(0.0055 * Math.max(0.5, p.distanceTo(eyes))); }
  },
  // t: what it's on. marks: what you've marked so far
  show(t, marks) {
    const far = t ? t.point.distanceTo(eyes) : 1;
    ring.visible = !!t && t.big; corners.visible = !!t && !t.big;
    if (ring.visible) { const n = t.hit.face ? t.hit.face.normal.clone().transformDirection(t.hit.object.matrixWorld) : FWD; ring.position.copy(t.point).addScaledVector(n, 0.01); ring.quaternion.setFromUnitVectors(FWD, n); ring.scale.setScalar(0.05 + 0.035 * far); }
    if (corners.visible) {
      const a = t.box.min.clone().subScalar(0.02), b = t.box.max.clone().addScalar(0.02), s = b.clone().sub(a), thick = 0.0035 * Math.max(0.7, far);
      let i = 0;
      for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) for (const k of ["x", "y", "z"]) {
        const long = Math.min(s[k] * 0.28, 0.3), dir = { x: x ? -1 : 1, y: y ? -1 : 1, z: z ? -1 : 1 }[k];
        bar.position.set(x ? b.x : a.x, y ? b.y : a.y, z ? b.z : a.z); bar.position[k] += (dir * long) / 2; bar.scale.setScalar(thick); bar.scale[k] = long + thick; bar.updateMatrix(); corners.setMatrixAt(i++, bar.matrix);
      }
      corners.instanceMatrix.needsUpdate = true;
    }
    const name = t && t.name;
    label.m.visible = !!name;
    if (name) {
      if (this.named !== name) { this.named = name; label.draw((g, w, h) => { g.font = `600 44px ${FONT}`; const s = wrap(g, name[0].toUpperCase() + name.slice(1), w - 60, 1)[0], n = g.measureText(s).width + 52; label.card((w - n) / 2, 0, n, h, 30); label.words(s, w / 2, h / 2 + 2, 44, INK, 600, "center"); }); }
      const p = t.big ? t.point.clone().addScaledVector(UP, 0.05 + 0.07 * far) : V((t.box.min.x + t.box.max.x) / 2, Math.min(t.box.max.y, eyes.y + far * 0.35), (t.box.min.z + t.box.max.z) / 2).addScaledVector(UP, 0.03 + 0.05 * far);
      label.at(p, 0.62 * Math.max(0.6, far));
    }
    pins.forEach((p, i) => {
      const m = marks[i], look = m && `${i}${m.sure}`;
      p.m.visible = !!m;
      if (!m) return;
      if (p.look !== look) { p.look = look; p.draw((g, w) => { g.beginPath(); g.arc(w / 2, w / 2, w * 0.42, 0, 7); g.fillStyle = m.sure ? CORAL : CARD; g.fill(); g.lineWidth = 6; g.strokeStyle = m.sure ? INK : CORAL; g.stroke(); p.words(String(i + 1), w / 2, w / 2 + 3, 52, INK, 700, "center"); }); }
      const k = m.point.distanceTo(eyes); p.at(m.point.clone().addScaledVector(UP, 0.03 * k), 0.55 * Math.max(0.5, k));
    });
  },
};

/* ---------------------------------------------------------------- a caption, low in front of you */
const card = new Board(0.92, 0.52, 1000, 40);
export const caption = {
  left: 0,
  say(title, text, secs = 5, color = CORAL) { // (what somebody asks for has to be readable to the end)
    this.left = secs; this.fresh = this.fresh || !card.m.visible;
    card.draw((g, w) => {
      const lines = card.lines(text, 38, w - 100, 9), h = 74 + lines.length * 48;
      card.card(0, 0, w, h, 34); card.words(title, 50, 44, 28, color, 700);
      lines.forEach((l, i) => card.words(l, 50, 92 + i * 48, 38));
    });
  },
  hush() { this.left = 0; card.m.visible = false; },
  update(dt) {
    if (this.left <= 0) return;
    this.left -= dt;
    const want = eyes.clone().addScaledVector(level, 1.22).addScaledVector(UP, -0.61), m = card.m;
    if (this.fresh) { m.position.copy(want); this.fresh = false; } else m.position.lerp(want, 1 - Math.exp(-dt * 3.2));
    card.at(m.position.clone());
    m.visible = this.left > 0; m.material.opacity = clamp(this.left * 3, 0, 1);
  },
};

/* ---------------------------------------------------------------- the tag on your left hand */
const tag = new Board(0.4, 0.06, 2200, 41), at = V(), aim = V(), turn = new T.Quaternion();
export const hand = {
  text: "", kind: "", wait: 0, t: 0,
  // kind: listen (with the microphone's level), work (something's going round) or plain
  show(text, kind = "plain") { if (text === this.text && kind === this.kind) return; Object.assign(this, { text, kind, wait: 0 }); },
  update(dt, loud) {
    tag.m.visible = !!this.text;
    if (!this.text) return;
    this.t += dt;
    if ((this.wait -= dt) <= 0) {
      this.wait = this.kind === "plain" ? Infinity : 0.08;
      tag.draw((g, w, h) => {
        const pad = this.kind === "plain" ? 44 : 116, s = tag.lines(this.text, 46, w - pad - 36, 1, 600)[0], n = Math.min(w, g.measureText(s).width + pad + 40), x = (w - n) / 2;
        tag.card(x, 0, n, h, h / 2 - 4); tag.words(s, x + pad, h / 2 + 3, 46, INK, 600);
        if (this.kind === "listen") for (let i = 0; i < 4; i++) { const k = 14 + clamp(loud * 9, 0, 1) * 62 * (0.55 + 0.45 * Math.sin(this.t * 13 + i * 1.7)); g.fillStyle = CORAL; g.beginPath(); g.roundRect(x + 38 + i * 17, h / 2 - k / 2, 10, k, 5); g.fill(); }
        if (this.kind === "work") { g.lineWidth = 9; g.lineCap = "round"; g.strokeStyle = CORAL; g.beginPath(); g.arc(x + 68, h / 2, 24, this.t * 5, this.t * 5 + 4.2); g.stroke(); }
      });
    }
    // Above the hand, or low on the left when it's out of sight
    if (stage.aim("left", at, aim, turn)) at.addScaledVector(UP, 0.105); else at.copy(eyes).addScaledVector(level, 0.6).add(V(level.z, 0, -level.x).multiplyScalar(0.28)).addScaledVector(UP, -0.26);
    tag.at(at, clamp(at.distanceTo(eyes) / 0.55, 0.8, 1.6));
  },
};

/* ---------------------------------------------------------------- the panel */
const desk = new Board(0.9, 0.78, 1100, 50);
export const panel = {
  open: false, keys: [], tall: 0, over: null, seen: "",
  up() { this.open = true; this.seen = ""; desk.at(eyes.clone().addScaledVector(level, 1).addScaledVector(UP, -0.15)); },
  down() { this.open = false; this.over = null; desk.m.visible = false; },
  // what: { title, text, note, keys: [{ label, sub, run, off, wide }], list }
  fill(what) {
    const look = JSON.stringify([what, this.over]);
    if (look === this.seen) return;
    this.seen = look;
    const w = desk.c.width, L = 56, wide = w - 2 * L, half = (wide - 24) / 2, tall = 104, list = (what.list || []).slice(-3).reverse();
    const text = desk.lines(what.text, 34, wide, what.most || 3);
    let x = L, y = 268 + Math.max(0, text.length - 3) * 44;
    this.keys = what.keys.map((k) => {
      if (k.wide && x > L) { x = L; y += tall + 20; }
      const at = { x, y, w: k.wide ? wide : half, h: tall };
      if (k.wide || x > L) { x = L; y += tall + 20; } else x += half + 24;
      return at;
    });
    if (x > L) y += tall + 20;
    this.tall = y + (list.length ? 66 + list.length * 38 : 24);
    desk.draw((g) => {
      desk.card(0, 0, w, this.tall, 44); desk.words(what.title, L, 68, 46, INK, 700); if (what.note) desk.words(what.note, w - L, 70, 28, DIM, 500, "right");
      text.forEach((s, i) => desk.words(s, L, 138 + i * 44, 34, DIM));
      what.keys.forEach((k, i) => {
        const b = this.keys[i], on = this.over === i && !k.off;
        desk.card(b.x, b.y, b.w, b.h, 26, on ? CORAL : KEY, on ? "#ffffff80" : EDGE);
        g.globalAlpha = k.off ? 0.55 : 1;
        desk.words(k.label, b.x + 32, b.y + (k.sub ? 38 : tall / 2 + 2), 36, INK, 600);
        if (k.sub) desk.words(desk.lines(k.sub, 25, b.w - 64, 1)[0], b.x + 32, b.y + 75, 25, on ? INK : DIM);
        g.globalAlpha = 1;
      });
      if (list.length) { desk.words("Lately", L, y + 20, 27, CORAL, 700); list.forEach((s, i) => desk.words(desk.lines(s, 28, wide, 1)[0], L, y + 60 + i * 38, 28, DIM)); }
    });
    desk.m.visible = this.open;
  },
  // What a ray is on: null if it misses the panel, -1 if it's between the buttons
  at(o, d) { const h = this.open && desk.hit(o, d); if (!h || !h.in || h.y > this.tall) return null; return { p: h.p, i: this.keys.findIndex((k) => h.x > k.x && h.x < k.x + k.w && h.y > k.y && h.y < k.y + k.h) }; },
};

/* ---------------------------------------------------------------- closing your eyes */
const lid = put(new T.Mesh(ours(new T.SphereGeometry(0.9, 24, 16)), paint(0x05070f, { side: T.BackSide, opacity: 0 })), 30), words = new Board(0.8, 0.12, 1000, 60);
export const veil = {
  k: 0, want: 0, rate: 5, done: null, text: "",
  say(text) { if (text !== this.text) { this.text = text; words.draw((g, w, h) => words.words(text, w / 2, h / 2, 64, INK, 600, "center")); } },
  to(want, secs) { this.want = want; this.rate = 1 / secs; return new Promise((ok) => { if (this.done) this.done(); this.done = ok; }); },
  update(dt) {
    const d = this.want - this.k;
    this.k += Math.sign(d) * Math.min(Math.abs(d), Math.min(dt, 0.05) * this.rate);
    if (this.k === this.want && this.done) { const f = this.done; this.done = null; f(); }
    lid.visible = this.k > 0; lid.position.copy(eyes); lid.material.opacity = this.k;
    const show = this.k > 0.95; if (show && !words.m.visible) this.spot = eyes.clone().addScaledVector(level, 1.5); words.m.visible = show; if (show) words.at(this.spot);
  },
};
