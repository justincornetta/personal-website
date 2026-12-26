// Voxel toolkit for Gretchen's World VR: a paintable 3D grid, a mesher with
// baked corner shading, and the one shader that lights the whole village.
import * as THREE from "three";

// Add one of these to a 0xRRGGBB colour to make it glow.
export const WIN = 0x1000000; // window: blue glass by day, warm light at night
export const LAMP = 0x2000000; // always lit, brighter at night
export const TWK = 0x3000000; // like LAMP, and it twinkles

export function hash(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function shade(c, f) {
  const k = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (k((c >> 16) & 255) << 16) | (k((c >> 8) & 255) << 8) | k(c & 255);
}
// A colour that varies a little from cube to cube, so big walls stay lively.
export function jit(c, amt = 0.06) {
  const v = [shade(c, 1 - amt), c, shade(c, 1 + amt)];
  return (x, y, z) => v[(hash(x, y, z) * 3) | 0];
}

/* ---------------------------------------------------------------- lighting */
export const LIGHTS = 8;
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.52, 0.62, 0.58).normalize() },
  uSunCol: { value: new THREE.Color() },
  uSkyCol: { value: new THREE.Color() },
  uGndCol: { value: new THREE.Color() },
  uFogCol: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector2(16, 70) },
  uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4(0, -50, 0, 1)) },
  uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
};
const LIGHT_GLSL = `
uniform float uTime, uNight;
uniform vec3 uSunDir, uSunCol, uSkyCol, uGndCol;
uniform vec4 uLP[${LIGHTS}];
uniform vec3 uLC[${LIGHTS}];
vec3 lightAt(vec3 p, vec3 n, float ao, float sun) {
  vec3 L = mix(uGndCol, uSkyCol, n.y * .5 + .5) * ao;
  L += uSunCol * max(dot(n, uSunDir), 0.) * sun;
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 d = uLP[i].xyz - p;
    float r2 = dot(d, d), a = max(0., 1. - r2 / (uLP[i].w * uLP[i].w));
    L += uLC[i] * a * a * (.35 + .65 * max(dot(n, d * inversesqrt(r2 + .01)), 0.)) * (.4 + .6 * ao);
  }
  return L;
}`;
const VERT = `
attribute vec4 acol;
attribute vec3 bake;
#ifdef TINT
attribute vec4 itint;
#endif
uniform float uHi, uGlow;
uniform vec2 uFog;
varying vec3 vC;
varying float vF;
${LIGHT_GLSL}
void main() {
  mat4 mm = modelMatrix;
  #ifdef USE_INSTANCING
  mm = mm * instanceMatrix;
  #endif
  vec4 wp = mm * vec4(position, 1.);
  vec3 n = normalize(mat3(mm) * normal);
  vec4 c = acol;
  #ifdef TINT
  c = itint;
  #endif
  vec3 alb = pow(c.rgb, vec3(2.2));
  vec3 col = alb * lightAt(wp.xyz, n, bake.x, bake.y);
  float e = c.a * 3.;
  if (e > .5 && e < 1.5) {
    col = mix(col + alb * .12, vec3(1., .62, .2) * (1.05 + .12 * sin(uTime * 1.3 + wp.x)), uNight);
  } else if (e > 1.5) {
    float tw = e > 2.5 ? .55 + .45 * sin(uTime * 2.6 + bake.z * 40.) : 1.;
    col = mix(col, alb * 1.35, mix(.55, 1., uNight) * tw * uGlow) ;
  }
  col += (alb * .55 + .05) * uHi;
  vC = col;
  vF = smoothstep(uFog.x, uFog.y, distance(wp.xyz, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FRAG = `
