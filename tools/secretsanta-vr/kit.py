"""Set building: soft-edged boxes, turned shapes, planks and pine boughs, then real light traced
through the room in Blender and saved as a light picture (lightmap)."""
import os, sys, time
import numpy as np
from sdf import V, srgb, rot, noise, write
rng = np.random.default_rng(77)

def denoise(L, cov):
    """Intel Open Image Denoise with its lightmap filter (pip install oidn); gaps between islands are filled first."""
    import ctypes, importlib.util, tempfile; from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(~cov, return_distances=False, return_indices=True); src = np.ascontiguousarray(L[i[0], i[1]], np.float32); out = np.zeros_like(src)
    d = os.path.join(os.path.dirname(importlib.util.find_spec("oidn").origin), "lib.linux.x64"); t = tempfile.mkdtemp(); os.symlink(f"{d}/libtbb.so.12.5", f"{t}/libtbb.so.12")
    ctypes.CDLL(f"{t}/libtbb.so.12", mode=ctypes.RTLD_GLOBAL); o = ctypes.CDLL(f"{d}/libOpenImageDenoise.so.1.4.3"); P, S, C = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_char_p
    o.oidnNewDevice.restype = o.oidnNewFilter.restype = P; o.oidnNewFilter.argtypes = [P, C]; o.oidnCommitDevice.argtypes = o.oidnCommitFilter.argtypes = o.oidnExecuteFilter.argtypes = [P]; o.oidnSetSharedFilterImage.argtypes = [P, C, P, ctypes.c_int, S, S, S, S, S]
    o.oidnGetDeviceError.argtypes = [P, ctypes.POINTER(C)]; dv = o.oidnNewDevice(0); o.oidnCommitDevice(dv); f = o.oidnNewFilter(dv, b"RTLightmap"); h, w = src.shape[:2]
    for n, a in ((b"color", src), (b"output", out)): o.oidnSetSharedFilterImage(f, n, a.ctypes.data, 3, w, h, 0, 0, 0)
    o.oidnCommitFilter(f); o.oidnExecuteFilter(f); m = C(); e = o.oidnGetDeviceError(dv, ctypes.byref(m))
    if e: raise RuntimeError(m.value)
    return np.maximum(out, 0)

