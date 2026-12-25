// Clay: loads the sculpted pieces and shades them. One material covers skin, wool, hair, eyes and props;
// sets get the same look plus light that was baked ahead of time.
import * as THREE from "three";

export const NL = 4;
export const U = {
  uTime: { value: 0 }, uDet: { value: null },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 2, 0, 1)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Color(0, 0, 0)) },
  uSky: { value: new THREE.Color(0.3, 0.33, 0.45) }, uGround: { value: new THREE.Color(0.2, 0.14, 0.1) }, uRim: { value: new THREE.Color(0.25, 0.3, 0.5) },
  uFog: { value: new THREE.Vector4(0, 0, 0, 0) }, uFade: { value: 1 }, uExpo: { value: 1 },
  uSM: { value: null }, uSMat: { value: new THREE.Matrix4() }, uShadow: { value: 1 }, uFine: { value: 1 },
  uPop: { value: 99 },
};
const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec4 tint; attribute vec4 mat; attribute vec3 det;
varying vec3 vN, vW, vD; varying vec4 vC, vM; varying vec4 vS;
uniform mat4 uSMat;
#ifdef LIGHTMAP
attribute vec2 uv1; attribute vec4 pop; varying vec2 vL; uniform float uPop, uTime;
#else
varying vec3 vB, vX, vY;                                                   // the piece's own axes, so thumbprints turn with it
#endif
#ifdef INST
attribute vec3 icol; varying vec3 vI;
#endif
#ifdef MAP
varying vec2 vU;
#endif
void main() {
  vec3 transformed = position, objectNormal = normal;
  #ifdef LIGHTMAP
    vL = uv1; float k = clamp((uPop - pop.w) / .55, 0., 1.);            // sets spring up like a pop-up book
    float s = k >= 1. ? 1. : 1. - pow(2., -9. * k) * cos(k * 13.);  s = k <= 0. ? 0. : s;
    transformed = pop.xyz + (transformed - pop.xyz) * vec3(mix(.6, 1., s) * step(.001, k), s, mix(.6, 1., s) * step(.001, k));
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = vec4(transformed, 1.); vec3 nn = objectNormal;
  #ifdef USE_INSTANCING
    mat3 im = mat3(instanceMatrix); w = instanceMatrix * w; nn = im * (nn / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));   // true normals on stretched things
  #endif
  #ifdef INST
    vI = icol;
  #endif
  #ifdef MAP
    vU = uv;
  #endif
  #ifndef LIGHTMAP
    vec3 ax = vec3(1., 0., 0.), ay = vec3(0., 1., 0.);
    #ifdef USE_SKINNING
      ax = mat3(skinMatrix) * ax; ay = mat3(skinMatrix) * ay;
    #endif
    #ifdef USE_INSTANCING
      ax = mat3(instanceMatrix) * ax; ay = mat3(instanceMatrix) * ay;
    #endif
    vB = normal; vX = mat3(modelMatrix) * ax; vY = mat3(modelMatrix) * ay;
  #endif
  mat3 mm = mat3(modelMatrix); w = modelMatrix * w; vW = w.xyz; vN = mm * (nn / vec3(dot(mm[0], mm[0]), dot(mm[1], mm[1]), dot(mm[2], mm[2]))); vD = det; vC = vec4(tint.rgb * tint.rgb, tint.a); vM = mat;
  #ifdef LIGHTMAP
    if (mat.w > .05 && mat.z > .3) { float ph = dot(position, vec3(17., 11., 14.)); vM.w *= mat.z > .8 ? .60 + .46 * sin(uTime * 1.7 + ph) : .90 + .16 * sin(uTime * 9. + ph) * sin(uTime * 5.3 + ph); }   // strings of lights twinkle, candles flicker
  #endif
  vS = uSMat * vec4(w.xyz + normalize(vN) * .012, 1.);
  vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v;
  #ifdef LIFT
    v.z += .016; v = projectionMatrix * v; gl_Position.z = v.z / v.w * gl_Position.w;   // a mouth is a thin patch: draw it over the skin it lies on
  #endif
}`;
const FRAG = /* glsl */ `
#include <common>
varying vec3 vN, vW, vD; varying vec4 vC, vM; varying vec4 vS;
uniform sampler2D uDet; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform vec3 uSky, uGround, uRim, uTintC; uniform vec4 uFog; uniform float uFade, uExpo, uShadow, uFine, uTime, uGlow, uBump, uAlpha;
uniform highp sampler2DShadow uSM;
#ifdef LIGHTMAP
varying vec2 vL; uniform sampler2D uLM; uniform float uLMk;
#else
varying vec3 vB, vX, vY;
#endif
#ifdef INST
varying vec3 vI;
#endif
#ifdef MAP
varying vec2 vU; uniform sampler2D uMap;
#endif
vec3 bump(vec3 n) {
  vec3 b = n * n; b *= b; b /= b.x + b.y + b.z; float kn = vM.x; vec3 p = vD * mix(2.6, 6.2, step(.6, kn));
  vec4 x = texture2D(uDet, p.zy) * 2. - 1., y = texture2D(uDet, p.xz) * 2. - 1., z = texture2D(uDet, p.xy) * 2. - 1.;
  vec2 a = mix(x.xy, x.zw, kn), c = mix(y.xy, y.zw, kn), d = mix(z.xy, z.zw, kn);
  return vec3(0., a.y, a.x) * b.x + vec3(c.x, 0., c.y) * b.y + vec3(d.x, d.y, 0.) * b.z;
}
float shadow() {
  vec3 s = vS.xyz / vS.w * .5 + .5; if (vS.w <= 0. || s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1.) return 1.;
  s.z -= .0012; float e = 1.1 / 1024.;
  vec2 b = min(s.xy, 1. - s.xy); float q = .25 * (texture(uSM, s + vec3(e, e * .4, 0.)) + texture(uSM, s + vec3(-e * .4, e, 0.)) + texture(uSM, s + vec3(-e, -e * .4, 0.)) + texture(uSM, s + vec3(e * .4, -e, 0.)));
  return mix(1., q, smoothstep(0., .12, min(b.x, b.y)));   // shadows melt away at the edge of the shadow picture
}
void main() {
  vec3 n0 = normalize(vN); if (!gl_FrontFacing) n0 = -n0;
  vec3 V = normalize(cameraPosition - vW); float gloss = vM.y, sss = vM.z, glow = vM.w;
  float near = uFine * (1. - smoothstep(3., 7., distance(cameraPosition, vW)));
  #ifdef LIGHTMAP
    vec3 bm = near > 0. ? bump(n0) * near : vec3(0.);
  #else
    vec3 bm = near > 0. ? bump(normalize(vB)) * near : vec3(0.); vec3 X = normalize(vX), Y = normalize(vY); bm = bm.x * X + bm.y * Y + bm.z * cross(X, Y);
  #endif
  vec3 n = normalize(n0 + bm * uBump * mix(.55, .85, vM.x) * (1. - .88 * smoothstep(.32, .85, gloss)) * (1. - .62 * sss));
  vec3 alb = vC.rgb * uTintC;
  #ifdef INST
    alb *= vI;
  #endif
  float A = uAlpha;
  #ifdef MAP
    vec4 tx = texture2D(uMap, vU); alb *= tx.rgb; A *= tx.a; if (A < .02) discard;
  #endif
  float ao = vC.a, sh = uShadow > 0. ? shadow() : 1.; vec3 col, spec = vec3(0.);
  float shin = mix(6., 90., gloss * gloss), sk = mix(.02, .55, gloss * gloss);
  #ifdef LIGHTMAP
    vec3 lm = texture2D(uLM, vL).rgb; lm = lm * lm * uLMk;
    vec3 Lk = uLP[0].xyz - vW; float dk = length(Lk); Lk /= dk;
    float a0 = max(dot(n0, Lk), 0.), a1 = max(dot(n, Lk), 0.);
    float rel = 1. + (a1 - a0) * .9 + dot(bm, vec3(.18, .5, .18)) * uBump * .5;   // baked light, re-lit by the thumbprints
    vec3 keyc = uLC[0] / (1. + dk * dk * uLP[0].w) * a0; float kf = clamp(dot(keyc, vec3(.4)) / (dot(lm, vec3(.4)) + .02), 0., .82);
    col = alb * lm * rel * (1. - kf * (1. - sh));
    vec3 H = normalize(Lk + V); spec = uLC[0] / (1. + dk * dk * uLP[0].w) * pow(max(dot(n, H), 0.), shin) * sk * sh * ao;
  #else
    vec3 amb = mix(uGround, uSky, n.y * .5 + .5); col = alb * amb * ao;
    vec3 warm = mix(vec3(1.), vec3(1.25, .72, .55), sss);
    for (int i = 0; i < ${NL}; i++) {
      vec3 L = uLP[i].xyz - vW; float d2 = dot(L, L); L *= inversesqrt(d2); vec3 lc = uLC[i] / (1. + d2 * uLP[i].w);
      float nl = dot(n, L), s = i == 0 ? sh : 1.; float wr = .22 + .20 * sss, df = max(0., (nl + wr) / (1. + wr)); df *= df * .35 + .65;
      vec3 dif = mix(vec3(df), pow(vec3(df), 1. / warm), sss) ;
      col += alb * lc * dif * mix(s, 1., .10) * mix(ao, 1., .35);
      vec3 H = normalize(L + V); spec += lc * pow(max(dot(n, H), 0.), shin) * sk * s * step(0., nl) * ao;
    }
    float fr = pow(1. - max(dot(n, V), 0.), 3.2); col += uRim * fr * (.35 + .65 * max(n0.y, 0.)) * ao * (alb * .7 + .3) * (1. + vM.x * .8);
  #endif
  col += spec; col += alb * glow * uGlow;
  col = mix(col, uFog.rgb, 1. - exp(-uFog.w * distance(cameraPosition, vW)));
  col *= uExpo * uFade; col = col * (1. + col * .16) / (1. + col * .72); // soft shoulder, like film
  gl_FragColor = vec4(col, A);
  #include <colorspace_fragment>
}`;
export function clayMat(o = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uTintC: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: o.glow ?? 6 }, uBump: { value: o.bump ?? 1 }, uAlpha: { value: 1 }, uLM: { value: o.lm || null }, uLMk: { value: o.lmk || 4 }, uMap: { value: o.map || null } }, defines: {}, side: o.side ?? THREE.FrontSide, transparent: !!o.clear, depthWrite: !o.clear });
  if (o.lm) m.defines.LIGHTMAP = 1;
  if (o.inst) m.defines.INST = 1;
  if (o.map) m.defines.MAP = 1;
  if (o.lift) m.defines.LIFT = 1;
  return m;
}

/* ---- the one moving shadow: only characters and moving props are drawn into it */
const DV = `#include <common>
#include <skinning_pars_vertex>
void main() { vec3 transformed = position;
#include <skinbase_vertex>
#include <skinning_vertex>
vec4 w = vec4(transformed, 1.);
#ifdef USE_INSTANCING
w = instanceMatrix * w;
#endif
gl_Position = projectionMatrix * modelViewMatrix * w; }`;
export class Shadow {
  constructor(size = 1024) {
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), depthBuffer: true });
    this.rt.depthTexture.compareFunction = THREE.LessEqualCompare; this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.LinearFilter;
    U.uSM.value = this.rt.depthTexture;
    this.mat = new THREE.ShaderMaterial({ vertexShader: DV, fragmentShader: "void main() { gl_FragColor = vec4(1.); }", side: THREE.DoubleSide, colorWrite: false });
    this.cam = new THREE.PerspectiveCamera(80, 1, 0.15, 12); this.cam.layers.set(1); this.on = true;
  }
  aim(pos, at, fov = 80, near = 0.2, far = 9) { const c = this.cam; c.fov = fov; c.near = near; c.far = far; c.position.copy(pos); c.up.set(0, 1, 0.001); c.lookAt(at); c.updateProjectionMatrix(); c.updateMatrixWorld(); U.uSMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
  render(renderer, scene) {
    if (!this.on) return;
    const xr = renderer.xr.enabled, bg = scene.background, was = renderer.getRenderTarget(); renderer.xr.enabled = false; // in a headset the picture is a render target too: hand it back afterwards
    scene.background = null; scene.overrideMaterial = this.mat;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, this.cam); renderer.setRenderTarget(was); scene.overrideMaterial = null; scene.background = bg; renderer.xr.enabled = xr;
  }
}

/* ---- files */
export async function unpack(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + " " + r.status);
  let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  return { head, buf: b, base: 4 + n };
}
export function geometry(e, buf, base) {
  const g = new THREE.BufferGeometry(), n = e.n, q = new Uint16Array(buf, base + e.pos, n * 4), p = new Float32Array(n * 3), d = new Int16Array(buf, base + e.det, n * 4), dd = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { p[i * 3 + k] = (q[i * 4 + k] / 65535) * e.sc[k] + e.lo[k]; dd[i * 3 + k] = d[i * 4 + k] / 8192; }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("det", new THREE.BufferAttribute(dd, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(buf, base + e.nor, n * 4), 4, true));
  g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(buf, base + e.col, n * 4), 4, true)); g.setAttribute("mat", new THREE.BufferAttribute(new Uint8Array(buf, base + e.mat, n * 4), 4, true));
  if (e.si !== undefined) { g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(buf, base + e.si, n * 4), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(buf, base + e.sw, n * 4), 4, true)); }
  if (e.uv !== undefined) g.setAttribute("uv1", new THREE.BufferAttribute(new Uint16Array(buf, base + e.uv, n * 2), 2, true));
  if (e.pop !== undefined) g.setAttribute("pop", new THREE.BufferAttribute(new Float32Array(buf, base + e.pop, n * 4), 4));
  g.setIndex(new THREE.BufferAttribute(e.big ? new Uint32Array(buf, base + e.idx, e.tris * 3) : new Uint16Array(buf, base + e.idx, e.tris * 3), 1));
  g.computeBoundingSphere(); return g;
}
export async function loadClay(url) {
  const { head, buf, base } = await unpack(url);
  return { ...head, geo: Object.fromEntries(head.parts.map((e) => [e.name, geometry(e, buf, base)])) };
}
export async function loadDetail(url) {
  const im = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = false; t.needsUpdate = true; U.uDet.value = t; return t;
}

/* ---- a character: one skeleton, its parts, and a mouth that changes shape */
let mouthMat = null;
export class Puppet {
  constructor(tpl, show = ["main"]) {
    this.tpl = tpl; this.root = new THREE.Group(); this.bone = {}; this.bind = {}; const bones = [];
    tpl.bones.forEach(([name, parent, pos]) => { const b = new THREE.Bone(); b.name = name; const pp = parent < 0 ? [0, 0, 0] : tpl.bones[parent][2]; b.position.set(pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]); bones.push(b); this.bone[name] = b; this.bind[name] = b.position.clone(); if (parent < 0) this.root.add(b); else bones[parent].add(b); });
    this.root.updateMatrixWorld(true); this.skel = new THREE.Skeleton(bones); this.mat = clayMat(); this.part = {};
    for (const [n, g] of Object.entries(tpl.geo)) { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(this.skel, new THREE.Matrix4()); m.frustumCulled = false; m.layers.enable(1); m.visible = show.includes(n); this.part[n] = m; this.root.add(m); }
    const mo = tpl.mouth;
    if (mo) {
      this.mo = mo; if (!mo.f) mo.f = mo.pos.map((p) => new Float32Array(p)); const g = new THREE.BufferGeometry(), n = mo.n;
      this.mp = new Float32Array(mo.f[0]); g.setAttribute("position", new THREE.BufferAttribute(this.mp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(mo.nor), 3)); g.setAttribute("det", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const t = new Float32Array(n * 4), m = new Float32Array(n * 4); for (let i = 0; i < n; i++) { t[i * 4] = mo.col[i * 3]; t[i * 4 + 1] = mo.col[i * 3 + 1]; t[i * 4 + 2] = mo.col[i * 3 + 2]; t[i * 4 + 3] = 1; m[i * 4 + 1] = 0.45; m[i * 4 + 2] = 0.5; }
      g.setAttribute("tint", new THREE.BufferAttribute(t, 4)); g.setAttribute("mat", new THREE.BufferAttribute(m, 4)); g.setIndex(mo.idx);
      mouthMat ||= clayMat({ side: THREE.DoubleSide, bump: 0, lift: 1 }); const hb = tpl.bones.find((b) => b[0] === (mo.bone || "head"))[2]; this.mouth = new THREE.Mesh(g, mouthMat); this.mouth.frustumCulled = false; this.mouth.position.set(-hb[0], -hb[1], -hb[2]); this.bone[mo.bone || "head"].add(this.mouth); this.mw = {};
    }
  }
  show(part, on) { if (this.part[part]) this.part[part].visible = on; return this; }
  setMouth(w) { // w: {shape: weight}
    const { f, names } = this.mo, p = this.mp, r = f[0]; p.set(r);
    for (const k in w) { const v = w[k]; if (Math.abs(v) < 0.004) continue; const s = f[names.indexOf(k)]; if (!s || s === r) continue; for (let i = 0; i < p.length; i++) p[i] += (s[i] - r[i]) * v; }
    this.mouth.geometry.attributes.position.needsUpdate = true;
  }
}