uniform vec3 uFogCol;
varying vec3 vC;
varying float vF;
void main() {
  gl_FragColor = vec4(mix(vC, uFogCol, vF), 1.);
  #include <colorspace_fragment>
}`;
export function voxMat(tint = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uHi: { value: 0 }, uGlow: { value: 1 } },
    defines: tint ? { TINT: 1 } : {},
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
}
export const WORLD_MAT = voxMat();

// The snow underfoot: one flat plane with a painted map. Alpha holds the
// baked sun shadow, so shadows fade out by themselves at night.
export function groundMat(map) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: map } },
    vertexShader: `varying vec3 vP; varying vec2 vUv;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uFogCol; uniform vec2 uFog; varying vec3 vP; varying vec2 vUv;
      ${LIGHT_GLSL}
      void main() {
        vec4 t = texture2D(map, vUv);
        vec3 c = pow(t.rgb, vec3(2.2)) * lightAt(vP, vec3(0., 1., 0.), .55 + .45 * t.a, t.a);
        gl_FragColor = vec4(mix(c, uFogCol, smoothstep(uFog.x, uFog.y, distance(vP, cameraPosition))), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

/* ---------------------------------------------------------------- the grid */
// Each face: normal, then two edges whose cross product is the normal.
const FACES = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [-1, 0, 0, 0, 0, 1, 0, 1, 0],
  [0, 1, 0, 0, 0, 1, 1, 0, 0],
  [0, -1, 0, 1, 0, 0, 0, 0, 1],
  [0, 0, 1, 1, 0, 0, 0, 1, 0],
  [0, 0, -1, 0, 1, 0, 1, 0, 0],
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AO = [110, 160, 210, 255];

export class Vox {
  constructor(w, h, d) {
    this.w = w; this.h = h; this.d = d;
    this.g = new Uint16Array(w * h * d);
    this.pal = [0];
    this.ids = new Map();
  }
  at(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.h || z >= this.d) return 0;
    return this.g[x + this.w * (z + this.d * y)];
  }
  // c: a colour, a function (x, y, z) => colour, or null to carve
  set(x, y, z, c) {
    if (x < 0 || y < 0 || z < 0 || x >= this.w || y >= this.h || z >= this.d) return this;
    if (typeof c === "function") c = c(x, y, z);
    if (c === undefined) return this;
    let id = 0;
    if (c !== null) {
      id = this.ids.get(c);
      if (!id) { id = this.pal.length; this.pal.push(c); this.ids.set(c, id); }
    }
    this.g[x + this.w * (z + this.d * y)] = id;
    return this;
  }
  clone() {
    const v = new Vox(1, 1, 1);
    Object.assign(v, { w: this.w, h: this.h, d: this.d, g: this.g.slice(), pal: this.pal.slice(), ids: new Map(this.ids) });
    return v;
  }
  box(x0, y0, z0, x1, y1, z1, c) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c);
    return this;
  }
  // centre and radii are in cubes; cube centres sit at +0.5
  ball(cx, cy, cz, rx, ry, rz, c) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let z = Math.floor(cz - rz); z <= cz + rz; z++)
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const a = (x + 0.5 - cx) / rx, b = (y + 0.5 - cy) / ry, e = (z + 0.5 - cz) / rz;
          if (a * a + b * b + e * e <= 1) this.set(x, y, z, c);
        }
    return this;
  }
  // upright cylinder or cone, radius r0 at y0 to r1 at y1
  cyl(cx, cz, y0, y1, r0, r1, c) {
    for (let y = y0; y <= y1; y++) {
      const r = y1 === y0 ? r0 : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      for (let z = Math.floor(cz - r); z <= cz + r; z++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const a = x + 0.5 - cx, b = z + 0.5 - cz;
          if (a * a + b * b <= r * r) this.set(x, y, z, c);
        }
    }
    return this;
  }
  // Build geometry. s: cube size in metres. The origin is the middle of the
  // floor unless ox/oy/oz (in cubes) say otherwise. sun(x,y,z,nx,ny,nz) gives
  // baked sunlight for a face; ground: treat below the grid as solid.
  // seen(x,y,z,face): leave out faces nobody can ever look at (see FACES).
  mesh({ s = 0.05, ox = this.w / 2, oy = 0, oz = this.d / 2, x0 = 0, x1 = this.w, z0 = 0, z1 = this.d, sun = null, ground = false, seen = null } = {}) {
    const { w, h, d, g } = this;
    const faces = [];
    for (let y = 0; y < h; y++)
      for (let z = z0; z < z1; z++) {
        let i = x0 + w * (z + d * y);
        for (let x = x0; x < x1; x++, i++) {
          if (!g[i]) continue;
          if (x === w - 1 || !g[i + 1]) faces.push(i, 0);
          if (x === 0 || !g[i - 1]) faces.push(i, 1);
          if (y === h - 1 || !g[i + w * d]) faces.push(i, 2);
          if (y === 0 ? !ground : !g[i - w * d]) faces.push(i, 3);
          if (z === d - 1 || !g[i + w]) faces.push(i, 4);
          if (z === 0 || !g[i - w]) faces.push(i, 5);
        }
      }
    if (seen) {
      let k = 0;
      for (let f = 0; f < faces.length; f += 2) { const i = faces[f], y = (i / (w * d)) | 0, r = i - y * w * d, z = (r / w) | 0; if (seen(r - z * w, y, z, faces[f + 1])) { faces[k++] = i; faces[k++] = faces[f + 1]; } }
      faces.length = k;
    }
    const n = faces.length / 2;
    const pos = new Float32Array(n * 12), nor = new Int8Array(n * 16), col = new Uint8Array(n * 16), bake = new Uint8Array(n * 16);
    const idx = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6);
    const solid = (x, y, z) => (y < 0 ? (ground ? 1 : 0) : this.at(x, y, z) ? 1 : 0);
    const ao = [0, 0, 0, 0];
    for (let f = 0; f < n; f++) {
      const i = faces[f * 2], F = FACES[faces[f * 2 + 1]];
      const y = (i / (w * d)) | 0, r = i - y * w * d, z = (r / w) | 0, x = r - z * w;
      const c = this.pal[g[i]], e = Math.floor(c / 0x1000000);
      const sv = sun ? sun(x, y, z, F[0], F[1], F[2]) : 1;
      const ph = 1 + ((hash(x, y, z) * 254) | 0);
      const bx = x + F[0], by = y + F[1], bz = z + F[2];
      for (let k = 0; k < 4; k++) {
        const cu = CORNERS[k][0], cv = CORNERS[k][1], su = cu ? 1 : -1, sw = cv ? 1 : -1;
        const a = solid(bx + F[3] * su, by + F[4] * su, bz + F[5] * su);
        const b = solid(bx + F[6] * sw, by + F[7] * sw, bz + F[8] * sw);
        ao[k] = a && b ? 0 : 3 - a - b - solid(bx + F[3] * su + F[6] * sw, by + F[4] * su + F[7] * sw, bz + F[5] * su + F[8] * sw);
        const v = f * 4 + k;
        pos[v * 3] = (x + Math.max(F[0], 0) + F[3] * cu + F[6] * cv - ox) * s;
        pos[v * 3 + 1] = (y + Math.max(F[1], 0) + F[4] * cu + F[7] * cv - oy) * s;
        pos[v * 3 + 2] = (z + Math.max(F[2], 0) + F[5] * cu + F[8] * cv - oz) * s;
        nor[v * 4] = F[0] * 127; nor[v * 4 + 1] = F[1] * 127; nor[v * 4 + 2] = F[2] * 127;
        col[v * 4] = (c >> 16) & 255; col[v * 4 + 1] = (c >> 8) & 255; col[v * 4 + 2] = c & 255; col[v * 4 + 3] = e * 85;
        bake[v * 4] = AO[ao[k]]; bake[v * 4 + 1] = sv * 255; bake[v * 4 + 2] = ph;
      }
      const o = f * 6, q = f * 4;
      if (ao[0] + ao[2] >= ao[1] + ao[3]) { idx[o] = q; idx[o + 1] = q + 1; idx[o + 2] = q + 2; idx[o + 3] = q; idx[o + 4] = q + 2; idx[o + 5] = q + 3; }
      else { idx[o] = q + 1; idx[o + 1] = q + 2; idx[o + 2] = q + 3; idx[o + 3] = q + 1; idx[o + 4] = q + 3; idx[o + 5] = q; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute("acol", new THREE.BufferAttribute(col, 4, true));
    geo.setAttribute("bake", new THREE.BufferAttribute(bake, 4, true));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }
  // Coarse chunks (k cubes a side) with their colour, for things that break apart.
  chunks(k = 2, s = 0.05) {
    const out = [];
    for (let y = 0; y < this.h; y += k) for (let z = 0; z < this.d; z += k) for (let x = 0; x < this.w; x += k) {
      let c = 0, n = 0;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) for (let e = 0; e < k; e++) {
        const id = this.at(x + a, y + b, z + e);
        if (id) { c = this.pal[id]; n++; }
      }
      if (n > (k * k * k) / 4) out.push({ x: (x + k / 2 - this.w / 2) * s, y: (y + k / 2) * s, z: (z + k / 2 - this.d / 2) * s, c });
    }
    return out;
  }
}

// A lone unit cube in the voxel vertex format, for instancing.
export function cubeGeo(size = 1) {
  const v = new Vox(1, 1, 1);
  v.set(0, 0, 0, 0xffffff);
  return v.mesh({ s: size, oy: 0.5 });
}