class Set:
    def __init__(s, name): s.name, s.items, s.lights, s.grp, s.info, s.part, s.eyes = name, [], [], None, {}, 0, None   # part 1: a mesh of its own behind the viewer, skipped while nobody looks; eyes: the box a viewer's head can be in
    # ---- bookkeeping
    def group(s, pivot, delay=0.0): s.grp = (V(*pivot), delay); return s
    def end(s): s.grp = None; return s
    # sss on something that glows: 1 for the bulbs of light strings (they twinkle), .5 for candle flames (they flicker); see clay.js
    def put(s, v, t, col, n=None, R=None, at=(0, 0, 0), knit=0, gloss=.10, sss=0, glow=0, emit=0, det=None, grain=None, dent=.002, jit=.035, smooth=True, pop=None):
        v = np.asarray(v, np.float32); t = np.asarray(t, np.int32)
        d = v.copy() if det is None else det
        if grain is not None: d = d * np.where(np.arange(3) == grain, .16, 1.15).astype(np.float32) + rng.uniform(0, 3, 3).astype(np.float32)
        if R is not None: v = v @ R.T; d = d @ R.T; n = n @ R.T if n is not None else None
        m = float(np.abs(d).max()); d = d * (3.9 / m) if 3.9 < m < 9 else d
        v = v + V(*at)
        if dent: v = v + dent * np.stack([noise(v + o, 5.5) for o in (0, 7.3, 13.1)], 1)
        if n is None:
            f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
            for k in range(3): np.add.at(n, t[:, k], f)
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        c = (srgb(col) if isinstance(col, str) else V(*col)) if not (isinstance(col, np.ndarray) and col.ndim == 2) else col
        c = np.repeat(c[None], len(v), 0) if c.ndim == 1 else c
        c = np.clip(c * (1 + rng.uniform(-jit, jit)) * (1 + .05 * noise(v, 7))[:, None], 0, 1)
        g = s.grp or (V(float(v[:, 0].mean()), max(0, float(v[:, 1].min())), float(v[:, 2].mean())), .25 + rng.uniform(0, .5))
        if pop: g = (V(*pop[0]), pop[1])
        s.items.append(dict(v=v, t=t, n=n.astype(np.float32), c=c, m=(knit, gloss, sss, glow), e=emit, d=d, p=np.r_[g[0], g[1]].astype(np.float32), k=s.part)); return s
    # ---- shapes
    def box(s, c, h, col, r=.012, R=None, seg=None, **k):
        h = np.array(h, float); r = min(r, h.min() * .95); A = []; plain = k.pop("plain", False)
        if plain or (h.max() < .031 and k.get("dent") == 0):   # tiny parts: a plain six-sided box is enough
            v, n, t = [], [], []
            for ax in range(3):
                for sg in (1, -1):
                    a, b = (ax + 1) % 3, (ax + 2) % 3; o = len(v)
                    for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): P = np.zeros(3); P[ax] = sg; P[a], P[b] = p, q; N = np.zeros(3); N[ax] = sg; v.append(P * h); n.append(N)
                    t += [[o, o + 1, o + 2], [o, o + 2, o + 3]] if sg > 0 else [[o, o + 2, o + 1], [o, o + 3, o + 2]]
            return s.put(np.array(v), t, col, np.array(n), R, c, **k)
        for i in range(3):
            m = max(1, int(np.ceil(h[i] * 2 / seg))) if seg else 1; A.append(np.r_[-h[i], np.linspace(-(h[i] - r), h[i] - r, m + 1), h[i]])
        vs, ts, o = [], [], 0
        for ax in range(3):
            a, b = (ax + 1) % 3, (ax + 2) % 3; na, nb = len(A[a]), len(A[b])
            for sg in (1, -1):
                P = np.zeros((na, nb, 3)); P[..., a], P[..., b] = np.meshgrid(A[a], A[b], indexing="ij"); P[..., ax] = sg * h[ax]; vs.append(P.reshape(-1, 3))
                i, j = np.meshgrid(np.arange(na - 1), np.arange(nb - 1), indexing="ij"); q = (o + i * nb + j).ravel(); T = np.r_[np.c_[q, q + nb, q + nb + 1], np.c_[q, q + nb + 1, q + 1]]; ts.append(T if sg > 0 else T[:, ::-1]); o += na * nb
        v = np.concatenate(vs); q = np.clip(v, -(h - r), h - r); d = v - q; L = np.linalg.norm(d, axis=1, keepdims=True); n = d / (L + 1e-9); v = q + n * r
        key = np.round(v * 1e5).astype(np.int64); _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); t = inv.ravel()[np.concatenate(ts)]
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; return s.put(v[ix], t, col, n[ix], R, c, **k)
    def turn(s, c, prof, col, seg=18, R=None, cap=True, **k):
        """lathe: prof = [(radius, height)...] bottom to top"""
        P = np.array(prof, float); a = np.linspace(0, 2 * np.pi, seg + 1); v = np.stack([np.outer(P[:, 0], np.sin(a)), np.outer(P[:, 1], np.ones(seg + 1)), np.outer(P[:, 0], np.cos(a))], -1)
        T = np.gradient(P, axis=0); N = np.stack([T[:, 1], -T[:, 0]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        n = np.stack([np.outer(N[:, 0], np.sin(a)), np.outer(N[:, 1], np.ones(seg + 1)), np.outer(N[:, 0], np.cos(a))], -1); m = seg + 1
        i, j = np.meshgrid(np.arange(len(P) - 1), np.arange(seg), indexing="ij"); q = (i * m + j).ravel(); t = np.r_[np.c_[q, q + 1, q + m + 1], np.c_[q, q + m + 1, q + m]]
        return s.put(v.reshape(-1, 3), t, col, n.reshape(-1, 3), R, c, **k)
    def cyl(s, c, r, h, col, r2=None, b=.008, seg=18, **k):
        r2 = r if r2 is None else r2; b = min(b, h * .9, min(r, r2) * .9); return s.turn(c, [(1e-4, -h), (r - b, -h), (r, -h + b), (r2, h - b), (r2 - b, h), (1e-4, h)], col, seg, **k)
    def ball(s, c, r, col, seg=12, sq=(1, 1, 1), R=None, **k):
        th = np.linspace(-np.pi / 2, np.pi / 2, max(5, seg // 2 + 1)); v = [(max(1e-4, np.cos(a)) * r, np.sin(a) * r) for a in th]; n0 = len(s.items); s.turn((0, 0, 0), v, col, seg, **{**k, "dent": 0}); it = s.items[n0]
        nn = it["v"] / (np.linalg.norm(it["v"], axis=1, keepdims=True) + 1e-9) / V(*sq); w = it["v"] * V(*sq); it["n"] = (nn / np.linalg.norm(nn, axis=1, keepdims=True)).astype(np.float32)
        if R is not None: w = w @ R.T; it["n"] = it["n"] @ R.T
        it["v"] = (w + V(*c)).astype(np.float32)
        if not s.grp and "pop" not in k: it["p"][:3] = V(c[0], max(0, c[1] - r), c[2])
        return s
    def tube(s, pts, r, col, seg=8, **k):
        P = np.array(pts, float); r = np.broadcast_to(np.array(r, float), (len(P),)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (1, 0, 0)); vs, ns = [], []
        for i in range(len(P)):
            u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); w = np.cross(T[i], u); a = np.linspace(0, 2 * np.pi, seg, endpoint=False); n = np.outer(np.cos(a), u) + np.outer(np.sin(a), w); vs.append(P[i] + n * r[i]); ns.append(n)
        t = [[i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg] for i in range(len(P) - 1) for j in range(seg)] + [[i * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg] for i in range(len(P) - 1) for j in range(seg)]
        t = np.array(t); v = np.concatenate(vs); n = np.concatenate(ns); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = t[:, ::-1] if np.einsum("ij,ij->i", f, n[t[:, 0]]).sum() < 0 else t
        return s.put(v, t, col, n, **k)
    def sheet(s, f, nu, nv, col, both=False, **k):
        """a surface from f(u,v)->(x,y,z), u,v in 0..1"""
        U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing="ij"); v = np.array([f(a, b) for a, b in zip(U.ravel(), W.ravel())]); m = nv + 1
        i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing="ij"); q = (i * m + j).ravel(); t = np.r_[np.c_[q, q + m, q + m + 1], np.c_[q, q + m + 1, q + 1]]
        s.put(v, t, col, **k); 
        if both: s.put(v, t[:, ::-1], col, **k)
        return s
    # ---- furniture of the world
    def planks(s, x0, x1, z0, z1, y=0, w=.16, col="#6b4326", along="x", **k):
        a0, a1, b0, b1 = (z0, z1, x0, x1) if along == "x" else (x0, x1, z0, z1); n = int(round((a1 - a0) / w)); w = (a1 - a0) / n
        for i in range(n):
            cut = rng.uniform(.25, .75); ends = [b0, b0 + (b1 - b0) * cut, b1]
            for j in range(2):
                L, m, c = (ends[j + 1] - ends[j]) / 2, (ends[j + 1] + ends[j]) / 2, a0 + w * (i + .5); ctr, h = ((m, y - .02, c), (L - .002, .02, w / 2 - .002)) if along == "x" else ((c, y - .02, m), (w / 2 - .002, .02, L - .002))
                s.box(ctr, h, col, .006, grain=0 if along == "x" else 2, jit=.16, dent=.0015, seg=.8, pop=((0, 0, 0), 0), **k)
    def wall(s, a, b, h, col, th=.10, holes=(), y0=0, **k):
        """wall from a=(x,z) to b=(x,z) seen from its left side; holes: (from, to, bottom, top) in metres along it"""
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; mid = (a + b) / 2; R = rot(0, -np.arctan2(d[1], d[0]), 0); k = dict(dict(dent=.010, jit=0, pop=((mid[0], 0, mid[1]), .05)), **k); at = (mid[0], 0, mid[1])
        def ticks(v):   # no step longer than a foot
            v = sorted(set(np.round(v, 4))); return np.concatenate([np.linspace(p, q, max(1, int(np.ceil((q - p) / .34))), endpoint=False) for p, q in zip(v, v[1:])] + [[v[-1]]])
        holes = [(p, q, y0 - .03 if v0 <= y0 else v0, v1) for p, q, v0, v1 in holes]   # a door goes right down, under the floor boards
        # one unbroken face with the holes left out: put together from panels, every joint would show as a dark line
        t = th / 2; X = ticks([0, L] + [e for o in holes for e in o[:2]]); Y = ticks([y0 - .03, h + .03] + [min(max(e, y0 - .03), h + .03) for o in holes for e in o[2:]]); m = len(Y); U, W = np.meshgrid(X - L / 2, Y, indexing="ij")
        i, j = np.meshgrid(np.arange(len(X) - 1), np.arange(m - 1), indexing="ij"); cx, cy = (X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2; solid = np.ones(i.shape, bool)
        for u0, u1, v0, v1 in holes: solid &= ~((cx > u0) & (cx < u1) & (cy > v0) & (cy < v1))
        q = (i * m + j)[solid]
        for g in (1, -1): s.put(np.stack([U, W, np.full_like(U, g * t)], -1).reshape(-1, 3), np.r_[np.c_[q, q + m, q + m + 1], np.c_[q, q + m + 1, q + 1]][:, ::g], col, np.tile(V(0, 0, g), (U.size, 1)), R, at, **k)
        # the outside is closed all round, or the light out there would shine into the corners
        e, lo, hi = L / 2, y0 - .03, h + .03
        for p, q, n in (((-e, hi), (-e, lo), (-1, 0, 0)), ((e, lo), (e, hi), (1, 0, 0)), ((e, hi), (-e, hi), (0, 1, 0)), ((-e, lo), (e, lo), (0, -1, 0))): s.put(np.array([(*p, t), (*q, t), (*q, -t), (*p, -t)]), [[0, 2, 1], [0, 3, 2]], col, np.tile(V(*n), (4, 1)), R, at, **k)
        for u0, u1, v0, v1 in holes:   # the thickness of the wall, seen round each hole
            x0, x1 = u0 - L / 2, u1 - L / 2
            for p, q, n in (((x0, v0), (x0, v1), (1, 0, 0)), ((x1, v1), (x1, v0), (-1, 0, 0)), ((x0, v1), (x1, v1), (0, -1, 0)), ((x1, v0), (x0, v0), (0, 1, 0))): s.put(np.array([(*p, t), (*q, t), (*q, -t), (*p, -t)]), [[0, 2, 1], [0, 3, 2]], col, np.tile(V(*n), (4, 1)), R, at, **k)
    def window(s, c, w, h, R=None, snow=True, col="#6d4526"):
        R = np.eye(3, dtype=np.float32) if R is None else R; at = lambda x, y, z=0: tuple(V(*c) + R @ V(x, y, z)); g = ((c[0], 0, c[2]), .3)
        for x, y, hx, hy in ((0, h / 2 + .03, w / 2 + .09, .05), (0, -h / 2 - .02, w / 2 + .12, .045), (-w / 2 - .03, 0, .05, h / 2 + .06), (w / 2 + .03, 0, .05, h / 2 + .06)): s.box(at(x, y, .02), (hx, hy, .085), col, .014, R, grain=0 if hx > hy else 1, pop=g, seg=.4, dent=.006)
        for x, y, hx, hy in ((0, 0, .022, h / 2), (0, 0, w / 2, .022)): s.box(at(x, y, -.01), (hx, hy, .025), col, .008, R, pop=g, grain=0 if hx > hy else 1)
        if snow:
            for x in (-w / 4, w / 4):
                for y, hh in ((-h / 2 + .03, .045), (.03, .03)):
                    for q in np.linspace(-1, 1, 7): s.ball(at(x + q * (w / 4 - .05), y - .01, -.05), hh * (1.1 + .7 * q * q + rng.uniform(-.1, .2)), "#eef3fb", 10, (1.5, 1, .9), R, sss=.3, pop=g)
    def tree(s, c, h, r, lights=60, balls=22, star=True, pot=True, snow=False, col="#2f5a34", seed=1, dens=1.0, glow=.55):
        q = np.random.default_rng(seed); s.group(c, .55); x, y, z = c; y0 = y + h * .13
        s.cyl((x, y + h * .07, z), h * .022, h * .09, "#4f3220", gloss=.05)
        if pot: s.cyl((x, y + .06 * h, z), .085 * h, .06 * h, "#7d3a22", .105 * h, .01)
        n = int(210 * dens)
        for i in range(n):
            f = (i + .5) / n; f = 1 - (1 - f) ** 1.35 if False else f; e = f ** .85; Y = y0 + e * (h * .97 - h * .13); rr = r * (1 - e) ** .92 * (.92 + .16 * ((e * 7.0) % 1)) + .02; a = i * 2.39996
            L = .070 * h ** .5 * (1.25 - .7 * e); k = srgb(col) * (.72 + .5 * q.uniform() + .15 * e); k = k * (1 - .75 * snow) + V(.90, .94, 1.0) * .75 * snow if (snow and q.uniform() < .55) else k
            s.ball((x + np.sin(a) * rr * .80, Y - .02, z + np.cos(a) * rr * .80), L, k, 8, (.62, .40, 1.35), rot(.52, a, 0), gloss=.08, sss=.2, jit=.1)
        s.turn((x, y0, z), [(r * .72, 0), (r * .52, h * .22), (r * .30, h * .5), (.02, h * .84)], srgb(col) * .42, 14, gloss=0)
        for i in range(balls):
            e = ((i + .5) / balls) ** 1.1 * .86; a = i * 2.39996 + 1; rr = r * (1 - e) ** .92 * 1.0 + .03; s.ball((x + np.sin(a) * rr, y0 + e * h * .84 - .03, z + np.cos(a) * rr), .030 * h ** .5, ("#b3252b", "#d6a337", "#2f7a4a", "#c8413c", "#dfe4ea")[i % 5], 12, gloss=.9)
        P = []
        for i in range(lights):
            e = (i + .5) / lights * .93; a = i * .62 * 60 / max(lights, 1) * 1.0 + .3; rr = r * (1 - e) ** .92 * 1.02 + .035; p = (x + np.sin(a) * rr, y0 + e * h * .84, z + np.cos(a) * rr); P.append(p); s.ball(p, .0125 * h ** .5, ("#ffd27a", "#ffd27a", "#ffcf6a")[i % 3], 6, sss=1, glow=glow, emit=0)
        if star:
            v, t = [], []
            for zz in (1, -1): v.append((0, 0, zz * .30))
            for i in range(10): a = i * np.pi / 5; m = 1 if i % 2 == 0 else .44; v.append((np.sin(a) * m, np.cos(a) * m, 0))
            for i in range(10): j = (i + 1) % 10; t += [[0, 2 + j, 2 + i], [1, 2 + i, 2 + j]]
            v = np.array(v) * .085 * h ** .5; f = v[np.array(t).ravel()]; s.put(f + V(x, y + h * 1.0, z), np.arange(len(f)).reshape(-1, 3), "#ffcf5a", gloss=.5, glow=.30, dent=0)
        s.end(); return P
    def garland(s, a, b, sag=.10, n=40, col="#33603a", lights=True, balls=True, pop=None, r=.036):
        a, b = V(*a), V(*b)
        for i in range(n):
            f = (i + .5) / n; p = a + (b - a) * f - V(0, sag * 4 * f * (1 - f), 0)
            for k in range(2): s.ball(p + V(*rng.uniform(-.014, .014, 3)), r * rng.uniform(.85, 1.2), srgb(col) * rng.uniform(.75, 1.25), 7, (1.0, .7, .8), rot(*rng.uniform(-1, 1, 3)), gloss=.06, **({"pop": pop} if pop else {}))
            if lights and i % 3 == 1: s.ball(p + V(rng.uniform(-.02, .02), rng.uniform(-.03, .01), .034), .0125, "#ffd27a", 6, sss=1, glow=.55, **({"pop": pop} if pop else {}))
            if balls and i % 7 == 4: s.ball(p + V(0, -.036, .02), .023, ("#b3252b", "#d6a337")[(i // 7) % 2], 10, gloss=.9, **({"pop": pop} if pop else {}))
    def bulbs(s, a, b, sag=.12, n=14, cols=("#ff5a4a", "#ffc93c", "#58c46a", "#5aa7ff", "#ff8ad0"), pop=((0, 0, 0), .9)):
        a, b = V(*a), V(*b); P = [a + (b - a) * f - V(0, sag * 4 * f * (1 - f), 0) for f in np.linspace(0, 1, 17)]; s.tube(P, .004, "#20301f", 5, pop=pop, dent=0)
        for i in range(n): f = (i + .5) / n; p = a + (b - a) * f - V(0, sag * 4 * f * (1 - f) + .026, 0); s.ball(p, .017, cols[i % len(cols)], 9, (.85, 1.35, .85), sss=1, glow=.58, pop=pop); s.cyl(p + V(0, .024, 0), .008, .007, "#20301f", b=.002, seg=8, pop=pop, dent=0)
    def lamp(s, c, h=.44, shade="#f3cf8e", base="#4a3a30", R=.135):
        x, y, z = c; s.group((x, y, z), .7); s.turn(c, [(1e-3, 0), (.065, 0), (.070, .012), (.030, .03), (.045, h * .22), (.050, h * .32), (.020, h * .46), (.012, h * .62)], base, 16, gloss=.4)
        s.turn((x, y + h * .52, z), [(R, 0), (R * .64, h * .48)], shade, 22, glow=.34, emit=0); s.turn((x, y + h * .52, z), [(R * .985, 0), (R * .625, h * .48)][::-1], shade, 22, glow=.5); s.end()
    def books(s, x0, x1, y, z, depth=.10, hmax=.26, R=None, seed=0, face="x"):
        q = np.random.default_rng(seed); x = x0; C = ("#7a2e2a", "#2f4a52", "#8a6a3a", "#3f5a3a", "#5a3a4e", "#a8875a", "#2e3550", "#6b3d24")
        while x < x1 - .03:
            w = q.uniform(.018, .042); h = q.uniform(.62, .98) * hmax; c = (x + w / 2, y + h / 2, z) if face == "x" else (z, y + h / 2, x + w / 2); H = (w / 2 - .001, h / 2, depth * q.uniform(.85, 1)) if face == "x" else (depth * q.uniform(.85, 1), h / 2, w / 2 - .001)
            s.box(c, H, C[q.integers(len(C))], .005, jit=.15, dent=.001, pop=((x0, y, z), .6)); x += w + .001
    def plant(s, c, r=.075, pot="#9a4f2e", leaf="#5f8a3a", n=22):
        x, y, z = c; s.group(c, .8); s.turn(c, [(1e-3, 0), (r * .66, 0), (r * .86, r * .95), (r, r), (r, r * 1.22), (r * .82, r * 1.22), (r * .78, r * 1.05), (1e-3, r * 1.05)], pot, 16, gloss=.08)
        for i in range(n): a = i * 2.4; e = .25 + 1.1 * i / n; s.ball((x + np.sin(a) * np.cos(e) * r * .85, y + r * 1.15 + np.sin(e) * r * 1.0, z + np.cos(a) * np.cos(e) * r * .85), r * .52, srgb(leaf) * rng.uniform(.8, 1.2), 7, (.36, .28, 1.25), rot(-e, a, 0), sss=.4)
        s.end()
    def gift(s, c, h, col, rib="#d8ab45", ry=0.0, delay=.8, dots=None):
        R = rot(0, ry, 0); x, y, z = c; h = V(*h); s.group((x, y, z), delay); s.box((x, y + h[1], z), h, col, .012, R, gloss=.35, dent=.003, seg=.2)
        s.box((x, y + h[1], z), (h[0] * .16, h[1] + .004, h[2] + .004), rib, .003, R, gloss=.6, dent=0); s.box((x, y + h[1], z), (h[0] + .004, h[1] + .004, h[2] * .16), rib, .003, R, gloss=.6, dent=0); s.bow((x, y + h[1] * 2 + .004, z), min(h[0], h[2]) * .85, rib, ry); s.end()
    def bow(s, c, r, col, ry=0.0):
        for g in (1, -1):
            P = [V(*c) + rot(0, ry + .5, 0) @ V(g * r * np.sin(t) * 1.0 * (1 - .15 * np.cos(t)), r * .42 * np.sin(t * .5) ** 1.0 * (1.0 if t < np.pi else 1) * 1.1 + r * .12, r * .30 * np.sin(2 * t) * 0 + r * .24 * np.cos(t)) for t in np.linspace(.0, np.pi, 9)]
            s.tube(P, [r * .10, r * .20, r * .25, r * .27, r * .28, r * .27, r * .25, r * .20, r * .10], col, 7, gloss=.6, dent=0)
            s.tube([V(*c) + V(0, r * .12, 0), V(*c) + rot(0, ry + g * .9, 0) @ V(g * r * .7, r * .04, r * .4), V(*c) + rot(0, ry + g * .9, 0) @ V(g * r * 1.2, -.0 + r * .02, r * .75)], [r * .10, r * .13, r * .12], col, 6, gloss=.6, dent=0)
        s.ball(V(*c) + V(0, r * .20, 0), r * .22, col, 10, gloss=.6)
    def light(s, p, col, power, size=.06, kind="POINT", at=None, area=(1, 1)): s.lights.append((kind, p, col, power, size, at, area)); return s

    def focus(s, v, t, vis, uv):
        """room in the light picture goes where it is seen up close: islands shrink with their distance from the viewer, wide ones (floors, the snow) are squeezed toward their far ends"""
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        w = np.repeat(vis, 3); q = uv[w].astype(np.float64); li = t[vis].ravel(); eye = V(np.mean(s.eyes[0]), 1.5, np.mean(s.eyes[2])); P = v[li]
        _, inv = np.unique(np.c_[li, np.round(q * 2e6).astype(np.int64)], axis=0, return_inverse=True); f = inv.ravel().reshape(-1, 3); n = f.max() + 1
        k, lab = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n)), False); lab = lab[f.ravel()]
        d = np.linalg.norm(P - eye, axis=1); o = np.lexsort((d, lab)); near = o[np.r_[True, np.diff(lab[o]) > 0]]; d0 = d[near][lab]; u = q - q[near][lab]
        A, U = P.reshape(-1, 3, 3), q.reshape(-1, 3, 2); a3 = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1).sum(); e, g = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; m = np.sqrt(a3 / np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]).sum())
        out = uv.copy(); out[w] = q[near][lab] + u * (2.4 / (np.maximum(d0, 1) + 1.4) / (1 + np.linalg.norm(u, axis=1) * m / (d0 + 3)))[:, None]; return out
    def trace(s, img, path):
        """fills the light picture and saves it; the brightest light that fits in it comes back"""
        import bpy; from PIL import Image; from scipy.ndimage import median_filter
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=3, use_clear=True); res = img.size[0]
        px = np.zeros(res * res * 4, np.float32); img.pixels.foreach_get(px); L = px.reshape(res, res, 4)[..., :3]
        cov = L.sum(2) > 0; md = np.stack([median_filter(L[..., i], 5) for i in range(3)], -1); L = np.where(cov[..., None], np.minimum(L, md.max(2, keepdims=True) * 3 + .02), L); L = denoise(L, cov)
        k = float(np.percentile(L[cov].max(1), 99.6)); I = np.sqrt(np.clip(L / k, 0, 1)); Image.fromarray((I[::-1] * 255 + .5).astype(np.uint8)).save(path, quality=90, method=5); return k
    # ---- light it for real
    def bake(s, out, res=1024, samples=160, world=(.10, .13, .25), ws=.12, amb=1.0, shape_only=False):
        import bpy
        t0 = time.time(); o, V_, T_, N_, C_, M_, D_, P_, E_ = 0, [], [], [], [], [], [], [], []
        for it in s.items:
            n = len(it["v"]); V_.append(it["v"]); T_.append(it["t"] + o); N_.append(it["n"]); C_.append(it["c"]); M_.append(np.repeat(V(*it["m"])[None], n, 0)); D_.append(it["d"]); P_.append(np.repeat(it["p"][None], n, 0)); E_.append(np.full(n, it["e"], np.float32)); o += n
        v, t, n, c, m, d, p, e = (np.concatenate(q) for q in (V_, T_, N_, C_, M_, D_, P_, E_))
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
        me = bpy.data.meshes.new("set"); bv = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); me.vertices.add(len(bv)); me.vertices.foreach_set("co", bv.ravel()); me.loops.add(len(t) * 3); me.loops.foreach_set("vertex_index", t.ravel()); me.polygons.add(len(t)); me.polygons.foreach_set("loop_start", np.arange(len(t)) * 3); me.polygons.foreach_set("use_smooth", np.ones(len(t), bool)); me.update(calc_edges=True)
        bn = np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1); me.normals_split_custom_set_from_vertices(bn.tolist())
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); lin = np.c_[c ** 2.0, np.ones(len(c))]; ca.data.foreach_set("color", lin.astype(np.float32).ravel())
        ea = me.attributes.new("Emit", "FLOAT", "POINT"); ea.data.foreach_set("value", e)
        ob = bpy.data.objects.new("set", me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        # sides that look away from everywhere a head can be keep blocking light, but get no room in the light picture and are not saved
        vis = np.ones(len(t), bool)
        if s.eyes: A = v[t[:, 0]]; fn = np.cross(v[t[:, 1]] - A, v[t[:, 2]] - A); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12; vis = np.max([((V(x, y, z) - A) * fn).sum(1) for x in s.eyes[0] for y in s.eyes[1] for z in s.eyes[2]], 0) > -.01
        me.polygons.foreach_set("select", vis); sc.tool_settings.mesh_select_mode = (False, False, True); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0, area_weight=.3, correct_aspect=False, scale_to_bounds=False)
        bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale()
        if s.eyes: bpy.ops.object.mode_set(mode="OBJECT"); uv = np.zeros(len(t) * 6, np.float32); L = me.uv_layers.active.data; L.foreach_get("uv", uv); L.foreach_set("uv", s.focus(v, t, vis, uv.reshape(-1, 2)).ravel()); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(margin=1.0 / res, margin_method="FRACTION", rotate=True, shape_method="AABB"); bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.zeros(len(t) * 6, np.float32); me.uv_layers.active.data.foreach_get("uv", uv); uv = uv.reshape(-1, 2); uv[np.repeat(~vis, 3)] = -9; me.uv_layers.active.data.foreach_set("uv", uv.ravel())
        old = None
        if shape_only:   # same shapes, new colours or shine: keep the light picture that is there
            import gzip, json; b = gzip.open(f"{out}/{s.name}.clay").read(); old = json.loads(b[4:4 + int.from_bytes(b[:4], "little")])["lmk"]
        img = bpy.data.images.new("lm", res, res, float_buffer=True, alpha=False); mt = bpy.data.materials.new("m"); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear()
        at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "Col"; ae = nt.nodes.new("ShaderNodeAttribute"); ae.attribute_name = "Emit"; df = nt.nodes.new("ShaderNodeBsdfDiffuse"); em = nt.nodes.new("ShaderNodeEmission"); ad = nt.nodes.new("ShaderNodeAddShader"); ou = nt.nodes.new("ShaderNodeOutputMaterial"); ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = img; nt.nodes.active = ti
        nt.links.new(at.outputs["Color"], df.inputs["Color"]); nt.links.new(at.outputs["Color"], em.inputs["Color"]); nt.links.new(ae.outputs["Fac"], em.inputs["Strength"]); nt.links.new(df.outputs[0], ad.inputs[0]); nt.links.new(em.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], ou.inputs[0]); me.materials.append(mt)
        for kind, pos, col, power, size, aim, area in s.lights:
            L = bpy.data.lights.new("l", kind); L.color = tuple(srgb(col) ** 2.0) if isinstance(col, str) else col; L.energy = power
            if kind == "AREA": L.shape = "RECTANGLE"; L.size, L.size_y = area
            else: L.shadow_soft_size = size
            lo = bpy.data.objects.new("l", L); lo.location = (pos[0], -pos[2], pos[1]); sc.collection.objects.link(lo)
            if kind == "SPOT": L.spot_size = area[0]; L.spot_blend = .8
            if aim is not None:
                import mathutils; q = mathutils.Vector((aim[0] - pos[0], -(aim[2] - pos[2]), aim[1] - pos[1])); lo.rotation_euler = q.to_track_quat("-Z", "Y").to_euler()
        w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (*world, 1); w.node_tree.nodes["Background"].inputs[1].default_value = ws
        sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.use_adaptive_sampling = False; sc.cycles.sample_clamp_indirect = 3; sc.render.bake.margin = 3; sc.render.threads_mode = "AUTO"
        tb = t1 = time.time(); k = old
        if old is None: k, t1 = s.trace(img, f"{out}/{s.name}.webp"), time.time()
        # split points where the light picture is cut, then pack
        n_all, t, uv = len(t), t[vis], uv[np.repeat(vis, 3)]; li = t.ravel(); key = np.c_[li, np.round(uv * 65535).astype(np.int64)]; _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); src = li[ix]; uu = uv[ix]; tt = inv.ravel().reshape(-1, 3)
        v, n, c, m, d, p = v[src], n[src], c[src], m[src], d[src], p[src]; k_ = np.concatenate([np.full(len(it["v"]), it["k"]) for it in s.items])[src]; blob, parts = [], []
        def put(a): b = a.tobytes(); b += b"\0" * (-len(b) % 4); o = sum(map(len, blob)); blob.append(b); return o
        d = np.clip(d * 8192, -32767, 32767); z1 = lambda a, ty: np.concatenate([a, np.zeros((len(a), 1))], 1).astype(ty)
        for i, name in enumerate(("main", "back")):
            w = k_ == i
            if not w.any(): continue
            ti = (np.cumsum(w) - 1)[tt[w[tt[:, 0]]]]; vi = v[w]; lo, hi = vi.min(0), vi.max(0); sq = hi - lo; e = dict(name=name, n=len(vi), tris=len(ti), lo=lo.round(5).tolist(), sc=sq.round(5).tolist())
            e["pos"] = put(z1(np.round((vi - lo) / sq * 65535), np.uint16)); e["nor"] = put(z1(np.round(n[w] * 127), np.int8)); e["col"] = put(np.round(np.c_[c[w], np.ones(len(vi))] * 255).astype(np.uint8)); e["mat"] = put(np.round(m[w] * 255).astype(np.uint8)); e["det"] = put(z1(np.round(d[w]), np.int16)); e["uv"] = put(np.round(uu[w] * 65535).astype(np.uint16)); e["pop"] = put(p[w].astype(np.float32))
            e["big"] = len(vi) > 65535; e["idx"] = put(ti.astype(np.uint32 if e["big"] else np.uint16)); parts.append(e)
        write(f"{out}/{s.name}.clay", dict(name=s.name, bones=[["root", -1, [0, 0, 0]]], parts=parts, lmk=k, info=s.info), b"".join(blob))
        print(f"{s.name}: {len(tt)} tris ({n_all - len(tt)} never seen), {len(v)} verts, uv {tb - t0:.0f}s light {t1 - tb:.0f}s, k {k:.2f}, {os.path.getsize(out + '/' + s.name + '.webp') // 1024}KB + {os.path.getsize(out + '/' + s.name + '.clay') // 1024}KB", flush=True)
