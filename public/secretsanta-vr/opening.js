// The film's title. After Play the letters leap out of the present on the card, stand in the night sky for a moment, and are drawn into the story.
import * as THREE from "three";
import { EASE, clamp, lerp } from "./actor.js";
import { ez, bump } from "./film.js";
import { rnd, glowDisc } from "./fx.js";
import { make } from "./props.js";
import { Sound } from "./sound.js";
import { LETTERS, ROWS } from "./title.js";

const TAU = Math.PI * 2, V2 = THREE.Vector2, V3 = THREE.Vector3;
/** seconds after Play: the card starts to open; the first scene takes over */
export const OPENS = 5.2, DONE = 10.5;
const FIRST = 0.80, STEP = 0.095, FLY = 0.62, HIT = 3.13, AWAY = 6.5; // the score is written to these

/** where the outline is highest at x, or null beside it */
function crest(l, x) { let y = null; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[j], b = l[i]; if (a.x > x === b.x > x) continue; const v = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y); if (y === null || v > y) y = v; } return y; }
/** one clay letter, K tall, turning about its own middle: a coloured block, a paler face, snow wherever snow would lie */
function letter(ch, K, side, face, seed) {
  const cut = LETTERS[ch].map(([solid, l]) => ({ solid, l: Array.from({ length: l.length / 2 }, (_, i) => new V2(l[i * 2] * K, l[i * 2 + 1] * K)) })), solids = cut.filter((q) => q.solid), mid = new THREE.Box2().setFromPoints(solids.flatMap((q) => q.l)).getCenter(new V2());
  const shapes = solids.map((q) => new THREE.Shape(q.l)); for (const h of cut) if (!h.solid) shapes[0].holes.push(new THREE.Path(h.l));
  const block = (s, depth, bev, n) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: n }); g.translate(-mid.x, -mid.y, -depth / 2); return g; };
  const m = make((c) => {
    for (const s of shapes) c.geo(block(s, 0.24 * K, 0.045 * K, 2), { c: side, gloss: 0.35 }).geo(block(s, 0.05 * K, 0.010 * K, 1), { c: face, gloss: 0.3, at: [0, 0, 0.185 * K] });
    for (const { l } of solids) { const xs = l.map((p) => p.x), x1 = Math.max(...xs); for (let x = Math.min(...xs) + 0.05 * K, i = seed; x < x1 - 0.03 * K; x += 0.105 * K, i++) { const y = crest(l, x), a = crest(l, x - 0.03 * K), b = crest(l, x + 0.03 * K); if (y === null || y < 0.55 * K || Math.abs((a ?? y) - (b ?? y)) > 0.05 * K) continue; c.ball((0.075 + 0.03 * rnd(i)) * K, { c: "#ccd5e3", at: [x - mid.x, y - mid.y + 0.045 * K, 0.03 * K], s: [1.25, 0.55, 1.7], sss: 0.5, seg: 8 }); } }
  });
  return { m, mid };
}

/** rockets over the hill. now(t): the clock they go by */
export function fireworks(s, list, now = (t) => t, n = 56) {
  s.dots(list.length * n, (i, t, o) => { const b = list[(i / n) | 0], u = (now(t) - b.t) / 1.9; if (u < 0 || u > 1) { o.a = 0; return; } const k = i % n, th = Math.acos(1 - (2 * (k + 0.5)) / n), ph = k * 2.39996, r = (b.r ?? 1.7) * (1 - Math.pow(1 - u, 3)); o.x = b.x + Math.sin(th) * Math.cos(ph) * r; o.y = b.y + Math.cos(th) * r - 0.9 * u * u; o.z = b.z + Math.sin(th) * Math.sin(ph) * r; o.s = 0.088 * (b.r ?? 1.7) * (1 - 0.5 * u); o.r = b.c[0]; o.g = b.c[1]; o.b = b.c[2]; o.a = (1 - u) * (u > 0.55 ? 0.55 + 0.45 * Math.sin(u * 70 + k * 2) : 1); }, { add: true });
}

