"""The clay cast: Justin, Ashley, Vito, the family, the baby and the cops."""
import sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from sdf import *

U45 = np.float32(.70710678)
def skeleton(p):
    sh, hy = p["sh"], p.get("hs", 1.0)
    b = [["root", -1, [0, 0, 0]], ["hips", 0, [0, .74, 0]], ["spine", 1, [0, .86, 0]], ["chest", 2, [0, 1.0, 0]], ["neck", 3, [0, 1.15, 0]], ["head", 4, [0, 1.24, .005]],
         ["jaw", 5, [0, 1.33, .02]], ["eyeL", 5, [.052, 1.415, .108]], ["eyeR", 5, [-.052, 1.415, .108]], ["lidL", 5, [.052, 1.415, .108]], ["lidR", 5, [-.052, 1.415, .108]],
         ["browL", 5, [.054, 1.474, .13]], ["browR", 5, [-.054, 1.474, .13]], ["hairB", 5, [0, 1.40, -.06]]]
    ix = lambda n: next(i for i, q in enumerate(b) if q[0] == n)
    for s, g in (("L", 1), ("R", -1)):
        S = np.array([sh, 1.085, 0]); u = np.array([U45, -U45, 0]); nn = np.array([-U45, -U45, 0]); z = np.array([0, 0, 1.])
        E, W = S + u * .225, S + u * .435; K = 1.22
        pt = lambda q: [round(float(q[0] * g), 5), round(float(q[1]), 5), round(float(q[2]), 5)]
        k0 = W + u * .066 * K
        b += [["arm" + s, 3, pt(S)]]; b += [["fore" + s, len(b) - 1, pt(E)]]; b += [["hand" + s, len(b) - 1, pt(W)]]; h = len(b) - 1
        b += [["idx" + s, h, pt(k0 + z * .024 * K)]]; b += [["idy" + s, len(b) - 1, pt(k0 + z * .024 * K + u * .03 * K)]]
        b += [["fin" + s, h, pt(k0 - z * .008 * K)]]; b += [["fiy" + s, len(b) - 1, pt(k0 - z * .008 * K + u * .03 * K)]]
        b += [["thu" + s, h, pt(W + u * .022 * K + z * .024 * K)]]
    for s, g in (("L", 1), ("R", -1)):
        b += [["leg" + s, 1, [.075 * g, .71, 0]]]; b += [["shin" + s, len(b) - 1, [.083 * g, .40, .004]]]; b += [["foot" + s, len(b) - 1, [.085 * g, .075, 0]]]
    return b

def weigh(clay, segs, tau=.16):
    """soft skinning: each point follows the nearest bones. segs: (bone, a, b, radius)"""
    S = [(clay.bi[n], V(*a), V(*b), r) for n, a, b, r in segs]
    def f(p):
        d = np.stack([(np.linalg.norm(p - a - np.clip((p - a) @ (b - a) / ((b - a) @ (b - a) + 1e-9), 0, 1)[:, None] * (b - a), axis=1)) / r for _, a, b, r in S], 1)
        w = np.exp(-(d - d.min(1, keepdims=True)) / tau); w[w < .03] = 0; w /= w.sum(1, keepdims=True)
        W = np.zeros((len(p), len(clay.bones)), np.float32)
        for j, (i, *_ ) in enumerate(S): W[:, i] += w[:, j]
        return W
    return f

EYE_RINGS, EYE_SPOKES = [0, .10, .26, .262, .50, .53, .56, .62, .9, 1.25, 1.65], 28

def eyeball(c, r, iris):
    ang, m = EYE_RINGS, EYE_SPOKES; v, col = [], []
    pup, wh, ir = V(.03, .02, .02), V(.96, .94, .90), srgb(iris)
    cols = [pup, pup, pup, ir * .75, ir * 1.25, ir * .5, V(.12, .08, .07), wh * .93, wh, wh, wh * .85]
    for a, k in zip(ang, cols):
        for j in range(m):
            q = 2 * np.pi * j / m; rr = r * (1.03 if a < .5 else 1.0)
            v.append([np.sin(a) * np.cos(q) * rr, np.sin(a) * np.sin(q) * rr, np.cos(a) * rr]); col.append(np.clip(k, 0, 1))
    v = np.array(v, np.float32); n = v / np.linalg.norm(v, axis=1, keepdims=True)
    t = [[i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m] for i in range(len(ang) - 1) for j in range(m)] + [[i * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m] for i in range(len(ang) - 1) for j in range(m)]
    return v + V(*c), np.array(t), n, np.array(col, np.float32)

def sparkle(c, r):
    """the light caught in an eye: a round one up on the side of the lamp and a small one opposite, set on the eyeball like two drops of glaze"""
    v, t, n, col = [], [], [], []
    for a, q, k, w, m in ((.30, 1.05, .115, V(1, .98, .94), 14), (.35, 4.25, .052, V(.80, .74, .68), 9)):
        d = V(np.sin(a) * np.cos(q), np.sin(a) * np.sin(q), np.cos(a)); x = np.cross(V(0, 1, 0), d); x /= np.linalg.norm(x); y = np.cross(d, x); o = len(v)
        v.append(d * r * 1.046); n.append(d); col.append(w)
        for j in range(m): e = 2 * np.pi * j / m; p = d + (x * np.cos(e) + y * np.sin(e)) * k; p /= np.linalg.norm(p); v.append(p * r * 1.034); n.append(p); col.append(w); t.append([o, o + 1 + j, o + 1 + (j + 1) % m])
    return np.array(v, np.float32) + V(*c), np.array(t), np.array(n, np.float32), np.array(col, np.float32)

