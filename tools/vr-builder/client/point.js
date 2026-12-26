// Pointing: what is the ray on, what is it called, which code made it, and a
// picture of it for Claude.
import * as T from "three";
import { names } from "./games.js";
import { base64 } from "./mic.js";
import { origin, photograph, stage } from "./stage.js";

const REST = 0.45, REST_BIG = 0.9, MOST = 3; // how long you rest on a thing before it counts, and how many count
const ray = new T.Raycaster(), n2 = (v) => v.toFixed(2);
const head = (camera) => new T.Vector3().setFromMatrixPosition(camera.matrixWorld);

/* ---------------------------------------------------------------- what the ray is on */
// own: what's in your hands, such as mittens. The ray starts inside one and often
// passes the other, so they don't count, and neither does anything else that close.
function nearest(o, d, own) {
  const [scene, camera] = stage.view, hits = [];
  ray.set(o, d); ray.camera = camera; ray.near = stage.vr ? 0.18 : 0;
  const visit = (q) => {
    if (!q.visible || q.isCamera || own.includes(q)) return; // (what hangs on the camera is a screen effect)
    const m = q.material, cloud = q.isInstancedMesh && !q.frustumCulled; // snow and sparks get in the way of what you mean
    if (q.isMesh && !cloud && !q.geometry.isInstancedBufferGeometry && !(m && (m.opacity === 0 || m.visible === false))) q.raycast(ray, hits);
    for (const c of q.children) visit(c);
  };
  visit(scene);
  return hits.sort((a, b) => a.distance - b.distance)[0] || null;
}
function target(o, d, known, own) {
  const hit = nearest(o, d, own);
  if (!hit) return null;
  const scene = stage.view[0], chain = [];
  for (let q = hit.object; q && q !== scene; q = q.parent) chain.push(q);
  const i = chain.findIndex((q) => known.has(q)), tag = i >= 0 ? known.get(chain[i]) : null;
  // as much of it as goes by the same name
  let root = tag ? chain[i] : hit.object;
  if (tag) for (const q of chain.slice(i)) if (known.has(q) && known.get(q).name === tag.name) root = q;
  const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3());
  return { hit, chain, root, name: tag && tag.name, id: tag && tag.id, box, size, big: Math.max(size.x, size.z) > 6, point: hit.point.clone() }; // big: the ground, a row of houses. The spot matters, not the whole
}
function facts(t, eyes) {
  const p = t.point, out = [], lines = [...new Set(t.chain.map((q) => origin(q).join(" < ")).filter(Boolean))].slice(0, 4);
  if (t.id) out.push(`Its id in the code: "${t.id}"`);
  if (lines.length) out.push(`Made at (innermost call first, lines as in the version they're playing): ${lines.join("; ")}`);
  out.push(`The exact spot they hit: x ${n2(p.x)}, y ${n2(p.y)}, z ${n2(p.z)}, ${n2(p.distanceTo(eyes))} m from their eyes`);
  if (t.big) out.push("It's part of something large, so the spot is what matters. Look in the picture to see what's there.");
  else { const c = t.box.getCenter(new T.Vector3()); out.push(`Its size: ${n2(t.size.x)} wide, ${n2(t.size.y)} high, ${n2(t.size.z)} deep. Its middle: x ${n2(c.x)}, y ${n2(c.y)}, z ${n2(c.z)}`); }
  return out;
}

/* ---------------------------------------------------------------- pictures */
const W = 800, H = 640, EDGE = 0.3; // EDGE: how far from the middle the spot may be, in radians
// From your eyes, turned a little towards the spot if it's off to the side
function shoot(point) {
  const [scene, camera] = stage.view, cam = new T.PerspectiveCamera(72, W / H, 0.05, 400);
  camera.matrixWorld.decompose(cam.position, cam.quaternion, new T.Vector3());
  if (point) {
    const see = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), to = point.clone().sub(cam.position).normalize(), off = see.angleTo(to);
    if (off > EDGE) cam.quaternion.premultiply(new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(see, to), (off - EDGE) / off));
  }
  cam.updateMatrixWorld(true);
  return { cam, pixels: photograph(scene, cam) };
}
async function jpeg({ cam, pixels }, marks) {
  const px = await pixels, c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = W; c.height = H;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // it comes bottom row first
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  g.font = "700 26px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  marks.forEach((m, i) => {
    const v = m.point.clone().project(cam), x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
    if (v.z > 1 || x < 0 || y < 0 || x > W || y > H) return;
    for (const [w, col] of [[8, "#000"], [4, "#ff2fd0"]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke(); }
    g.fillStyle = "#ff2fd0"; g.beginPath(); g.arc(x + 28, y - 28, 18, 0, 7); g.fill(); g.fillStyle = "#fff"; g.fillText(String(i + 1), x + 28, y - 27);
  });
  return base64(await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82)));
}

/* ---------------------------------------------------------------- a stretch of pointing */
export class Pointing {
  // blind: take no pictures
  constructor(roots, blind = false) { Object.assign(this, { blind, known: names(roots), marks: [], on: null, rest: 0, wait: 0 }); }
  // o, d: where you point from, and which way. Returns the mark that this made, if any
  update(dt, o, d, own) {
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.055;
      const t = target(o, d, this.known, own), was = this.on;
      if (!t || !was || t.root !== was.root || (t.big && t.point.distanceTo(this.spot) > 0.06 * t.hit.distance + 0.1)) { this.rest = 0; this.spot = t && t.point; }
      this.on = t;
    }
    if (!this.on) return null;
    this.rest += dt;
    const m = this.marks.find((q) => this.same(q));
    if (m) { m.held += dt; return null; }
    if (this.marks.some((q) => q.sure) || this.rest < (this.on.big ? REST_BIG : REST)) return null;
    return this.add(false, this.rest);
  }
  same(m) { const t = this.on; return m.root === t.root && (!t.big || m.point.distanceTo(t.point) < 0.06 * t.hit.distance + 0.15); }
  add(sure, held) {
    const t = this.on, m = { root: t.root, point: t.point, name: t.name, big: t.big, sure, held, facts: facts(t, head(stage.view[1])), size: t.size, lines: [...new Set(t.chain.flatMap(origin).map((s) => s.split(" ").pop()))].slice(0, 6), shot: this.blind ? null : shoot(t.point) };
    this.marks.push(m);
    if (this.marks.length > MOST) this.marks.splice(this.marks.indexOf(this.marks.slice(0, -1).reduce((a, b) => (b.held < a.held ? b : a))), 1);
    return m;
  }
  // Pulling the trigger means "this one", so what you only brushed past doesn't count any more
  pick() {
    if (!this.on) return null;
    this.marks = this.marks.filter((m) => m.sure && !this.same(m));
    return this.add(true, this.rest);
  }
  // Letting go straight away still means what you're pointing at
  settle() { if (!this.marks.length && this.on) this.add(false, this.rest); }
  // For a guest, only what the server can check: names, places and lines of code
  plain() {
    this.settle();
    return this.marks.map((m) => ({ name: m.name || "", spot: m.point.toArray(), size: m.big ? null : m.size.toArray(), lines: m.lines }));
  }
  async done() {
    this.settle();
    const { marks } = this, shots = marks.length ? marks.map((m) => m.shot) : [shoot(null)];
    return {
      marks: marks.map((m) => ({ name: m.name || "", held: m.held, facts: m.facts })), images: await Promise.all(shots.map((s) => jpeg(s, marks))),
      names: [...new Set([...this.known.values()].filter((q) => q.sure).map((q) => q.name))].slice(0, 80),
    };
  }
}