/** s.open counts the seconds since Play; from(): where the present is just now */
export function title(s, from) {
  const R = 2.75, all = [], p0 = new V3(), q = new V3(), into = new V3(0, 1.06, -2.12), now = () => s.open;
  ROWS.forEach((row, r) => { const K = [0.27, 0.33][r], y0 = [2.36, 1.88][r]; for (const [ch, x] of row.at) { const i = all.length, L = letter(ch, K, ...[["#1f5a41", "#dda63a"], ["#a32c2c", "#cbc3b1"]][r], i * 9), a = ((x - row.w / 2) * K + L.mid.x) / R; L.m.visible = false; s.g.add(L.m); all.push({ ...L, i, a, t: FIRST + STEP * i, h: L.mid.y, home: new V3(R * Math.sin(a), y0 + L.mid.y, -R * Math.cos(a)), up: 0.45 + 0.25 * rnd(i), turn: i % 2 ? 1 : -1 }); } });
  /** where letter w is u seconds after Play */
  const place = (w, u, out) => {
    const k = clamp((u - w.t) / FLY); out.lerpVectors(p0, w.home, k); out.y += 4 * w.up * k * (1 - k); out.z += 0.55 * Math.sin(k * Math.PI);
    out.y += 0.56 * ez(u, OPENS - 0.13, 0.6, "back"); // the card pushes the title up as it rises
    const e = clamp((u - AWAY - 0.035 * w.i) / 0.85); if (e > 0) { const g = e * e * (1.6 - 0.6 * e), a = (1 - g) ** 2, b = 2 * g * (1 - g), c = g * g, f = 0.22 * Math.sin(e * Math.PI); out.set(out.x * a + (out.x * 0.55 + Math.cos(e * 6 + w.i) * f) * b + into.x * c, out.y * a + (out.y + 0.1) * b + into.y * c, out.z * a - 1.25 * b + into.z * c); } return EASE.in(e);
  };
  s.tick((t, cam, T) => {
    const u = s.open; from(p0);
    for (const [i, w] of all.entries()) {
      const m = w.m; m.visible = u > w.t; if (!m.visible) continue; const e = place(w, u, m.position); if (e >= 1) { m.visible = false; continue; }
      const k = clamp((u - w.t) / FLY), l = u - w.t - FLY, sq = l > 0 ? Math.exp(-7 * l) * Math.cos(l * 22) : 0, g = u - HIT - 0.05 * Math.abs(w.home.x), hop = g > 0 ? Math.exp(-3.2 * g) * Math.abs(Math.sin(g * 9)) : 0, z = lerp(0.12, 1, EASE.out(clamp(k * 1.5))) * (1 - e);
      m.position.y += 0.10 * hop - 0.26 * sq * w.h + 0.008 * Math.sin(T * 1.5 + i); m.rotation.set((1 - k) * -TAU, -w.a + (1 - k) * TAU * w.turn + 0.10 * Math.sin(T * 1.1 + i * 0.6) * (k < 1 ? 0 : 1), 0.035 * Math.sin(T * 1.7 + i * 0.9) + 0.16 * hop * w.turn + e * 5 * w.turn); m.scale.set(z * (1 + 0.15 * sq), z * (1 - 0.26 * sq), z);
    }
  });
  // gold dust behind every letter, on the way out and on the way in
  s.dots(all.length * 6, (i, t, o) => { const w = all[(i / 6) | 0], j = i % 6, u = now() - 0.035 * (j + 1), k = (u - w.t) / FLY, e = (u - AWAY - 0.035 * w.i) / 0.85; if (now() < 0 || !((k > 0 && k < 1) || (e > 0.1 && e < 1))) { o.a = 0; return; } place(w, u, q); o.x = q.x + 0.05 * (rnd(i) - 0.5); o.y = q.y + 0.05 * (rnd(i + 1) - 0.5); o.z = q.z - 0.05; o.s = 0.055 * (1 - j / 7); o.r = 1; o.g = 0.78; o.b = 0.38; o.a = 0.85 * (1 - j / 6); }, { add: true });
  // the last one lands: light, sparks, rockets
  const glow = glowDisc(5.4, "#ffc56a", 0); glow.position.set(0, 2.15, -3.25); s.g.add(glow); s.tick(() => { const u = s.open; glow.material.uniforms.k.value = u < 0 ? 0 : 0.85 * bump(u, HIT - 0.04, 0.06, HIT + 0.05, 0.9) + 0.26 * bump(u, HIT, 0.5, AWAY, 1.0); });
  s.dots(90, (i, t, o) => { const u = (now() - HIT) / (0.8 + 0.7 * rnd(i)); if (u < 0 || u > 1) { o.a = 0; return; } const a = rnd(i + 1) * TAU, r = 1 - (1 - u) ** 3, x = (rnd(i + 2) - 0.5) * 3; o.x = x + Math.cos(a) * r * 0.9; o.y = 2.15 + Math.sin(a) * r * 0.8 - 0.5 * u * u; o.z = -2.6 + r * (0.4 + rnd(i + 3)); o.s = 0.035 + 0.02 * rnd(i + 4); o.r = 1; o.g = 0.82; o.b = 0.46; o.a = 1 - u; }, { add: true });
  const C = [[1, 0.45, 0.35], [1, 0.8, 0.35], [0.45, 0.95, 0.55], [0.5, 0.75, 1]], sky = [[HIT, -5.4, 5.0, -10], [HIT + 0.12, 5.8, 5.4, -10.5], [HIT + 0.75, -7.4, 6.4, -9], [HIT + 1.35, 7.6, 6.2, -9], [HIT + 1.9, -3.4, 6.9, -11]].map(([t, x, y, z], i) => ({ t, x, y, z, r: 2.7, c: C[i % 4] })); fireworks(s, sky, now);
  // snow thrown up when the card ducks and when it comes back
  s.dots(44, (i, t, o) => { const u = (now() - (i % 2 ? 0.55 : OPENS - 0.1) - 0.1 * rnd(i)) / (0.6 + 0.4 * rnd(i + 1)); if (now() < 0 || u < 0 || u > 1) { o.a = 0; return; } const g = rnd(i + 2) - 0.5; o.x = g * (1.7 + 1.2 * u); o.y = 0.05 + (0.3 + 0.5 * rnd(i + 3)) * 4 * u * (1 - u) * 0.6; o.z = -2.1 + 0.45 * u * rnd(i + 4); o.s = 0.05 + 0.05 * rnd(i + 5); o.r = o.g = 0.93; o.b = 1; o.a = 0.85 * (1 - u); });
  // sounds go by the same clock
  const cues = [[0.52, () => { Sound.play("thud", [0, 0.2, -2.2], 0.7, { rate: 0.8 }); Sound.play("poof", [0, 0.2, -2.1], 0.5); }], ...all.map((w, i) => [w.t, () => Sound.play("pop", [0, 0.5, -2.1], 0.28, { rate: 0.8 + 0.035 * i })]), [HIT, () => { Sound.play("popper", [0, 2.2, -2.6], 0.6); Sound.play("sparkle", [0, 2.2, -2.6], 0.5); s.film.thump?.(0.8, 220); }], ...sky.map((b) => [b.t + 0.02, () => Sound.play("firework", [b.x, b.y, b.z], 0.6, { near: 6 })]), [OPENS - 0.1, () => Sound.play("poof", [0, 0.2, -2.1], 0.4)], [OPENS + 0.5, () => Sound.play("creak", [-0.7, 1.2, -2.2], 0.5, { rate: 0.8 })], [AWAY + 0.1, () => { Sound.play("whoosh", [0, 1.6, -2.4], 0.5, { rate: 0.7 }); Sound.play("shimmer", null, 0.5); }]].sort((a, b) => a[0] - b[0]); let next = 0;
  s.tick(() => { while (next < cues.length && s.open >= cues[next][0]) cues[next++][1](); });
  return { all, duck: (u) => (u < 0 ? 0 : ez(u, 0.28, 0.32, "in") - ez(u, OPENS - 0.15, 0.55, "back")) };
}
