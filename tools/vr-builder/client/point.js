// Pointing: what is the ray on, what is it called, which code made it, and a
// picture of it for Claude.
import * as THREE from "three-real";
import { names } from "./games.js";
import { origin, photograph, stage } from "./stage.js";

const ray = new THREE.Raycaster(), n2 = (v) => v.toFixed(2);
const W = 800, H = 640;
let known = null; // names are looked up once each time you start pointing
export const forget = () => { known = null; };

function nearest(o, d) {
  const [scene, camera] = stage.last, hits = [];
  ray.set(o, d); ray.camera = camera;
  const visit = (q) => {
    if (!q.visible || q === stage.ui || q === camera || q.userData.builder || q === stage.renderer.xr.getController(0) || q === stage.renderer.xr.getController(1) || q === stage.renderer.xr.getControllerGrip(0) || q === stage.renderer.xr.getControllerGrip(1)) return;
    // Snow, sparks and shadows get in the way of what you mean
    const m = q.material;
    if (q.isMesh && !(q.isInstancedMesh && !q.frustumCulled) && !(q.geometry && q.geometry.isInstancedBufferGeometry) && !(m && m.opacity === 0)) q.raycast(ray, hits);
    for (const c of q.children) visit(c);
  };
  visit(scene);
  return hits.sort((a, b) => a.distance - b.distance)[0] || null;
}
export function target(o, d, roots) {
  if (!stage.last) return null;
  const hit = nearest(o, d);
  if (!hit) return null;
  known ||= names(roots);
  const scene = stage.last[0], chain = [];
  for (let q = hit.object; q && q !== scene; q = q.parent) chain.push(q);
  const i = chain.findIndex((q) => known.has(q)), tag = i >= 0 ? known.get(chain[i]) : null;
  // as much of it as goes by the same name
  let root = tag ? chain[i] : hit.object;
  if (tag) for (const q of chain.slice(i)) if (known.has(q) && known.get(q).name === tag.name) root = q;
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.z) > 6; // the ground, the houses: the spot matters, not the whole
  return { hit, chain, root, name: tag ? tag.name.replace(/([a-z])([A-Z])/g, "$1 $2") : null, box, size, big, point: hit.point.clone(), key: root.uuid };
}
export function facts(t, head) {
  const p = t.point, out = [];
  const lines = [...new Set(t.chain.map((q) => origin(q).join(" < ")).filter(Boolean))].slice(0, 4);
  if (lines.length) out.push(`Made at (innermost call first, line numbers from the version they're playing): ${lines.join("; ")}`);
  out.push(`The exact spot they hit: x ${n2(p.x)}, y ${n2(p.y)}, z ${n2(p.z)}, ${n2(p.distanceTo(head))} m from their eyes`);
  if (t.big) out.push("It's part of something large, so the spot is what matters. Look in the picture to see what's there.");
  else { const c = t.box.getCenter(new THREE.Vector3()); out.push(`Its size: ${n2(t.size.x)} wide, ${n2(t.size.y)} high, ${n2(t.size.z)} deep. Its middle: x ${n2(c.x)}, y ${n2(c.y)}, z ${n2(c.z)}`); }
  return out;
}

// What your eyes see, with each spot ringed, as a JPEG in base64
const cam = new THREE.PerspectiveCamera(72, W / H, 0.05, 400);
export function picture(marks) {
  const [scene, camera] = stage.last;
  camera.getWorldPosition(cam.position); camera.getWorldQuaternion(cam.quaternion); cam.updateMatrixWorld(true);
  const px = photograph(scene, cam, W, H), c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = W; c.height = H;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  g.font = "700 26px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  marks.forEach(([m, n]) => {
    const v = m.point.clone().project(cam);
    if (v.z > 1) return;
    const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
    for (const [w, col] of [[8, "#000"], [4, "#ff2fd0"]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke(); }
    g.fillStyle = "#ff2fd0"; g.beginPath(); g.arc(x + 28, y - 28, 18, 0, 7); g.fill(); g.fillStyle = "#fff"; g.fillText(String(n), x + 28, y - 27);
  });
  return c.toDataURL("image/jpeg", 0.82).split(",")[1];
}