def eyelid(c, r, skin, lash):
    """upper lid: a half shell whose free edge sits level when at rest; the bone tips it open or shut"""
    v, n, col, nx, na = [], [], [], 15, 9; rows = [(-.16, 1.02), (-.12, 1.10), (0, 1.13)] + [(a, 1.12 - .05 * a / 2.2) for a in np.linspace(.18, 2.3, na)]
    for k, (a, rr) in enumerate(rows):
        for i in range(nx):
            x = np.cos(np.pi * i / (nx - 1)) * .985; h = np.sqrt(max(0, 1 - x * x)); d = V(x, np.sin(a) * h, np.cos(a) * h)
            v.append(d * r * rr); n.append(d); col.append(lash if k < 2 else skin * (.9 if k == 2 else 1))
    m = len(rows); t = []
    for k in range(m - 1):
        for i in range(nx - 1): a = k * nx + i; t += [[a, a + nx + 1, a + 1], [a, a + nx, a + nx + 1]]
    v, n, t = np.array(v, np.float32) + V(*c), np.array(n, np.float32), np.array(t)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); 
    if np.einsum("ij,ij->i", f, n[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return v, t, n, np.array(col, np.float32)

SHAPES = {  # half width, corner lift, upper lip up, lower lip down, teeth, tongue
    "rest": (.034, .004, .0009, .0009, 0, 0), "smile": (.046, .015, .001, .0012, 0, 0), "grin": (.050, .014, .003, .023, .52, .3), "ah": (.036, .001, .008, .032, .30, .5),
    "oh": (.019, 0, .013, .017, 0, .2), "ee": (.044, .004, .005, .012, .75, .1), "frown": (.036, -.014, .001, .001, 0, 0), "grit": (.047, -.004, .011, .012, 1, 0), "scream": (.043, -.006, .016, .050, .24, .5)}
def mouth(surf, cy, skin, lip, thick, ks=1.0):
    """The mouth is a small patch that lies on the face. Each shape is a full set of points; the page blends them."""
    nu = 15; us = np.linspace(-1, 1, nu); out, T, C, N = {}, [], [], []
    for name, (w, cor, up, lo, te, to) in SHAPES.items():
        w, cor, up, lo = w * ks, cor * ks, up * ks, lo * ks
        top = cor * us ** 2 * np.sign(1) + up * (1 - us ** 2) ** .6; bot = cor * us ** 2 - lo * (1 - np.abs(us) ** 2.4) ** .75; pts = []
        def strip(a, b, rows, z, c):
            o = len(pts)
            for k in range(rows):
                for i in range(nu): pts.append((us[i] * w, cy + a[i] + (b[i] - a[i]) * k / (rows - 1), z)); 
                if name == "rest": C.extend([c(k / (rows - 1))] * nu)
            if name == "rest":
                for k in range(rows - 1):
                    for i in range(nu - 1): q = o + k * nu + i; T.extend([[q, q + nu, q + nu + 1], [q, q + nu + 1, q + 1]])
        strip(top, bot, 4, .0016, lambda f: V(.16, .03, .03) * (1 - .4 * f))
        th = np.minimum((top - bot) * te, .013 * ks if te < .9 else 1); strip(top, top - th, 2, .0028, lambda f: V(.95, .92, .85) * (.9 + .1 * f))
        tg = (top - bot) * to * (1 - us ** 2) ** .5; strip(bot + tg * .8, bot, 3, .0024, lambda f: V(.78, .33, .32) * (.8 + .2 * f))
        for side, base in ((1, top), (-1, bot)):   # lips
            o = len(pts); m = 6
            for i in range(nu):
                r = thick * (.45 + .55 * (1 - us[i] ** 2) ** .5)
                for j in range(m): a = 2 * np.pi * j / m; pts.append((us[i] * w * 1.03, cy + base[i] + side * r * .55 + np.sin(a) * r, .0014 + np.cos(a) * r * .8))
            if name == "rest":
                C.extend([lip] * (nu * m))
                for i in range(nu - 1):
                    for j in range(m): a, b = o + i * m + j, o + i * m + (j + 1) % m; T.extend([[a, a + m, b + m], [a, b + m, b]])
        p = np.array(pts, np.float32); q = np.stack([p[:, 0], p[:, 1], np.full(len(p), .24)], 1).astype(np.float32)
        for _ in range(26): q[:, 2] -= np.maximum(surf(q), 0) * .85      # lay it on the face
        if name == "rest": N = grad(surf, q)
        q[:, 2] += p[:, 2]; out[name] = q
    f = np.array(T); a = out["scream"]; g = np.cross(a[f[:, 1]] - a[f[:, 0]], a[f[:, 2]] - a[f[:, 0]]); fl = g[:, 2] < 0; nl = 9 * nu; keep = (f < nl).all(1); f[fl & keep] = f[fl & keep][:, ::-1]
    # lip tubes: point outwards
    return out, f, N, np.array(C, np.float32)

def scalp(a, e, k=0.0):
    """a: angle round the head from the front (+ is their left), e: height angle"""
    return V(np.sin(a) * np.cos(e) * (.142 + k), 1.405 + np.sin(e) * (.170 + k), np.cos(a) * np.cos(e) * (.150 + k) - .002)
FACE = lambda dy=0: ell((0, 1.355 + dy, .15), (.112, .128, .13))

def hair_long(p):
    R = np.random.default_rng(p.get("seed", 3)); L, wave, vol = p.get("len", 1.02), p.get("wave", .012), p.get("vol", 1.0); locks = []
    for layer in range(3):
        for a in np.concatenate([np.linspace(1.02, np.pi, 13), -np.linspace(1.02, np.pi, 13)[:-1]]) + layer * .08:
            s = np.sign(a) if abs(a) < 3.1 else 1; ph = R.uniform(0, 6); fr = np.clip((1.75 - abs(a)) / .75, 0, 1); lo = .010 + .006 * layer
            pts = [scalp(s * .5 + a * .12, 1.47, .012), scalp(a * (.62 + .10 * fr), 1.08, lo - .006), scalp(a * (.92 + .06 * fr), .55, lo - .004), scalp(a * (1 + .05 * fr), .08, lo + .004)]
            end = L + R.uniform(-.03, .03) + .03 * fr; y0 = pts[-1][1]; n = 7
            for i in range(1, n + 1):
                f = i / n; y = y0 + (end - y0) * f; r = (.152 + lo + .018 * np.sin(f * 3)) * vol - .014 * f
                aa = a * (1 + .05 * fr) + wave * 4 * np.sin(ph * .25 + a * 1.3 + f * 10); zz = np.cos(aa) * r * .92 - .004 - .012 * f; xx = np.sin(aa) * r + wave * .7 * np.sin(a * 2 + f * 9)
                zz = min(zz, .062 + .05 * f) if zz > 0 else max(zz, -.165); pts.append(V(xx, y, zz))
            rr = R.uniform(.85, 1.15) * .0175; locks.append(chain(pts, [rr * k for k in (.7, 1, 1.1, 1.1, 1.1, 1.05, 1, .95, .85, .7, .35)][:len(pts)]))
    base = cut(ell((0, 1.415, -.008), (.153, .192, .160)), FACE(), .006)
    return union([base] + locks, .013)
def hair_curly(p):
    R = np.random.default_rng(5); bl = []
    for i in range(150):
        y = 1 - 2 * (i + .5) / 150; a = i * 2.39996; e = np.arcsin(y); aa = (a + np.pi) % (2 * np.pi) - np.pi
        lim = .62 if abs(aa) < .75 else .30 if abs(aa) < 1.25 else -.28
        if e < lim: continue
        q = scalp(aa, e, .012 + R.uniform(0, .014)); r = R.uniform(.021, .030) * (1.12 if y > .6 else 1); bl.append(ell(q, r)); t = R.uniform(0, 6)
        bl.append(torus(q + V(0, .002, 0), r * .8, r * .42, rot(R.uniform(-1, 1), t, R.uniform(-1, 1))))
    return union([cut(ell((0, 1.41, -.008), (.149, .178, .155)), FACE(.012), .004)] + bl, .005)
def hair_short(p):
    R = np.random.default_rng(p.get("seed", 4)); lk = []; up, fr = p.get("up", .02), p.get("fringe", 0)
    for i in range(120):
        y = 1 - 2 * (i + .5) / 120; a = i * 2.39996; e = np.arcsin(y); aa = (a + np.pi) % (2 * np.pi) - np.pi
        lim = .60 - fr * .14 if abs(aa) < .8 else .28 if abs(aa) < 1.25 else -.34
        if e < lim: continue
        d = -.38 if abs(aa) < 1.6 else -.30; q0, q1 = scalp(aa * .9, min(e + .30, 1.5), .012 + up * max(0, np.cos(aa))), scalp(aa + R.uniform(-.12, .12), e, .016)
        q2 = scalp(aa * (1.0 if fr else 1.05) + R.uniform(-.1, .1), max(e + (d if fr else d * .5), lim - (.18 if abs(aa) < .8 and fr else .05)), .014 + (0 if fr else up * .7 * max(0, np.cos(aa))))
        lk.append(chain([q0, q1, q2], [.013, .020, .009]))
    return union([cut(ell((0, 1.41, -.008), (.148, .177, .154)), FACE(.010), .004)] + lk, .004)
def hair_blown(p):
    R = np.random.default_rng(8); lk = []
    for i in range(130):
        y = 1 - 2 * (i + .5) / 130; a = i * 2.39996; e = np.arcsin(y); aa = (a + np.pi) % (2 * np.pi) - np.pi
        if e < (.56 if abs(aa) < .8 else .26 if abs(aa) < 1.3 else -.3): continue
        q0 = scalp(aa, e, .002); L = R.uniform(.10, .17); d = V(q0[0] * .55, .035 + (q0[1] - 1.4) * .4 + R.uniform(-.03, .04), -1); d = d / np.linalg.norm(d)
        lk.append(chain([q0, q0 + V(0, .024, -.02) + d * L * .3, q0 + V(0, .034, -.02) + d * L * .7, q0 + V(0, .026 + R.uniform(-.02, .03), -.02) + d * L], [.019, .019, .013, .004]))
    return union([cut(ell((0, 1.41, -.008), (.148, .177, .154)), FACE(.010), .004)] + lk, .004)
def hair_dad(p):
    R = np.random.default_rng(9); lk = [cut(cut(ell((0, 1.40, -.012), (.150, .165, .156)), FACE(.02), .004), ell((0, 1.56, .03), (.115, .10, .16)), .01)]
    return union(lk, 0)
def hair_mom(p):
    R = np.random.default_rng(6); bl = []
    for i in range(210):
        y = 1 - 2 * (i + .5) / 210; a = i * 2.39996; e = np.arcsin(y); aa = (a + np.pi) % (2 * np.pi) - np.pi
        if e < (.55 if abs(aa) < .7 else .12 if abs(aa) < 1.2 else -.75): continue
        q = scalp(aa, e, .016 + .012 * max(0, -np.cos(aa)) + R.uniform(0, .01)); r = R.uniform(.017, .025); bl.append(ell(q, r)); bl.append(torus(q, r * .85, r * .4, rot(R.uniform(-1, 1), R.uniform(0, 6), R.uniform(-1, 1))))
    for s in (1, -1):
        for j in range(5):
            ph = R.uniform(0, 6); x0 = s * (.145 + .008 * j); z0 = .03 - .035 * j
            bl.append(chain([V(x0 + .010 * np.sin(ph + i * 1.9), 1.42 - i * .034, z0 + .012 * np.cos(ph + i * 1.9)) for i in range(9)], [.017, .019, .019, .018, .017, .016, .014, .012, .006]))
    return union([cut(ell((0, 1.41, -.008), (.150, .180, .158)), FACE(.006), .004)] + bl, .005)
def hair_under(p): return both(hair_short(dict(seed=4, up=0)), box((0, 1.30, -.05), (.3, .185, .3), .002, rot(.10)), .008)
HAIR = dict(under=hair_under, long=hair_long, curly=hair_curly, short=hair_short, blown=hair_blown, dad=hair_dad, mom=hair_mom)

def flatcap():
    top = both(ell((0, 1.488, .000), (.176, .108, .198), rot(.13)), box((0, 1.592, 0), (.3, .110, .3), .002, rot(.10)), .012); brim = cut(ell((0, 1.500, .150), (.116, .022, .088), rot(.30)), ell((0, 1.430, .13), (.09, .05, .05)), .004)
    return union([top, brim, ell((0, 1.594, -.004), (.014, .010, .014))], .010)

def person(p):
    sh = p["sh"]; c = Clay(p["name"], skeleton(p)); fem, lod = p.get("fem", 0), p.get("lod", 1.0); T = lambda n: int(n * lod)
    skin = srgb(p.get("skin", "#d29a72")); hairc = srgb(p["hair"]); wd = p.get("wide", 1.0)
    B = {b[0]: V(*b[2]) for b in c.bones}
    # ---- head
    jawy = 1.302 if not fem else 1.306; jr = (.106, .098, .104) if not fem else (.098, .092, .101)
    skull = [ell((0, 1.415, -.004), (.137, .165, .145)), ell((0, jawy, .018), jr), ell((.054, 1.350, .062), (.058, .052, .058)), ell((-.054, 1.350, .062), (.058, .052, .058)), ell((0, 1.232 + (.004 if fem else 0), .070), (.040 if fem else .052, .028, .036))]
    h = union(skull, .052)
    for s in (1, -1): h = cut(h, ell((s * .053, 1.418, .158), (.042, .036, .030)), .022)
    ns = p.get("nose", 1.12 if not fem else .86)
    nose = union([cap((0, 1.430, .136), (0, 1.372, .160 + .012 * ns), .0125 * ns, .021 * ns), ell((.017 * ns, 1.364, .150), (.0145 * ns, .012 * ns, .017 * ns)), ell((-.017 * ns, 1.364, .150), (.0145 * ns, .012 * ns, .017 * ns))], .012)
    ears = []
    if not fem or p.get("ears"):
        for s in (1, -1): ears.append(cut(ell((s * .146, 1.385, -.012), (.020, .046, .034), rot(0, s * .35, s * -.12)), ell((s * .166, 1.388, .004), (.014, .029, .020)), .006))
    head = union([h, nose] + ears, .010); face_only = union([h, nose], .010)
    bc, bs = srgb(p.get("beardc", p["hair"])) * V(.95, 1.02, 1.08), p.get("beard", 0)
    def face_paint(v, n, col):
        x, y, z = v.T; ch = np.exp(-(((np.abs(x) - .070) / .034) ** 2 + ((y - 1.345) / .030) ** 2)) * (z > .04); red = V(.86, .38, .30); m = (.34 if fem else .20)
        col = col * (1 - m * ch[:, None]) + red * m * ch[:, None]; nz = np.exp(-((x / .024) ** 2 + ((y - 1.366) / .022) ** 2)) * (z > .14); col = col * (1 - .16 * nz[:, None]) + red * .16 * nz[:, None]
        if bs:
            s = np.clip((1.356 + .028 * np.clip((np.abs(x) - .035) / .07, 0, 1) - y) / .016, 0, 1) * np.clip((y - 1.205) / .02, 0, 1) * np.clip((z + .02) / .03, 0, 1); lipz = np.exp(-((x / .034) ** 2 + ((y - 1.303) / .013) ** 2))
            s = s * (1 - .75 * lipz) * (.90 + .10 * noise(v, 90)); k = np.clip(s * bs, 0, 1)[:, None]; col = col * (1 - k) + bc * k
        eye = np.exp(-(((np.abs(x) - .052) / .040) ** 2 + ((y - 1.418) / .034) ** 2)) * (z > .08); return col * (1 - .20 * eye[:, None])
    jw = c.bi["jaw"], c.bi["head"]
    def head_w(v):
        W = np.zeros((len(v), len(c.bones)), np.float32); j = np.clip((1.322 - v[:, 1]) / .05, 0, 1) * np.clip((v[:, 2] + .03) / .08, 0, 1); W[:, jw[0]] = j; W[:, jw[1]] = 1 - j; return W
    c.add(head, skin, T(6400), .0046, head_w, sss=.9, gloss=.22, dent=.0010, paint=face_paint)
    nw = weigh(c, [("chest", (0, 1.0, 0), (0, 1.10, 0), .06), ("neck", (0, 1.15, 0), (0, 1.21, .003), .05), ("head", (0, 1.25, .01), (0, 1.32, .01), .05)])
    c.add(cap((0, 1.08, -.004), (0, 1.27, .006), .056 if not fem else .046, .050 if not fem else .042), skin * .95, T(500), .008, nw, sss=.8, gloss=.2)
    for s, g in (("L", 1), ("R", -1)):
        e = B["eye" + s]; v, t, n, col = eyeball(e, .0365, p.get("iris", "#4a2a17")); c.raw(v, t, n, col, "eye" + s, mat=(0, 1, 0, .10)); c.raw(*sparkle(e, .0365), "eye" + s, mat=(0, 1, 0, .85))
        lash = V(.07, .04, .035) if fem else skin * .55; v, t, n, col = eyelid(e, .0365, skin * (.90 if not fem else .84) + (V(.02, 0, 0)), lash); c.raw(v, t, n, col, "lid" + s, mat=(0, .2, .9, 0))
        bt = p.get("brow", .0105 if not fem else .0070); q = B["brow" + s]
        c.add(chain([q + V(-g * .031, -.004, .010), q + V(-g * .008, .006, .010), q + V(g * .020, .004, -.004), q + V(g * .036, -.007, -.022)], [bt * .9, bt * 1.1, bt, bt * .5]), hairc * .9 if p.get("browc") is None else p["browc"], T(260), .004, "brow" + s, knit=.35, dent=.0014)
    lip = skin * V(.72, .52, .50) if not fem else V(.74, .33, .32); sh_, tri, N, C = mouth(face_only, 1.300, skin, lip, .0044 if not fem else .0058)
    c.extra["mouth"] = dict(names=list(SHAPES), n=len(N), pos=[[round(float(x), 5) for x in sh_[k].reshape(-1)] for k in SHAPES], idx=tri.reshape(-1).tolist(), nor=[round(float(x), 3) for x in N.reshape(-1)], col=[round(float(x), 3) for x in C.reshape(-1)])
    # ---- hair and hats
    hb = c.bi["hairB"], c.bi["head"]
    def hair_w(v):
        W = np.zeros((len(v), len(c.bones)), np.float32); k = np.clip((1.36 - v[:, 1]) / .16, 0, 1); W[:, hb[0]] = k; W[:, hb[1]] = 1 - k; return W
    def hair_paint(v, n, col): return col * (.92 + .30 * noise(v * V(1, .25, 1), 60))[:, None] * (1 + .25 * np.clip(n[:, 1:2], 0, 1))
    for part, st in p["style"].items(): c.add(HAIR[st["k"]](st), hairc, T(st.get("t", 4600)), .0055, hair_w, part=part, knit=.30, gloss=.34, dent=.0007, paint=hair_paint)
    if p.get("cap"): c.add(flatcap(), "#4d4f55", T(1500), .006, "head", part="cap", knit=.8, gloss=.05, dent=.0016)
    if p.get("glasses"):
        gl = []
        for s in (1, -1): gl += [torus((s * .053, 1.412, .158), .036, .0032, rot(np.pi / 2), (1.08, 1, .88)), cap((s * .092, 1.420, .150), (s * .150, 1.412, .0), .003)]
        c.add(union(gl + [cap((-.016, 1.417, .160), (.016, 1.417, .160), .003)], .002), "#23211f", T(1100), .0032, "head", gloss=.8, dent=0)
    # ---- clothes
    tseg = [("hips", (0, .66, 0), (0, .77, 0), .15), ("spine", (0, .86, 0), (0, .94, 0), .15), ("chest", (0, 1.02, 0), (0, 1.12, 0), .14)]
    aseg = [q for s in "LR" for q in ((("arm" + s), B["arm" + s] + (B["fore" + s] - B["arm" + s]) * .15, B["fore" + s], .055), (("fore" + s), B["fore" + s], B["hand" + s], .050))]
    tw, th = (.150 * wd, .118 * wd) if not fem else (.130 * wd, .108 * wd)
    body = [ell((0, 1.02, 0), (tw + .004, .150, th)), ell((0, .865, .004), (tw * (.98 if not fem else .90), .150, th * 1.0)), cyl((0, .755, .002), tw * .97, .035, .02), ell((0, 1.10, -.004), (sh * .92, .052, .070))]
    if fem and not p.get("baby"): body += [ell((.052, 1.015, .062), (.056, .054, .054)), ell((-.052, 1.015, .062), (.056, .054, .054))]
    for s in "LR":
        S, E, W = B["arm" + s], B["fore" + s], B["hand" + s]; k = 1.0 if not fem else .86
        body += [chain([S - (E - S) * .06, E, W - (W - E) * .03], [.060 * k, .050 * k, .043 * k], .01)]; body += [cap(W - (W - E) * .14, W - (W - E) * .02, .046 * k)]
    sw = union(body, .030); kn = p.get("knit", 1)
    def cloth_paint(v, n, col):
        k = np.clip((.775 - v[:, 1]) / .004, 0, 1) * .16; return col * (1 - k)[:, None] * (.96 + .10 * noise(v, 18))[:, None]
    def arm_frame(v):   # knit runs along the sleeves
        q = v.copy()
        for s, g in (("L", 1), ("R", -1)):
            S = B["arm" + s]; al = (v - S) @ V(g * U45, -U45, 0); m = (al > .03) & (np.linalg.norm(v - S - al[:, None] * V(g * U45, -U45, 0), axis=1) < .078); r = (v[m] - S) @ rot(0, 0, g * np.pi / 4).T; q[m] = r + S
        return q
    c.add(sw, p["top"], T(4200), .0075, weigh(c, tseg + aseg), knit=kn, gloss=.05, dent=.0024, paint=cloth_paint, dpos=arm_frame)
    if p.get("zip"):   # Justin's quarter-zip
        c.add(union([cut(cyl((0, 1.150, .002), .074, .032, .014, None, .066), cyl((0, 1.19, .004), .054, .04, .004)), ], 0), srgb(p["top"]) * .97, T(900), .006, weigh(c, [("chest", (0, 1, 0), (0, 1.13, 0), .08), ("neck", (0, 1.15, 0), (0, 1.2, 0), .08)]), knit=kn, gloss=.04, dent=.002)
        c.add(chain([(0, 1.165, .070), (0, 1.11, .098), (0, 1.045, .1235)], [.0042] * 3), "#2c2a2a", T(160), .003, "chest", gloss=.6, dent=0)
    else: c.add(torus((0, 1.142, .002), .058 if not fem else .056, .013, rot(.12)), srgb(p["top"]) * .92, T(500), .0055, "chest", knit=kn, gloss=.05, dent=.001)
    if p.get("collar"):
        for s in (1, -1): c.add(box((s * .032, 1.150, .062), (.026, .020, .008), .006, rot(.5, s * .5, s * -.5)), p["collar"], T(150), .004, "chest", gloss=.1)
    if p.get("necklace"):
        c.add(chain([(np.sin(a) * .062, 1.135 - .055 * np.cos(a) ** 2 * (np.cos(a) > 0), .010 + np.cos(a) * .092) for a in np.linspace(-1.3, 1.3, 9)], [.0022] * 9), "#d9c48a", T(300), .0022, "chest", gloss=1, dent=0)
        c.add(ell((0, 1.072, .110), (.008, .009, .004)), "#e8d9a4", 80, .002, "chest", gloss=1, dent=0)
    legs = [ell((0, .735, 0), (.132 * wd, .080, .108))]
    lseg = [("hips", (0, .73, 0), (0, .80, 0), .13)]
    for s in "LR":
        A, K, F = B["leg" + s], B["shin" + s], B["foot" + s]; legs.append(chain([A, K, F + V(0, .012, 0)], [.076, .062, .058], .01)); legs.append(cap(F + V(0, .02, 0), F + V(0, .045, 0), .061)); lseg += [("leg" + s, A - V(0, .03, 0), K, .07), ("shin" + s, K, F, .06)]
    c.add(union(legs, .018), p.get("pants", "#2f4a6b"), T(1900), .0085, weigh(c, lseg), knit=.45, gloss=.06, dent=.0022, paint=lambda v, n, col: col * (.95 + .14 * noise(v, 14) + .10 * np.clip(n[:, 2], 0, 1))[:, None])
    if p.get("belt"):
        c.add(torus((0, .775, .002), .140 * wd, .016, None, (1, 1, .84)), "#1b1b1f", T(420), .006, "hips", gloss=.5); c.add(box((0, .775, .124 * wd), (.020, .016, .007), .004), "#c9a24a", 120, .003, "hips", gloss=1)
    for s in "LR":
        F = B["foot" + s]; f = both(union([ell(F + V(0, -.022, .038), (.052, .050, .098)), ell(F + V(0, .0, -.012), (.050, .052, .052))], .02), box((0, .5, 0), (1, .496, 1), .001), .006)
        c.add(f, p.get("shoes", "#3a2a20"), T(420), .007, "foot" + s, gloss=.25, knit=p.get("shoeknit", 0))
    # ---- hands
    for s, g in (("L", 1), ("R", -1)):
        W = B["hand" + s]; u, n, z = V(g * U45, -U45, 0), V(-g * U45, -U45, 0), V(0, 0, 1); K = 1.22 if not fem else 1.08; Kp = 1.22
        q = lambda a, b, d: W + u * a * Kp + n * b * K + z * d * K
        R = np.stack([u, n, z], 1).astype(np.float32); segs = [("hand" + s, q(0, 0, 0), q(.055, 0, 0), .03)]
        f = [ell(q(.036, 0, 0), (.040 * K, .0165 * K, .034 * K), R), cap(q(-.02, 0, 0), q(.02, 0, 0), .025 * K, .024 * K)]; fingers = []
        for nm, d, L in (("idx", .024, 1.0), ("fin", .008, 1.08), ("fin", -.008, 1.02), ("fin", -.0235, .84)):
            a, b, e = q(.062, 0, d), q(.062 + .030 * L, .003, d * 1.05), q(.062 + .058 * L, .009, d * 1.08); r = .0088 * K; fingers.append(chain([a, b, e], [r * 1.05, r, r * .88])); y = "idy" if nm == "idx" else "fiy"; segs += [(nm + s, a, b, .012), (y + s, b, e, .012)]
        a, b, e = q(.018, .002, .022), q(.040, .006, .043), q(.058, .010, .050); fingers.append(chain([a, b, e], [.0125 * K, .0108 * K, .0092 * K])); segs.append(("thu" + s, b, e, .014))
        c.add(union([union(f, .014), union(fingers, .0015)], .007), skin, T(1250), .0042, weigh(c, segs, .22), sss=.9, gloss=.2, dent=.0006)
    return c

CAST = [
    dict(name="justin", sh=.158, hair="#2b1d17", beard=.42, top="#d9c7a6", knit=1, zip=1, cap=1, wide=1.03, nose=1.08, brow=.0118, style={"hair": dict(k="short", seed=4, up=.02), "under": dict(k="under", seed=4, t=2200), "blown": dict(k="blown", t=5200)}),
    dict(name="ashley", sh=.138, fem=1, hair="#2e1c15", top="#74202c", pants="#34527a", shoes="#b07a4a", shoeknit=.6, style={"main": dict(k="long", seed=3, len=1.03, wave=.016, vol=1.05, t=6400)}, necklace=1),
    dict(name="vito", sh=.158, hair="#35211a", beard=.80, beardc="#4a2c1d", top="#1f2c4d", shoes="#4a3022", wide=1.05, style={"main": dict(k="curly", t=6000)}),
    dict(name="mom", sh=.140, fem=1, skin="#cf966f", hair="#2f2019", top="#1d1c20", knit=.5, wide=1.08, nose=.95, style={"main": dict(k="mom", t=6500)}, necklace=1, lod=.85),
    dict(name="jacqueline", sh=.136, fem=1, hair="#241712", top="#1b1a1e", knit=.6, style={"main": dict(k="long", seed=11, len=.98, wave=.003, vol=1.0, t=5200)}, necklace=1, lod=.85),
    dict(name="dad", sh=.162, skin="#d3a07c", hair="#77716b", beard=.45, beardc="#8d8781", top="#24365a", pants="#2b2b30", collar="#7f9cc4", glasses=1, wide=1.12, browc=V(.33, .27, .23), style={"main": dict(k="dad", t=1600)}, lod=.8),
    dict(name="danielle", sh=.136, fem=1, skin="#dca682", hair="#c69451", browc=V(.50, .34, .18), top="#1c1b1f", knit=.6, iris="#5b6b4a", style={"main": dict(k="long", seed=21, len=1.0, wave=.004, vol=1.0, t=5000)}, necklace=1, lod=.75),
    dict(name="justin2", sh=.152, hair="#1a1413", beard=.16, top="#6d7178", nose=.95, style={"main": dict(k="short", seed=14, up=.004, fringe=1)}, lod=.75),
    dict(name="amanda", sh=.138, fem=1, hair="#6a432b", top="#7a2f3c", knit=.8, style={"main": dict(k="long", seed=31, len=1.02, wave=.013, vol=1.04, t=5000)}, necklace=1, lod=.75),
    dict(name="ryan", sh=.158, skin="#d9a27d", hair="#4b3021", beard=.62, beardc="#5a3a26", top="#a9606c", knit=.15, style={"main": dict(k="short", seed=24, up=.022)}, lod=.75),
    dict(name="cop", sh=.166, skin="#d09570", hair="#241a16", beard=.22, top="#1d2740", knit=.2, pants="#192136", shoes="#15151a", belt=1, wide=1.12, nose=1.25, brow=.0140, style={"main": dict(k="short", seed=34, up=0, t=2200)}, lod=.8, police=1),
]
def finish(c, p):
    if p.get("police"):
        crown = union([cyl((0, 1.515, -.006), .150, .030, .01, None, .152), ell((0, 1.565, .004), (.186, .042, .186), rot(-.12))], .010)
        c.add(crown, "#1a2338", 1300, .006, "head", part="main", knit=.2, gloss=.08); c.add(torus((0, 1.500, -.006), .150, .008), "#0f0f14", 300, .005, "head", gloss=.6)
        c.add(cut(ell((0, 1.488, .142), (.108, .012, .070), rot(.35)), ell((0, 1.44, .12), (.09, .045, .04)), .003), "#0c0c10", 400, .004, "head", gloss=1)
        shield = lambda q, s: union([box(q, (.018 * s, .018 * s, .005), .004), ell(q + V(0, -.016 * s, 0), (.016 * s, .016 * s, .006)), ell(q + V(0, .012 * s, .002), (.022 * s, .008 * s, .006))], .004)
        c.add(shield(V(0, 1.560, .186), 1.15), "#e0b04a", 260, .003, "head", gloss=1); c.add(shield(V(.075, 1.055, .112), 1.2), "#e0b04a", 260, .003, "chest", gloss=1)
        m = [chain([(s * .004, 1.334, .150), (s * .026, 1.332, .146), (s * .048, 1.318, .124)], [.012, .012, .005]) for s in (1, -1)]; c.add(union(m, .004), "#231915", 500, .0035, "head", part="stache", knit=.4)
    return c

def baby():
    """Everly: a small sitter, held by her dad"""
    b = [["root", -1, [0, 0, 0]], ["body", 0, [0, .06, 0]], ["head", 1, [0, .24, .005]], ["armL", 1, [.062, .20, 0]], ["armR", 1, [-.062, .20, 0]], ["eyeL", 2, [.034, .335, .076]], ["eyeR", 2, [-.034, .335, .076]], ["lidL", 2, [.034, .335, .076]], ["lidR", 2, [-.034, .335, .076]], ["legL", 1, [.035, .05, .02]], ["legR", 1, [-.035, .05, .02]]]
    c = Clay("everly", b); skin = srgb("#e3b08e"); lav = "#b79bc4"
    head = union([ell((0, .335, 0), (.104, .108, .100)), ell((.046, .300, .046), (.040, .034, .038)), ell((-.046, .300, .046), (.040, .034, .038)), ell((0, .285, .040), (.050, .036, .046))], .024)
    for s in (1, -1): head = cut(head, ell((s * .035, .337, .108), (.026, .023, .018)), .012)
    face = union([head, ell((0, .312, .100), (.012, .010, .011))], .008); h2 = union([face, ell((.102, .322, -.004), (.013, .024, .018)), ell((-.102, .322, -.004), (.013, .024, .018))], .006)
    def paint(v, n, col): k = np.exp(-(((np.abs(v[:, 0]) - .052) / .024) ** 2 + ((v[:, 1] - .300) / .02) ** 2)) * (v[:, 2] > .03); return col * (1 - .4 * k[:, None]) + V(.92, .42, .38) * .4 * k[:, None]
    c.add(h2, skin, 2600, .0040, "head", sss=1, gloss=.25, paint=paint, dent=.0007)
    for s, g in (("L", 1), ("R", -1)):
        e = b[5 if g > 0 else 6][2]; v, t, n, col = eyeball(e, .0245, "#4a3423"); c.raw(v, t, n, col, "eye" + s, mat=(0, 1, 0, .1)); c.raw(*sparkle(e, .0245), "eye" + s, mat=(0, 1, 0, .85)); v, t, n, col = eyelid(e, .0245, skin * .92, V(.25, .14, .1)); c.raw(v, t, n, col, "lid" + s, mat=(0, .2, .9, 0))
        c.add(chain([(g * .018, .372, .092), (g * .034, .378, .086), (g * .050, .372, .074)], [.003, .0042, .0025]), "#a87c55", 80, .002, "head")
        A = V(*b[3 if g > 0 else 4][2]); c.add(chain([A, A + V(g * .055, -.03, .02), A + V(g * .085, -.01, .05)], [.030, .027, .024], .01), lav, 380, .006, "arm" + s, knit=.5); c.add(ell(A + V(g * .096, .002, .062), (.020, .020, .020)), skin, 200, .004, "arm" + s, sss=1)
        H = V(*b[9 if g > 0 else 10][2]); c.add(chain([H, H + V(g * .03, -.01, .075), H + V(g * .035, -.055, .10)], [.040, .036, .030], .01), lav, 380, .006, "leg" + s, knit=.5); c.add(ell(H + V(g * .035, -.078, .112), (.024, .022, .032)), "#efe4ea", 200, .005, "leg" + s, knit=.5)
    c.add(union([ell((0, .13, 0), (.080, .095, .070)), ell((0, .06, 0), (.084, .060, .076))], .02), lav, 900, .006, "body", knit=.5)
    c.add(torus((0, .385, -.004), .098, .011, rot(-.18), (1, 1.5, 1)), "#efe3cf", 500, .0045, "head", knit=.5)
    c.add(union([ell((.024, .428, .070), (.024, .015, .010), rot(0, 0, .5)), ell((-.024, .428, .070), (.024, .015, .010), rot(0, 0, -.5)), ell((0, .425, .076), .009)], .004), "#efe3cf", 400, .0035, "head", knit=.5)
    c.add(cap((0, .43, -.01), (.006, .455, -.004), .010, .004), "#8a5f3f", 80, .003, "head", knit=.3)
    sm, tri, N, C = mouth(face, .289, skin, V(.80, .42, .40), .0036, .62); c.extra["mouth"] = dict(names=list(SHAPES), n=len(N), pos=[[round(float(x), 5) for x in sm[k].reshape(-1)] for k in SHAPES], idx=tri.reshape(-1).tolist(), nor=[round(float(x), 3) for x in N.reshape(-1)], col=[round(float(x), 3) for x in C.reshape(-1)]); return c

def job(a):
    n, out = a; c = baby() if n == "everly" else finish(person(q := next(p for p in CAST if p["name"] == n)), q); c.pack(f"{out}/{n}.clay")
if __name__ == "__main__":
    out = sys.argv[1]; names = sys.argv[2:] or [p["name"] for p in CAST] + ["everly"]
    with ProcessPoolExecutor(4) as ex: list(ex.map(job, [(n, out) for n in names]))
