// Sky, snow, sparkles, steam and flying bits. Everything is worked out from the clock, so any moment can be replayed.
import * as THREE from "three";
import { U, clayMat } from "./clay.js";
import { plate, sleighArt } from "./props.js";

const V3 = THREE.Vector3;
export const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const cl = (x) => Math.min(1, Math.max(0, x));

export function sky(o = {}) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime, a: { value: new THREE.Color(o.top ?? "#050a1e") }, b: { value: new THREE.Color(o.low ?? "#1b2c5c") }, c: { value: new THREE.Color(o.glow ?? "#3d4f86") }, uMoon: { value: new V3(...(o.moon || [0, -1, 0])).normalize() }, uCode: { value: o.code ? 1 : 0 }, uStar: { value: o.stars ?? 1 } },
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 d; uniform vec3 a, b, c, uMoon; uniform float uTime, uCode, uStar;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() { vec3 v = normalize(d); float y = v.y; vec3 col = mix(c, b, smoothstep(-.08, .16, y)); col = mix(col, a, smoothstep(.1, .8, y));
        if (uCode > .5) { float an = atan(v.x, -v.z) * 28.; vec2 g = vec2(floor(an), floor((v.y / (length(v.xz) + .15)) * 26.)); float sp = 2. + 5. * h(vec2(g.x, 1.)), ph = h(vec2(g.x, 7.)) * 40.; float q = fract((g.y + uTime * sp + ph) / 34.); vec2 f = fract(vec2(an, (v.y / (length(v.xz) + .15)) * 26.)); float ch = h(g + floor(uTime * 3.) * .13); float on = step(.35, h(vec2(floor(f.x * 4.) + g.x * 9., floor(f.y * 5.) + g.y * 7. + floor(ch * 4.)))) * step(.12, f.x) * step(f.x, .8) * step(.12, f.y); col = vec3(.004, .012, .010) + vec3(.10, .9, .32) * on * pow(q, 5.) * .5 * step(.35, h(vec2(g.x, 3.))); }
        else { vec3 s = v * 60.; vec3 i = floor(s); float r = h(i.xy + i.z * 17.3); vec3 f = fract(s) - .5; float st = step(.982, r) * smoothstep(.32, .0, length(f)) * smoothstep(.02, .3, y); col += st * uStar * (.55 + .45 * sin(uTime * (1. + r * 40.) * .05 * 20. + r * 90.)) * vec3(.9, .95, 1.1);
          float md = dot(v, uMoon); if (uMoon.y > 0.) { float e = smoothstep(.99905, .99925, md); vec2 q = vec2(dot(v, normalize(cross(uMoon, vec3(0., 1., 0.)))), v.y - uMoon.y); float cr = .86 + .14 * smoothstep(.2, .8, h(floor(q * 150.))); col = mix(col, vec3(.95, .90, .76) * cr, e); col += vec3(.55, .6, .8) * pow(max(md, 0.), 500.) * .45 + vec3(.25, .3, .5) * pow(max(md, 0.), 18.) * .22; } }
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

const DOT = { vertexShader: `attribute float size; attribute vec4 col; varying vec4 c; uniform float uPx; void main(){ c = col; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * uPx * projectionMatrix[1][1] / max(.05, -p.z), 0., 420.); }`, fragmentShader: `varying vec4 c; uniform float uHard; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = c.a * smoothstep(1., uHard, r); if (a < .004) discard; gl_FragColor = vec4(c.rgb, a);\n#include <colorspace_fragment>\n}` };
export const PX = { value: 500 }; // half the height of the picture in pixels
export function dotMat(add, hard = 0) { return new THREE.ShaderMaterial({ ...DOT, uniforms: { uPx: PX, uHard: { value: hard } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }); }
/** Soft dots: f(i, t, out) fills out.x y z s(ize) r g b a */
export class Dots {
  constructor(n, f, o = {}) { this.n = n; this.f = f; const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); const A = (a, k) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", A(this.p, 3)); g.setAttribute("col", A(this.c, 4)); g.setAttribute("size", A(this.s, 1)); this.m = new THREE.Points(g, dotMat(o.add, o.hard ?? 0)); this.m.frustumCulled = false; this.m.renderOrder = o.order ?? 5; this.o = { x: 0, y: 0, z: 0, s: 0, r: 1, g: 1, b: 1, a: 1 }; }
  update(t) { const o = this.o; let any = false; for (let i = 0; i < this.n; i++) { o.s = 0; o.a = 1; this.f(i, t, o); this.p.set([o.x, o.y, o.z], i * 3); this.c.set([o.r, o.g, o.b, o.a], i * 4); this.s[i] = o.s * (o.a > 0.002 ? 1 : 0); any ||= this.s[i] > 0; } this.m.visible = any; if (any) for (const n of ["position", "col", "size"]) this.m.geometry.attributes[n].needsUpdate = true; }
}
/** falling snow in a box around a point, moved entirely by the graphics chip */
export function snow(n, box, o = {}) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([rnd(i), rnd(i + 0.31), rnd(i + 0.77)], i * 3); s[i] = 0.6 + rnd(i * 3.3); } g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("sz", new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uPx: PX, B: { value: new V3(...box) }, S: { value: o.size ?? 0.016 }, sp: { value: o.speed ?? 0.45 }, a: { value: o.a ?? 0.85 } }, vertexShader: `attribute float sz; varying float al; uniform vec3 B; uniform float uTime, uPx, S, sp; void main(){ vec3 q = position; q.y = fract(q.y - uTime * sp * (.6 + .5 * sz) / B.y); q.x = fract(q.x + sin(uTime * .5 + sz * 20.) * .02 + uTime * .008); vec3 w = (q - vec3(.5, 0., .5)) * B; vec4 p = modelViewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * p; float d = max(.05, -p.z); gl_PointSize = clamp(S * sz * uPx * projectionMatrix[1][1] / d, 1.2, 60.); al = smoothstep(.25, .8, d) * smoothstep(0., .08, q.y) * smoothstep(1., .9, q.y); }`, fragmentShader: "varying float al; uniform float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(.93, .96, 1., al * a * smoothstep(1., .3, r)); }" });
  const P = new THREE.Points(g, m); P.position.set(...(o.at || [0, 0, 0])); P.frustumCulled = false; P.renderOrder = 4; return P;
}
/** solid clay bits thrown at time t: they fly, bounce once or twice and rest */
export class Bits {
  constructor(geo, list, o = {}) { // list: {t, p:[x,y,z], v:[x,y,z], c, s, life, spin}
    this.l = list; this.o = { g: -6, floor: 0.02, drag: 0, ...o }; const G = geo.index ? geo.clone() : geo, col = new Float32Array(list.length * 3), C = new THREE.Color(); list.forEach((q, i) => { C.set(q.c ?? "#ffffff"); col.set([C.r, C.g, C.b], i * 3); }); G.setAttribute("icol", new THREE.InstancedBufferAttribute(col, 3)); this.m = new THREE.InstancedMesh(G, clayMat({ inst: true, glow: o.glow ?? 5, side: o.both ? THREE.DoubleSide : THREE.FrontSide }), list.length); this.m.frustumCulled = false; if (o.shadow) this.m.layers.enable(1); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.a = new V3(); this.b = new V3(); this.m.visible = false;
  }
  update(t) {
    let any = false; const { g, floor, drag, flutter } = this.o;
    this.l.forEach((q, i) => {
      let u = t - q.t, s = q.s ?? 1; const life = q.life ?? 3; if (u < 0 || u > life) s = 0; else { any = true; s *= Math.min(1, u * 14) * cl((life - u) * 3); }
      if (s) {
        const dr = drag ? (1 - Math.exp(-drag * u)) / drag : u; let y, x = q.p[0] + q.v[0] * dr, z = q.p[2] + q.v[2] * dr, rest = 0; const fl = q.floor ?? floor;
        if (flutter) { const vt = -flutter; const k = 2.2; y = q.p[1] + vt * u + ((q.v[1] - vt) / k) * (1 - Math.exp(-k * u)); const D = (1 - Math.exp(-1.7 * u)) / 1.7, w = cl((y - fl) * 5); x = q.p[0] + q.v[0] * D + Math.sin(u * 3 + i) * 0.08 * w; z = q.p[2] + q.v[2] * D + Math.cos(u * 2.6 + i) * 0.08 * w; if (y < fl) { y = fl + (i % 7) * 0.0015; rest = 1; } } else {
          const G = g, v = q.v[1], hit = G < 0 ? (-v - Math.sqrt(Math.max(0, v * v - 2 * G * (q.p[1] - fl)))) / G : 1e9;
          if (u < hit) y = q.p[1] + v * u + 0.5 * G * u * u; else { const v2 = Math.abs(v + G * hit) * 0.32, w = u - hit, h2 = (-2 * v2) / G; y = w < h2 ? fl + v2 * w + 0.5 * G * w * w : fl; if (w >= h2) rest = 1; const slow = Math.min(1, (hit + (1 - Math.exp(-w * 3)) * 0.25) / u); x = q.p[0] + q.v[0] * (drag ? dr : u) * slow; z = q.p[2] + q.v[2] * (drag ? dr : u) * slow; }
        }
        const k = rest ? 0 : 1, sp = q.spin ?? 6, uu = rest ? 99 : u; if (rest) this.e.set(this.o.lie ?? 0, i, 0, "YXZ"); else this.e.set(uu * sp * (rnd(i) - 0.5) * 2, uu * sp * (rnd(i + 5) - 0.5) * 2 + i, uu * sp * (rnd(i + 9) - 0.5), "XYZ"); this.q.setFromEuler(this.e); this.a.set(x, y, z);
      }
      this.m.setMatrixAt(i, this.M.compose(this.a, this.q, this.b.setScalar(s || 1e-5)));
    });
    this.m.visible = any; if (any) this.m.instanceMatrix.needsUpdate = true;
  }
}
/** many little clay things, each placed by a function of time: f(i, t, q, T) fills q.x q.y q.z, q.s (size), and if wanted q.sx.. q.rx.. */
export class Swarm {
  constructor(geo, n, f, o = {}) {
    const G = geo.index ? geo.clone() : geo, col = new Float32Array(n * 3), C = new THREE.Color(); for (let i = 0; i < n; i++) { C.set(typeof o.c === "function" ? o.c(i) : o.c ?? "#ffffff"); col.set([C.r, C.g, C.b], i * 3); } G.setAttribute("icol", new THREE.InstancedBufferAttribute(col, 3));
    this.m = new THREE.InstancedMesh(G, clayMat({ inst: true, glow: o.glow ?? 5, side: o.both ? THREE.DoubleSide : THREE.FrontSide }), n); this.m.frustumCulled = false; if (o.shadow) this.m.layers.enable(1); Object.assign(this, { n, f, q: {}, M: new THREE.Matrix4(), r: new THREE.Quaternion(), e: new THREE.Euler(), a: new V3(), b: new V3() });
  }
  update(t, T) {
    let any = false; const q = this.q; for (let i = 0; i < this.n; i++) { q.x = q.y = q.z = q.rx = q.ry = q.rz = 0; q.s = q.sx = q.sy = q.sz = 1; this.f(i, t, q, T); if (q.s > 1e-4) any = true; else q.s = 1e-5; this.r.setFromEuler(this.e.set(q.rx, q.ry, q.rz)); this.m.setMatrixAt(i, this.M.compose(this.a.set(q.x, q.y, q.z), this.r, this.b.set(q.s * q.sx, q.s * q.sy, q.s * q.sz))); }
    this.m.visible = any; if (any) this.m.instanceMatrix.needsUpdate = true;
  }
}
export function beam(a, b, r, col) { // a glowing line, for lasers
  const g = new THREE.CylinderGeometry(r, r, 1, 8, 1, true), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(col) }, k: { value: 1 } }, vertexShader: "varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec3 n, v; uniform vec3 c; uniform float k; void main(){ float f = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4((c * pow(f, 2.) * .9 + vec3(1., .8, .75) * pow(f, 14.) * .8) * k, 1.); }" }));
  const A = new V3(...a), B = new V3(...b); m.position.copy(A).add(B).multiplyScalar(0.5); m.scale.y = A.distanceTo(B); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), B.sub(A).normalize()); m.frustumCulled = false; m.renderOrder = 6; return m;
}
export function glowDisc(size, col, k = 1) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(col) }, k: { value: k } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 u; uniform vec3 c; uniform float k; void main(){ float r = length(u - .5) * 2.; float a = pow(max(0., 1. - r), 2.4); gl_FragColor = vec4(c * a * k, 1.); }" })); m.renderOrder = 3; return m; }
/** Santa crosses the moon. me: where the viewer stands, pass: when, every: how long until he comes round again */
export function flySleigh(s, me, pass, { span = 4.4, every = 0, show } = {}) {
  const team = sleighArt(), sled = plate(team[0], 9.6, 2.06, { clear: true, both: true }), az0 = Math.atan2(0.35, 0.85), el0 = Math.asin(0.42 / Math.hypot(0.35, 0.42, 0.85)), v = new V3(); sled.renderOrder = 1; s.g.add(sled);
  const start = (t) => pass + (every ? Math.max(0, Math.floor((t - pass) / every)) * every : 0);
  const path = (w, out) => { const u = w / span, az = az0 + (0.55 - u) * 1.25, el = el0 + 0.05 * Math.sin(w * 2.2) - 0.35 * (u - 0.55) ** 2; return out.set(me[0] + Math.sin(az) * Math.cos(el) * 27, 1.6 + Math.sin(el) * 27, me[1] - Math.cos(az) * Math.cos(el) * 27); };
  s.tick((t) => { const w = t - start(t); sled.visible = w > 0 && w < span && (!show || show(t)); if (!sled.visible) return; path(w, sled.position); sled.material.uniforms.uMap.value = team[Math.floor(t * 6) % 2]; sled.lookAt(me[0], 1.6, me[1]); sled.rotateZ(-0.10 * Math.cos(w * 2.2)); });
  s.dots(90, (i, t, o) => { const at = (i / 90) * span, u = (t - start(t) - at) / 1.3; if (u < 0 || u > 1) { o.a = 0; return; } path(at - 0.55, v); o.x = v.x + (rnd(i) - 0.5) * 0.8; o.y = v.y - 0.5 - 1.3 * u + (rnd(i + 9) - 0.5) * 0.7; o.z = v.z; o.s = 0.16 + 0.14 * rnd(i + 5); o.r = 1; o.g = 0.86; o.b = 0.5; o.a = (1 - u) * (0.55 + 0.45 * Math.sin(t * 16 + i)); }, { add: true }); return sled;
}
